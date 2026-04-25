// supabase/functions/notify-event/index.ts
// Resolves a template by event_key, substitutes variables, then forwards to send-push.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface NotifyBody {
  event_key: string;
  user_ids: string[];
  variables?: Record<string, string | number>;
  dedup_key?: string;
  url_override?: string;
  // Optional overrides for admin.alert
  title_override?: string;
  body_override?: string;
}

function fill(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_m, k) =>
    vars[k] !== undefined ? String(vars[k]) : ""
  );
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE, {
      auth: { persistSession: false },
    });

    const body = (await req.json()) as NotifyBody;
    if (!body?.event_key || !body?.user_ids?.length) {
      return new Response(JSON.stringify({ error: "event_key and user_ids required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: tpl } = await admin
      .from("notification_templates")
      .select("*")
      .eq("event_key", body.event_key)
      .maybeSingle();

    if (!tpl || !tpl.enabled) {
      return new Response(
        JSON.stringify({ skipped: "template missing or disabled" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const vars = body.variables || {};
    const title = body.title_override || fill(tpl.title_template, vars);
    const message = body.body_override || fill(tpl.body_template, vars);
    const url = body.url_override || fill(tpl.action_url_template || "", vars) || "/";

    // Send via both FCM (preferred) and legacy web-push (fallback) in parallel.
    const sendBody = JSON.stringify({
      user_ids: body.user_ids,
      title,
      body: message,
      url,
      category: tpl.category,
      event_key: body.event_key,
      dedup_key: body.dedup_key,
    });
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${SERVICE_ROLE}`,
    };
    const [fcmRes, pushRes] = await Promise.allSettled([
      fetch(`${SUPABASE_URL}/functions/v1/send-fcm`, { method: "POST", headers, body: sendBody }),
      fetch(`${SUPABASE_URL}/functions/v1/send-push`, { method: "POST", headers, body: sendBody }),
    ]);
    const fcmOut = fcmRes.status === "fulfilled" ? await fcmRes.value.json().catch(() => ({})) : { error: String((fcmRes as any).reason) };
    const pushOut = pushRes.status === "fulfilled" ? await pushRes.value.json().catch(() => ({})) : { error: String((pushRes as any).reason) };
    return new Response(JSON.stringify({ fcm: fcmOut, web_push: pushOut }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
