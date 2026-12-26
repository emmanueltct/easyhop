-- Let administrators configure eligible secondary vehicles for each product
-- transport rule. Existing configured modes are retained as eligible defaults.
CREATE TABLE public.product_transport_rule_eligible_modes (
  variation_id uuid NOT NULL REFERENCES public.product_transport_rules(variation_id) ON DELETE CASCADE,
  mode_id uuid NOT NULL REFERENCES public.transport_modes(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (variation_id, mode_id)
);

ALTER TABLE public.product_transport_rule_eligible_modes ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.product_transport_rule_eligible_modes TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.product_transport_rule_eligible_modes TO authenticated;
GRANT ALL ON public.product_transport_rule_eligible_modes TO service_role;
CREATE POLICY "Anyone can read eligible product transport modes"
  ON public.product_transport_rule_eligible_modes FOR SELECT USING (true);
CREATE POLICY "Admins manage eligible product transport modes"
  ON public.product_transport_rule_eligible_modes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.product_transport_rule_eligible_modes (variation_id, mode_id)
SELECT variation_id, secondary_mode_id
FROM public.product_transport_rules
WHERE secondary_mode_id IS NOT NULL
ON CONFLICT DO NOTHING;

ALTER TABLE public.orders
  ADD COLUMN additional_delivery_instructions text NOT NULL DEFAULT '',
  ADD CONSTRAINT orders_additional_delivery_instructions_length
    CHECK (char_length(additional_delivery_instructions) <= 1000);

CREATE OR REPLACE FUNCTION public.save_product_transport_rule(
  p_variation_id uuid,
  p_can_share_main boolean,
  p_quantity_threshold numeric,
  p_weight_threshold_kg numeric,
  p_secondary_mode_id uuid,
  p_requires_own_vehicle boolean,
  p_can_share_secondary boolean,
  p_compatibility_group text,
  p_eligible_mode_ids uuid[]
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;
  IF p_quantity_threshold IS NOT NULL AND (p_quantity_threshold < 0 OR p_quantity_threshold > 1000000000)
    OR p_weight_threshold_kg IS NOT NULL AND (p_weight_threshold_kg < 0 OR p_weight_threshold_kg > 1000000)
    OR p_compatibility_group IS NOT NULL AND char_length(trim(p_compatibility_group)) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Transport thresholds or compatibility group are invalid';
  END IF;
  IF (p_requires_own_vehicle OR NOT p_can_share_main) AND p_secondary_mode_id IS NULL THEN
    RAISE EXCEPTION 'Choose a default secondary transport model';
  END IF;
  IF p_secondary_mode_id IS NOT NULL AND NOT (p_secondary_mode_id = ANY(COALESCE(p_eligible_mode_ids, ARRAY[]::uuid[]))) THEN
    RAISE EXCEPTION 'The default model must remain buyer eligible';
  END IF;

  INSERT INTO public.product_transport_rules (
    variation_id, can_share_main, separate_quantity_threshold, separate_weight_threshold_kg,
    secondary_mode_id, requires_own_vehicle, can_share_secondary, compatibility_group
  ) VALUES (
    p_variation_id, p_can_share_main, p_quantity_threshold, p_weight_threshold_kg,
    p_secondary_mode_id, p_requires_own_vehicle, p_can_share_secondary, NULLIF(trim(p_compatibility_group), '')
  ) ON CONFLICT (variation_id) DO UPDATE SET
    can_share_main = EXCLUDED.can_share_main,
    separate_quantity_threshold = EXCLUDED.separate_quantity_threshold,
    separate_weight_threshold_kg = EXCLUDED.separate_weight_threshold_kg,
    secondary_mode_id = EXCLUDED.secondary_mode_id,
    requires_own_vehicle = EXCLUDED.requires_own_vehicle,
    can_share_secondary = EXCLUDED.can_share_secondary,
    compatibility_group = EXCLUDED.compatibility_group;

  DELETE FROM public.product_transport_rule_eligible_modes WHERE variation_id = p_variation_id;
  INSERT INTO public.product_transport_rule_eligible_modes (variation_id, mode_id)
  SELECT p_variation_id, selected.mode_id
  FROM unnest(COALESCE(p_eligible_mode_ids, ARRAY[]::uuid[])) AS selected(mode_id)
  ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.save_product_transport_rule(uuid,boolean,numeric,numeric,uuid,boolean,boolean,text,uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_product_transport_rule(uuid,boolean,numeric,numeric,uuid,boolean,boolean,text,uuid[]) TO authenticated;

-- This wrapper reuses the established allocation and price calculator. It only
-- allows a selected secondary mode when every item in that compatibility group
-- lists the mode as eligible, and recalculates the selected mode from the same
-- server-owned delivery quote distance.
CREATE OR REPLACE FUNCTION public.calculate_transport_allocation_for_choices(
  p_mode_id uuid,
  p_market_id text,
  p_distance_km numeric,
  p_subtotal integer,
  p_cart_snapshot jsonb,
  p_selected_modes jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  result jsonb;
  allocations jsonb;
  revised_allocations jsonb := '[]'::jsonb;
  allocation jsonb;
  group_items jsonb;
  group_key text;
  default_mode_id uuid;
  selected_mode_id uuid;
  candidate_mode_id uuid;
  variation_ids uuid[];
  eligible_mode_ids uuid[];
  requested_value text;
  selected_charge jsonb;
  candidate_charge jsonb;
  model_row record;
  model_options jsonb;
  revised_fee integer := 0;
  main_fee integer := 0;
  has_selection boolean;
BEGIN
  IF jsonb_typeof(COALESCE(p_selected_modes, '{}'::jsonb)) <> 'object' THEN
    RETURN jsonb_build_object('available', false, 'mode_id', p_mode_id, 'message', 'Transport selections must be refreshed');
  END IF;

  result := public.calculate_transport_allocation(p_mode_id, p_market_id, p_distance_km, p_subtotal, p_cart_snapshot);
  IF NOT COALESCE((result->>'available')::boolean, false) THEN RETURN result; END IF;
  allocations := COALESCE(result->'additional_transports', '[]'::jsonb);

  FOR allocation IN SELECT value FROM jsonb_array_elements(allocations) LOOP
    IF allocation->>'group_key' = 'main' THEN
      main_fee := COALESCE((allocation->>'transport_fee')::integer, 0);
      revised_allocations := revised_allocations || jsonb_build_array(allocation);
      CONTINUE;
    END IF;

    group_key := allocation->>'group_key';
    group_items := COALESCE(allocation->'items', '[]'::jsonb);
    default_mode_id := (allocation->>'mode_id')::uuid;
    SELECT array_agg(DISTINCT (item->>'variation_id')::uuid)
      INTO variation_ids
      FROM jsonb_array_elements(group_items) item;

    SELECT array_agg(eligible.mode_id ORDER BY eligible.mode_id)
      INTO eligible_mode_ids
    FROM (
      SELECT em.mode_id
      FROM public.product_transport_rule_eligible_modes em
      WHERE em.variation_id = ANY(COALESCE(variation_ids, ARRAY[]::uuid[]))
      GROUP BY em.mode_id
      HAVING count(DISTINCT em.variation_id) = cardinality(COALESCE(variation_ids, ARRAY[]::uuid[]))
    ) eligible;
    eligible_mode_ids := COALESCE(eligible_mode_ids, ARRAY[]::uuid[]);
    IF NOT default_mode_id = ANY(eligible_mode_ids) THEN
      eligible_mode_ids := array_append(eligible_mode_ids, default_mode_id);
    END IF;
    IF cardinality(eligible_mode_ids) = 0 THEN
      RETURN jsonb_build_object('available', false, 'mode_id', p_mode_id, 'message', 'No compatible product-specific transport is configured');
    END IF;

    requested_value := p_selected_modes->>group_key;
    has_selection := requested_value IS NOT NULL;
    IF has_selection AND requested_value !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RETURN jsonb_build_object('available', false, 'mode_id', p_mode_id, 'message', 'The selected product-specific transport is invalid');
    END IF;
    IF has_selection THEN
      selected_mode_id := requested_value::uuid;
      IF NOT (selected_mode_id = ANY(eligible_mode_ids)) THEN
        RETURN jsonb_build_object('available', false, 'mode_id', p_mode_id, 'message', 'That model is not eligible for the assigned products');
      END IF;
    ELSE
      selected_mode_id := default_mode_id;
    END IF;

    model_options := '[]'::jsonb;
    selected_charge := NULL;
    FOR candidate_mode_id IN SELECT unnest(eligible_mode_ids) LOOP
      candidate_charge := public.calculate_transport_charge(candidate_mode_id, p_market_id, p_distance_km, p_subtotal, group_items);
      SELECT m.name, m.image_url, m.description,
        scoped.max_weight_kg, scoped.max_volume_liters
      INTO model_row
      FROM public.transport_modes m
      LEFT JOIN LATERAL (
        SELECT pricing.max_weight_kg, pricing.max_volume_liters
        FROM public.transport_mode_pricing pricing
        WHERE pricing.mode_id = m.id AND pricing.active
          AND (pricing.market_id = p_market_id::uuid OR pricing.market_id IS NULL)
        ORDER BY (pricing.market_id IS NOT NULL) DESC
        LIMIT 1
      ) scoped ON true
      WHERE m.id = candidate_mode_id;
      model_options := model_options || jsonb_build_array(jsonb_build_object(
        'mode_id', candidate_mode_id,
        'mode_name', model_row.name,
        'image_url', model_row.image_url,
        'description', model_row.description,
        'max_weight_kg', model_row.max_weight_kg,
        'max_volume_liters', model_row.max_volume_liters,
        'available', COALESCE((candidate_charge->>'available')::boolean, false),
        'message', candidate_charge->>'message',
        'delivery_mode', candidate_charge->>'delivery_mode',
        'transport_fee', candidate_charge->>'transport_fee',
        'trip_count', candidate_charge->>'trip_count',
        'weight_kg', candidate_charge->>'weight_kg',
        'volume_liters', candidate_charge->>'volume_liters'
      ));
      IF candidate_mode_id = selected_mode_id THEN selected_charge := candidate_charge; END IF;
    END LOOP;

    IF NOT has_selection AND NOT COALESCE((selected_charge->>'available')::boolean, false) THEN
      SELECT (choice->>'mode_id')::uuid INTO selected_mode_id
      FROM jsonb_array_elements(model_options) choice
      WHERE COALESCE((choice->>'available')::boolean, false)
      ORDER BY (choice->>'mode_id')::uuid
      LIMIT 1;
      IF selected_mode_id IS NOT NULL THEN
        selected_charge := public.calculate_transport_charge(selected_mode_id, p_market_id, p_distance_km, p_subtotal, group_items);
      END IF;
    END IF;
    IF NOT COALESCE((selected_charge->>'available')::boolean, false) THEN
      RETURN jsonb_build_object('available', false, 'mode_id', p_mode_id,
        'message', COALESCE(selected_charge->>'message', 'No eligible model can carry these products'),
        'additional_transports', allocations);
    END IF;
    revised_fee := revised_fee + COALESCE((selected_charge->>'transport_fee')::integer, 0);
    SELECT choice->>'mode_name' INTO requested_value
      FROM jsonb_array_elements(model_options) choice
      WHERE (choice->>'mode_id')::uuid = selected_mode_id;
    revised_allocations := revised_allocations || jsonb_build_array(
      allocation || jsonb_build_object(
        'mode_id', selected_mode_id,
        'mode_name', requested_value,
        'image_url', selected_charge->>'image_url',
        'transport_fee', (selected_charge->>'transport_fee')::integer,
        'trip_count', (selected_charge->>'trip_count')::integer,
        'delivery_mode', selected_charge->>'delivery_mode',
        'model_options', model_options
      )
    );
  END LOOP;

  result := result || jsonb_build_object(
    'transport_fee', main_fee + revised_fee,
    'main_transport_fee', main_fee,
    'additional_transports', revised_allocations
  );
  RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.calculate_transport_allocation_for_choices(uuid,text,numeric,integer,jsonb,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_transport_allocation_for_choices(uuid,text,numeric,integer,jsonb,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.get_transport_options(
  p_market_id text,
  p_quote_id uuid,
  p_subtotal integer,
  p_cart_snapshot jsonb,
  p_transport_selections jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q public.delivery_quotes%ROWTYPE; result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO q FROM public.delivery_quotes
  WHERE id = p_quote_id AND user_id = auth.uid() AND market_id = p_market_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid delivery quote'; END IF;
  IF q.created_at < now() - interval '2 hours' THEN RAISE EXCEPTION 'Delivery quote expired; please recalculate'; END IF;
  SELECT COALESCE(jsonb_agg(
    public.calculate_transport_allocation_for_choices(m.id, p_market_id, q.distance_km, p_subtotal, p_cart_snapshot, COALESCE(p_transport_selections, '{}'::jsonb))
      || jsonb_build_object('image_url', m.image_url, 'description', m.description,
        'max_weight_kg', scoped_pricing.max_weight_kg, 'max_volume_liters', scoped_pricing.max_volume_liters)
    ORDER BY m.name
  ), '[]'::jsonb)
  INTO result FROM public.transport_modes m
  LEFT JOIN LATERAL (
    SELECT p.max_weight_kg, p.max_volume_liters
    FROM public.transport_mode_pricing p
    WHERE p.mode_id = m.id AND p.active
      AND (p.market_id = p_market_id::uuid OR p.market_id IS NULL)
    ORDER BY (p.market_id IS NOT NULL) DESC
    LIMIT 1
  ) scoped_pricing ON true
  WHERE m.active;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.get_transport_options(text,uuid,integer,jsonb,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_transport_options(text,uuid,integer,jsonb,jsonb) TO authenticated;

DO $$
DECLARE definition text; updated text;
BEGIN
  SELECT pg_get_functiondef('public.validate_order_pricing()'::regprocedure) INTO definition;
  updated := replace(definition,
    'charge := public.calculate_transport_allocation(NEW.transport_mode_id, NEW.market_id, q.distance_km, sub, NEW.cart_snapshot);',
    'charge := public.calculate_transport_allocation_for_choices(NEW.transport_mode_id, NEW.market_id, q.distance_km, sub, NEW.cart_snapshot, COALESCE(NEW.delivery_pricing_breakdown->''transport_selections'', ''{}''::jsonb));');
  IF updated = definition THEN
    RAISE EXCEPTION 'Could not connect order validation to selected product-specific transport models';
  END IF;
  EXECUTE updated;
END $$;

NOTIFY pgrst, 'reload schema';
