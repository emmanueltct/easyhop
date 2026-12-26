-- Progressive distance bands are managed alongside mode and market pricing.
-- A market's active bands replace the global bands for the selected mode.
CREATE TABLE public.transport_distance_range_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id uuid REFERENCES public.markets(id) ON DELETE CASCADE,
  mode_id uuid NOT NULL REFERENCES public.transport_modes(id) ON DELETE CASCADE,
  min_distance_km numeric NOT NULL CHECK (min_distance_km >= 0 AND min_distance_km <= 1000000),
  max_distance_km numeric CHECK (max_distance_km IS NULL OR (max_distance_km > min_distance_km AND max_distance_km <= 1000000)),
  fee_per_km integer NOT NULL CHECK (fee_per_km BETWEEN 0 AND 100000000),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX transport_distance_range_scope_idx
  ON public.transport_distance_range_rules(market_id, mode_id, active, min_distance_km);
ALTER TABLE public.transport_distance_range_rules ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.transport_distance_range_rules TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.transport_distance_range_rules TO authenticated;
GRANT ALL ON public.transport_distance_range_rules TO service_role;
CREATE POLICY "Anyone can read transport distance ranges" ON public.transport_distance_range_rules FOR SELECT USING (true);
CREATE POLICY "Admins manage transport distance ranges" ON public.transport_distance_range_rules FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_transport_distance_ranges_updated BEFORE UPDATE ON public.transport_distance_range_rules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.validate_transport_distance_range_rule()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE scope_key text;
BEGIN
  IF NEW.active THEN
    scope_key := COALESCE(NEW.market_id::text, 'global') || ':' || NEW.mode_id::text;
    PERFORM pg_advisory_xact_lock(hashtext(scope_key));
    IF EXISTS (
      SELECT 1 FROM public.transport_distance_range_rules existing
      WHERE existing.active AND existing.id IS DISTINCT FROM NEW.id
        AND existing.mode_id = NEW.mode_id AND existing.market_id IS NOT DISTINCT FROM NEW.market_id
        AND (NEW.max_distance_km IS NULL OR existing.min_distance_km < NEW.max_distance_km)
        AND (existing.max_distance_km IS NULL OR NEW.min_distance_km < existing.max_distance_km)
    ) THEN RAISE EXCEPTION 'Active distance ranges cannot overlap for this market and mode'; END IF;
    IF EXISTS (
      SELECT 1 FROM public.transport_distance_range_rules existing
      WHERE existing.active AND existing.id IS DISTINCT FROM NEW.id
        AND existing.mode_id = NEW.mode_id AND existing.market_id IS NOT DISTINCT FROM NEW.market_id
        AND ((existing.max_distance_km IS NOT NULL AND existing.max_distance_km <= NEW.min_distance_km AND existing.fee_per_km < NEW.fee_per_km)
          OR (NEW.max_distance_km IS NOT NULL AND existing.min_distance_km >= NEW.max_distance_km AND existing.fee_per_km > NEW.fee_per_km))
    ) THEN RAISE EXCEPTION 'Distance rates must decrease as distance ranges increase'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_validate_transport_distance_range_rule
  BEFORE INSERT OR UPDATE ON public.transport_distance_range_rules
  FOR EACH ROW EXECUTE FUNCTION public.validate_transport_distance_range_rule();

-- This helper returns the entire-distance charge using the selected range's rate.
-- The previous band's boundary charge is a floor so a lower rate cannot make a
-- longer trip cheaper at a range boundary.
CREATE OR REPLACE FUNCTION public.calculate_progressive_transport_distance_charge(
  p_mode_id uuid, p_market_id text, p_distance_km numeric, p_fallback_rate integer, p_trips integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  scoped_market uuid;
  matched public.transport_distance_range_rules%ROWTYPE;
  previous public.transport_distance_range_rules%ROWTYPE;
  amount numeric;
BEGIN
  IF EXISTS (SELECT 1 FROM public.transport_distance_range_rules r WHERE r.active AND r.mode_id = p_mode_id AND r.market_id = p_market_id::uuid) THEN
    scoped_market := p_market_id::uuid;
  ELSE
    scoped_market := NULL;
  END IF;
  SELECT * INTO matched FROM public.transport_distance_range_rules r
    WHERE r.active AND r.mode_id = p_mode_id AND r.market_id IS NOT DISTINCT FROM scoped_market
      AND GREATEST(COALESCE(p_distance_km, 0), 0) >= r.min_distance_km
      AND (r.max_distance_km IS NULL OR GREATEST(COALESCE(p_distance_km, 0), 0) < r.max_distance_km)
    ORDER BY r.min_distance_km DESC LIMIT 1;
  IF NOT FOUND THEN
    IF EXISTS (SELECT 1 FROM public.transport_distance_range_rules r WHERE r.active AND r.mode_id = p_mode_id AND r.market_id IS NOT DISTINCT FROM scoped_market) THEN
      RETURN jsonb_build_object('available', false, 'message', 'No distance price is configured for this delivery distance');
    END IF;
    amount := round(GREATEST(COALESCE(p_distance_km, 0), 0) * p_fallback_rate * p_trips);
    RETURN jsonb_build_object('available', true, 'amount', amount, 'rate', p_fallback_rate, 'min_distance_km', null, 'max_distance_km', null);
  END IF;
  SELECT * INTO previous FROM public.transport_distance_range_rules r
    WHERE r.active AND r.mode_id = p_mode_id AND r.market_id IS NOT DISTINCT FROM scoped_market
      AND r.max_distance_km <= matched.min_distance_km
    ORDER BY r.max_distance_km DESC LIMIT 1;
  amount := GREATEST(
    GREATEST(COALESCE(p_distance_km, 0), 0) * matched.fee_per_km,
    COALESCE(previous.max_distance_km * previous.fee_per_km, 0)
  ) * p_trips;
  RETURN jsonb_build_object('available', true, 'amount', round(amount), 'rate', matched.fee_per_km,
    'min_distance_km', matched.min_distance_km, 'max_distance_km', matched.max_distance_km);
END $$;
REVOKE ALL ON FUNCTION public.calculate_progressive_transport_distance_charge(uuid,text,numeric,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_progressive_transport_distance_charge(uuid,text,numeric,integer,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.normalize_transport_unit(raw_unit text)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT CASE lower(trim(raw_unit))
    WHEN 'kg' THEN 'kg' WHEN 'kilogram' THEN 'kg' WHEN 'kilograms' THEN 'kg'
    WHEN 'g' THEN 'kg' WHEN 'gram' THEN 'kg' WHEN 'grams' THEN 'kg'
    WHEN 'l' THEN 'liter' WHEN 'liter' THEN 'liter' WHEN 'liters' THEN 'liter'
    WHEN 'litre' THEN 'liter' WHEN 'litres' THEN 'liter'
    WHEN 'ml' THEN 'liter' WHEN 'milliliter' THEN 'liter' WHEN 'milliliters' THEN 'liter'
    WHEN 'millilitre' THEN 'liter' WHEN 'millilitres' THEN 'liter'
    WHEN 'piece' THEN 'piece' WHEN 'pieces' THEN 'piece' WHEN 'pc' THEN 'piece'
    WHEN 'pcs' THEN 'piece' WHEN 'each' THEN 'piece' WHEN 'items' THEN 'piece'
    WHEN 'bunch' THEN 'bunch' WHEN 'bunches' THEN 'bunch'
    WHEN 'pack' THEN 'pack' WHEN 'packs' THEN 'pack'
    WHEN 'bag' THEN 'bag' WHEN 'bags' THEN 'bag'
    WHEN 'tray' THEN 'tray' WHEN 'trays' THEN 'tray'
    ELSE lower(trim(raw_unit)) END
$$;

-- Patch the established authoritative calculator, preserving its quote-backed
-- order validation and all existing non-distance pricing components.
DO $$
DECLARE definition text; updated text;
BEGIN
  SELECT pg_get_functiondef('public.calculate_transport_charge(uuid,text,numeric,integer,jsonb)'::regprocedure) INTO definition;
  updated := replace(definition, '  distance_charge numeric := 0;', E'  distance_charge numeric := 0;\n  distance_calculation jsonb;');
  updated := replace(updated,
    '    distance_charge := round(GREATEST(COALESCE(p_distance_km, 0), 0) * pricing.distance_fee_per_km * trips);',
    E'    distance_calculation := public.calculate_progressive_transport_distance_charge(mode_row.id, p_market_id, p_distance_km, pricing.distance_fee_per_km, trips);\n    IF COALESCE((distance_calculation->>''available'')::boolean, false) = false THEN RETURN jsonb_build_object(''available'', false, ''mode_id'', mode_row.id, ''mode_name'', mode_row.name, ''message'', COALESCE(distance_calculation->>''message'', ''No distance price is configured'')); END IF;\n    distance_charge := COALESCE((distance_calculation->>''amount'')::numeric, 0);');
  updated := replace(updated, '''distance_cost'', distance_charge,',
    '''distance_cost'', distance_charge, ''distance_rate_per_km'', distance_calculation->''rate'', ''distance_range_min_km'', distance_calculation->''min_distance_km'', ''distance_range_max_km'', distance_calculation->''max_distance_km'',');
  IF updated = definition OR position('calculate_progressive_transport_distance_charge' IN updated) = 0 THEN
    RAISE EXCEPTION 'Could not patch calculate_transport_charge; expected calculator signature has changed';
  END IF;
  EXECUTE updated;
END $$;

-- The older quantity editor allowed a zero lower bound; carry that valid data
-- into the unit-aware table and retain the legacy table unchanged for rollback.
ALTER TABLE public.transport_quantity_range_rules
  DROP CONSTRAINT transport_quantity_range_rules_min_quantity_check,
  ADD CONSTRAINT transport_quantity_range_rules_min_quantity_check
    CHECK (min_quantity >= 0 AND min_quantity <= 1000000000);

-- Migrate legacy global tiers to each existing mode, grouped by their selling
-- unit. When old tiers overlap, preserve the same lowest-minimum rule that the
-- old calculator selected first; keep every original row in the legacy table.
WITH legacy AS (
  SELECT mode.id AS mode_id,
    CASE WHEN lower(trim(old.unit_type)) = 'items' THEN 'piece' ELSE public.normalize_transport_unit(old.unit_type) END AS unit,
    GREATEST(old.min_qty, 0) AS min_quantity,
    old.max_qty AS max_quantity,
    old.extra_cost AS fixed_fee,
    old.id AS old_id
  FROM public.transport_quantity_rules old
  CROSS JOIN public.transport_modes mode
  WHERE old.max_qty >= GREATEST(old.min_qty, 0)
), prioritized AS (
  SELECT legacy.*,
    NOT EXISTS (
      SELECT 1 FROM legacy prior
      WHERE prior.mode_id = legacy.mode_id AND prior.unit = legacy.unit
        AND (prior.min_quantity, prior.old_id) < (legacy.min_quantity, legacy.old_id)
        AND prior.min_quantity <= legacy.max_quantity AND legacy.min_quantity <= prior.max_quantity
    ) AS non_overlapping
  FROM legacy
)
INSERT INTO public.transport_quantity_range_rules(mode_id, market_id, unit, min_quantity, max_quantity, fixed_fee, active)
SELECT mode_id, NULL, unit, min_quantity, max_quantity, fixed_fee, true
FROM prioritized p
WHERE p.non_overlapping
  AND NOT EXISTS (
    SELECT 1 FROM public.transport_quantity_range_rules existing
    WHERE existing.mode_id = p.mode_id AND existing.market_id IS NULL AND existing.unit = p.unit
      AND existing.min_quantity <= COALESCE(p.max_quantity, 1000000001)
      AND COALESCE(existing.max_quantity, 1000000001) >= p.min_quantity
  );

-- Range matches remain inclusive, and gaps or quantities above the final
-- configured band are unavailable instead of silently receiving a zero fee.
DO $$
DECLARE definition text; updated text;
BEGIN
  SELECT pg_get_functiondef('public.calculate_transport_charge(uuid,text,numeric,integer,jsonb)'::regprocedure) INTO definition;
  updated := replace(definition,
    '      IF matched_fee IS NOT NULL THEN',
    E'      IF matched_fee IS NULL THEN\n        IF market_rules_exist OR EXISTS (SELECT 1 FROM public.transport_quantity_range_rules r WHERE r.active AND r.mode_id = mode_row.id AND r.market_id IS NULL AND r.unit = unit_entry.unit) THEN\n          RETURN jsonb_build_object(''available'', false, ''mode_id'', mode_row.id, ''mode_name'', mode_row.name, ''message'', ''No quantity price is configured for '' || unit_entry.unit || '' at this cart quantity'');\n        END IF;\n      ELSE');
  IF updated = definition OR position('No quantity price is configured for' IN updated) = 0 THEN
    RAISE EXCEPTION 'Could not patch quantity range handling; expected calculator signature has changed';
  END IF;
  EXECUTE updated;
END $$;

-- Existing per-mode preferences are superseded by the single additive rule.
UPDATE public.transport_mode_pricing SET quantity_pricing_strategy = 'sum_unit_ranges'
WHERE quantity_pricing_strategy <> 'sum_unit_ranges';

NOTIFY pgrst, 'reload schema';
