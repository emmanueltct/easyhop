-- Make capacity saves tolerant of aliases that normalize to the same unit.
CREATE OR REPLACE FUNCTION public.save_transport_mode_unit_capacities(
  p_mode_id uuid, p_market_id uuid, p_capacities jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE entry jsonb; normalized text; amount numeric;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Administrator access is required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.transport_modes WHERE id = p_mode_id) THEN
    RAISE EXCEPTION 'Transport mode does not exist';
  END IF;
  DELETE FROM public.transport_mode_unit_capacities
  WHERE mode_id = p_mode_id AND market_id IS NOT DISTINCT FROM p_market_id;
  FOR entry IN SELECT value FROM jsonb_array_elements(COALESCE(p_capacities, '[]'::jsonb)) LOOP
    normalized := public.normalize_transport_unit(entry->>'unit');
    amount := (entry->>'max_quantity')::numeric;
    IF normalized IS NULL OR length(trim(normalized)) = 0 OR amount IS NULL OR amount <= 0 OR amount > 1000000 THEN
      RAISE EXCEPTION 'Capacity limits must have a unit and a value greater than zero and at most 1,000,000';
    END IF;
    UPDATE public.transport_mode_unit_capacities
    SET max_quantity = amount
    WHERE mode_id = p_mode_id AND market_id IS NOT DISTINCT FROM p_market_id AND unit = normalized;
    IF NOT FOUND THEN
      INSERT INTO public.transport_mode_unit_capacities(mode_id, market_id, unit, max_quantity)
      VALUES (p_mode_id, p_market_id, normalized, amount);
    END IF;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.save_transport_mode_unit_capacities(uuid,uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_transport_mode_unit_capacities(uuid,uuid,jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';
