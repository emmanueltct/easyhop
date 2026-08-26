import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Only authenticated users may consume the Mapbox quota
    const authHeader = req.headers.get('Authorization') || ''
    const jwt = authHeader.replace(/^Bearer\s+/i, '').trim()
    const unauthorized = new Response(
      JSON.stringify({ error: 'Unauthorized' }),
      { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
    if (!jwt) return unauthorized
    const userClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: `Bearer ${jwt}` } } }
    )
    const { data: claims, error: claimsErr } = await userClient.auth.getClaims(jwt)
    if (claimsErr || !claims?.claims?.sub) return unauthorized

    const body = await req.json()
    const origin_lat = Number(body?.origin_lat)
    const origin_lng = Number(body?.origin_lng)
    const dest_lat = Number(body?.dest_lat)
    const dest_lng = Number(body?.dest_lng)
    const valid = (v: number, max: number) => Number.isFinite(v) && Math.abs(v) <= max
    if (!valid(origin_lat, 90) || !valid(dest_lat, 90) || !valid(origin_lng, 180) || !valid(dest_lng, 180)) {
      return new Response(
        JSON.stringify({ error: 'Invalid coordinates' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!origin_lat || !origin_lng || !dest_lat || !dest_lng) {
      return new Response(
        JSON.stringify({ error: 'Missing coordinates. Required: origin_lat, origin_lng, dest_lat, dest_lng' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const token = Deno.env.get('MAPBOX_ACCESS_TOKEN')
    if (!token) {
      return new Response(
        JSON.stringify({ error: 'Mapbox token not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${origin_lng},${origin_lat};${dest_lng},${dest_lat}?overview=false&access_token=${token}`

    const response = await fetch(url)
    const data = await response.json()

    if (!response.ok || !data.routes || data.routes.length === 0) {
      // Fallback to Haversine if Mapbox fails
      const R = 6371
      const dLat = ((dest_lat - origin_lat) * Math.PI) / 180
      const dLng = ((dest_lng - origin_lng) * Math.PI) / 180
      const a = Math.sin(dLat / 2) ** 2 +
        Math.cos((origin_lat * Math.PI) / 180) * Math.cos((dest_lat * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2
      const distance = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

      return new Response(
        JSON.stringify({
          distance_km: Math.round(distance * 10) / 10,
          duration_minutes: null,
          source: 'haversine_fallback',
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const route = data.routes[0]
    const distanceKm = Math.round((route.distance / 1000) * 10) / 10
    const durationMinutes = Math.round(route.duration / 60)

    return new Response(
      JSON.stringify({
        distance_km: distanceKm,
        duration_minutes: durationMinutes,
        source: 'mapbox',
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return new Response(
      JSON.stringify({ error: 'Internal server error', details: msg }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})