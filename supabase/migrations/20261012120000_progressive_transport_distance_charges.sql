-- Calculate distance fees progressively across configured bands. A configured
-- scope must cover the entire distance from zero through the final band.
CREATE OR REPLACE FUNCTION public.calculate_progressive_transport_distance_charge(
  p_mode_id uuid, p_market_id text, p_distance_km numeric, p_fallback_rate integer, p_trips integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  scoped_market uuid;
  band record;
  distance numeric := GREATEST(COALESCE(p_distance_km, 0), 0);
  cursor_km numeric := 0;
  covered_to numeric := 0;
  segment_km numeric;
  amount numeric := 0;
  used_rate integer;
BEGIN
  IF p_trips IS NULL OR p_trips < 1 THEN
    RETURN jsonb_build_object('available', false, 'message', 'The required trip count is invalid');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.transport_distance_range_rules r
    WHERE r.active AND r.mode_id = p_mode_id AND r.market_id = p_market_id::uuid
  ) THEN
    scoped_market := p_market_id::uuid;
  ELSE
    scoped_market := NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.transport_distance_range_rules r
    WHERE r.active AND r.mode_id = p_mode_id AND r.market_id IS NOT DISTINCT FROM scoped_market
  ) THEN
    amount := round(distance * p_fallback_rate * p_trips);
    RETURN jsonb_build_object('available', true, 'amount', amount, 'rate', p_fallback_rate,
      'min_distance_km', null, 'max_distance_km', null);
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
    IF band.max_distance_km IS NOT NULL AND band.max_distance_km <= cursor_km THEN
      CONTINUE;
    END IF;

    used_rate := band.fee_per_km;
    IF cursor_km < distance THEN
      segment_km := LEAST(distance, COALESCE(band.max_distance_km, distance)) - cursor_km;
      IF segment_km > 0 THEN amount := amount + segment_km * band.fee_per_km; END IF;
    END IF;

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
    'min_distance_km', null, 'max_distance_km', null);
END $$;

REVOKE ALL ON FUNCTION public.calculate_progressive_transport_distance_charge(uuid,text,numeric,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_progressive_transport_distance_charge(uuid,text,numeric,integer,integer) TO service_role;

-- Keep the legacy order quantity_fee column aligned with the complete
-- configured quantity surcharge as well as the immutable JSON breakdown.
DO $$
DECLARE definition text; updated text; fee_assignment text;
BEGIN
  SELECT pg_get_functiondef('public.validate_order_pricing()'::regprocedure) INTO definition;
  fee_assignment := substring(definition from position('NEW.quantity_fee :=' IN definition));
  fee_assignment := substring(fee_assignment from 1 for position(';' IN fee_assignment));

  -- Earlier versions of validate_order_pricing already include this component.
  -- Treat that as success so this migration can run against either definition.
  IF position('quantity_range_fee' IN fee_assignment) = 0 THEN
    updated := regexp_replace(definition,
      '(\+ COALESCE\(\(charge->>''legacy_quantity_cost''\)::integer, 0\))([[:space:]]*;)',
      '\1 + COALESCE((charge->>''quantity_range_fee'')::integer, 0)\2');
    IF updated = definition OR position('quantity_range_fee' IN substring(updated from position('NEW.quantity_fee :=' IN updated) for 1000)) = 0 THEN
      RAISE EXCEPTION 'Could not safely update the order quantity fee expression';
    END IF;
    EXECUTE updated;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
