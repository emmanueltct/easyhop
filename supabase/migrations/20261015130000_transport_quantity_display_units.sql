-- Preserve an admin-selected display unit while keeping all mass and volume
-- quantity ranges in the calculator's canonical kg/liter units.
ALTER TABLE public.transport_quantity_range_rules
  ADD COLUMN display_unit text;

UPDATE public.transport_quantity_range_rules
SET display_unit = unit
WHERE display_unit IS NULL;

ALTER TABLE public.transport_quantity_range_rules
  ALTER COLUMN display_unit SET NOT NULL;

CREATE OR REPLACE FUNCTION public.validate_transport_quantity_range_rule()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  scope_key text;
  entered_unit text;
  canonical_display_unit text;
BEGIN
  entered_unit := COALESCE(NULLIF(lower(trim(NEW.display_unit)), ''), NEW.unit);
  canonical_display_unit := public.normalize_transport_unit(entered_unit);
  NEW.unit := public.normalize_transport_unit(NEW.unit);
  IF canonical_display_unit IS NULL OR length(canonical_display_unit) = 0
    OR canonical_display_unit IS DISTINCT FROM NEW.unit THEN
    RAISE EXCEPTION 'The selected display unit must match the range measurement unit';
  END IF;

  NEW.display_unit := entered_unit;
  IF NEW.unit = 'kg' AND entered_unit IN ('g', 'gram', 'grams') THEN
    IF TG_OP = 'INSERT' OR NEW.display_unit IS DISTINCT FROM OLD.display_unit OR NEW.min_quantity IS DISTINCT FROM OLD.min_quantity THEN
      NEW.min_quantity := NEW.min_quantity / 1000;
    END IF;
    IF NEW.max_quantity IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.display_unit IS DISTINCT FROM OLD.display_unit OR NEW.max_quantity IS DISTINCT FROM OLD.max_quantity) THEN
      NEW.max_quantity := NEW.max_quantity / 1000;
    END IF;
  ELSIF NEW.unit = 'liter' AND entered_unit IN ('ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres') THEN
    IF TG_OP = 'INSERT' OR NEW.display_unit IS DISTINCT FROM OLD.display_unit OR NEW.min_quantity IS DISTINCT FROM OLD.min_quantity THEN
      NEW.min_quantity := NEW.min_quantity / 1000;
    END IF;
    IF NEW.max_quantity IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.display_unit IS DISTINCT FROM OLD.display_unit OR NEW.max_quantity IS DISTINCT FROM OLD.max_quantity) THEN
      NEW.max_quantity := NEW.max_quantity / 1000;
    END IF;
  END IF;

  IF NEW.unit IS NULL OR length(NEW.unit) = 0 THEN RAISE EXCEPTION 'A measurement unit is required'; END IF;
  IF NEW.active THEN
    scope_key := COALESCE(NEW.market_id::text, 'global') || ':' || NEW.mode_id::text || ':' || NEW.unit;
    PERFORM pg_advisory_xact_lock(hashtext(scope_key));
    IF EXISTS (
      SELECT 1 FROM public.transport_quantity_range_rules existing
      WHERE existing.active AND existing.id IS DISTINCT FROM NEW.id
        AND existing.mode_id = NEW.mode_id AND existing.market_id IS NOT DISTINCT FROM NEW.market_id
        AND existing.unit = NEW.unit
        AND (NEW.max_quantity IS NULL OR existing.min_quantity <= NEW.max_quantity)
        AND (existing.max_quantity IS NULL OR existing.max_quantity >= NEW.min_quantity)
    ) THEN RAISE EXCEPTION 'Active quantity ranges cannot overlap for this market, mode, and unit'; END IF;
  END IF;
  RETURN NEW;
END $$;

NOTIFY pgrst, 'reload schema';
