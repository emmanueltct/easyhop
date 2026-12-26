-- Allow each transport mode and market to limit cart quantity by normalized
-- product unit (kg, liter, piece, bag, and any other configured selling unit).
CREATE TABLE public.transport_mode_unit_capacities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mode_id uuid NOT NULL REFERENCES public.transport_modes(id) ON DELETE CASCADE,
  market_id uuid REFERENCES public.markets(id) ON DELETE CASCADE,
  unit text NOT NULL CHECK (length(trim(unit)) BETWEEN 1 AND 40),
  max_quantity numeric NOT NULL CHECK (max_quantity > 0 AND max_quantity <= 1000000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX transport_mode_unit_capacities_global_unique
  ON public.transport_mode_unit_capacities(mode_id, unit) WHERE market_id IS NULL;
CREATE UNIQUE INDEX transport_mode_unit_capacities_market_unique
  ON public.transport_mode_unit_capacities(mode_id, market_id, unit) WHERE market_id IS NOT NULL;
CREATE INDEX transport_mode_unit_capacities_scope_idx
  ON public.transport_mode_unit_capacities(mode_id, market_id);
ALTER TABLE public.transport_mode_unit_capacities ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.transport_mode_unit_capacities TO anon, authenticated;
GRANT ALL ON public.transport_mode_unit_capacities TO service_role;
CREATE POLICY "Anyone can read transport unit capacities"
  ON public.transport_mode_unit_capacities FOR SELECT USING (true);
CREATE POLICY "Admins manage transport unit capacities"
  ON public.transport_mode_unit_capacities FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_transport_mode_unit_capacities_updated
  BEFORE UPDATE ON public.transport_mode_unit_capacities
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Preserve the two legacy capacity settings as kg/liter unit limits.
INSERT INTO public.transport_mode_unit_capacities(mode_id, market_id, unit, max_quantity)
SELECT mode_id, market_id, 'kg', max_weight_kg
FROM public.transport_mode_pricing WHERE max_weight_kg IS NOT NULL
ON CONFLICT DO NOTHING;
INSERT INTO public.transport_mode_unit_capacities(mode_id, market_id, unit, max_quantity)
SELECT mode_id, market_id, 'liter', max_volume_liters
FROM public.transport_mode_pricing WHERE max_volume_liters IS NOT NULL
ON CONFLICT DO NOTHING;
UPDATE public.transport_mode_pricing
SET max_weight_kg = NULL, max_volume_liters = NULL
WHERE max_weight_kg IS NOT NULL OR max_volume_liters IS NOT NULL;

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

-- Enforce configured unit limits in the authoritative server-side calculator.
DO $$
DECLARE definition text; updated text;
BEGIN
  SELECT pg_get_functiondef('public.calculate_transport_charge(uuid,text,numeric,integer,jsonb)'::regprocedure)
    INTO definition;
  updated := replace(definition,
    '  trips_by_volume integer := 1;',
    E'  trips_by_volume integer := 1;\n  trips_by_unit integer := 1;\n  capacity record;');
  updated := replace(updated,
    '  trips := GREATEST(trips_by_weight, trips_by_volume, 1);',
    E'  FOR capacity IN\n    SELECT c.unit, c.max_quantity\n    FROM public.transport_mode_unit_capacities c\n    WHERE c.mode_id = p_mode_id\n      AND (c.market_id IS NOT DISTINCT FROM p_market_id::uuid OR (c.market_id IS NULL AND p_market_id IS NOT NULL AND NOT EXISTS (\n        SELECT 1 FROM public.transport_mode_unit_capacities scoped\n        WHERE scoped.mode_id = p_mode_id AND scoped.market_id = p_market_id::uuid AND scoped.unit = c.unit\n      )))\n  LOOP\n    trips_by_unit := GREATEST(trips_by_unit, LEAST(ceil(COALESCE((unit_totals->>capacity.unit)::numeric, 0) / capacity.max_quantity), 1001)::integer);\n  END LOOP;\n  trips := GREATEST(trips_by_weight, trips_by_volume, trips_by_unit, 1);');
  IF updated = definition OR position('trips_by_unit integer := 1' IN updated) = 0
    OR position('transport_mode_unit_capacities c' IN updated) = 0 THEN
    RAISE EXCEPTION 'Could not safely add unit capacity checks to the transport calculator';
  END IF;
  EXECUTE updated;
END $$;

NOTIFY pgrst, 'reload schema';
