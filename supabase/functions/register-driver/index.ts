import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function randomPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return btoa(String.fromCharCode(...bytes)).replace(/[^A-Za-z0-9]/g, "").slice(0, 12).padEnd(12, "x");
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // --- Authentication: only agents and admins may register drivers ---
    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!jwt) return json({ error: "Unauthorized" }, 401);

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    const caller = userData?.user;
    if (userErr || !caller) return json({ error: "Unauthorized" }, 401);

    const [{ data: isAgent }, { data: isAdmin }] = await Promise.all([
      userClient.rpc("has_role", { _user_id: caller.id, _role: "agent" }),
      userClient.rpc("has_role", { _user_id: caller.id, _role: "admin" }),
    ]);
    if (!isAgent && !isAdmin) return json({ error: "Forbidden" }, 403);

    // --- Input validation ---
    const body = await req.json().catch(() => null);
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
    const plate = typeof body?.plate === "string" ? body.plate.trim() : "";

    if (!name || name.length > 120 || !phone || !plate || plate.length > 40) {
      return json({ error: "Missing or invalid required fields" }, 400);
    }

    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length < 9 || cleanPhone.length > 15) {
      return json({ error: "Invalid phone number" }, 400);
    }

    // Cryptographically random temporary password (never derived from public data)
    const tempPassword = randomPassword();
    const driverEmail = `driver_${cleanPhone}@driver.sokofresh.local`;

    const supabase = createClient(supabaseUrl, serviceKey);

    const { data: existingDriver } = await supabase.from("drivers").select("id").eq("phone", phone).limit(1);
    if (existingDriver && existingDriver.length > 0) {
      return json({ error: "A driver with this phone number already exists" }, 400);
    }

    const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
      email: driverEmail,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { full_name: name, phone_number: phone, is_driver: true, must_change_password: true },
    });

    if (authError || !authUser?.user) {
      console.error("createUser failed", authError);
      return json({ error: "Failed to create driver account" }, 500);
    }

    const userId = authUser.user.id;

    await supabase.from("user_roles").update({ role: "driver" } as any).eq("user_id", userId);

    await supabase.from("profiles").update({
      full_name: name,
      phone: phone,
      email: driverEmail,
    }).eq("user_id", userId);

    // registered_by is derived from the verified caller, never from the request body
    const { data: driver, error: driverError } = await supabase.from("drivers").insert({
      user_id: userId,
      name,
      phone,
      vehicle_plate: plate,
      registered_by: caller.id,
    }).select().single();

    if (driverError) {
      console.error("driver insert failed", driverError);
      return json({ error: "Failed to create driver record" }, 500);
    }

    return json({
      success: true,
      driver_id: driver.id,
      login_phone: cleanPhone,
      login_password: tempPassword,
      login_email: driverEmail,
      message: `Driver registered. Share this one-time password securely: ${tempPassword}. The driver must change it after first sign-in.`,
    });
  } catch (err) {
    console.error("register-driver error", err);
    return json({ error: "Internal error" }, 500);
  }
});
