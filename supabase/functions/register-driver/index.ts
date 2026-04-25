import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { name, phone, plate, agent_id } = await req.json();

    if (!name || !phone || !plate || !agent_id) {
      return new Response(JSON.stringify({ error: "Missing required fields" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Default password = last 6 digits of phone
    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length < 6) {
      return new Response(JSON.stringify({ error: "Phone number must have at least 6 digits" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const defaultPassword = cleanPhone.slice(-6);

    // Create email from phone for auth (phone@driver.local)
    const driverEmail = `driver_${cleanPhone}@driver.sokofresh.local`;

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    // Check if driver with this phone already exists
    const { data: existingDriver } = await supabase.from("drivers").select("id").eq("phone", phone).limit(1);
    if (existingDriver && existingDriver.length > 0) {
      return new Response(JSON.stringify({ error: "A driver with this phone number already exists" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Create auth user for the driver
    const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
      email: driverEmail,
      password: defaultPassword,
      email_confirm: true,
      user_metadata: { full_name: name, phone_number: phone, is_driver: true },
    });

    if (authError || !authUser?.user) {
      return new Response(JSON.stringify({ error: `Failed to create driver account: ${authError?.message}` }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = authUser.user.id;

    // Update role to driver
    await supabase.from("user_roles").update({ role: "driver" } as any).eq("user_id", userId);

    // Update profile
    await supabase.from("profiles").update({
      full_name: name,
      phone: phone,
      email: driverEmail,
    }).eq("user_id", userId);

    // Create driver record
    const { data: driver, error: driverError } = await supabase.from("drivers").insert({
      user_id: userId,
      name,
      phone,
      vehicle_plate: plate,
      registered_by: agent_id,
    }).select().single();

    if (driverError) {
      return new Response(JSON.stringify({ error: `Failed to create driver record: ${driverError.message}` }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({
      success: true,
      driver_id: driver.id,
      login_phone: cleanPhone,
      login_password: defaultPassword,
      login_email: driverEmail,
      message: `Driver registered. Login: phone ${cleanPhone}, password: ${defaultPassword} (last 6 digits of phone)`,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: msg || "Internal error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
