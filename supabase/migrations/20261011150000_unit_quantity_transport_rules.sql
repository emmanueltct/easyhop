-- Unit-aware quantity ranges for each transport mode and market.
ALTER TABLE public.transport_mode_pricing
  ADD COLUMN quantity_pricing_strategy text NOT NULL DEFAULT 'legacy'
    CHECK (quantity_pricing_strategy IN ('legacy','primary_unit','sum_unit_ranges','highest_unit_range')),
  ADD COLUMN primary_quantity_unit text NOT NULL DEFAULT 'kg'
    CHECK (length(trim(primary_quantity_unit)) BETWEEN 1 AND 40);

CREATE OR REPLACE FUNCTION public.normalize_transport_unit(raw_unit text)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT CASE lower(trim(raw_unit))
    WHEN 'kg' THEN 'kg' WHEN 'kilogram' THEN 'kg' WHEN 'kilograms' THEN 'kg'
    WHEN 'g' THEN 'kg' WHEN 'gram' THEN 'kg' WHEN 'grams' THEN 'kg'
    WHEN 'l' THEN 'liter' WHEN 'liter' THEN 'liter' WHEN 'liters' THEN 'liter'
    WHEN 'litre' THEN 'liter' WHEN 'litres' THEN 'liter'
    WHEN 'ml' THEN 'liter' WHEN 'milliliter' THEN 'liter' WHEN 'milliliters' THEN 'liter'
    WHEN 'millilitre' THEN 'liter' WHEN 'millilitres' THEN 'liter'
    WHEN 'piece' THEN 'piece' WHEN 'pieces' THEN 'piece' WHEN 'pc' THEN 'piece'
    WHEN 'pcs' THEN 'piece' WHEN 'each' THEN 'piece'
    WHEN 'bunch' THEN 'bunch' WHEN 'bunches' THEN 'bunch'
    WHEN 'pack' THEN 'pack' WHEN 'packs' THEN 'pack'
    WHEN 'bag' THEN 'bag' WHEN 'bags' THEN 'bag'
    WHEN 'tray' THEN 'tray' WHEN 'trays' THEN 'tray'
    ELSE lower(trim(raw_unit)) END
$$;

CREATE TABLE public.transport_quantity_range_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id uuid REFERENCES public.markets(id) ON DELETE CASCADE,
  mode_id uuid NOT NULL REFERENCES public.transport_modes(id) ON DELETE CASCADE,
  unit text NOT NULL CHECK (length(trim(unit)) BETWEEN 1 AND 40),
  min_quantity numeric NOT NULL CHECK (min_quantity > 0 AND min_quantity <= 1000000000),
  max_quantity numeric CHECK (max_quantity IS NULL OR (max_quantity >= min_quantity AND max_quantity <= 1000000000)),
  fixed_fee integer NOT NULL CHECK (fixed_fee BETWEEN 0 AND 100000000),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX transport_quantity_range_scope_idx
  ON public.transport_quantity_range_rules(market_id, mode_id, unit, active);
ALTER TABLE public.transport_quantity_range_rules ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.transport_quantity_range_rules TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.transport_quantity_range_rules TO authenticated;
GRANT ALL ON public.transport_quantity_range_rules TO service_role;
CREATE POLICY "Anyone can read transport quantity ranges" ON public.transport_quantity_range_rules FOR SELECT USING (true);
CREATE POLICY "Admins manage transport quantity ranges" ON public.transport_quantity_range_rules FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_transport_quantity_ranges_updated BEFORE UPDATE ON public.transport_quantity_range_rules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.validate_transport_quantity_range_rule()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  scope_key text;
BEGIN
  NEW.unit := public.normalize_transport_unit(NEW.unit);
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
CREATE TRIGGER trg_validate_transport_quantity_range_rule
  BEFORE INSERT OR UPDATE ON public.transport_quantity_range_rules
  FOR EACH ROW EXECUTE FUNCTION public.validate_transport_quantity_range_rule();

CREATE OR REPLACE FUNCTION public.calculate_transport_charge(
  p_mode_id uuid, p_market_id text, p_distance_km numeric,
  p_subtotal integer, p_cart_snapshot jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  mode_row public.transport_modes%ROWTYPE;
  pricing public.transport_mode_pricing%ROWTYPE;
  item jsonb;
  variation public.product_variations%ROWTYPE;
  profile public.product_shipping_profiles%ROWTYPE;
  unit_name text;
  normalized_unit text;
  unit_quantity numeric;
  normalized_quantity numeric;
  unit_totals jsonb := '{}'::jsonb;
  unit_entry record;
  range_fee numeric := 0;
  matched_fee integer;
  market_rules_exist boolean;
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
  IF NOT FOUND THEN SELECT * INTO pricing FROM public.transport_mode_pricing WHERE mode_id = p_mode_id AND market_id IS NULL AND active; END IF;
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
    normalized_unit := public.normalize_transport_unit(unit_name);
    unit_quantity := GREATEST(COALESCE(variation.quantity, 0), 0);
    normalized_quantity := unit_quantity * qty;
    IF normalized_unit = 'kg' AND unit_name IN ('g','gram','grams') THEN normalized_quantity := normalized_quantity / 1000; END IF;
    IF normalized_unit = 'liter' AND unit_name IN ('ml','milliliter','milliliters','millilitre','millilitres') THEN normalized_quantity := normalized_quantity / 1000; END IF;
    unit_totals := jsonb_set(unit_totals, ARRAY[normalized_unit], to_jsonb(COALESCE((unit_totals->>normalized_unit)::numeric, 0) + normalized_quantity), true);
    legacy_qty := legacy_qty + unit_quantity * qty;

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
      ELSE unknown_weight := true; unknown_volume := true; END IF;
    END IF;
  END LOOP;

  IF (unknown_weight AND (pricing.max_weight_kg IS NOT NULL OR pricing.weight_fee_per_kg > 0))
    OR (unknown_volume AND (pricing.max_volume_liters IS NOT NULL OR pricing.volume_fee_per_liter > 0)) THEN
    RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'Complete the shipping profile for this item to use this transport option');
  END IF;
  IF pricing.max_weight_kg IS NOT NULL THEN trips_by_weight := LEAST(ceil(weight_kg / pricing.max_weight_kg), 1001)::integer; END IF;
  IF pricing.max_volume_liters IS NOT NULL THEN trips_by_volume := LEAST(ceil(volume_liters / pricing.max_volume_liters), 1001)::integer; END IF;
  trips := GREATEST(trips_by_weight, trips_by_volume, 1);
  IF trips > 1000 THEN RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'The required number of vehicle trips exceeds the supported limit', 'required_trips', trips); END IF;
  IF trips > 1 AND NOT pricing.allow_multiple_trips THEN
    RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'This order exceeds vehicle capacity and multiple trips are not enabled', 'weight_kg', weight_kg, 'volume_liters', volume_liters, 'required_trips', trips);
  END IF;

  IF pricing.quantity_pricing_strategy = 'legacy' THEN
    SELECT COALESCE(r.extra_cost, 0) INTO legacy_quantity_charge FROM public.transport_quantity_rules r
      WHERE legacy_qty >= r.min_qty AND legacy_qty <= r.max_qty ORDER BY r.min_qty LIMIT 1;
    legacy_quantity_charge := COALESCE(legacy_quantity_charge, 0);
  ELSIF pricing.quantity_pricing_strategy = 'primary_unit' THEN
    normalized_unit := public.normalize_transport_unit(pricing.primary_quantity_unit);
    SELECT EXISTS (SELECT 1 FROM public.transport_quantity_range_rules r WHERE r.active AND r.mode_id = mode_row.id AND r.market_id = p_market_id::uuid AND r.unit = normalized_unit) INTO market_rules_exist;
    SELECT r.fixed_fee INTO matched_fee FROM public.transport_quantity_range_rules r
      WHERE r.active AND r.mode_id = mode_row.id AND r.unit = normalized_unit
        AND (r.market_id = p_market_id::uuid OR (r.market_id IS NULL AND NOT market_rules_exist))
        AND COALESCE((unit_totals->>normalized_unit)::numeric, 0) >= r.min_quantity
        AND (r.max_quantity IS NULL OR COALESCE((unit_totals->>normalized_unit)::numeric, 0) <= r.max_quantity)
      LIMIT 1;
    range_fee := COALESCE(matched_fee, 0);
  ELSE
    FOR unit_entry IN SELECT key AS unit, value::text::numeric AS quantity FROM jsonb_each(unit_totals) LOOP
      SELECT EXISTS (SELECT 1 FROM public.transport_quantity_range_rules r WHERE r.active AND r.mode_id = mode_row.id AND r.market_id = p_market_id::uuid AND r.unit = unit_entry.unit) INTO market_rules_exist;
      SELECT r.fixed_fee INTO matched_fee FROM public.transport_quantity_range_rules r
        WHERE r.active AND r.mode_id = mode_row.id AND r.unit = unit_entry.unit
          AND (r.market_id = p_market_id::uuid OR (r.market_id IS NULL AND NOT market_rules_exist))
          AND unit_entry.quantity >= r.min_quantity AND (r.max_quantity IS NULL OR unit_entry.quantity <= r.max_quantity)
        LIMIT 1;
      IF matched_fee IS NOT NULL THEN
        IF pricing.quantity_pricing_strategy = 'sum_unit_ranges' THEN range_fee := range_fee + matched_fee;
        ELSE range_fee := GREATEST(range_fee, matched_fee); END IF;
      END IF;
      matched_fee := NULL;
    END LOOP;
  END IF;

  IF pricing.delivery_mode = 'calculated' THEN
    distance_charge := round(GREATEST(COALESCE(p_distance_km, 0), 0) * pricing.distance_fee_per_km * trips);
    weight_charge := round(weight_kg * pricing.weight_fee_per_kg);
    volume_charge := round(volume_liters * pricing.volume_fee_per_liter);
    SELECT COALESCE(sum(scoped.amount), 0), COALESCE(jsonb_agg(jsonb_build_object('code', scoped.code, 'name', scoped.name, 'amount', scoped.amount)), '[]'::jsonb)
      INTO additional_total, extra_breakdown
      FROM (SELECT DISTINCT ON (fee.code) fee.code, fee.name, fee.amount, fee.minimum_distance_km, fee.maximum_distance_km
        FROM public.transport_additional_fees fee
        WHERE fee.active AND (fee.mode_id IS NULL OR fee.mode_id = mode_row.id) AND (fee.market_id IS NULL OR fee.market_id = p_market_id::uuid)
        ORDER BY fee.code, (fee.market_id IS NOT NULL) DESC, (fee.mode_id IS NOT NULL) DESC) scoped
      WHERE COALESCE(p_distance_km, 0) >= scoped.minimum_distance_km
        AND (scoped.maximum_distance_km IS NULL OR COALESCE(p_distance_km, 0) <= scoped.maximum_distance_km);
    raw_fee := pricing.base_fee + distance_charge + weight_charge + volume_charge + legacy_quantity_charge + range_fee
      + pricing.handling_fee + handling_total + pricing.per_trip_fee * trips + additional_total;
    IF distance_charge > 2147483647 OR weight_charge > 2147483647 OR volume_charge > 2147483647
      OR weight_charge + volume_charge + legacy_quantity_charge + range_fee > 2147483647
      OR legacy_quantity_charge + range_fee + handling_total + pricing.handling_fee + pricing.per_trip_fee * trips + additional_total > 2147483647 THEN
      RETURN jsonb_build_object('available', false, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'message', 'The calculated transport charge exceeds the supported order amount');
    END IF;
    IF pricing.free_delivery_threshold > 0 AND p_subtotal >= pricing.free_delivery_threshold THEN
      raw_fee := 0; distance_charge := 0; weight_charge := 0; volume_charge := 0; legacy_quantity_charge := 0; range_fee := 0; handling_total := 0; additional_total := 0; extra_breakdown := '[]'::jsonb; free_delivery := true;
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
  RETURN jsonb_build_object('available', true, 'mode_id', mode_row.id, 'mode_name', mode_row.name, 'delivery_mode', pricing.delivery_mode,
    'distance_cost', distance_charge, 'weight_cost', weight_charge, 'volume_cost', volume_charge,
    'legacy_quantity_cost', legacy_quantity_charge, 'quantity_range_fee', range_fee,
    'quantity_strategy', pricing.quantity_pricing_strategy, 'unit_quantities', unit_totals,
    'base_fee', pricing.base_fee, 'handling_fee', pricing.handling_fee + handling_total,
    'per_trip_fee', pricing.per_trip_fee * trips, 'additional_fees', extra_breakdown, 'additional_fee_total', additional_total,
    'transport_fee', final_fee, 'trip_count', trips, 'weight_kg', weight_kg, 'volume_liters', volume_liters, 'free_delivery', free_delivery);
END $$;

CREATE OR REPLACE FUNCTION public.validate_order_pricing()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  pf RECORD; q RECORD; m RECORD; f RECORD; charge jsonb;
  is_delivery boolean; sub integer := 0; fees jsonb := '[]'::jsonb;
  fees_total integer := 0; packing integer := 0;
BEGIN
  is_delivery := COALESCE(NEW.fulfillment_type,'deliver_self') IN ('deliver_self','deliver_other');
  IF NEW.fulfillment_type = 'call_pickup' THEN RAISE EXCEPTION 'This delivery option is no longer available'; END IF;
  SELECT COALESCE(SUM((e->>'unit_price')::numeric * (e->>'quantity')::numeric),0)::integer INTO sub
    FROM jsonb_array_elements(COALESCE(NEW.cart_snapshot,'[]'::jsonb)) e;
  NEW.subtotal := sub;
  FOR f IN SELECT * FROM order_fee_types WHERE active ORDER BY sort_order, name LOOP
    IF f.applies_to = 'delivery_only' AND NOT is_delivery THEN CONTINUE; END IF;
    fees := fees || jsonb_build_object('code', f.code, 'name', f.name, 'amount', f.amount); fees_total := fees_total + f.amount;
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
      NEW.quantity_fee := COALESCE((charge->>'weight_cost')::integer, 0) + COALESCE((charge->>'volume_cost')::integer, 0)
        + COALESCE((charge->>'legacy_quantity_cost')::integer, 0) + COALESCE((charge->>'quantity_range_fee')::integer, 0);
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
