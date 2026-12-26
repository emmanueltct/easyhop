-- Allow explicit admin-measured variation weight and volume to satisfy transport
-- fees and capacity limits. Legacy handling charges and additional fees remain off.
DO $$
DECLARE definition text; updated text;
BEGIN
  SELECT pg_get_functiondef('public.calculate_transport_charge(uuid,text,numeric,integer,jsonb)'::regprocedure)
    INTO definition;
  updated := replace(definition,
    'FROM public.product_shipping_profiles WHERE false;',
    'FROM public.product_shipping_profiles WHERE variation_id = variation.id;');
  updated := replace(updated,
    'handling_total := handling_total + profile.handling_fee * qty;',
    'handling_total := handling_total + 0;');
  updated := replace(updated,
    'This transport option needs item weight, but the product unit does not provide a measurable weight. Use kg or g, or remove its weight charge and capacity limit.',
    'This transport option needs a measured product weight. Add the per-unit weight in admin shipping measurements or remove its weight charge and capacity limit.');
  updated := replace(updated,
    'This transport option needs item volume, but the product unit does not provide a measurable volume. Use liters or ml, or remove its volume charge and capacity limit.',
    'This transport option needs a measured product volume. Add the per-unit volume in admin shipping measurements or remove its volume charge and capacity limit.');

  IF updated = definition
    OR position('FROM public.product_shipping_profiles WHERE variation_id = variation.id;' IN updated) = 0
    OR position('handling_total := handling_total + profile.handling_fee * qty;' IN updated) > 0
    OR position('Add the per-unit weight in admin shipping measurements' IN updated) = 0
    OR position('Add the per-unit volume in admin shipping measurements' IN updated) = 0 THEN
    RAISE EXCEPTION 'Could not safely enable measured product shipping dimensions';
  END IF;
  EXECUTE updated;
END $$;

NOTIFY pgrst, 'reload schema';
