import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_maps";
// Bias searches towards Rwanda
const RW_BIAS = { circle: { center: { latitude: -1.9441, longitude: 30.0619 }, radius: 50000 } };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const validCoord = (lat: unknown, lng: unknown) =>
  Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) &&
  Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180 && !(Number(lat) === 0 && Number(lng) === 0);

async function gmaps(path: string, init: RequestInit = {}) {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  const GOOGLE_MAPS_API_KEY = Deno.env.get("GOOGLE_MAPS_API_KEY");
  if (!LOVABLE_API_KEY || !GOOGLE_MAPS_API_KEY) throw new Error("Google Maps is not configured");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${LOVABLE_API_KEY}`);
  headers.set("X-Connection-Api-Key", GOOGLE_MAPS_API_KEY);
  const res = await fetch(`${GATEWAY_URL}${path}`, { ...init, headers });
  const text = await res.text();
  if (!res.ok) {
    console.error(`Google Maps ${path} failed [${res.status}]: ${text}`);
    throw new Error(`Google Maps request failed (${res.status})`);
  }
  return JSON.parse(text);
}

type Parts = { district: string; sector: string; cell: string; village: string; street: string };
function partsFromComponents(components: any[] = []): Parts {
  const get = (...types: string[]) =>
    components.find((c: any) => types.some((t) => (c.types || []).includes(t)))?.long_name ||
    components.find((c: any) => types.some((t) => (c.types || []).includes(t)))?.longText || "";
  const route = get("route");
  const num = get("street_number");
  return {
    district: get("administrative_area_level_2").replace(/\s*District$/i, ""),
    sector: (get("administrative_area_level_3", "sublocality_level_1", "locality")).replace(/\s*Sector$/i, ""),
    cell: get("administrative_area_level_4", "neighborhood", "sublocality_level_2"),
    village: get("administrative_area_level_5", "sublocality_level_3"),
    street: [num, route].filter(Boolean).join(" ") || get("point_of_interest", "premise", "establishment"),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const auth = req.headers.get("Authorization") || "";
    const jwt = auth.replace(/^Bearer\s+/i, "").trim();
    if (!jwt) return json({ error: "Sign in required" }, 401);
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
    });
    const { data: claims, error: cErr } = await userClient.auth.getClaims(jwt);
    const userId = claims?.claims?.sub;
    if (cErr || !userId) return json({ error: "Sign in required" }, 401);

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");

    if (action === "autocomplete") {
      const input = String(body.input || "").trim().slice(0, 200);
      if (input.length < 2) return json({ suggestions: [] });
      const sessionToken = String(body.sessionToken || "").slice(0, 64) || undefined;
      const data = await gmaps("/places/v1/places:autocomplete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-FieldMask": "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text",
        },
        body: JSON.stringify({ input, sessionToken, locationBias: RW_BIAS, includedRegionCodes: ["rw"] }),
      });
      const suggestions = (data.suggestions || [])
        .map((s: any) => ({ placeId: s.placePrediction?.placeId, text: s.placePrediction?.text?.text }))
        .filter((s: any) => s.placeId)
        .slice(0, 6);
      return json({ suggestions });
    }

    if (action === "details") {
      const placeId = String(body.placeId || "");
      if (!/^[A-Za-z0-9_-]{5,300}$/.test(placeId)) return json({ error: "Invalid place" }, 400);
      const st = body.sessionToken ? `?sessionToken=${encodeURIComponent(String(body.sessionToken).slice(0, 64))}` : "";
      const p = await gmaps(`/places/v1/places/${placeId}${st}`, {
        headers: { "X-Goog-FieldMask": "id,displayName,formattedAddress,location,addressComponents" },
      });
      return json({
        lat: p.location?.latitude, lng: p.location?.longitude,
        formatted_address: p.formattedAddress, name: p.displayName?.text,
        parts: partsFromComponents(p.addressComponents),
      });
    }

    if (action === "reverse" || action === "geocode") {
      let q = "";
      if (action === "reverse") {
        if (!validCoord(body.lat, body.lng)) return json({ error: "Invalid coordinates" }, 400);
        q = `latlng=${Number(body.lat)},${Number(body.lng)}`;
      } else {
        const address = String(body.address || "").trim().slice(0, 300);
        if (address.length < 3) return json({ error: "Address too short" }, 400);
        q = `address=${encodeURIComponent(address)}&region=rw&components=country:RW`;
      }
      const d = await gmaps(`/maps/api/geocode/json?${q}`);
      const r = d.results?.[0];
      if (!r) return json({ found: false });
      return json({
        found: true,
        lat: r.geometry?.location?.lat, lng: r.geometry?.location?.lng,
        formatted_address: r.formatted_address,
        parts: partsFromComponents(r.address_components),
      });
    }

    if (action === "route") {
      const marketId = String(body.market_id || "");
      if (!marketId || !validCoord(body.dest_lat, body.dest_lng)) return json({ error: "Invalid route request" }, 400);
      const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const { data: m } = await admin.from("markets").select("lat,lng").eq("id", marketId).maybeSingle();
      if (!m || !validCoord(m.lat, m.lng)) return json({ error: "This market has no location set" }, 422);
      const destLat = Number(body.dest_lat), destLng = Number(body.dest_lng);
      const r = await gmaps("/routes/directions/v2:computeRoutes", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-FieldMask": "routes.distanceMeters,routes.duration" },
        body: JSON.stringify({
          origin: { location: { latLng: { latitude: Number(m.lat), longitude: Number(m.lng) } } },
          destination: { location: { latLng: { latitude: destLat, longitude: destLng } } },
          travelMode: "DRIVE",
        }),
      });
      const route = r.routes?.[0];
      if (!route?.distanceMeters) return json({ error: "No driving route found to this location" }, 422);
      const distance_km = Math.round((route.distanceMeters / 1000) * 10) / 10;
      const duration_minutes = route.duration ? Math.round(parseInt(String(route.duration)) / 60) : null;
      const { data: quote, error: qErr } = await admin.from("delivery_quotes").insert({
        user_id: userId, market_id: marketId,
        origin_lat: m.lat, origin_lng: m.lng, dest_lat: destLat, dest_lng: destLng,
        distance_km, duration_minutes,
      }).select("id").single();
      if (qErr) throw qErr;
      return json({ quote_id: quote.id, distance_km, duration_minutes, market_lat: m.lat, market_lng: m.lng });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error("maps error", e);
    return json({ error: e instanceof Error ? e.message : "Maps request failed" }, 502);
  }
});
