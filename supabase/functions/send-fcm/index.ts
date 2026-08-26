// Sends Firebase Cloud Messaging notifications via FCM HTTP v1 API.
// Uses a service-account JSON to mint an OAuth2 access token, then POSTs each token.
// Records audit logs and removes dead tokens.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { create, getNumericDate } from "https://deno.land/x/djwt@v3.0.2/mod.ts";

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
  data?: Record<string, string>;
}

interface ServiceAccount {
  client_email: string;
  private_key: string;
  project_id: string;
}

let cachedToken: { token: string; exp: number } | null = null;

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const cleaned = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\\n/g, "\n")
    .replace(/\s+/g, "");
  const der = Uint8Array.from(atob(cleaned), (c) => c.charCodeAt(0));
  return await crypto.subtle.importKey(
    "pkcs8",
    der.buffer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

async function getAccessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.exp - 60 > now) return cachedToken.token;

  const key = await importPrivateKey(sa.private_key);
  const jwt = await create(
    { alg: "RS256", typ: "JWT" },
    {
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: getNumericDate(0),
      exp: getNumericDate(3600),
    },
    key
  );

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Failed to get access token: ${res.status} ${t}`);
  }
  const json = await res.json();
  cachedToken = { token: json.access_token, exp: now + (json.expires_in || 3600) };
  return cachedToken.token;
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
    const SA_RAW = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON");
    if (!SA_RAW) {
      return new Response(JSON.stringify({ error: "FIREBASE_SERVICE_ACCOUNT_JSON missing" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    let sa: ServiceAccount;
    try {
      sa = JSON.parse(SA_RAW);
    } catch {
      return new Response(JSON.stringify({ error: "Invalid service account JSON" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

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

    // In-app notifications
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
        channels: { fcm: true, in_app: true },
        dedup_key: payload.dedup_key,
      }));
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
        channels: { fcm: true, in_app: true },
      }));
      await admin.from("notification_audit_logs").insert(auditRows);
    }

    // Fetch FCM tokens
    const { data: tokens } = await admin
      .from("fcm_tokens")
      .select("id, token, user_id")
      .in("user_id", targetUsers);

    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ sent: 0, in_app: inAppRows.length, note: "no fcm tokens" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const accessToken = await getAccessToken(sa);
    const fcmEndpoint = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;

    let sent = 0;
    let removed = 0;
    const deadTokens: string[] = [];

    await Promise.all(
      tokens.map(async (t) => {
        const message = {
          message: {
            token: t.token,
            notification: { title: payload.title, body: payload.body },
            webpush: {
              fcm_options: { link: payload.url || "/" },
              notification: {
                icon: payload.icon || "/placeholder.svg",
                tag: payload.dedup_key || `${payload.event_key || "n"}-${Date.now()}`,
                requireInteraction: false,
              },
            },
            data: {
              url: payload.url || "/",
              title: payload.title,
              body: payload.body,
              ...(payload.dedup_key ? { dedup_key: payload.dedup_key } : {}),
              ...(payload.event_key ? { event_key: payload.event_key } : {}),
              ...(payload.data || {}),
            },
          },
        };
        try {
          const res = await fetch(fcmEndpoint, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(message),
          });
          if (res.ok) {
            sent++;
          } else {
            const errText = await res.text();
            // 404 UNREGISTERED / 403 INVALID_ARGUMENT for invalid tokens
            if (res.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/i.test(errText)) {
              deadTokens.push(t.token);
            } else {
              console.error("fcm send error", res.status, errText);
            }
          }
        } catch (e) {
          console.error("fcm fetch error", e);
        }
      })
    );

    if (deadTokens.length) {
      await admin.from("fcm_tokens").delete().in("token", deadTokens);
      removed = deadTokens.length;
    }

    return new Response(
      JSON.stringify({ sent, removed, in_app: inAppRows.length, tokens: tokens.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("send-fcm fatal", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
