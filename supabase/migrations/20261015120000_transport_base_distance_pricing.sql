-- Charge the base fee for the included route distance, then apply configured
-- progressive distance bands only to the route beyond that included distance.
CREATE OR REPLACE FUNCTION public.calculate_progressive_transport_distance_charge_after_base(
  p_mode_id uuid, p_market_id text, p_distance_km numeric,
  p_included_distance_km numeric, p_fallback_rate integer, p_trips integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  scoped_market uuid;
  band record;
  distance numeric := GREATEST(COALESCE(p_distance_km, 0), 0);
  included_distance numeric := GREATEST(COALESCE(p_included_distance_km, 0), 0);
  cursor_km numeric := 0;
  covered_to numeric := 0;
  segment_start numeric;
  segment_end numeric;
  amount numeric := 0;
  used_rate integer;
BEGIN
  IF p_trips IS NULL OR p_trips < 1 THEN
    RETURN jsonb_build_object('available', false, 'message', 'The required trip count is invalid');
  END IF;
  IF distance <= included_distance THEN
    RETURN jsonb_build_object('available', true, 'amount', 0, 'rate', 0,
      'min_distance_km', null, 'max_distance_km', null, 'included_distance_km', included_distance);
  END IF;

  IF EXISTS (SELECT 1 FROM public.transport_distance_range_rules r
    WHERE r.active AND r.mode_id = p_mode_id AND r.market_id = p_market_id::uuid) THEN
    scoped_market := p_market_id::uuid;
  ELSE
    scoped_market := NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.transport_distance_range_rules r
    WHERE r.active AND r.mode_id = p_mode_id AND r.market_id IS NOT DISTINCT FROM scoped_market) THEN
    amount := round((distance - included_distance) * p_fallback_rate * p_trips);
    RETURN jsonb_build_object('available', true, 'amount', amount, 'rate', p_fallback_rate,
      'min_distance_km', null, 'max_distance_km', null, 'included_distance_km', included_distance);
  END IF;

  FOR band IN
    SELECT r.min_distance_km, r.max_distance_km, r.fee_per_km
    FROM public.transport_distance_range_rules r
    WHERE r.active AND r.mode_id = p_mode_id AND r.market_id IS NOT DISTINCT FROM scoped_market
    ORDER BY r.min_distance_km
  LOOP
    IF band.min_distance_km > cursor_km THEN
      RETURN jsonb_build_object('available', false, 'message', 'Distance price ranges must cover the route without gaps');
    END IF;
    IF band.max_distance_km IS NOT NULL AND band.max_distance_km <= cursor_km THEN CONTINUE; END IF;

    segment_start := GREATEST(cursor_km, included_distance);
    segment_end := LEAST(distance, COALESCE(band.max_distance_km, distance));
    IF segment_end > segment_start THEN amount := amount + (segment_end - segment_start) * band.fee_per_km; END IF;
    IF band.max_distance_km IS NULL THEN
      covered_to := distance;
      EXIT;
    END IF;
    cursor_km := band.max_distance_km;
    covered_to := cursor_km;
    IF cursor_km >= distance THEN EXIT; END IF;
  END LOOP;

  IF distance > covered_to THEN
    RETURN jsonb_build_object('available', false, 'message', 'No distance price is configured for this delivery distance');
  END IF;
  SELECT r.fee_per_km INTO used_rate
  FROM public.transport_distance_range_rules r
  WHERE r.active AND r.mode_id = p_mode_id AND r.market_id IS NOT DISTINCT FROM scoped_market
    AND (distance > r.min_distance_km OR r.min_distance_km = 0)
    AND (r.max_distance_km IS NULL OR distance <= r.max_distance_km)
  ORDER BY r.min_distance_km DESC LIMIT 1;

  RETURN jsonb_build_object('available', true, 'amount', round(amount * p_trips), 'rate', used_rate,
    'min_distance_km', null, 'max_distance_km', null, 'included_distance_km', included_distance);
END $$;
REVOKE ALL ON FUNCTION public.calculate_progressive_transport_distance_charge_after_base(uuid,text,numeric,numeric,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_progressive_transport_distance_charge_after_base(uuid,text,numeric,numeric,integer,integer) TO service_role;

-- Keep distance pricing and measurement validation in the existing authoritative
-- quote/order calculator so customer supplied prices remain untrusted.
DO $$
DECLARE definition text; updated text;
BEGIN
  SELECT pg_get_functiondef('public.calculate_transport_charge(uuid,text,numeric,integer,jsonb)'::regprocedure)
    INTO definition;
  updated := replace(definition,
    'public.calculate_progressive_transport_distance_charge(mode_row.id, p_market_id, p_distance_km, pricing.distance_fee_per_km, trips)',
    'public.calculate_progressive_transport_distance_charge_after_base(mode_row.id, p_market_id, p_distance_km, pricing.base_distance_km, pricing.distance_fee_per_km, trips)');
  updated := replace(updated,
    E'  IF (unknown_weight AND (pricing.max_weight_kg IS NOT NULL OR pricing.weight_fee_per_kg > 0))\n    OR (unknown_volume AND (pricing.max_volume_liters IS NOT NULL OR pricing.volume_fee_per_liter > 0)) THEN\n    RETURN jsonb_build_object(''available'', false, ''mode_id'', mode_row.id, ''mode_name'', mode_row.name, ''message'', ''Complete the shipping profile for this item to use this transport option'');\n  END IF;',
    E'  IF unknown_weight AND (pricing.max_weight_kg IS NOT NULL OR pricing.weight_fee_per_kg > 0) THEN\n    RETURN jsonb_build_object(''available'', false, ''mode_id'', mode_row.id, ''mode_name'', mode_row.name, ''message'', ''This transport option needs item weight, but the product unit does not provide a measurable weight. Use kg or g, or remove its weight charge and capacity limit.'');\n  END IF;\n  IF unknown_volume AND (pricing.max_volume_liters IS NOT NULL OR pricing.volume_fee_per_liter > 0) THEN\n    RETURN jsonb_build_object(''available'', false, ''mode_id'', mode_row.id, ''mode_name'', mode_row.name, ''message'', ''This transport option needs item volume, but the product unit does not provide a measurable volume. Use liters or ml, or remove its volume charge and capacity limit.'');\n  END IF;');

  IF updated = definition
    OR position('calculate_progressive_transport_distance_charge_after_base' IN updated) = 0
    OR position('This transport option needs item weight' IN updated) = 0
    OR position('This transport option needs item volume' IN updated) = 0
    OR position('Complete the shipping profile for this item' IN updated) > 0 THEN
    RAISE EXCEPTION 'Could not safely update the authoritative transport calculator';
  END IF;
  EXECUTE updated;
END $$;

NOTIFY pgrst, 'reload schema';
