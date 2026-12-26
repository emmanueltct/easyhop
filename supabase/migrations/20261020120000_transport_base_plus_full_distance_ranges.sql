-- Always add the configured progressive route charge to the transport base
-- fee. Distance bands apply to the full authoritative Google Routes distance.
DO $$
DECLARE
  definition text;
  updated text;
  old_call text := 'public.calculate_progressive_transport_distance_charge_after_base(mode_row.id, p_market_id, p_distance_km, pricing.base_distance_km, pricing.distance_fee_per_km, trips)';
  new_call text := 'public.calculate_progressive_transport_distance_charge(mode_row.id, p_market_id, p_distance_km, pricing.distance_fee_per_km, trips)';
BEGIN
  SELECT pg_get_functiondef(
    'public.calculate_transport_charge(uuid,text,numeric,integer,jsonb)'::regprocedure
  ) INTO definition;

  IF position(new_call IN definition) > 0 THEN
    RETURN;
  END IF;

  updated := replace(definition, old_call, new_call);
  IF updated = definition OR position(new_call IN updated) = 0 THEN
    RAISE EXCEPTION 'Could not update transport calculator to apply distance ranges to the full route';
  END IF;

  EXECUTE updated;
END $$;

NOTIFY pgrst, 'reload schema';
