-- Product-level rules let the existing quote-backed calculator split special
-- handling loads into additional, independently priced vehicles.
CREATE TABLE public.product_transport_rules (
  variation_id uuid PRIMARY KEY REFERENCES public.product_variations(id) ON DELETE CASCADE,
  can_share_main boolean NOT NULL DEFAULT true,
  separate_quantity_threshold numeric CHECK (separate_quantity_threshold IS NULL OR separate_quantity_threshold BETWEEN 0 AND 1000000000),
  separate_weight_threshold_kg numeric CHECK (separate_weight_threshold_kg IS NULL OR separate_weight_threshold_kg BETWEEN 0 AND 1000000),
  secondary_mode_id uuid REFERENCES public.transport_modes(id) ON DELETE RESTRICT,
  requires_own_vehicle boolean NOT NULL DEFAULT false,
  can_share_secondary boolean NOT NULL DEFAULT true,
  compatibility_group text CHECK (compatibility_group IS NULL OR length(trim(compatibility_group)) BETWEEN 1 AND 80),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((can_share_main AND NOT requires_own_vehicle) OR secondary_mode_id IS NOT NULL)
);
ALTER TABLE public.product_transport_rules ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.product_transport_rules TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.product_transport_rules TO authenticated;
GRANT ALL ON public.product_transport_rules TO service_role;
CREATE POLICY "Anyone can read product transport rules" ON public.product_transport_rules FOR SELECT USING (true);
CREATE POLICY "Admins manage product transport rules" ON public.product_transport_rules FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_product_transport_rules_updated BEFORE UPDATE ON public.product_transport_rules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.calculate_transport_allocation(
  p_mode_id uuid, p_market_id text, p_distance_km numeric,
  p_subtotal integer, p_cart_snapshot jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  item jsonb; variation public.product_variations%ROWTYPE;
  rule public.product_transport_rules%ROWTYPE; qty numeric; item_weight numeric;
  main_items jsonb := '[]'::jsonb; secondary jsonb := '{}'::jsonb; group_meta jsonb := '{}'::jsonb; group_key text;
  group_items jsonb; group_record record; result jsonb; main_charge jsonb; child_charge jsonb;
  allocation jsonb := '[]'::jsonb; total_fee integer := 0; main_mode text;
  reason text; selected_mode uuid; main_count integer := 0;
BEGIN
  IF jsonb_typeof(COALESCE(p_cart_snapshot, '[]'::jsonb)) <> 'array' THEN
    RETURN jsonb_build_object('available', false, 'mode_id', p_mode_id, 'message', 'Cart item details must be refreshed');
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(COALESCE(p_cart_snapshot, '[]'::jsonb)) LOOP
    IF COALESCE(item->>'variation_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RETURN jsonb_build_object('available', false, 'mode_id', p_mode_id, 'message', 'Cart item details must be refreshed before checkout');
    END IF;
    SELECT * INTO variation FROM public.product_variations WHERE id = (item->>'variation_id')::uuid;
    IF NOT FOUND THEN RETURN jsonb_build_object('available', false, 'mode_id', p_mode_id, 'message', 'A cart item is no longer available'); END IF;
    SELECT pr.* INTO rule FROM public.product_transport_rules pr WHERE pr.variation_id = variation.id;
    IF NOT FOUND THEN rule := NULL; END IF;
    qty := GREATEST(COALESCE((item->>'quantity')::numeric,0),0);
    IF qty <= 0 THEN RETURN jsonb_build_object('available', false, 'mode_id', p_mode_id, 'message', 'Cart quantities must be positive'); END IF;
    item_weight := CASE WHEN lower(variation.unit) IN ('kg','kilogram','kilograms') THEN variation.quantity * qty
      WHEN lower(variation.unit) IN ('g','gram','grams') THEN variation.quantity * qty / 1000
      ELSE NULL END;
    reason := NULL;
    IF rule.variation_id IS NOT NULL THEN
      IF rule.requires_own_vehicle THEN reason := 'Product rule requires its own vehicle';
      ELSIF NOT rule.can_share_main THEN reason := 'Product rule requires separate transport';
      ELSIF rule.separate_quantity_threshold IS NOT NULL AND variation.quantity * qty >= rule.separate_quantity_threshold THEN reason := 'Configured selling-unit threshold reached';
      ELSIF rule.separate_weight_threshold_kg IS NOT NULL AND item_weight IS NOT NULL AND item_weight >= rule.separate_weight_threshold_kg THEN reason := 'Configured weight threshold reached';
      ELSIF rule.separate_weight_threshold_kg IS NOT NULL AND item_weight IS NULL THEN
        RETURN jsonb_build_object('available', false, 'mode_id', p_mode_id, 'message', 'Complete the product shipping profile to evaluate its configured weight threshold');
      END IF;
    END IF;
    IF reason IS NULL THEN
      main_items := main_items || jsonb_build_array(item); main_count := main_count + 1;
    ELSE
      IF rule.secondary_mode_id IS NULL AND rule.requires_own_vehicle THEN
        RETURN jsonb_build_object('available', false, 'mode_id', p_mode_id, 'message', 'Configure an eligible transport mode for this product rule');
      END IF;
      selected_mode := COALESCE(rule.secondary_mode_id, p_mode_id);
      group_key := selected_mode::text || ':' || CASE WHEN rule.requires_own_vehicle OR NOT rule.can_share_secondary THEN variation.id::text
        ELSE COALESCE(NULLIF(trim(rule.compatibility_group),''), variation.id::text) END;
      group_items := COALESCE(secondary->group_key, '[]'::jsonb) || jsonb_build_array(item);
      secondary := jsonb_set(secondary, ARRAY[group_key], group_items, true);
      IF group_meta->group_key IS NULL THEN
        group_meta := jsonb_set(group_meta, ARRAY[group_key], jsonb_build_object('reason',reason,'mode_id',selected_mode), true);
      END IF;
    END IF;
  END LOOP;
  IF main_count > 0 THEN
    main_charge := public.calculate_transport_charge(p_mode_id,p_market_id,p_distance_km,p_subtotal,main_items);
    IF NOT COALESCE((main_charge->>'available')::boolean,false) THEN RETURN main_charge; END IF;
    total_fee := COALESCE((main_charge->>'transport_fee')::integer,0);
    SELECT name INTO main_mode FROM public.transport_modes WHERE id = p_mode_id;
    allocation := jsonb_build_array(jsonb_build_object('group_key','main','reason','Main transport','mode_id',p_mode_id,'mode_name',main_mode,'items',main_items,'transport_fee',total_fee)) || allocation;
  ELSE
    main_charge := jsonb_build_object('available',true,'mode_id',p_mode_id,'mode_name','No main transport','delivery_mode','calculated','distance_cost',0,'weight_cost',0,'volume_cost',0,'legacy_quantity_cost',0,'quantity_range_fee',0,'unit_quantities','{}'::jsonb,'base_fee',0,'handling_fee',0,'per_trip_fee',0,'additional_fee_total',0,'additional_fees','[]'::jsonb,'transport_fee',0,'trip_count',0,'weight_kg',0,'volume_liters',0,'free_delivery',false);
  END IF;
  FOR group_record IN SELECT key, value FROM jsonb_each(secondary) LOOP
    group_key := group_record.key; group_items := group_record.value;
    selected_mode := (group_meta->group_key->>'mode_id')::uuid;
    reason := group_meta->group_key->>'reason';
    allocation := allocation || jsonb_build_array(jsonb_build_object('group_key',group_key,'reason',reason,'mode_id',selected_mode,'items',group_items));
    child_charge := public.calculate_transport_charge(selected_mode,p_market_id,p_distance_km,p_subtotal,group_items);
    IF NOT COALESCE((child_charge->>'available')::boolean,false) THEN
      RETURN jsonb_build_object('available',false,'mode_id',p_mode_id,'mode_name',main_mode,'message',COALESCE(child_charge->>'message','No suitable additional transport is available'));
    END IF;
    total_fee := total_fee + COALESCE((child_charge->>'transport_fee')::integer,0);
    allocation := jsonb_set(allocation, ARRAY[(SELECT (ord-1)::text FROM jsonb_array_elements(allocation) WITH ORDINALITY x(value,ord) WHERE value->>'group_key'=group_key LIMIT 1)],
      (SELECT value || jsonb_build_object('mode_name',child_charge->>'mode_name','transport_fee',(child_charge->>'transport_fee')::integer,'trip_count',(child_charge->>'trip_count')::integer) FROM jsonb_array_elements(allocation) WHERE value->>'group_key'=group_key LIMIT 1), false);
  END LOOP;
  result := main_charge || jsonb_build_object('transport_fee',total_fee,'main_transport_fee',COALESCE((main_charge->>'transport_fee')::integer,0),'additional_transports',allocation,'allocation_version',1);
  RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.calculate_transport_allocation(uuid,text,numeric,integer,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_transport_allocation(uuid,text,numeric,integer,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.get_transport_options(
  p_market_id text, p_quote_id uuid, p_subtotal integer, p_cart_snapshot jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q public.delivery_quotes%ROWTYPE; result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO q FROM public.delivery_quotes WHERE id=p_quote_id AND user_id=auth.uid() AND market_id=p_market_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid delivery quote'; END IF;
  IF q.created_at < now()-interval '2 hours' THEN RAISE EXCEPTION 'Delivery quote expired; please recalculate'; END IF;
  SELECT COALESCE(jsonb_agg(public.calculate_transport_allocation(m.id,p_market_id,q.distance_km,p_subtotal,p_cart_snapshot) ORDER BY m.name),'[]'::jsonb)
  INTO result FROM public.transport_modes m WHERE m.active;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.get_transport_options(text,uuid,integer,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_transport_options(text,uuid,integer,jsonb) TO authenticated;

DO $$ DECLARE definition text; updated text;
BEGIN
  SELECT pg_get_functiondef('public.validate_order_pricing()'::regprocedure) INTO definition;
  updated := replace(definition,
    'charge := public.calculate_transport_charge(NEW.transport_mode_id, NEW.market_id, q.distance_km, sub, NEW.cart_snapshot);',
    'charge := public.calculate_transport_allocation(NEW.transport_mode_id, NEW.market_id, q.distance_km, sub, NEW.cart_snapshot);');
  IF updated = definition THEN RAISE EXCEPTION 'Could not connect order validation to product transport allocation'; END IF;
  EXECUTE updated;
END $$;

NOTIFY pgrst, 'reload schema';
