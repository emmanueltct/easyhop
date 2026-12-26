-- Keep legacy configuration rows for compatibility, but stop using them in
-- new transport quotes and order validation. Measured kg/liter selling units
-- continue to be derived directly from product_variations.
DO $$
DECLARE definition text; updated text;
BEGIN
  SELECT pg_get_functiondef('public.calculate_transport_charge(uuid,text,numeric,integer,jsonb)'::regprocedure)
    INTO definition;
  updated := replace(definition,
    'FROM public.product_shipping_profiles WHERE variation_id = variation.id;',
    'FROM public.product_shipping_profiles WHERE false;');
  updated := replace(updated,
    'WHERE fee.active AND (fee.mode_id IS NULL OR fee.mode_id = mode_row.id)',
    'WHERE false AND fee.active AND (fee.mode_id IS NULL OR fee.mode_id = mode_row.id)');
  IF updated = definition
    OR position('FROM public.product_shipping_profiles WHERE false;' IN updated) = 0
    OR position('WHERE false AND fee.active' IN updated) = 0 THEN
    RAISE EXCEPTION 'Could not disable legacy shipping profile or additional fee inputs';
  END IF;
  EXECUTE updated;
END $$;

NOTIFY pgrst, 'reload schema';
