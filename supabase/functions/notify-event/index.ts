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
  // Optional: also notify every user holding one of these roles (e.g. order_support)
  include_roles?: string[];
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
    const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Require either the service-role key (internal calls) or a valid user JWT
    const authHeader = req.headers.get("Authorization") || "";
    const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (bearer !== SERVICE_ROLE) {
      const unauthorized = new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
      if (!bearer) return unauthorized;
      const userClient = createClient(SUPABASE_URL, ANON, {
        global: { headers: { Authorization: `Bearer ${bearer}` } },
      });
      const { data: claims, error: claimsErr } = await userClient.auth.getClaims(bearer);
      if (claimsErr || !claims?.claims?.sub) return unauthorized;
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE, {
      auth: { persistSession: false },
    });


    const body = (await req.json()) as NotifyBody;
    if (!body?.event_key || (!body?.user_ids?.length && !body?.include_roles?.length)) {
      return new Response(JSON.stringify({ error: "event_key and recipients required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Expand role-based recipients (e.g. every order-support user)
    let recipientIds = [...(body.user_ids || [])];
    if (body.include_roles?.length) {
      const { data: roleRows } = await admin
        .from("user_roles")
        .select("user_id")
        .in("role", body.include_roles as any);
      recipientIds.push(...(roleRows || []).map((r: any) => r.user_id));
    }
    recipientIds = [...new Set(recipientIds.filter(Boolean))];
    if (!recipientIds.length) {
      return new Response(JSON.stringify({ skipped: "no recipients" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    body.user_ids = recipientIds;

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

    // Split users: those with an FCM token go to FCM only; the rest fall back to legacy web-push.
    // This prevents duplicate notifications when both channels are registered.
    const { data: fcmRows } = await admin
      .from("fcm_tokens")
      .select("user_id")
      .in("user_id", body.user_ids);
    const fcmUserSet = new Set((fcmRows || []).map((r: any) => r.user_id));
    const fcmUsers = body.user_ids.filter((u) => fcmUserSet.has(u));
    const pushOnlyUsers = body.user_ids.filter((u) => !fcmUserSet.has(u));

    const baseBody = {
      title,
      body: message,
      url,
      category: tpl.category,
      event_key: body.event_key,
      dedup_key: body.dedup_key,
    };
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${SERVICE_ROLE}`,
    };

    const calls: Promise<any>[] = [];
    if (fcmUsers.length > 0) {
      calls.push(
        fetch(`${SUPABASE_URL}/functions/v1/send-fcm`, {
          method: "POST",
          headers,
          body: JSON.stringify({ ...baseBody, user_ids: fcmUsers }),
        }).then((r) => r.json()).catch((e) => ({ error: String(e) }))
      );
    } else {
      calls.push(Promise.resolve({ skipped: "no fcm users" }));
    }
    // Legacy web-push receives only users without an FCM token AND must still write
    // in-app notification rows for everyone else. Send a separate "in-app only" call.
    if (pushOnlyUsers.length > 0) {
      calls.push(
        fetch(`${SUPABASE_URL}/functions/v1/send-push`, {
          method: "POST",
          headers,
          body: JSON.stringify({ ...baseBody, user_ids: pushOnlyUsers }),
        }).then((r) => r.json()).catch((e) => ({ error: String(e) }))
      );
    } else {
      calls.push(Promise.resolve({ skipped: "no web-push users" }));
    }

    const [fcmOut, pushOut] = await Promise.all(calls);
    return new Response(JSON.stringify({ fcm: fcmOut, web_push: pushOut, fcm_count: fcmUsers.length, push_count: pushOnlyUsers.length }), {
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
