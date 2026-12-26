-- Product-specific transport behavior by the variation's configured selling unit.
-- Legacy product_transport_rules rows remain in place for historical compatibility.
CREATE TABLE public.product_transport_quantity_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variation_id uuid NOT NULL REFERENCES public.product_variations(id) ON DELETE CASCADE,
  unit text NOT NULL CHECK (length(trim(unit)) BETWEEN 1 AND 30),
  min_quantity numeric NOT NULL CHECK (min_quantity >= 0 AND min_quantity <= 1000000000),
  max_quantity numeric CHECK (max_quantity IS NULL OR max_quantity > min_quantity AND max_quantity <= 1000000000),
  can_share_main boolean NOT NULL DEFAULT true,
  requires_dedicated_transport boolean NOT NULL DEFAULT false,
  compatibility_group text CHECK (compatibility_group IS NULL OR length(trim(compatibility_group)) BETWEEN 1 AND 80),
  active boolean NOT NULL DEFAULT true,
  admin_description text NOT NULL DEFAULT '' CHECK (char_length(admin_description) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX product_transport_quantity_rules_lookup
  ON public.product_transport_quantity_rules (variation_id, active, min_quantity);
ALTER TABLE public.product_transport_quantity_rules ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.product_transport_quantity_rules TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.product_transport_quantity_rules TO authenticated;
GRANT ALL ON public.product_transport_quantity_rules TO service_role;
CREATE POLICY "Anyone can read active quantity transport rules"
  ON public.product_transport_quantity_rules FOR SELECT USING (active OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins manage product quantity transport rules"
  ON public.product_transport_quantity_rules FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_product_transport_quantity_rules_updated BEFORE UPDATE
  ON public.product_transport_quantity_rules FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.product_transport_quantity_rule_modes (
  rule_id uuid NOT NULL REFERENCES public.product_transport_quantity_rules(id) ON DELETE CASCADE,
  mode_id uuid NOT NULL REFERENCES public.transport_modes(id) ON DELETE RESTRICT,
  PRIMARY KEY (rule_id, mode_id)
);
ALTER TABLE public.product_transport_quantity_rule_modes ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.product_transport_quantity_rule_modes TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.product_transport_quantity_rule_modes TO authenticated;
GRANT ALL ON public.product_transport_quantity_rule_modes TO service_role;
CREATE POLICY "Anyone can read product quantity rule modes"
  ON public.product_transport_quantity_rule_modes FOR SELECT USING (true);
CREATE POLICY "Admins manage product quantity rule modes"
  ON public.product_transport_quantity_rule_modes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Reject overlapping active ranges for a variation, including open-ended ranges.
CREATE OR REPLACE FUNCTION public.validate_product_transport_quantity_range()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actual_unit text;
BEGIN
  SELECT lower(trim(unit)) INTO actual_unit FROM public.product_variations WHERE id = NEW.variation_id FOR UPDATE;
  IF actual_unit IS NULL OR lower(trim(NEW.unit)) <> actual_unit THEN
    RAISE EXCEPTION 'Rule unit must match the selected variation unit';
  END IF;
  IF NEW.requires_dedicated_transport AND NEW.can_share_main THEN
    RAISE EXCEPTION 'Dedicated transport rules cannot allow sharing with the main transport';
  END IF;
  IF NEW.active AND EXISTS (
    SELECT 1 FROM public.product_transport_quantity_rules other
    WHERE other.variation_id = NEW.variation_id AND other.active AND other.id <> COALESCE(NEW.id, gen_random_uuid())
      AND (NEW.max_quantity IS NULL OR other.min_quantity < NEW.max_quantity OR (NEW.min_quantity = 0 AND other.min_quantity = 0))
      AND (other.max_quantity IS NULL OR NEW.min_quantity < other.max_quantity OR (other.min_quantity = 0 AND NEW.min_quantity = 0))
  ) THEN RAISE EXCEPTION 'Active quantity ranges for this variation cannot overlap'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_validate_product_transport_quantity_range
  BEFORE INSERT OR UPDATE ON public.product_transport_quantity_rules
  FOR EACH ROW EXECUTE FUNCTION public.validate_product_transport_quantity_range();

CREATE OR REPLACE FUNCTION public.save_product_transport_quantity_rule(
  p_rule_id uuid, p_variation_id uuid, p_unit text, p_min_quantity numeric,
  p_max_quantity numeric, p_can_share_main boolean, p_requires_dedicated boolean,
  p_compatibility_group text, p_active boolean, p_admin_description text, p_mode_ids uuid[]
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE saved_id uuid; actual_unit text; market_scope uuid; selected_mode uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  SELECT lower(trim(v.unit)), listing.market_id INTO actual_unit, market_scope
    FROM public.product_variations v JOIN public.product_market_listings listing ON listing.id=v.listing_id
    WHERE v.id=p_variation_id FOR UPDATE OF v;
  IF actual_unit IS NULL OR lower(trim(p_unit)) <> actual_unit THEN RAISE EXCEPTION 'Rule unit must match the selected variation unit'; END IF;
  IF p_min_quantity IS NULL OR p_min_quantity < 0 OR p_min_quantity > 1000000000
    OR (p_max_quantity IS NOT NULL AND (p_max_quantity <= p_min_quantity OR p_max_quantity > 1000000000)) THEN
    RAISE EXCEPTION 'Enter a valid quantity range';
  END IF;
  IF p_requires_dedicated AND p_can_share_main THEN RAISE EXCEPTION 'Dedicated transport cannot share the main vehicle'; END IF;
  IF (p_requires_dedicated OR NOT p_can_share_main) AND cardinality(COALESCE(p_mode_ids, ARRAY[]::uuid[])) = 0 THEN RAISE EXCEPTION 'Select at least one eligible transport model'; END IF;
  IF p_admin_description IS NULL OR char_length(p_admin_description) > 500
    OR (p_compatibility_group IS NOT NULL AND char_length(trim(p_compatibility_group)) NOT BETWEEN 1 AND 80) THEN
    RAISE EXCEPTION 'Description or compatibility group is invalid';
  END IF;
  FOREACH selected_mode IN ARRAY COALESCE(p_mode_ids, ARRAY[]::uuid[]) LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.transport_modes m JOIN public.transport_mode_pricing price ON price.mode_id=m.id AND price.active
      WHERE m.id=selected_mode AND m.active AND (price.market_id=market_scope OR price.market_id IS NULL)
    ) THEN RAISE EXCEPTION 'An eligible model is inactive or has no active price for the product market'; END IF;
  END LOOP;
  IF p_rule_id IS NULL THEN
    INSERT INTO public.product_transport_quantity_rules (variation_id,unit,min_quantity,max_quantity,can_share_main,requires_dedicated_transport,compatibility_group,active,admin_description)
    VALUES (p_variation_id,actual_unit,p_min_quantity,p_max_quantity,p_can_share_main,(p_requires_dedicated OR NOT p_can_share_main),NULLIF(trim(p_compatibility_group),''),p_active,p_admin_description)
    RETURNING id INTO saved_id;
  ELSE
    UPDATE public.product_transport_quantity_rules SET unit=actual_unit,min_quantity=p_min_quantity,max_quantity=p_max_quantity,
      can_share_main=p_can_share_main,requires_dedicated_transport=(p_requires_dedicated OR NOT p_can_share_main),
      compatibility_group=NULLIF(trim(p_compatibility_group),''),active=p_active,admin_description=p_admin_description
      WHERE id=p_rule_id AND variation_id=p_variation_id RETURNING id INTO saved_id;
    IF saved_id IS NULL THEN RAISE EXCEPTION 'Product quantity rule was not found'; END IF;
  END IF;
  DELETE FROM public.product_transport_quantity_rule_modes WHERE rule_id=saved_id;
  INSERT INTO public.product_transport_quantity_rule_modes(rule_id,mode_id)
    SELECT saved_id, selected.mode_id FROM unnest(COALESCE(p_mode_ids, ARRAY[]::uuid[])) AS selected(mode_id) ON CONFLICT DO NOTHING;
  RETURN saved_id;
END $$;
REVOKE ALL ON FUNCTION public.save_product_transport_quantity_rule(uuid,uuid,text,numeric,numeric,boolean,boolean,text,boolean,text,uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_product_transport_quantity_rule(uuid,uuid,text,numeric,numeric,boolean,boolean,text,boolean,text,uuid[]) TO authenticated;

-- Connect the range rows to the existing quote and order allocator. Quantities
-- are summed from the cart snapshot and multiplied by the persisted variation
-- selling quantity. The shared calculator remains the only fee calculator.
DO $$
DECLARE definition text; updated text;
BEGIN
  SELECT pg_get_functiondef('public.calculate_transport_allocation(uuid,text,numeric,integer,jsonb)'::regprocedure) INTO definition;
  updated := replace(definition,
    'rule public.product_transport_rules%ROWTYPE; qty numeric; item_weight numeric;',
    'rule public.product_transport_rules%ROWTYPE; range_rule public.product_transport_quantity_rules%ROWTYPE; qty numeric; evaluated_quantity numeric; item_weight numeric; item_idx integer := 0;');
  updated := replace(updated,
    E'FOR item IN SELECT value FROM jsonb_array_elements(COALESCE(p_cart_snapshot, ''[]''::jsonb)) LOOP',
    E'FOR item IN SELECT value FROM jsonb_array_elements(COALESCE(p_cart_snapshot, ''[]''::jsonb)) LOOP\n    item_idx := item_idx + 1;\n    IF EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(p_cart_snapshot, ''[]''::jsonb)) WITH ORDINALITY previous(value, ord) WHERE previous.ord < item_idx AND previous.value->>''variation_id'' = item->>''variation_id'') THEN CONTINUE; END IF;\n    SELECT jsonb_set(item, ''{quantity}'', to_jsonb(COALESCE(sum(GREATEST(COALESCE((line.value->>''quantity'')::numeric,0),0)),0))) INTO item\n      FROM jsonb_array_elements(COALESCE(p_cart_snapshot, ''[]''::jsonb)) line(value) WHERE line.value->>''variation_id''=item->>''variation_id'';');
  updated := replace(updated,
    E'SELECT pr.* INTO rule FROM public.product_transport_rules pr WHERE pr.variation_id = variation.id;\n    IF NOT FOUND THEN rule := NULL; END IF;',
    E'SELECT pr.* INTO rule FROM public.product_transport_rules pr WHERE pr.variation_id = variation.id;\n    IF NOT FOUND THEN rule := NULL; END IF;\n    SELECT COALESCE(sum(GREATEST(COALESCE((cart_item.value->>''quantity'')::numeric,0),0)),0) * variation.quantity INTO evaluated_quantity\n      FROM jsonb_array_elements(COALESCE(p_cart_snapshot,''[]''::jsonb)) cart_item(value)\n      WHERE cart_item.value->>''variation_id'' = variation.id::text;\n    SELECT * INTO range_rule FROM public.product_transport_quantity_rules qr\n      WHERE qr.variation_id = variation.id AND qr.active\n        AND (evaluated_quantity > qr.min_quantity OR (qr.min_quantity = 0 AND evaluated_quantity >= 0))\n        AND (qr.max_quantity IS NULL OR evaluated_quantity <= qr.max_quantity)\n      ORDER BY qr.min_quantity DESC LIMIT 1;');
  updated := replace(updated,
    E'ORDER BY qr.min_quantity DESC LIMIT 1;',
    E'ORDER BY qr.min_quantity DESC LIMIT 1;\n    IF range_rule.id IS NULL AND EXISTS (SELECT 1 FROM public.product_transport_quantity_rules qr WHERE qr.variation_id=variation.id AND qr.active) THEN\n      RETURN jsonb_build_object(''available'',false,''mode_id'',p_mode_id,''message'',''This quantity is outside the configured product transport ranges'');\n    END IF;');
  updated := replace(updated,
    'IF rule.requires_own_vehicle THEN reason := ''Product rule requires its own vehicle'';',
    E'IF range_rule.id IS NOT NULL THEN IF range_rule.requires_dedicated_transport THEN reason := ''Configured quantity range requires dedicated transport''; END IF;\n      ELSIF rule.requires_own_vehicle THEN reason := ''Product rule requires its own vehicle'';');
  updated := replace(updated,
    'selected_mode := COALESCE(rule.secondary_mode_id, p_mode_id);',
    E'IF range_rule.id IS NOT NULL AND range_rule.requires_dedicated_transport THEN\n        SELECT rm.mode_id INTO selected_mode FROM public.product_transport_quantity_rule_modes rm\n        JOIN public.transport_modes tm ON tm.id=rm.mode_id AND tm.active\n        WHERE rm.rule_id=range_rule.id ORDER BY rm.mode_id LIMIT 1;\n        IF selected_mode IS NULL THEN RETURN jsonb_build_object(''available'',false,''mode_id'',p_mode_id,''message'',''No active transport model is configured for a required product range''); END IF;\n      ELSE selected_mode := COALESCE(rule.secondary_mode_id, p_mode_id); END IF;');
  updated := replace(updated,
    E'group_key := selected_mode::text || '':'' || CASE WHEN rule.requires_own_vehicle OR NOT rule.can_share_secondary THEN variation.id::text\n        ELSE COALESCE(NULLIF(trim(rule.compatibility_group),''''), variation.id::text) END;',
    E'group_key := selected_mode::text || '':'' || CASE WHEN range_rule.id IS NOT NULL THEN COALESCE(NULLIF(trim(range_rule.compatibility_group),''''), variation.id::text)\n        WHEN rule.requires_own_vehicle OR NOT rule.can_share_secondary THEN variation.id::text\n        ELSE COALESCE(NULLIF(trim(rule.compatibility_group),''''), variation.id::text) END;');
  IF updated = definition OR position('range_rule public.product_transport_quantity_rules%ROWTYPE' in updated) = 0
    OR position('Configured quantity range requires dedicated transport' in updated) = 0
    OR position('item_idx := item_idx + 1' in updated) = 0
    OR position('This quantity is outside the configured product transport ranges' in updated) = 0
    OR position('product_transport_quantity_rule_modes rm' in updated) = 0
    OR position('WHEN range_rule.id IS NOT NULL THEN COALESCE' in updated) = 0 THEN
    RAISE EXCEPTION 'Could not connect product quantity ranges to the transport allocator';
  END IF;
  EXECUTE updated;
END $$;

-- Range-specific eligible models replace the old variation-level model list
-- for the selected quantity. A group can use a model only when every variation
-- in it explicitly allows that model.
DO $$
DECLARE definition text; updated text;
BEGIN
  SELECT pg_get_functiondef('public.calculate_transport_allocation_for_choices(uuid,text,numeric,integer,jsonb,jsonb)'::regprocedure) INTO definition;
  updated := replace(definition,
    E'allocations := COALESCE(result->''additional_transports'', ''[]''::jsonb);',
    E'allocations := COALESCE(result->''additional_transports'', ''[]''::jsonb);\n  IF EXISTS (SELECT 1 FROM jsonb_object_keys(COALESCE(p_selected_modes, ''{}''::jsonb)) selected(key) WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(allocations) a(value) WHERE a.value->>''group_key''=selected.key)) THEN\n    RETURN jsonb_build_object(''available'',false,''mode_id'',p_mode_id,''message'',''Product transport selections are stale; refresh delivery choices'');\n  END IF;');
  updated := replace(updated,
    E'      FROM public.product_transport_rule_eligible_modes em\n      WHERE em.variation_id = ANY(COALESCE(variation_ids, ARRAY[]::uuid[]))\n      GROUP BY em.mode_id\n      HAVING count(DISTINCT em.variation_id) = cardinality(COALESCE(variation_ids, ARRAY[]::uuid[]))',
    E'      FROM public.product_transport_rule_eligible_modes em\n      WHERE em.variation_id = ANY(COALESCE(variation_ids, ARRAY[]::uuid[]))\n        AND NOT EXISTS (SELECT 1 FROM public.product_transport_quantity_rules active_range WHERE active_range.variation_id=em.variation_id AND active_range.active)\n      GROUP BY em.mode_id\n      HAVING count(DISTINCT em.variation_id) = cardinality(COALESCE(variation_ids, ARRAY[]::uuid[]))\n      UNION ALL\n      SELECT rm.mode_id FROM public.product_transport_quantity_rule_modes rm\n      JOIN public.product_transport_quantity_rules qr ON qr.id=rm.rule_id AND qr.active AND qr.requires_dedicated_transport\n      JOIN public.product_variations v ON v.id=qr.variation_id\n      WHERE v.id = ANY(COALESCE(variation_ids, ARRAY[]::uuid[]))\n        AND EXISTS (SELECT 1 FROM jsonb_array_elements(group_items) gi(value)\n          WHERE gi.value->>''variation_id''=v.id::text\n            AND (v.quantity * GREATEST(COALESCE((gi.value->>''quantity'')::numeric,0),0) > qr.min_quantity OR (qr.min_quantity=0 AND v.quantity * GREATEST(COALESCE((gi.value->>''quantity'')::numeric,0),0)>=0))\n            AND (qr.max_quantity IS NULL OR v.quantity * GREATEST(COALESCE((gi.value->>''quantity'')::numeric,0),0)<=qr.max_quantity))\n      GROUP BY rm.mode_id\n      HAVING count(DISTINCT qr.variation_id) = cardinality(COALESCE(variation_ids, ARRAY[]::uuid[]))');
  updated := replace(updated,
    E'IF NOT default_mode_id = ANY(eligible_mode_ids) THEN\n      eligible_mode_ids := array_append(eligible_mode_ids, default_mode_id);\n    END IF;',
    E'IF NOT default_mode_id = ANY(eligible_mode_ids) AND NOT EXISTS (SELECT 1 FROM public.product_transport_quantity_rules active_range WHERE active_range.variation_id=ANY(COALESCE(variation_ids, ARRAY[]::uuid[])) AND active_range.active) THEN\n      eligible_mode_ids := array_append(eligible_mode_ids, default_mode_id);\n    END IF;');
  updated := replace(updated,
    E'    ELSE\n      selected_mode_id := default_mode_id;\n    END IF;',
    E'    ELSE\n      selected_mode_id := default_mode_id;\n    END IF;\n    IF cardinality(eligible_mode_ids)=0 THEN RETURN jsonb_build_object(''available'',false,''mode_id'',p_mode_id,''message'',''No eligible transport model is configured for this product range''); END IF;\n    IF NOT selected_mode_id = ANY(eligible_mode_ids) THEN\n      IF has_selection THEN RETURN jsonb_build_object(''available'',false,''mode_id'',p_mode_id,''message'',''That model is not eligible for the assigned products'');\n      ELSE selected_mode_id := eligible_mode_ids[1]; END IF;\n    END IF;');
  updated := replace(updated,
    E'      allocation || jsonb_build_object(\n        ''mode_id'', selected_mode_id,',
    E'      allocation || jsonb_build_object(\n        ''selection_required'', NOT has_selection,\n        ''mode_id'', selected_mode_id,');
  IF updated = definition OR position('product_transport_quantity_rule_modes rm' in updated) = 0
    OR position('selection_required' in updated) = 0
    OR position('Product transport selections are stale' in updated) = 0 THEN RAISE EXCEPTION 'Could not connect quantity-range choices to checkout'; END IF;
  EXECUTE updated;
END $$;

NOTIFY pgrst, 'reload schema';
