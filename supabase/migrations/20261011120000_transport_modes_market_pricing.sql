-- Extend the existing platform delivery calculation with selectable transport
-- modes and market overrides. Existing platform_fees values seed the default.
CREATE TABLE public.transport_modes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (length(trim(name)) BETWEEN 1 AND 80),
  active boolean NOT NULL DEFAULT true,
  legacy_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.transport_mode_pricing (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mode_id uuid NOT NULL REFERENCES public.transport_modes(id) ON DELETE CASCADE,
  market_id uuid REFERENCES public.markets(id) ON DELETE CASCADE,
  delivery_mode text NOT NULL DEFAULT 'calculated' CHECK (delivery_mode IN ('calculated','negotiable')),
  base_fee integer NOT NULL DEFAULT 0 CHECK (base_fee BETWEEN 0 AND 100000000),
  base_distance_km numeric NOT NULL DEFAULT 0 CHECK (base_distance_km BETWEEN 0 AND 1000000),
  distance_fee_per_km integer NOT NULL DEFAULT 0 CHECK (distance_fee_per_km BETWEEN 0 AND 100000000),
  weight_fee_per_kg integer NOT NULL DEFAULT 0 CHECK (weight_fee_per_kg BETWEEN 0 AND 100000000),
  volume_fee_per_liter integer NOT NULL DEFAULT 0 CHECK (volume_fee_per_liter BETWEEN 0 AND 100000000),
  max_weight_kg numeric CHECK (max_weight_kg IS NULL OR max_weight_kg BETWEEN 0.0001 AND 1000000),
  max_volume_liters numeric CHECK (max_volume_liters IS NULL OR max_volume_liters BETWEEN 0.0001 AND 1000000),
  free_delivery_threshold integer NOT NULL DEFAULT 0 CHECK (free_delivery_threshold BETWEEN 0 AND 100000000),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX transport_mode_pricing_global_unique
  ON public.transport_mode_pricing(mode_id) WHERE market_id IS NULL;
CREATE UNIQUE INDEX transport_mode_pricing_market_unique
  ON public.transport_mode_pricing(mode_id, market_id) WHERE market_id IS NOT NULL;
CREATE INDEX transport_mode_pricing_market_active_idx
  ON public.transport_mode_pricing(market_id, active);
CREATE UNIQUE INDEX transport_modes_single_legacy_default ON public.transport_modes(legacy_default) WHERE legacy_default;

ALTER TABLE public.transport_modes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transport_mode_pricing ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.transport_modes, public.transport_mode_pricing TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.transport_modes, public.transport_mode_pricing TO authenticated;
GRANT ALL ON public.transport_modes, public.transport_mode_pricing TO service_role;
CREATE POLICY "Anyone can read transport modes" ON public.transport_modes FOR SELECT USING (true);
CREATE POLICY "Admins manage transport modes" ON public.transport_modes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Anyone can read transport pricing" ON public.transport_mode_pricing FOR SELECT USING (true);
CREATE POLICY "Admins manage transport pricing" ON public.transport_mode_pricing FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_transport_modes_updated BEFORE UPDATE ON public.transport_modes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_transport_mode_pricing_updated BEFORE UPDATE ON public.transport_mode_pricing
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.orders ADD COLUMN transport_mode_id uuid REFERENCES public.transport_modes(id) ON DELETE RESTRICT;

-- Preserve current global prices and delivery mode without changing existing orders.
DO $$
DECLARE
  pf public.platform_fees%ROWTYPE;
  v_mode_id uuid;
BEGIN
  SELECT * INTO pf FROM public.platform_fees ORDER BY created_at LIMIT 1;
  IF NOT FOUND THEN RETURN; END IF;
  INSERT INTO public.transport_modes(name, active, legacy_default) VALUES ('Standard delivery', true, true)
    ON CONFLICT (name) DO UPDATE SET active = true, legacy_default = true
    RETURNING id INTO v_mode_id;
  INSERT INTO public.transport_mode_pricing(
    mode_id, delivery_mode, base_fee, base_distance_km, distance_fee_per_km, free_delivery_threshold, active
  ) VALUES (
    v_mode_id, COALESCE(pf.delivery_mode, 'calculated'), COALESCE(pf.delivery_base_price, 1500),
    COALESCE(pf.delivery_base_km, 3), COALESCE(pf.delivery_extra_per_km, 300),
    COALESCE(pf.free_delivery_threshold, 0), true
  ) ON CONFLICT (mode_id) WHERE market_id IS NULL DO NOTHING;
END $$;

-- Keep the legacy global settings and the migrated default mode synchronized
-- in either admin screen, within the same database transaction.
CREATE OR REPLACE FUNCTION public.sync_legacy_default_from_platform_fees()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE default_mode_id uuid;
BEGIN
  SELECT id INTO default_mode_id FROM transport_modes WHERE legacy_default LIMIT 1;
  IF default_mode_id IS NULL THEN RETURN NEW; END IF;
  UPDATE transport_mode_pricing SET
    delivery_mode = COALESCE(NEW.delivery_mode, 'calculated'),
    base_fee = COALESCE(NEW.delivery_base_price, 1500),
    base_distance_km = COALESCE(NEW.delivery_base_km, 3),
    distance_fee_per_km = COALESCE(NEW.delivery_extra_per_km, 300),
    free_delivery_threshold = COALESCE(NEW.free_delivery_threshold, 0)
  WHERE mode_id = default_mode_id AND market_id IS NULL AND (
    delivery_mode IS DISTINCT FROM COALESCE(NEW.delivery_mode, 'calculated') OR
    base_fee IS DISTINCT FROM COALESCE(NEW.delivery_base_price, 1500) OR
    base_distance_km IS DISTINCT FROM COALESCE(NEW.delivery_base_km, 3) OR
    distance_fee_per_km IS DISTINCT FROM COALESCE(NEW.delivery_extra_per_km, 300) OR
    free_delivery_threshold IS DISTINCT FROM COALESCE(NEW.free_delivery_threshold, 0)
  );
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.sync_platform_fees_from_legacy_default()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.market_id IS NOT NULL OR NOT EXISTS (
    SELECT 1 FROM transport_modes WHERE id = NEW.mode_id AND legacy_default
  ) THEN RETURN NEW; END IF;
  UPDATE platform_fees SET
    delivery_mode = NEW.delivery_mode,
    delivery_base_price = NEW.base_fee,
    delivery_base_km = NEW.base_distance_km,
    delivery_extra_per_km = NEW.distance_fee_per_km,
    free_delivery_threshold = NEW.free_delivery_threshold
  WHERE id = (SELECT id FROM platform_fees ORDER BY created_at LIMIT 1) AND (
    delivery_mode IS DISTINCT FROM NEW.delivery_mode OR
    delivery_base_price IS DISTINCT FROM NEW.base_fee OR
    delivery_base_km IS DISTINCT FROM NEW.base_distance_km OR
    delivery_extra_per_km IS DISTINCT FROM NEW.distance_fee_per_km OR
    free_delivery_threshold IS DISTINCT FROM NEW.free_delivery_threshold
  );
  RETURN NEW;
END $$;

CREATE TRIGGER trg_sync_default_transport_from_platform_fees
  AFTER UPDATE OF delivery_mode, delivery_base_price, delivery_base_km, delivery_extra_per_km, free_delivery_threshold
  ON public.platform_fees FOR EACH ROW EXECUTE FUNCTION public.sync_legacy_default_from_platform_fees();
CREATE TRIGGER trg_sync_platform_fees_from_default_transport
  AFTER UPDATE OF delivery_mode, base_fee, base_distance_km, distance_fee_per_km, free_delivery_threshold
  ON public.transport_mode_pricing FOR EACH ROW EXECUTE FUNCTION public.sync_platform_fees_from_legacy_default();

-- Shared authoritative calculation for checkout previews and order insertion.
CREATE OR REPLACE FUNCTION public.calculate_transport_charge(
  p_mode_id uuid, p_market_id text, p_distance_km numeric,
  p_subtotal integer, p_cart_snapshot jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  mode_row public.transport_modes%ROWTYPE;
  pricing public.transport_mode_pricing%ROWTYPE;
  weight_kg numeric := 0;
  volume_liters numeric := 0;
  item jsonb;
  unit_name text;
  unit_qty numeric;
  qty numeric;
  legacy_qty numeric := 0;
  unknown_weight boolean := false;
  unknown_volume boolean := false;
  legacy_quantity_charge integer := 0;
  distance_charge numeric := 0;
  weight_charge numeric := 0;
  volume_charge numeric := 0;
  total_charge numeric := 0;
  free_delivery boolean := false;
BEGIN
  SELECT * INTO mode_row FROM public.transport_modes WHERE id = p_mode_id AND active;
  IF NOT FOUND THEN RETURN jsonb_build_object('available', false, 'mode_id', p_mode_id, 'message', 'This transport option is no longer available'); END IF;

  SELECT * INTO pricing FROM public.transport_mode_pricing
    WHERE mode_id = p_mode_id AND market_id = p_market_id::uuid AND active;
  IF NOT FOUND THEN
    SELECT * INTO pricing FROM public.transport_mode_pricing WHERE mode_id = p_mode_id AND market_id IS NULL AND active;
  END IF;
  IF NOT FOUND THEN RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'No active price is configured for this transport option'); END IF;

  FOR item IN SELECT value FROM jsonb_array_elements(COALESCE(p_cart_snapshot, '[]'::jsonb)) LOOP
    IF COALESCE(item->>'variation_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'Cart item details must be refreshed before checkout');
    END IF;
    SELECT lower(trim(v.unit)), v.quantity INTO unit_name, unit_qty
      FROM public.product_variations v WHERE v.id = (item->>'variation_id')::uuid;
    IF NOT FOUND THEN RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'A cart item is no longer available'); END IF;
    unit_qty := GREATEST(COALESCE(unit_qty, 0), 0);
    qty := GREATEST(COALESCE((item->>'quantity')::numeric, 0), 0);
    legacy_qty := legacy_qty + GREATEST(unit_qty, 0) * qty;
    IF unit_name IN ('kg','kilogram','kilograms') THEN
      weight_kg := weight_kg + unit_qty * qty; unknown_volume := true;
    ELSIF unit_name IN ('g','gram','grams') THEN
      weight_kg := weight_kg + unit_qty * qty / 1000; unknown_volume := true;
    ELSIF unit_name IN ('l','liter','liters','litre','litres') THEN
      volume_liters := volume_liters + unit_qty * qty; unknown_weight := true;
    ELSIF unit_name IN ('ml','milliliter','milliliters','millilitre','millilitres') THEN
      volume_liters := volume_liters + unit_qty * qty / 1000; unknown_weight := true;
    ELSE unknown_weight := true; unknown_volume := true;
    END IF;
  END LOOP;

  IF (unknown_weight AND (pricing.max_weight_kg IS NOT NULL OR pricing.weight_fee_per_kg > 0))
    OR (unknown_volume AND (pricing.max_volume_liters IS NOT NULL OR pricing.volume_fee_per_liter > 0)) THEN
    RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'This transport option requires measurable item weight or volume');
  END IF;

  IF (pricing.max_weight_kg IS NOT NULL AND weight_kg > pricing.max_weight_kg)
    OR (pricing.max_volume_liters IS NOT NULL AND volume_liters > pricing.max_volume_liters) THEN
    RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'This order exceeds the selected vehicle capacity',
      'weight_kg', weight_kg, 'volume_liters', volume_liters);
  END IF;

  IF pricing.delivery_mode = 'calculated' THEN
    distance_charge := pricing.base_fee + round(GREATEST(COALESCE(p_distance_km, 0) - pricing.base_distance_km, 0) * pricing.distance_fee_per_km)::integer;
    weight_charge := round(weight_kg * pricing.weight_fee_per_kg)::integer;
    volume_charge := round(volume_liters * pricing.volume_fee_per_liter)::integer;
    -- Preserve legacy quantity-tier surcharges, now calculated only on the server.
    SELECT COALESCE(r.extra_cost, 0) INTO legacy_quantity_charge
      FROM public.transport_quantity_rules r
      WHERE legacy_qty >= r.min_qty AND legacy_qty <= r.max_qty
      ORDER BY r.min_qty LIMIT 1;
    legacy_quantity_charge := COALESCE(legacy_quantity_charge, 0);
    total_charge := distance_charge + weight_charge + volume_charge + legacy_quantity_charge;
    IF total_charge > 2147483647 THEN
      RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'The calculated transport charge exceeds the supported order amount');
    END IF;
    IF pricing.free_delivery_threshold > 0 AND p_subtotal >= pricing.free_delivery_threshold THEN
      distance_charge := 0; weight_charge := 0; volume_charge := 0; legacy_quantity_charge := 0; total_charge := 0;
      free_delivery := true;
    END IF;
  END IF;
  RETURN jsonb_build_object('available', true, 'mode_id', mode_row.id, 'mode_name', mode_row.name,
    'delivery_mode', pricing.delivery_mode, 'distance_cost', distance_charge,
    'weight_cost', weight_charge, 'volume_cost', volume_charge, 'legacy_quantity_cost', legacy_quantity_charge, 'transport_fee', total_charge,
    'weight_kg', weight_kg, 'volume_liters', volume_liters, 'free_delivery', free_delivery);
END $$;

CREATE OR REPLACE FUNCTION public.get_transport_options(
  p_market_id text, p_quote_id uuid, p_subtotal integer, p_cart_snapshot jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  q public.delivery_quotes%ROWTYPE;
  result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO q FROM public.delivery_quotes
    WHERE id = p_quote_id AND user_id = auth.uid() AND market_id = p_market_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid delivery quote'; END IF;
  IF q.created_at < now() - interval '2 hours' THEN RAISE EXCEPTION 'Delivery quote expired; please recalculate'; END IF;
  SELECT COALESCE(jsonb_agg(public.calculate_transport_charge(m.id, p_market_id, q.distance_km,
      p_subtotal, p_cart_snapshot) ORDER BY m.name), '[]'::jsonb)
    INTO result FROM public.transport_modes m WHERE m.active;
  RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.calculate_transport_charge(uuid,text,numeric,integer,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_transport_charge(uuid,text,numeric,integer,jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.get_transport_options(text,uuid,integer,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_transport_options(text,uuid,integer,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.validate_order_pricing()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  pf RECORD; q RECORD; m RECORD; f RECORD; charge jsonb;
  is_delivery boolean; sub integer := 0; fees jsonb := '[]'::jsonb;
  fees_total integer := 0; packing integer := 0; dist_cost integer := 0; quantity_cost integer := 0;
BEGIN
  is_delivery := COALESCE(NEW.fulfillment_type,'deliver_self') IN ('deliver_self','deliver_other');
  IF NEW.fulfillment_type = 'call_pickup' THEN RAISE EXCEPTION 'This delivery option is no longer available'; END IF;
  SELECT COALESCE(SUM((e->>'unit_price')::numeric * (e->>'quantity')::numeric),0)::integer INTO sub
    FROM jsonb_array_elements(COALESCE(NEW.cart_snapshot,'[]'::jsonb)) e;
  NEW.subtotal := sub;
  FOR f IN SELECT * FROM order_fee_types WHERE active ORDER BY sort_order, name LOOP
    IF f.applies_to = 'delivery_only' AND NOT is_delivery THEN CONTINUE; END IF;
    fees := fees || jsonb_build_object('code', f.code, 'name', f.name, 'amount', f.amount);
    fees_total := fees_total + f.amount;
    IF f.code = 'packing' THEN packing := packing + f.amount; END IF;
  END LOOP;
  NEW.extra_fees := fees; NEW.extra_fees_total := fees_total; NEW.packing_fee := packing;
  SELECT lat, lng INTO m FROM markets WHERE id::text = NEW.market_id;
  IF FOUND THEN NEW.market_lat := m.lat; NEW.market_lng := m.lng; END IF;
  SELECT * INTO pf FROM platform_fees LIMIT 1;
  -- Older clients have no mode selector. Resolve their calculated-delivery
  -- requests to the migrated default mode so they use the same calculator.
  IF is_delivery AND NEW.transport_mode_id IS NULL AND COALESCE(pf.delivery_mode,'calculated') <> 'negotiable' THEN
    SELECT id INTO NEW.transport_mode_id FROM transport_modes WHERE legacy_default AND active;
    IF NOT FOUND THEN RAISE EXCEPTION 'No active transport option is configured'; END IF;
  END IF;
  IF is_delivery THEN
    IF NEW.delivery_lat IS NOT NULL AND NEW.delivery_lng IS NOT NULL THEN
      NEW.google_maps_location_url := 'https://www.google.com/maps/search/?api=1&query=' || NEW.delivery_lat::text || ',' || NEW.delivery_lng::text;
    END IF;
    IF NEW.transport_mode_id IS NOT NULL THEN
      IF NEW.delivery_quote_id IS NULL THEN RAISE EXCEPTION 'Delivery distance has not been calculated'; END IF;
      SELECT * INTO q FROM delivery_quotes WHERE id = NEW.delivery_quote_id AND user_id = NEW.user_id AND market_id = NEW.market_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'Invalid delivery quote'; END IF;
      IF q.created_at < now() - interval '2 hours' THEN RAISE EXCEPTION 'Delivery quote expired; please recalculate'; END IF;
      IF abs(q.dest_lat - NEW.delivery_lat) > 0.00001 OR abs(q.dest_lng - NEW.delivery_lng) > 0.00001 THEN
        RAISE EXCEPTION 'Delivery location changed; please recalculate';
      END IF;
      NEW.delivery_distance_km := q.distance_km; NEW.estimated_delivery_minutes := q.duration_minutes;
      charge := public.calculate_transport_charge(NEW.transport_mode_id, NEW.market_id, q.distance_km, sub, NEW.cart_snapshot);
      IF NOT COALESCE((charge->>'available')::boolean, false) THEN
        RAISE EXCEPTION '%', COALESCE(charge->>'message', 'Selected transport option is unavailable');
      END IF;
      NEW.distance_cost := COALESCE((charge->>'distance_cost')::integer, 0);
      NEW.quantity_fee := COALESCE((charge->>'weight_cost')::integer, 0) + COALESCE((charge->>'volume_cost')::integer, 0)
        + COALESCE((charge->>'legacy_quantity_cost')::integer, 0);
      NEW.transport_fee := COALESCE((charge->>'transport_fee')::integer, 0);
    ELSIF COALESCE(pf.delivery_mode,'calculated') <> 'negotiable' THEN
      RAISE EXCEPTION 'No active transport option is configured';
    ELSE NEW.distance_cost := 0; NEW.quantity_fee := 0; NEW.transport_fee := 0;
    END IF;
  ELSE
    NEW.distance_cost := 0; NEW.quantity_fee := 0; NEW.transport_fee := 0; NEW.delivery_quote_id := NULL; NEW.transport_mode_id := NULL;
  END IF;
  IF NEW.total < sub + NEW.transport_fee + fees_total THEN
    RAISE EXCEPTION 'Order total is out of date; please review your checkout (expected at least %)', sub + NEW.transport_fee + fees_total;
  END IF;
  IF NEW.payment_amount IS NOT NULL AND NEW.payment_amount <> NEW.total THEN RAISE EXCEPTION 'Payment amount must equal the order total'; END IF;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.validate_order_pricing() FROM PUBLIC, anon, authenticated;

-- Make the new tables and RPC visible to PostgREST when this migration is applied.
NOTIFY pgrst, 'reload schema';
