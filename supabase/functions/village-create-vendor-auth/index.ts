// Admin-only edge function to provision an auth user for a village vendor.
// Uses the service role key to create the auth user, links it to the
// village_vendors row, and assigns the 'vendor' app_role.
// Default password = last 6 digits of the phone number.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization") || "";
    const userClient = createClient(SUPABASE_URL, ANON, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: roleData } = await userClient.rpc("has_role", { _user_id: user.id, _role: "admin" });
    if (!roleData) {
      return new Response(JSON.stringify({ error: "Forbidden — admins only" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { vendor_id } = await req.json();
    if (!vendor_id) {
      return new Response(JSON.stringify({ error: "vendor_id required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
    const { data: vendor, error: vErr } = await admin
      .from("village_vendors").select("*").eq("id", vendor_id).maybeSingle();
    if (vErr || !vendor) throw new Error(vErr?.message || "Vendor not found");

    if (vendor.user_id) {
      return new Response(JSON.stringify({ error: "Vendor already has an account" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const digits = String(vendor.phone || "").replace(/\D/g, "");
    if (digits.length < 6) throw new Error("Phone number too short");
    // Cryptographically random one-time password (never derived from the public phone number)
    const rndBytes = crypto.getRandomValues(new Uint8Array(9));
    const tempPassword = btoa(String.fromCharCode(...rndBytes))
      .replace(/[^A-Za-z0-9]/g, "").slice(0, 12).padEnd(12, "x");
    const email = `vendor-${digits}@village.local`;

    const { data: created, error: cErr } = await admin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { full_name: vendor.business_name || vendor.name, role: "village_vendor" },
      // Mark profile complete so RequirePhone doesn't push them to /profile
      app_metadata: { provider: "village_vendor" },
    });
    if (cErr) throw new Error(cErr.message);
    const newUserId = created.user!.id;

    // Assign 'vendor' app_role (replace default 'buyer' that handle_new_user inserts)
    await admin.from("user_roles").delete().eq("user_id", newUserId);
    const { error: roleInsErr } = await admin
      .from("user_roles")
      .insert({ user_id: newUserId, role: "vendor" });
    if (roleInsErr) throw new Error("Failed to assign vendor role: " + roleInsErr.message);

    // Pre-fill profile with vendor phone so RequirePhone is satisfied & profile is "completed"
    await admin
      .from("profiles")
      .update({
        phone: vendor.phone,
        full_name: vendor.business_name || vendor.name,
        profile_completed: true,
      })
      .eq("user_id", newUserId);

    // Link to vendor and set must_change_password flag
    const { error: uErr } = await admin
      .from("village_vendors")
      .update({
        user_id: newUserId,
        email,
        must_change_password: true,
        auth_created_at: new Date().toISOString(),
      })
      .eq("id", vendor_id);
    if (uErr) throw new Error(uErr.message);

    return new Response(
      JSON.stringify({
        success: true,
        email,
        default_password: tempPassword,
        message: `Vendor can sign in with phone ${vendor.phone} using the one-time password ${tempPassword}. They must change it at first sign-in.`,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
