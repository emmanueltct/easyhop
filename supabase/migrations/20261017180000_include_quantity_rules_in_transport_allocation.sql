-- Dedicated quantity rules must create a separate allocation on their own;
-- they do not require a legacy product_transport_rules row for the variation.
DO $$
DECLARE
  definition text;
  updated text;
  occurrence_count integer;
BEGIN
  SELECT pg_get_functiondef(
    'public.calculate_transport_allocation(uuid,text,numeric,integer,jsonb)'::regprocedure
  ) INTO definition;

  occurrence_count := (
    length(definition) - length(replace(definition, 'IF rule.variation_id IS NOT NULL THEN', ''))
  ) / length('IF rule.variation_id IS NOT NULL THEN');
  IF occurrence_count <> 1 THEN
    RAISE EXCEPTION 'Expected one product-rule gate in calculate_transport_allocation; found %', occurrence_count;
  END IF;

  updated := replace(
    definition,
    'IF rule.variation_id IS NOT NULL THEN',
    'IF rule.variation_id IS NOT NULL OR range_rule.id IS NOT NULL THEN'
  );

  IF updated = definition
    OR position('IF rule.variation_id IS NOT NULL OR range_rule.id IS NOT NULL THEN' IN updated) = 0 THEN
    RAISE EXCEPTION 'Could not enable dedicated quantity rules in the transport allocator';
  END IF;

  EXECUTE updated;
END $$;

NOTIFY pgrst, 'reload schema';
