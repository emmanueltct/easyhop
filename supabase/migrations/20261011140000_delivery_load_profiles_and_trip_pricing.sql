-- Extend the existing authoritative calculator with variation shipping profiles,
-- configurable fees, capacity-based trips, and an immutable order breakdown.
ALTER TABLE public.transport_mode_pricing
  ADD COLUMN minimum_delivery_fee integer NOT NULL DEFAULT 0 CHECK (minimum_delivery_fee BETWEEN 0 AND 100000000),
  ADD COLUMN maximum_delivery_fee integer CHECK (maximum_delivery_fee IS NULL OR maximum_delivery_fee BETWEEN 0 AND 100000000),
  ADD COLUMN handling_fee integer NOT NULL DEFAULT 0 CHECK (handling_fee BETWEEN 0 AND 100000000),
  ADD COLUMN per_trip_fee integer NOT NULL DEFAULT 0 CHECK (per_trip_fee BETWEEN 0 AND 100000000),
  ADD COLUMN allow_multiple_trips boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT transport_mode_pricing_fee_bounds CHECK (maximum_delivery_fee IS NULL OR maximum_delivery_fee >= minimum_delivery_fee);

CREATE TABLE public.product_shipping_profiles (
  variation_id uuid PRIMARY KEY REFERENCES public.product_variations(id) ON DELETE CASCADE,
  weight_kg_per_unit numeric CHECK (weight_kg_per_unit IS NULL OR weight_kg_per_unit BETWEEN 0 AND 1000000),
  volume_liters_per_unit numeric CHECK (volume_liters_per_unit IS NULL OR volume_liters_per_unit BETWEEN 0 AND 1000000),
  handling_fee integer NOT NULL DEFAULT 0 CHECK (handling_fee BETWEEN 0 AND 100000000),
  handling_category text CHECK (handling_category IS NULL OR length(handling_category) <= 80),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (weight_kg_per_unit IS NOT NULL OR volume_liters_per_unit IS NOT NULL OR handling_category IS NOT NULL OR handling_fee > 0)
);
ALTER TABLE public.product_shipping_profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.product_shipping_profiles TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.product_shipping_profiles TO authenticated;
GRANT ALL ON public.product_shipping_profiles TO service_role;
CREATE POLICY "Anyone can read shipping profiles" ON public.product_shipping_profiles FOR SELECT USING (true);
CREATE POLICY "Admins manage shipping profiles" ON public.product_shipping_profiles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_product_shipping_profiles_updated BEFORE UPDATE ON public.product_shipping_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.transport_additional_fees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL CHECK (length(trim(code)) BETWEEN 1 AND 60),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  mode_id uuid REFERENCES public.transport_modes(id) ON DELETE CASCADE,
  market_id uuid REFERENCES public.markets(id) ON DELETE CASCADE,
  amount integer NOT NULL CHECK (amount BETWEEN 0 AND 100000000),
  minimum_distance_km numeric NOT NULL DEFAULT 0 CHECK (minimum_distance_km BETWEEN 0 AND 1000000),
  maximum_distance_km numeric CHECK (maximum_distance_km IS NULL OR maximum_distance_km BETWEEN 0 AND 1000000),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (code, mode_id, market_id),
  CHECK (maximum_distance_km IS NULL OR maximum_distance_km >= minimum_distance_km)
);
CREATE INDEX transport_additional_fees_scope_idx ON public.transport_additional_fees(market_id, mode_id, active);
CREATE UNIQUE INDEX transport_additional_fees_global_code_unique ON public.transport_additional_fees(code) WHERE market_id IS NULL AND mode_id IS NULL;
CREATE UNIQUE INDEX transport_additional_fees_mode_code_unique ON public.transport_additional_fees(code, mode_id) WHERE market_id IS NULL AND mode_id IS NOT NULL;
CREATE UNIQUE INDEX transport_additional_fees_market_code_unique ON public.transport_additional_fees(code, market_id) WHERE market_id IS NOT NULL AND mode_id IS NULL;
CREATE UNIQUE INDEX transport_additional_fees_market_mode_code_unique ON public.transport_additional_fees(code, mode_id, market_id) WHERE market_id IS NOT NULL AND mode_id IS NOT NULL;
ALTER TABLE public.transport_additional_fees ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.transport_additional_fees TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.transport_additional_fees TO authenticated;
GRANT ALL ON public.transport_additional_fees TO service_role;
CREATE POLICY "Anyone can read transport additional fees" ON public.transport_additional_fees FOR SELECT USING (true);
CREATE POLICY "Admins manage transport additional fees" ON public.transport_additional_fees FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_transport_additional_fees_updated BEFORE UPDATE ON public.transport_additional_fees
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.orders ADD COLUMN delivery_pricing_breakdown jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.calculate_transport_charge(
  p_mode_id uuid, p_market_id text, p_distance_km numeric,
  p_subtotal integer, p_cart_snapshot jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  mode_row public.transport_modes%ROWTYPE;
  pricing public.transport_mode_pricing%ROWTYPE;
  item jsonb;
  variation public.product_variations%ROWTYPE;
  profile public.product_shipping_profiles%ROWTYPE;
  unit_name text;
  unit_quantity numeric;
  weight_kg numeric := 0;
  volume_liters numeric := 0;
  trips integer := 1;
  trips_by_weight integer := 1;
  trips_by_volume integer := 1;
  unknown_weight boolean := false;
  unknown_volume boolean := false;
  legacy_qty numeric := 0;
  qty numeric;
  handling_total numeric := 0;
  legacy_quantity_charge integer := 0;
  distance_charge numeric := 0;
  weight_charge numeric := 0;
  volume_charge numeric := 0;
  additional_total numeric := 0;
  extra_breakdown jsonb := '[]'::jsonb;
  raw_fee numeric := 0;
  final_fee integer := 0;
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
    SELECT * INTO variation FROM public.product_variations WHERE id = (item->>'variation_id')::uuid;
    IF NOT FOUND THEN RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'A cart item is no longer available'); END IF;
    qty := GREATEST(COALESCE((item->>'quantity')::numeric, 0), 0);
    IF qty = 0 THEN RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'Cart quantities must be positive'); END IF;
    unit_name := lower(trim(variation.unit));
    unit_quantity := GREATEST(COALESCE(variation.quantity, 0), 0);
    legacy_qty := legacy_qty + GREATEST(COALESCE(variation.quantity, 0), 0) * qty;
    SELECT * INTO profile FROM public.product_shipping_profiles WHERE variation_id = variation.id;
    IF FOUND THEN
      IF profile.weight_kg_per_unit IS NOT NULL THEN weight_kg := weight_kg + profile.weight_kg_per_unit * qty;
      ELSIF unit_name IN ('kg','kilogram','kilograms') THEN weight_kg := weight_kg + unit_quantity * qty;
      ELSIF unit_name IN ('g','gram','grams') THEN weight_kg := weight_kg + unit_quantity * qty / 1000;
      ELSE unknown_weight := true; END IF;
      IF profile.volume_liters_per_unit IS NOT NULL THEN volume_liters := volume_liters + profile.volume_liters_per_unit * qty;
      ELSIF unit_name IN ('l','liter','liters','litre','litres') THEN volume_liters := volume_liters + unit_quantity * qty;
      ELSIF unit_name IN ('ml','milliliter','milliliters','millilitre','millilitres') THEN volume_liters := volume_liters + unit_quantity * qty / 1000;
      ELSE unknown_volume := true; END IF;
      handling_total := handling_total + profile.handling_fee * qty;
    ELSE
      IF unit_name IN ('kg','kilogram','kilograms') THEN weight_kg := weight_kg + unit_quantity * qty; unknown_volume := true;
      ELSIF unit_name IN ('g','gram','grams') THEN weight_kg := weight_kg + unit_quantity * qty / 1000; unknown_volume := true;
      ELSIF unit_name IN ('l','liter','liters','litre','litres') THEN volume_liters := volume_liters + unit_quantity * qty; unknown_weight := true;
      ELSIF unit_name IN ('ml','milliliter','milliliters','millilitre','millilitres') THEN volume_liters := volume_liters + unit_quantity * qty / 1000; unknown_weight := true;
      ELSE unknown_weight := true; unknown_volume := true;
      END IF;
    END IF;
  END LOOP;

  IF (unknown_weight AND (pricing.max_weight_kg IS NOT NULL OR pricing.weight_fee_per_kg > 0))
    OR (unknown_volume AND (pricing.max_volume_liters IS NOT NULL OR pricing.volume_fee_per_liter > 0)) THEN
    RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'Complete the shipping profile for this item to use this transport option');
  END IF;

  IF pricing.max_weight_kg IS NOT NULL THEN trips_by_weight := LEAST(ceil(weight_kg / pricing.max_weight_kg), 1001)::integer; END IF;
  IF pricing.max_volume_liters IS NOT NULL THEN trips_by_volume := LEAST(ceil(volume_liters / pricing.max_volume_liters), 1001)::integer; END IF;
  trips := GREATEST(trips_by_weight, trips_by_volume, 1);
  IF trips > 1000 THEN
    RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name,
      'message', 'The required number of vehicle trips exceeds the supported limit', 'weight_kg', weight_kg, 'volume_liters', volume_liters, 'required_trips', trips);
  END IF;
  IF trips > 1 AND NOT pricing.allow_multiple_trips THEN
    RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name,
      'message', 'This order exceeds vehicle capacity and multiple trips are not enabled', 'weight_kg', weight_kg, 'volume_liters', volume_liters, 'required_trips', trips);
  END IF;

  IF pricing.delivery_mode = 'calculated' THEN
    distance_charge := round(GREATEST(COALESCE(p_distance_km, 0), 0) * pricing.distance_fee_per_km * trips);
    weight_charge := round(weight_kg * pricing.weight_fee_per_kg);
    volume_charge := round(volume_liters * pricing.volume_fee_per_liter);
    SELECT COALESCE(r.extra_cost, 0) INTO legacy_quantity_charge FROM public.transport_quantity_rules r
      WHERE legacy_qty >= r.min_qty AND legacy_qty <= r.max_qty ORDER BY r.min_qty LIMIT 1;
    legacy_quantity_charge := COALESCE(legacy_quantity_charge, 0);
    SELECT COALESCE(sum(scoped.amount), 0), COALESCE(jsonb_agg(jsonb_build_object('code', scoped.code, 'name', scoped.name, 'amount', scoped.amount)), '[]'::jsonb)
      INTO additional_total, extra_breakdown
      FROM (
        SELECT DISTINCT ON (fee.code) fee.code, fee.name, fee.amount, fee.minimum_distance_km, fee.maximum_distance_km
        FROM public.transport_additional_fees fee
        WHERE fee.active AND (fee.mode_id IS NULL OR fee.mode_id = mode_row.id)
          AND (fee.market_id IS NULL OR fee.market_id = p_market_id::uuid)
        ORDER BY fee.code, (fee.market_id IS NOT NULL) DESC, (fee.mode_id IS NOT NULL) DESC
      ) scoped
      WHERE COALESCE(p_distance_km, 0) >= scoped.minimum_distance_km
        AND (scoped.maximum_distance_km IS NULL OR COALESCE(p_distance_km, 0) <= scoped.maximum_distance_km);
    raw_fee := pricing.base_fee + distance_charge + weight_charge + volume_charge + legacy_quantity_charge
      + pricing.handling_fee + handling_total + pricing.per_trip_fee * trips + additional_total;
    IF distance_charge > 2147483647 OR weight_charge > 2147483647 OR volume_charge > 2147483647
      OR legacy_quantity_charge + handling_total + pricing.handling_fee + pricing.per_trip_fee * trips + additional_total > 2147483647 THEN
      RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'The calculated transport charge exceeds the supported order amount');
    END IF;
    IF pricing.free_delivery_threshold > 0 AND p_subtotal >= pricing.free_delivery_threshold THEN
      raw_fee := 0; distance_charge := 0; weight_charge := 0; volume_charge := 0;
      legacy_quantity_charge := 0; handling_total := 0; additional_total := 0; extra_breakdown := '[]'::jsonb;
      free_delivery := true;
    END IF;
    IF free_delivery THEN final_fee := 0;
    ELSE
      IF pricing.maximum_delivery_fee IS NULL AND GREATEST(raw_fee, pricing.minimum_delivery_fee) > 2147483647 THEN
        RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'The calculated transport charge exceeds the supported order amount');
      END IF;
      final_fee := round(GREATEST(raw_fee, pricing.minimum_delivery_fee))::integer;
      IF pricing.maximum_delivery_fee IS NOT NULL THEN final_fee := LEAST(final_fee, pricing.maximum_delivery_fee); END IF;
    END IF;
  END IF;
  RETURN jsonb_build_object('available', true, 'mode_id', mode_row.id, 'mode_name', mode_row.name,
    'delivery_mode', pricing.delivery_mode, 'distance_cost', distance_charge,
    'weight_cost', weight_charge, 'volume_cost', volume_charge, 'legacy_quantity_cost', legacy_quantity_charge,
    'base_fee', pricing.base_fee, 'handling_fee', pricing.handling_fee + handling_total,
    'per_trip_fee', pricing.per_trip_fee * trips, 'additional_fees', extra_breakdown,
    'additional_fee_total', additional_total, 'transport_fee', final_fee, 'trip_count', trips,
    'weight_kg', weight_kg, 'volume_liters', volume_liters, 'free_delivery', free_delivery);
END $$;

-- The order trigger recalculates from the owner-bound quote and current persisted
-- variation profiles. Store a snapshot breakdown so later configuration edits
-- cannot change the agreed historical fee.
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
  IF is_delivery AND NEW.transport_mode_id IS NULL AND COALESCE(pf.delivery_mode,'calculated') <> 'negotiable' THEN
    SELECT id INTO NEW.transport_mode_id FROM transport_modes WHERE legacy_default AND active;
    IF NOT FOUND THEN RAISE EXCEPTION 'No active transport option is configured'; END IF;
  END IF;
  IF is_delivery THEN
    IF NEW.delivery_lat IS NULL OR NEW.delivery_lng IS NULL THEN RAISE EXCEPTION 'A valid delivery location is required'; END IF;
    NEW.google_maps_location_url := 'https://www.google.com/maps/search/?api=1&query=' || NEW.delivery_lat::text || ',' || NEW.delivery_lng::text;
    IF NEW.transport_mode_id IS NOT NULL THEN
      IF NEW.delivery_quote_id IS NULL THEN RAISE EXCEPTION 'Delivery distance has not been calculated'; END IF;
      SELECT * INTO q FROM delivery_quotes WHERE id = NEW.delivery_quote_id AND user_id = NEW.user_id AND market_id = NEW.market_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'Invalid delivery quote'; END IF;
      IF q.created_at < now() - interval '2 hours' THEN RAISE EXCEPTION 'Delivery quote expired; please recalculate'; END IF;
      IF abs(q.dest_lat - NEW.delivery_lat) > 0.00001 OR abs(q.dest_lng - NEW.delivery_lng) > 0.00001 THEN RAISE EXCEPTION 'Delivery location changed; please recalculate'; END IF;
      IF m.lat IS NULL OR m.lng IS NULL OR abs(q.origin_lat - m.lat) > 0.00001 OR abs(q.origin_lng - m.lng) > 0.00001 THEN RAISE EXCEPTION 'Market location changed; please recalculate delivery'; END IF;
      NEW.delivery_distance_km := q.distance_km; NEW.estimated_delivery_minutes := q.duration_minutes;
      charge := public.calculate_transport_charge(NEW.transport_mode_id, NEW.market_id, q.distance_km, sub, NEW.cart_snapshot);
      IF NOT COALESCE((charge->>'available')::boolean, false) THEN RAISE EXCEPTION '%', COALESCE(charge->>'message', 'Selected transport option is unavailable'); END IF;
      NEW.distance_cost := COALESCE((charge->>'distance_cost')::integer, 0);
      NEW.quantity_fee := COALESCE((charge->>'weight_cost')::integer, 0) + COALESCE((charge->>'volume_cost')::integer, 0) + COALESCE((charge->>'legacy_quantity_cost')::integer, 0);
      NEW.transport_fee := COALESCE((charge->>'transport_fee')::integer, 0);
      NEW.delivery_pricing_breakdown := charge || jsonb_build_object('distance_km', q.distance_km, 'market_id', NEW.market_id, 'quoted_at', q.created_at);
    ELSIF COALESCE(pf.delivery_mode,'calculated') <> 'negotiable' THEN RAISE EXCEPTION 'No active transport option is configured';
    ELSE NEW.distance_cost := 0; NEW.quantity_fee := 0; NEW.transport_fee := 0; NEW.delivery_pricing_breakdown := '{}'::jsonb;
    END IF;
  ELSE
    NEW.distance_cost := 0; NEW.quantity_fee := 0; NEW.transport_fee := 0; NEW.delivery_quote_id := NULL; NEW.transport_mode_id := NULL; NEW.delivery_pricing_breakdown := '{}'::jsonb;
  END IF;
  IF NEW.total < sub + NEW.transport_fee + fees_total THEN RAISE EXCEPTION 'Order total is out of date; please review your checkout (expected at least %)', sub + NEW.transport_fee + fees_total; END IF;
  IF NEW.payment_amount IS NOT NULL AND NEW.payment_amount <> NEW.total THEN RAISE EXCEPTION 'Payment amount must equal the order total'; END IF;
  RETURN NEW;
END $$;

NOTIFY pgrst, 'reload schema';
