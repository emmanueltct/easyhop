import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function requiredEnv(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new Error(`Missing required function secret: ${name}`);
  return value;
}

async function sha1(s: string) {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!jwt) return json({ error: "Sign in required" }, 401);
    const supabaseUrl = requiredEnv("SUPABASE_URL");
    const sb = createClient(supabaseUrl, requiredEnv("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
    });
    const { data: claims, error: claimsError } = await sb.auth.getClaims(jwt);
    const uid = claims?.claims?.sub;
    if (claimsError || !uid) return json({ error: "Sign in required" }, 401);
    const [{ data: isSeller }, { data: isAdmin }] = await Promise.all([
      sb.rpc("has_role", { _user_id: uid, _role: "seller" }),
      sb.rpc("has_role", { _user_id: uid, _role: "admin" }),
    ]);
    if (!isSeller && !isAdmin) return json({ error: "Only sellers can upload product photos" }, 403);

    const cloud = requiredEnv("CLOUDINARY_CLOUD_NAME");
    const key = requiredEnv("CLOUDINARY_API_KEY");
    const secret = requiredEnv("CLOUDINARY_API_SECRET");

    const body = await req.json().catch(() => ({}));
    if (body?.action === "destroy") {
      const kind = body.kind, id = body.id, publicId = body.public_id;
      const uuidRe = /^[0-9a-f-]{36}$/i;
      if (!["listing", "variation"].includes(kind) || typeof id !== "string" || !uuidRe.test(id)
          || typeof publicId !== "string" || publicId.length > 300) {
        return json({ error: "Invalid request" }, 400);
      }
      // Only assets inside this seller's own upload folder can ever be deleted.
      if (!publicId.startsWith(`sokofresh/sellers/${uid}/`)) return json({ error: "Not your image" }, 403);
      const admin = createClient(supabaseUrl, requiredEnv("SUPABASE_SERVICE_ROLE_KEY"));
      // Ownership of the record being changed
      let listingId = id;
      if (kind === "variation") {
        const { data: v } = await admin.from("product_variations").select("listing_id").eq("id", id).maybeSingle();
        if (!v) return json({ error: "Not found" }, 404);
        listingId = v.listing_id;
      }
      const { data: l } = await admin.from("product_market_listings").select("seller_id").eq("id", listingId).maybeSingle();
      if (!l || l.seller_id !== uid) return json({ error: "Not your listing" }, 403);
      // Never delete an asset that is still used anywhere (any seller, any option, any admin product image)
      const [a, b, c, d] = await Promise.all([
        admin.from("product_market_listings").select("id", { count: "exact", head: true }).eq("seller_image_public_id", publicId),
        admin.from("product_variations").select("id", { count: "exact", head: true }).eq("option_image_public_id", publicId),
        admin.from("products").select("id", { count: "exact", head: true }).like("image_url", `%${publicId}%`),
        admin.from("product_variations").select("id", { count: "exact", head: true }).like("option_image", `%${publicId}%`),
      ]);
      const usageLookupError = [a.error, b.error, c.error, d.error].find(Boolean);
      if (usageLookupError) {
        console.error("Could not verify Cloudinary asset usage", usageLookupError);
        return json({ error: "Could not verify whether the old image is still in use" }, 502);
      }
      if ((a.count || 0) + (b.count || 0) + (c.count || 0) + (d.count || 0) > 0) return json({ ok: true, skipped: "in_use" });
      const ts = Math.floor(Date.now() / 1000);
      const sig = await sha1(`public_id=${publicId}&timestamp=${ts}${secret}`);
      const fd = new FormData();
      fd.append("public_id", publicId); fd.append("timestamp", String(ts));
      fd.append("api_key", key); fd.append("signature", sig);
      const r = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/destroy`, { method: "POST", body: fd });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) { console.error("destroy failed", r.status, out); return json({ error: "Could not delete old image" }, 502); }
      return json({ ok: true, result: out?.result });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `sokofresh/sellers/${uid}`;
    const signature = await sha1(`folder=${folder}&timestamp=${timestamp}${secret}`);
    return json({ cloud_name: cloud, api_key: key, timestamp, folder, signature });
  } catch (e) {
    console.error(e);
    const message = e instanceof Error && e.message.startsWith("Missing required function secret:")
      ? e.message
      : "Could not prepare upload";
    return json({ error: message }, 500);
  }
});
