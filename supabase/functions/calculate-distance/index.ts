const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { origin_lat, origin_lng, dest_lat, dest_lng } = await req.json()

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