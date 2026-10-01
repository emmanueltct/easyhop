CREATE TABLE public.order_fee_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text NOT NULL UNIQUE,
  amount integer NOT NULL DEFAULT 0 CHECK (amount >= 0),
  active boolean NOT NULL DEFAULT true,
  applies_to text NOT NULL DEFAULT 'all' CHECK (applies_to IN ('all','delivery_only')),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.order_fee_types TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.order_fee_types TO authenticated;
GRANT ALL ON public.order_fee_types TO service_role;
ALTER TABLE public.order_fee_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view fee types" ON public.order_fee_types FOR SELECT USING (true);
CREATE POLICY "Admins manage fee types" ON public.order_fee_types FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_order_fee_types_updated BEFORE UPDATE ON public.order_fee_types
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
INSERT INTO public.order_fee_types (name, code, amount, active, sort_order) VALUES ('Packing fee','packing',500,true,0);

CREATE TABLE public.delivery_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  market_id text NOT NULL,
  origin_lat numeric NOT NULL, origin_lng numeric NOT NULL,
  dest_lat numeric NOT NULL, dest_lng numeric NOT NULL,
  distance_km numeric NOT NULL,
  duration_minutes integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.delivery_quotes TO authenticated;
GRANT ALL ON public.delivery_quotes TO service_role;
ALTER TABLE public.delivery_quotes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own quotes" ON public.delivery_quotes FOR SELECT TO authenticated USING (auth.uid() = user_id);

ALTER TABLE public.orders
  ADD COLUMN subtotal integer,
  ADD COLUMN packing_fee integer NOT NULL DEFAULT 0,
  ADD COLUMN extra_fees jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN extra_fees_total integer NOT NULL DEFAULT 0,
  ADD COLUMN address_label text,
  ADD COLUMN district text, ADD COLUMN sector text, ADD COLUMN cell text, ADD COLUMN village text,
  ADD COLUMN street_address text,
  ADD COLUMN formatted_address text,
  ADD COLUMN location_source text,
  ADD COLUMN google_maps_location_url text,
  ADD COLUMN market_lat numeric, ADD COLUMN market_lng numeric,
  ADD COLUMN estimated_delivery_minutes integer,
  ADD COLUMN delivery_quote_id uuid;

ALTER TABLE public.product_market_listings
  ADD COLUMN seller_image_url text,
  ADD COLUMN seller_image_public_id text;

CREATE OR REPLACE FUNCTION public.validate_order_pricing()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  pf RECORD; q RECORD; m RECORD; f RECORD;
  is_delivery boolean;
  sub integer := 0;
  fees jsonb := '[]'::jsonb;
  fees_total integer := 0;
  packing integer := 0;
  dist_cost integer := 0;
  free boolean;
BEGIN
  is_delivery := COALESCE(NEW.fulfillment_type,'deliver_self') IN ('deliver_self','deliver_other');
  IF NEW.fulfillment_type = 'call_pickup' THEN
    RAISE EXCEPTION 'This delivery option is no longer available';
  END IF;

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

  IF is_delivery THEN
    IF NEW.delivery_lat IS NOT NULL AND NEW.delivery_lng IS NOT NULL THEN
      NEW.google_maps_location_url := 'https://www.google.com/maps/search/?api=1&query=' || NEW.delivery_lat::text || ',' || NEW.delivery_lng::text;
    END IF;
    IF COALESCE(pf.delivery_mode,'calculated') <> 'negotiable' THEN
      IF NEW.delivery_quote_id IS NULL THEN RAISE EXCEPTION 'Delivery distance has not been calculated'; END IF;
      SELECT * INTO q FROM delivery_quotes WHERE id = NEW.delivery_quote_id AND user_id = NEW.user_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'Invalid delivery quote'; END IF;
      IF q.created_at < now() - interval '2 hours' THEN RAISE EXCEPTION 'Delivery quote expired; please recalculate'; END IF;
      IF abs(q.dest_lat - NEW.delivery_lat) > 0.00001 OR abs(q.dest_lng - NEW.delivery_lng) > 0.00001 THEN
        RAISE EXCEPTION 'Delivery location changed; please recalculate';
      END IF;
      NEW.delivery_distance_km := q.distance_km;
      NEW.estimated_delivery_minutes := q.duration_minutes;
      dist_cost := CASE WHEN q.distance_km <= pf.delivery_base_km THEN pf.delivery_base_price
        ELSE pf.delivery_base_price + round((q.distance_km - pf.delivery_base_km) * pf.delivery_extra_per_km)::integer END;
      free := COALESCE(pf.free_delivery_threshold,0) > 0 AND sub >= pf.free_delivery_threshold;
      IF free THEN NEW.distance_cost := 0; NEW.quantity_fee := 0;
      ELSE NEW.distance_cost := dist_cost; END IF;
      NEW.transport_fee := COALESCE(NEW.distance_cost,0) + COALESCE(NEW.quantity_fee,0);
    ELSE
      NEW.distance_cost := 0; NEW.transport_fee := 0;
    END IF;
  ELSE
    NEW.distance_cost := 0; NEW.quantity_fee := 0; NEW.transport_fee := 0;
    NEW.delivery_quote_id := NULL;
  END IF;

  IF NEW.total < sub + NEW.transport_fee + fees_total THEN
    RAISE EXCEPTION 'Order total is out of date; please review your checkout (expected at least %)', sub + NEW.transport_fee + fees_total;
  END IF;
  IF NEW.payment_amount IS NOT NULL AND NEW.payment_amount <> NEW.total THEN
    RAISE EXCEPTION 'Payment amount must equal the order total';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_validate_order_pricing BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.validate_order_pricing();