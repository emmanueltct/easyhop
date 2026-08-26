// supabase/functions/send-push/index.ts
// Sends Web Push notifications to all subscriptions for a list of user_ids,
// records an audit log, and removes dead subscriptions.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import webpush from "https://esm.sh/web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface PushBody {
  user_ids: string[];
  title: string;
  body: string;
  url?: string;
  category?: string;
  event_key?: string;
  dedup_key?: string;
  icon?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    // Internal-only: require the service-role key as bearer token
    const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!bearer || bearer !== SERVICE_ROLE) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const PUB = Deno.env.get("VAPID_PUBLIC_KEY")!;
    const PRIV = Deno.env.get("VAPID_PRIVATE_KEY")!;
    let SUBJECT = (Deno.env.get("VAPID_SUBJECT") || "mailto:admin@easyhop.app").trim();
    // Auto-normalize: web-push requires a valid URL or mailto:
    if (!/^(mailto:|https?:\/\/)/i.test(SUBJECT)) {
      SUBJECT = SUBJECT.includes("@") ? `mailto:${SUBJECT}` : "mailto:admin@easyhop.app";
    }

    if (!PUB || !PRIV) {
      return new Response(JSON.stringify({ error: "VAPID keys missing" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    webpush.setVapidDetails(SUBJECT, PUB, PRIV);

    const payload = (await req.json()) as PushBody;
    if (!payload?.user_ids?.length || !payload.title) {
      return new Response(JSON.stringify({ error: "user_ids and title required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE, {
      auth: { persistSession: false },
    });

    // Filter user_ids by category settings if category provided
    let targetUsers = payload.user_ids;
    if (payload.category) {
      const { data: roles } = await admin
        .from("user_roles")
        .select("user_id, role")
        .in("user_id", payload.user_ids);
      const { data: catSettings } = await admin
        .from("notification_category_settings")
        .select("role, enabled")
        .eq("category", payload.category);
      const enabledRoles = new Set(
        (catSettings || []).filter((c) => c.enabled).map((c) => c.role)
      );
      const roleByUser = new Map((roles || []).map((r) => [r.user_id, r.role]));
      targetUsers = payload.user_ids.filter((u) => {
        const r = roleByUser.get(u);
        return r ? enabledRoles.has(r) : true;
      });
    }

    if (targetUsers.length === 0) {
      return new Response(JSON.stringify({ sent: 0, skipped: "category disabled" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // In-app notification rows
    const inAppRows = targetUsers.map((uid) => ({
      user_id: uid,
      title: payload.title,
      message: payload.body,
      action_url: payload.url || "",
      category: payload.category || "general",
    }));
    await admin.from("notifications").insert(inAppRows);

    // Audit log (dedup_key prevents duplicates)
    if (payload.dedup_key) {
      const auditRows = targetUsers.map((uid) => ({
        user_id: uid,
        category: payload.category || "general",
        event_key: payload.event_key || "manual",
        title: payload.title,
        body: payload.body,
        action_url: payload.url || "",
        channels: { push: true, in_app: true },
        dedup_key: payload.dedup_key,
      }));
      // Upsert ignoring conflicts via insert + onConflict
      await admin.from("notification_audit_logs").upsert(auditRows, {
        onConflict: "user_id,dedup_key",
        ignoreDuplicates: true,
      });
    } else {
      const auditRows = targetUsers.map((uid) => ({
        user_id: uid,
        category: payload.category || "general",
        event_key: payload.event_key || "manual",
        title: payload.title,
        body: payload.body,
        action_url: payload.url || "",
        channels: { push: true, in_app: true },
      }));
      await admin.from("notification_audit_logs").insert(auditRows);
    }

    // Fetch subscriptions
    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("user_id", targetUsers);

    const pushPayload = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url || "/",
      icon: payload.icon || "/placeholder.svg",
      tag: payload.dedup_key || `${payload.event_key || "n"}-${Date.now()}`,
      timestamp: Date.now(),
    });

    let sent = 0;
    let removed = 0;
    const deadEndpoints: string[] = [];
    await Promise.all(
      (subs || []).map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            pushPayload
          );
          sent++;
        } catch (err: any) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            deadEndpoints.push(s.endpoint);
          } else {
            console.error("push error", err?.statusCode, err?.body);
          }
        }
      })
    );
    if (deadEndpoints.length) {
      await admin.from("push_subscriptions").delete().in("endpoint", deadEndpoints);
      removed = deadEndpoints.length;
    }

    return new Response(
      JSON.stringify({ sent, removed, in_app: inAppRows.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
