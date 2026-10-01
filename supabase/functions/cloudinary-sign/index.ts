import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function sha1(s: string) {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!jwt) return json({ error: "Sign in required" }, 401);
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
    });
    const { data: claims } = await sb.auth.getClaims(jwt);
    const uid = claims?.claims?.sub;
    if (!uid) return json({ error: "Sign in required" }, 401);
    const [{ data: isSeller }, { data: isAdmin }] = await Promise.all([
      sb.rpc("has_role", { _user_id: uid, _role: "seller" }),
      sb.rpc("has_role", { _user_id: uid, _role: "admin" }),
    ]);
    if (!isSeller && !isAdmin) return json({ error: "Only sellers can upload product photos" }, 403);

    const cloud = Deno.env.get("CLOUDINARY_CLOUD_NAME");
    const key = Deno.env.get("CLOUDINARY_API_KEY");
    const secret = Deno.env.get("CLOUDINARY_API_SECRET");
    if (!cloud || !key || !secret) return json({ error: "Image upload is not configured" }, 500);

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `sokofresh/sellers/${uid}`;
    const signature = await sha1(`folder=${folder}&timestamp=${timestamp}${secret}`);
    return json({ cloud_name: cloud, api_key: key, timestamp, folder, signature });
  } catch (e) {
    console.error(e);
    return json({ error: "Could not prepare upload" }, 500);
  }
});
