-- Product quantity rules can target one variation, one product in a market,
-- or the same product across all markets. A market rule wins over a matching
-- global rule; unmatched quantities continue to fall back to global rules.
ALTER TABLE public.product_transport_quantity_rules
  ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES public.products(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS market_id uuid REFERENCES public.markets(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS scope text NOT NULL DEFAULT 'variation';

UPDATE public.product_transport_quantity_rules qr
SET product_id = listing.product_id,
    market_id = listing.market_id
FROM public.product_variations variation
JOIN public.product_market_listings listing ON listing.id = variation.listing_id
WHERE qr.variation_id = variation.id AND qr.product_id IS NULL;

ALTER TABLE public.product_transport_quantity_rules
  ALTER COLUMN product_id SET NOT NULL;
ALTER TABLE public.product_transport_quantity_rules
  ADD CONSTRAINT product_transport_quantity_rules_scope_check
  CHECK (
    (scope = 'variation' AND market_id IS NOT NULL)
    OR (scope = 'market_product' AND market_id IS NOT NULL)
    OR (scope = 'global_product' AND market_id IS NULL)
  );
CREATE INDEX IF NOT EXISTS product_transport_quantity_rules_scope_lookup
  ON public.product_transport_quantity_rules (product_id, scope, market_id, unit, active, min_quantity);

CREATE OR REPLACE FUNCTION public.validate_product_transport_quantity_range()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actual_unit text; actual_product uuid; actual_market uuid;
BEGIN
  SELECT lower(trim(variation.unit)), listing.product_id, listing.market_id
  INTO actual_unit, actual_product, actual_market
  FROM public.product_variations variation
  JOIN public.product_market_listings listing ON listing.id = variation.listing_id
  WHERE variation.id = NEW.variation_id FOR UPDATE OF variation;
  IF actual_unit IS NULL OR lower(trim(NEW.unit)) <> actual_unit THEN
    RAISE EXCEPTION 'Rule unit must match the selected variation unit';
  END IF;
  IF NEW.product_id IS DISTINCT FROM actual_product THEN
    RAISE EXCEPTION 'Product rule must match the selected variation product';
  END IF;
  IF NEW.scope = 'variation' AND NEW.market_id IS DISTINCT FROM actual_market THEN
    RAISE EXCEPTION 'Variation rules must use the variation market';
  ELSIF NEW.scope = 'market_product' AND (NEW.market_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.product_market_listings listing
    WHERE listing.product_id = actual_product AND listing.market_id = NEW.market_id
  )) THEN
    RAISE EXCEPTION 'The product has no listing in the selected market';
  ELSIF NEW.scope = 'global_product' AND NEW.market_id IS NOT NULL THEN
    RAISE EXCEPTION 'Global product rules cannot have a market';
  ELSIF NEW.scope NOT IN ('variation', 'market_product', 'global_product') THEN
    RAISE EXCEPTION 'Unknown product quantity rule scope';
  END IF;
  IF NEW.requires_dedicated_transport AND NEW.can_share_main THEN
    RAISE EXCEPTION 'Dedicated transport rules cannot allow sharing with the main transport';
  END IF;
  IF NEW.active AND EXISTS (
    SELECT 1 FROM public.product_transport_quantity_rules other
    WHERE other.active AND other.id <> COALESCE(NEW.id, gen_random_uuid())
      AND other.product_id = NEW.product_id
      AND lower(trim(other.unit)) = lower(trim(NEW.unit))
      AND other.scope = NEW.scope
      AND (NEW.scope = 'variation' AND other.variation_id = NEW.variation_id
        OR NEW.scope = 'market_product' AND other.market_id = NEW.market_id
        OR NEW.scope = 'global_product')
      AND (NEW.max_quantity IS NULL OR other.min_quantity < NEW.max_quantity OR (NEW.min_quantity = 0 AND other.min_quantity = 0))
      AND (other.max_quantity IS NULL OR NEW.min_quantity < other.max_quantity OR (other.min_quantity = 0 AND NEW.min_quantity = 0))
  ) THEN RAISE EXCEPTION 'Active quantity ranges cannot overlap for this product and scope'; END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.save_product_transport_quantity_rule_scoped(
  p_rule_id uuid, p_variation_id uuid, p_unit text, p_min_quantity numeric,
  p_max_quantity numeric, p_can_share_main boolean, p_requires_dedicated boolean,
  p_compatibility_group text, p_active boolean, p_admin_description text,
  p_mode_ids uuid[], p_scope text, p_market_id uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE saved_id uuid; actual_unit text; actual_product uuid; actual_market uuid; selected_mode uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  SELECT lower(trim(variation.unit)), listing.product_id, listing.market_id
    INTO actual_unit, actual_product, actual_market
  FROM public.product_variations variation
  JOIN public.product_market_listings listing ON listing.id = variation.listing_id
  WHERE variation.id = p_variation_id FOR UPDATE OF variation;
  IF actual_unit IS NULL OR lower(trim(p_unit)) <> actual_unit THEN RAISE EXCEPTION 'Rule unit must match the selected variation unit'; END IF;
  IF p_scope = 'variation' AND p_market_id IS DISTINCT FROM actual_market THEN
    RAISE EXCEPTION 'Variation rules must use the variation market';
  ELSIF p_scope = 'market_product' AND (p_market_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.product_market_listings listing
    WHERE listing.product_id = actual_product AND listing.market_id = p_market_id
  )) THEN
    RAISE EXCEPTION 'The product has no listing in the selected market';
  ELSIF p_scope = 'global_product' AND p_market_id IS NOT NULL THEN
    RAISE EXCEPTION 'Global product rules cannot have a market';
  ELSIF p_scope NOT IN ('variation', 'market_product', 'global_product') THEN
    RAISE EXCEPTION 'Unknown product quantity rule scope';
  END IF;
  IF p_min_quantity IS NULL OR p_min_quantity < 0 OR p_min_quantity > 1000000000
    OR (p_max_quantity IS NOT NULL AND (p_max_quantity <= p_min_quantity OR p_max_quantity > 1000000000)) THEN
    RAISE EXCEPTION 'Enter a valid quantity range';
  END IF;
  IF p_requires_dedicated AND p_can_share_main THEN RAISE EXCEPTION 'Dedicated transport cannot share the main vehicle'; END IF;
  IF (p_requires_dedicated OR NOT p_can_share_main) AND cardinality(COALESCE(p_mode_ids, ARRAY[]::uuid[])) = 0 THEN
    RAISE EXCEPTION 'Select at least one eligible transport model';
  END IF;
  IF p_admin_description IS NULL OR char_length(p_admin_description) > 500
    OR (p_compatibility_group IS NOT NULL AND char_length(trim(p_compatibility_group)) NOT BETWEEN 1 AND 80) THEN
    RAISE EXCEPTION 'Description or compatibility group is invalid';
  END IF;
  FOREACH selected_mode IN ARRAY COALESCE(p_mode_ids, ARRAY[]::uuid[]) LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.transport_modes mode
      JOIN public.transport_mode_pricing price ON price.mode_id = mode.id AND price.active
      WHERE mode.id = selected_mode AND mode.active
        AND (price.market_id = p_market_id OR price.market_id IS NULL)
        AND (p_scope <> 'global_product' OR price.market_id IS NULL)
    ) THEN RAISE EXCEPTION 'An eligible model is inactive or has no active price for this rule scope'; END IF;
  END LOOP;
  IF p_rule_id IS NULL THEN
    INSERT INTO public.product_transport_quantity_rules (
      variation_id, product_id, market_id, scope, unit, min_quantity, max_quantity,
      can_share_main, requires_dedicated_transport, compatibility_group, active, admin_description
    ) VALUES (
      p_variation_id, actual_product, p_market_id, p_scope, actual_unit, p_min_quantity, p_max_quantity,
      p_can_share_main, p_requires_dedicated, NULLIF(trim(p_compatibility_group), ''), p_active, p_admin_description
    ) RETURNING id INTO saved_id;
  ELSE
    UPDATE public.product_transport_quantity_rules SET
      variation_id = p_variation_id, product_id = actual_product, market_id = p_market_id, scope = p_scope,
      unit = actual_unit, min_quantity = p_min_quantity, max_quantity = p_max_quantity,
      can_share_main = p_can_share_main, requires_dedicated_transport = p_requires_dedicated,
      compatibility_group = NULLIF(trim(p_compatibility_group), ''), active = p_active, admin_description = p_admin_description
    WHERE id = p_rule_id RETURNING id INTO saved_id;
    IF saved_id IS NULL THEN RAISE EXCEPTION 'Product quantity rule was not found'; END IF;
  END IF;
  DELETE FROM public.product_transport_quantity_rule_modes WHERE rule_id = saved_id;
  INSERT INTO public.product_transport_quantity_rule_modes (rule_id, mode_id)
    SELECT saved_id, selected.mode_id FROM unnest(COALESCE(p_mode_ids, ARRAY[]::uuid[])) AS selected(mode_id) ON CONFLICT DO NOTHING;
  RETURN saved_id;
END $$;
REVOKE ALL ON FUNCTION public.save_product_transport_quantity_rule_scoped(uuid,uuid,text,numeric,numeric,boolean,boolean,text,boolean,text,uuid[],text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_product_transport_quantity_rule_scoped(uuid,uuid,text,numeric,numeric,boolean,boolean,text,boolean,text,uuid[],text,uuid) TO authenticated;

-- Keep old clients working; their existing per-variation behavior is retained.
CREATE OR REPLACE FUNCTION public.save_product_transport_quantity_rule(
  p_rule_id uuid, p_variation_id uuid, p_unit text, p_min_quantity numeric,
  p_max_quantity numeric, p_can_share_main boolean, p_requires_dedicated boolean,
  p_compatibility_group text, p_active boolean, p_admin_description text, p_mode_ids uuid[]
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actual_market uuid;
BEGIN
  SELECT listing.market_id INTO actual_market
  FROM public.product_variations variation
  JOIN public.product_market_listings listing ON listing.id = variation.listing_id
  WHERE variation.id = p_variation_id;
  IF actual_market IS NULL THEN RAISE EXCEPTION 'Product variation was not found'; END IF;
  RETURN public.save_product_transport_quantity_rule_scoped(
    p_rule_id, p_variation_id, p_unit, p_min_quantity, p_max_quantity,
    p_can_share_main, p_requires_dedicated, p_compatibility_group, p_active,
    p_admin_description, p_mode_ids, 'variation', actual_market
  );
END $$;
REVOKE ALL ON FUNCTION public.save_product_transport_quantity_rule(uuid,uuid,text,numeric,numeric,boolean,boolean,text,boolean,text,uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_product_transport_quantity_rule(uuid,uuid,text,numeric,numeric,boolean,boolean,text,boolean,text,uuid[]) TO authenticated;

-- Resolve the most-specific matching scope from persisted product listings and
-- cart quantities. Client-submitted distance and fee values remain untouched.
DO $$
DECLARE definition text; updated text;
BEGIN
  SELECT pg_get_functiondef('public.calculate_transport_allocation(uuid,text,numeric,integer,jsonb)'::regprocedure) INTO definition;
  updated := replace(definition,
    'rule public.product_transport_rules%ROWTYPE; qty numeric; item_weight numeric;',
    'rule public.product_transport_rules%ROWTYPE; range_rule public.product_transport_quantity_rules%ROWTYPE; qty numeric; evaluated_quantity numeric; item_weight numeric; item_idx integer := 0; product_scope_id uuid; product_market_scope uuid;');
  updated := replace(updated,
    E'FOR item IN SELECT value FROM jsonb_array_elements(COALESCE(p_cart_snapshot, ''[]''::jsonb)) LOOP',
    E'FOR item IN SELECT value FROM jsonb_array_elements(COALESCE(p_cart_snapshot, ''[]''::jsonb)) LOOP\n    item_idx := item_idx + 1;\n    IF EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(p_cart_snapshot, ''[]''::jsonb)) WITH ORDINALITY previous(value, ord) WHERE previous.ord < item_idx AND previous.value->>''variation_id'' = item->>''variation_id'') THEN CONTINUE; END IF;\n    SELECT jsonb_set(item, ''{quantity}'', to_jsonb(COALESCE(sum(GREATEST(COALESCE((line.value->>''quantity'')::numeric,0),0)),0))) INTO item\n      FROM jsonb_array_elements(COALESCE(p_cart_snapshot, ''[]''::jsonb)) line(value) WHERE line.value->>''variation_id''=item->>''variation_id'';');
  updated := replace(updated,
    E'SELECT pr.* INTO rule FROM public.product_transport_rules pr WHERE pr.variation_id = variation.id;\n    IF NOT FOUND THEN rule := NULL; END IF;',
    E'SELECT pr.* INTO rule FROM public.product_transport_rules pr WHERE pr.variation_id = variation.id;\n    IF NOT FOUND THEN rule := NULL; END IF;\n    SELECT listing.product_id, listing.market_id INTO product_scope_id, product_market_scope\n      FROM public.product_market_listings listing WHERE listing.id = variation.listing_id;\n    SELECT COALESCE(sum(GREATEST(COALESCE((cart_item.value->>''quantity'')::numeric,0),0)),0) * variation.quantity INTO evaluated_quantity\n      FROM jsonb_array_elements(COALESCE(p_cart_snapshot,''[]''::jsonb)) cart_item(value)\n      WHERE cart_item.value->>''variation_id'' = variation.id::text;\n    SELECT qr.* INTO range_rule FROM public.product_transport_quantity_rules qr\n      WHERE qr.product_id = product_scope_id AND lower(trim(qr.unit)) = lower(trim(variation.unit)) AND qr.active\n        AND ((qr.scope = ''variation'' AND qr.variation_id = variation.id AND qr.market_id = product_market_scope)\n          OR (qr.scope = ''market_product'' AND qr.market_id = product_market_scope)\n          OR qr.scope = ''global_product'')\n        AND (evaluated_quantity > qr.min_quantity OR (qr.min_quantity = 0 AND evaluated_quantity >= 0))\n        AND (qr.max_quantity IS NULL OR evaluated_quantity <= qr.max_quantity)\n      ORDER BY CASE qr.scope WHEN ''variation'' THEN 3 WHEN ''market_product'' THEN 2 ELSE 1 END DESC, qr.min_quantity DESC LIMIT 1;\n    IF range_rule.id IS NULL AND EXISTS (SELECT 1 FROM public.product_transport_quantity_rules qr\n      WHERE qr.product_id = product_scope_id AND lower(trim(qr.unit)) = lower(trim(variation.unit)) AND qr.active\n        AND ((qr.scope = ''variation'' AND qr.variation_id = variation.id AND qr.market_id = product_market_scope)\n          OR (qr.scope = ''market_product'' AND qr.market_id = product_market_scope) OR qr.scope = ''global_product'')) THEN\n      RETURN jsonb_build_object(''available'',false,''mode_id'',p_mode_id,''message'',''This quantity is outside the configured product transport ranges'');\n    END IF;');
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
    OR position('product_scope_id' in updated) = 0
    OR position('Configured quantity range requires dedicated transport' in updated) = 0
    OR position('This quantity is outside the configured product transport ranges' in updated) = 0
    OR position('product_transport_quantity_rule_modes rm' in updated) = 0 THEN
    RAISE EXCEPTION 'Could not connect product quantity rules to the transport allocator';
  END IF;
  EXECUTE updated;
END $$;

-- Range-specific eligible models are exposed to checkout for each dedicated
-- product group. Market rules outrank global rules for the matching quantity.
DO $$
DECLARE definition text; updated text;
BEGIN
  SELECT pg_get_functiondef('public.calculate_transport_allocation_for_choices(uuid,text,numeric,integer,jsonb,jsonb)'::regprocedure) INTO definition;
  updated := replace(definition,
    E'allocations := COALESCE(result->''additional_transports'', ''[]''::jsonb);',
    E'allocations := COALESCE(result->''additional_transports'', ''[]''::jsonb);\n  IF EXISTS (SELECT 1 FROM jsonb_object_keys(COALESCE(p_selected_modes, ''{}''::jsonb)) selected(key) WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(allocations) a(value) WHERE a.value->>''group_key''=selected.key)) THEN\n    RETURN jsonb_build_object(''available'',false,''mode_id'',p_mode_id,''message'',''Product transport selections are stale; refresh delivery choices'');\n  END IF;');
  updated := replace(updated,
    E'      FROM public.product_transport_rule_eligible_modes em\n      WHERE em.variation_id = ANY(COALESCE(variation_ids, ARRAY[]::uuid[]))\n      GROUP BY em.mode_id\n      HAVING count(DISTINCT em.variation_id) = cardinality(COALESCE(variation_ids, ARRAY[]::uuid[]))',
    E'      FROM public.product_transport_rule_eligible_modes em\n      WHERE em.variation_id = ANY(COALESCE(variation_ids, ARRAY[]::uuid[]))\n        AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(group_items) gi(value)\n          JOIN public.product_variations v ON v.id=(gi.value->>''variation_id'')::uuid\n          JOIN public.product_market_listings listing ON listing.id=v.listing_id\n          WHERE v.id=em.variation_id AND EXISTS (SELECT 1 FROM public.product_transport_quantity_rules qr\n            WHERE qr.product_id=listing.product_id AND lower(trim(qr.unit))=lower(trim(v.unit)) AND qr.active\n              AND ((qr.scope=''variation'' AND qr.variation_id=v.id AND qr.market_id=listing.market_id)\n                OR (qr.scope=''market_product'' AND qr.market_id=listing.market_id) OR qr.scope=''global_product'')\n              AND (v.quantity * GREATEST(COALESCE((gi.value->>''quantity'')::numeric,0),0) > qr.min_quantity OR (qr.min_quantity=0 AND v.quantity * GREATEST(COALESCE((gi.value->>''quantity'')::numeric,0),0)>=0))\n              AND (qr.max_quantity IS NULL OR v.quantity * GREATEST(COALESCE((gi.value->>''quantity'')::numeric,0),0)<=qr.max_quantity)))\n      GROUP BY em.mode_id\n      HAVING count(DISTINCT em.variation_id) = cardinality(COALESCE(variation_ids, ARRAY[]::uuid[]))\n      UNION ALL\n      SELECT rm.mode_id FROM jsonb_array_elements(group_items) gi(value)\n      JOIN public.product_variations v ON v.id=(gi.value->>''variation_id'')::uuid\n      JOIN public.product_market_listings listing ON listing.id=v.listing_id\n      JOIN LATERAL (SELECT COALESCE(sum(GREATEST(COALESCE((line.value->>''quantity'')::numeric,0),0)),0) * v.quantity AS evaluated_quantity\n        FROM jsonb_array_elements(group_items) line(value) WHERE line.value->>''variation_id''=v.id::text) qty ON true\n      JOIN LATERAL (SELECT qr.* FROM public.product_transport_quantity_rules qr\n        WHERE qr.product_id=listing.product_id AND lower(trim(qr.unit))=lower(trim(v.unit)) AND qr.active\n          AND ((qr.scope=''variation'' AND qr.variation_id=v.id AND qr.market_id=listing.market_id)\n            OR (qr.scope=''market_product'' AND qr.market_id=listing.market_id) OR qr.scope=''global_product'')\n          AND (qty.evaluated_quantity > qr.min_quantity OR (qr.min_quantity=0 AND qty.evaluated_quantity>=0))\n          AND (qr.max_quantity IS NULL OR qty.evaluated_quantity<=qr.max_quantity)\n        ORDER BY CASE qr.scope WHEN ''variation'' THEN 3 WHEN ''market_product'' THEN 2 ELSE 1 END DESC, qr.min_quantity DESC LIMIT 1) matched ON matched.requires_dedicated_transport\n      JOIN public.product_transport_quantity_rule_modes rm ON rm.rule_id=matched.id\n      GROUP BY rm.mode_id\n      HAVING count(DISTINCT v.id)=cardinality(COALESCE(variation_ids, ARRAY[]::uuid[]))');
  updated := replace(updated,
    E'IF NOT default_mode_id = ANY(eligible_mode_ids) THEN\n      eligible_mode_ids := array_append(eligible_mode_ids, default_mode_id);\n    END IF;',
    E'IF NOT default_mode_id = ANY(eligible_mode_ids) AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(group_items) gi(value)\n      JOIN public.product_variations v ON v.id=(gi.value->>''variation_id'')::uuid\n      JOIN public.product_market_listings listing ON listing.id=v.listing_id\n      WHERE EXISTS (SELECT 1 FROM public.product_transport_quantity_rules qr WHERE qr.product_id=listing.product_id AND lower(trim(qr.unit))=lower(trim(v.unit)) AND qr.active\n        AND ((qr.scope=''variation'' AND qr.variation_id=v.id AND qr.market_id=listing.market_id) OR (qr.scope=''market_product'' AND qr.market_id=listing.market_id) OR qr.scope=''global_product''))) THEN\n      eligible_mode_ids := array_append(eligible_mode_ids, default_mode_id);\n    END IF;');
  updated := replace(updated,
    E'    ELSE\n      selected_mode_id := default_mode_id;\n    END IF;',
    E'    ELSE\n      selected_mode_id := default_mode_id;\n    END IF;\n    IF cardinality(eligible_mode_ids)=0 THEN RETURN jsonb_build_object(''available'',false,''mode_id'',p_mode_id,''message'',''No eligible transport model is configured for this product range''); END IF;\n    IF NOT selected_mode_id = ANY(eligible_mode_ids) THEN\n      IF has_selection THEN RETURN jsonb_build_object(''available'',false,''mode_id'',p_mode_id,''message'',''That model is not eligible for the assigned products'');\n      ELSE selected_mode_id := eligible_mode_ids[1]; END IF;\n    END IF;');
  updated := replace(updated,
    E'      allocation || jsonb_build_object(\n        ''mode_id'', selected_mode_id,',
    E'      allocation || jsonb_build_object(\n        ''selection_required'', NOT has_selection,\n        ''mode_id'', selected_mode_id,');
  IF updated = definition OR position('product_transport_quantity_rule_modes rm' in updated) = 0
    OR position('selection_required' in updated) = 0
    OR position('Product transport selections are stale' in updated) = 0 THEN
    RAISE EXCEPTION 'Could not connect scoped product quantity rules to checkout';
  END IF;
  EXECUTE updated;
END $$;

NOTIFY pgrst, 'reload schema';

