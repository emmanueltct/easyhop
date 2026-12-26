
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const GEOAPIFY_URL = "https://api.geoapify.com/v1";
const RW_BIAS = "proximity:30.0619,-1.9441";

type Parts = {
  district: string;
  sector: string;
  cell: string;
  village: string;
  street: string;
};

type GeoapifyPlace = Record<string, unknown>;
type GeoapifyResponse = {
  results?: GeoapifyPlace[];
  features?: { properties?: GeoapifyPlace }[];
};
type GeoapifyRouteResponse = {
  results?: { distance?: number; time?: number }[];
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function validCoord(lat: unknown, lng: unknown) {
  return (
    Number.isFinite(Number(lat)) &&
    Number.isFinite(Number(lng)) &&
    Math.abs(Number(lat)) <= 90 &&
    Math.abs(Number(lng)) <= 180 &&
    !(Number(lat) === 0 && Number(lng) === 0)
  );
}

function requiredEnv(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing server configuration: ${name}`);
  return value;
}

async function geoapify<T>(
  path: string,
  params: Record<string, string>,
): Promise<T> {
  const url = new URL(`${GEOAPIFY_URL}${path}`);
  url.search = new URLSearchParams({
    ...params,
    apiKey: requiredEnv("GEOAPIFY_API_KEY"),
  }).toString();

  const response = await fetch(url);
  const text = await response.text();

  if (!response.ok) {
    console.error(`Geoapify ${path} failed [${response.status}]`);
    if (response.status === 429) {
      throw new Error("Geoapify rate limit reached; please try again shortly");
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error("Geoapify rejected the server API key; check GEOAPIFY_API_KEY");
    }
    throw new Error(`Address or routing service failed (${response.status})`);
  }

  return JSON.parse(text) as T;
}

function textProperty(properties: GeoapifyPlace, ...keys: string[]) {
  for (const key of keys) {
    const value = properties[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return "";
}

function partsFromProperties(p: GeoapifyPlace = {}): Parts {
  const street = [textProperty(p, "housenumber"), textProperty(p, "street")]
    .filter(Boolean)
    .join(" ");

  return {
    district: textProperty(p, "district", "county", "state_district"),
    sector: textProperty(p, "city_district", "suburb", "city", "state"),
    cell: textProperty(p, "quarter", "neighbourhood", "neighborhood"),
    village: textProperty(p, "village", "hamlet"),
    street: street || textProperty(p, "name"),
  };
}

function resolvedPlace(p: GeoapifyPlace) {
  return {
    lat: Number(p.lat),
    lng: Number(p.lon),
    formatted_address: textProperty(p, "formatted"),
    name: textProperty(p, "name"),
    parts: partsFromProperties(p),
  };
}

function firstResult(data: GeoapifyResponse) {
  return data?.results?.[0] || data?.features?.[0]?.properties || null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const auth = req.headers.get("Authorization") || "";
    const jwt = auth.replace(/^Bearer\s+/i, "").trim();

    if (!jwt) return json({ error: "Sign in required" }, 401);

    const supabaseUrl = requiredEnv("SUPABASE_URL");
    const anonKey = requiredEnv("SUPABASE_ANON_KEY");

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
    });

    const { data: claims, error: claimsError } =
      await userClient.auth.getClaims(jwt);

    const userId = claims?.claims?.sub;

    if (claimsError || !userId) {
      return json({ error: "Sign in required" }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");

    // 1. Address autocomplete
    if (action === "autocomplete") {
      const input = String(body.input || "").trim().slice(0, 200);

      if (input.length < 2) return json({ suggestions: [] });

      const data = await geoapify<GeoapifyResponse>("/geocode/autocomplete", {
        text: input,
        format: "json",
        filter: "countrycode:rw",
        bias: RW_BIAS,
        limit: "6",
      });

      const suggestions = (data.results || [])
        .filter((p) => Number.isFinite(Number(p.lat)) &&
          Number.isFinite(Number(p.lon)))
        .map((p) => ({
          placeId: textProperty(p, "place_id") || `${p.lat},${p.lon}`,
          text: textProperty(p, "formatted", "name") || `${p.lat}, ${p.lon}`,
        }));

      return json({ suggestions });
    }

    // 2. Details for a previously selected place
    if (action === "details") {
      const placeId = String(body.placeId || "").trim();

      if (!placeId || placeId.length > 1000) {
        return json({ error: "Invalid place" }, 400);
      }

      const data = await geoapify<GeoapifyResponse>("/geocode", {
        place_id: placeId,
        format: "json",
      });

      const p = firstResult(data);

      if (!p) return json({ error: "Place not found" }, 404);

      return json(resolvedPlace(p));
    }

    // 3. Reverse geocoding and forward geocoding
    if (action === "reverse" || action === "geocode") {
      let data: GeoapifyResponse;

      if (action === "reverse") {
        if (!validCoord(body.lat, body.lng)) {
          return json({ error: "Invalid coordinates" }, 400);
        }

        data = await geoapify<GeoapifyResponse>("/geocode/reverse", {
          lat: String(Number(body.lat)),
          lon: String(Number(body.lng)),
          format: "json",
        });
      } else {
        const address = String(body.address || "").trim().slice(0, 300);

        if (address.length < 3) {
          return json({ error: "Address too short" }, 400);
        }

        data = await geoapify<GeoapifyResponse>("/geocode/search", {
          text: address,
          format: "json",
          filter: "countrycode:rw",
          bias: RW_BIAS,
          limit: "1",
        });
      }

      const p = firstResult(data);

      if (!p) return json({ found: false });

      return json({
        ...resolvedPlace(p),
        found: true,
      });
    }

    // 4. Driving route from a market to the delivery address
    if (action === "route") {
      const marketId = String(body.market_id || "");

      if (!marketId || !validCoord(body.dest_lat, body.dest_lng)) {
        return json({ error: "Invalid route request" }, 400);
      }

      const admin = createClient(
        supabaseUrl,
        requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
      );

      const { data: market, error: marketError } = await admin
        .from("markets")
        .select("lat,lng")
        .eq("id", marketId)
        .maybeSingle();

      if (marketError) throw marketError;

      if (!market || !validCoord(market.lat, market.lng)) {
        return json({ error: "This market has no location set" }, 422);
      }

      const destLat = Number(body.dest_lat);
      const destLng = Number(body.dest_lng);

      const routeResponse = await geoapify<GeoapifyRouteResponse>("/routing", {
        waypoints: `${Number(market.lat)},${Number(market.lng)}|${destLat},${destLng}`,
        mode: "drive",
        format: "json",
        units: "metric",
      });

      const route = routeResponse.results?.[0];
      if (!Number.isFinite(Number(route?.distance)) || Number(route.distance) <= 0) {
        return json(
          { error: "No driving route found to this location" },
          422,
        );
      }

      const distance_km =
        Math.round((Number(route.distance) / 1000) * 10) / 10;

      const duration_minutes = Number.isFinite(Number(route.time)) && Number(route.time) > 0
        ? Math.round(Number(route.time) / 60)
        : null;

      const { data: quote, error: quoteError } = await admin
        .from("delivery_quotes")
        .insert({
          user_id: userId,
          market_id: marketId,
          origin_lat: market.lat,
          origin_lng: market.lng,
          dest_lat: destLat,
          dest_lng: destLng,
          distance_km,
          duration_minutes,
        })
        .select("id")
        .single();

      if (quoteError) throw quoteError;

      return json({
        quote_id: quote.id,
        distance_km,
        duration_minutes,
        market_lat: market.lat,
        market_lng: market.lng,
      });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("maps function error:", error);

    return json(
      {
        error: error instanceof Error
          ? error.message
          : "Address or routing request failed",
      },
      502,
    );
  }
});
