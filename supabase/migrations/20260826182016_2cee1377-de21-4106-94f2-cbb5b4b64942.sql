-- 1. DRIVERS: restrict SELECT
DROP POLICY IF EXISTS "Authenticated users can view drivers" ON public.drivers;
CREATE POLICY "Scoped driver visibility" ON public.drivers
FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR public.has_role(auth.uid(), 'agent'::app_role)
  OR registered_by = auth.uid()
  OR user_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.orders o WHERE o.driver_id = drivers.id AND o.user_id = auth.uid())
);

-- 2. PROFILES: scope agent/driver access
DROP POLICY IF EXISTS "Agents can view profiles" ON public.profiles;
DROP POLICY IF EXISTS "Drivers can view profiles" ON public.profiles;
CREATE POLICY "Agents view profiles for assigned orders" ON public.profiles
FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'agent'::app_role)
  AND EXISTS (SELECT 1 FROM public.orders o WHERE o.user_id = profiles.user_id AND o.assigned_agent_id = auth.uid())
);
CREATE POLICY "Drivers view profiles for assigned orders" ON public.profiles
FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'driver'::app_role)
  AND EXISTS (
    SELECT 1 FROM public.orders o
    JOIN public.drivers d ON d.id = o.driver_id
    WHERE o.user_id = profiles.user_id AND d.user_id = auth.uid()
  )
);

-- 3. PLATFORM WALLET OWNER: admin only
DROP POLICY IF EXISTS "Authed view platform wallet owner" ON public.platform_wallet_owner;

-- 4. PRODUCT REVIEWS: hide reviewer user_id from the public
DROP POLICY IF EXISTS "Anyone can view reviews" ON public.product_reviews;
CREATE POLICY "Users view own reviews" ON public.product_reviews
FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE OR REPLACE VIEW public.product_reviews_public
WITH (security_invoker = false) AS
  SELECT r.id, r.product_id, r.rating, r.comment, r.created_at,
         COALESCE(NULLIF(p.full_name, ''), 'Anonymous') AS reviewer_name
    FROM public.product_reviews r
    LEFT JOIN public.profiles p ON p.user_id = r.user_id;
GRANT SELECT ON public.product_reviews_public TO anon, authenticated;

-- 5. VILLAGE ORDERS: remove public read + open insert
DROP POLICY IF EXISTS "Anyone create village orders" ON public.village_orders;
DROP POLICY IF EXISTS "Buyers view own village orders" ON public.village_orders;
CREATE POLICY "Buyers view own village orders" ON public.village_orders
FOR SELECT TO authenticated
USING (buyer_user_id IS NOT NULL AND buyer_user_id = auth.uid());

DROP POLICY IF EXISTS "Anyone create village order items" ON public.village_order_items;
DROP POLICY IF EXISTS "Buyers view own village order items" ON public.village_order_items;
CREATE POLICY "Buyers view own village order items" ON public.village_order_items
FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.village_orders o
  WHERE o.id = village_order_items.order_id
    AND o.buyer_user_id IS NOT NULL AND o.buyer_user_id = auth.uid()
));

REVOKE INSERT ON public.village_orders FROM anon;
REVOKE INSERT ON public.village_order_items FROM anon;
REVOKE SELECT ON public.village_orders FROM anon;
REVOKE SELECT ON public.village_order_items FROM anon;

-- 6. Validated server-side order creation for guests and buyers
CREATE OR REPLACE FUNCTION public.village_create_order(_order jsonb, _items jsonb)
RETURNS TABLE(id uuid, tracking_code text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v RECORD;
  it jsonb;
  vp RECORD;
  server_price integer;
  computed_subtotal integer := 0;
  claimed_subtotal integer;
  new_order public.village_orders%ROWTYPE;
  area_id uuid;
  sector_id_v uuid;
  district_id_v uuid;
BEGIN
  IF _items IS NULL OR jsonb_array_length(_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item';
  END IF;
  IF jsonb_array_length(_items) > 100 THEN
    RAISE EXCEPTION 'Too many items in order';
  END IF;
  IF COALESCE(trim(_order->>'buyer_name'), '') = '' OR length(_order->>'buyer_name') > 120 THEN
    RAISE EXCEPTION 'Invalid buyer name';
  END IF;
  IF regexp_replace(COALESCE(_order->>'buyer_phone',''), '\D', '', 'g') = '' THEN
    RAISE EXCEPTION 'Invalid buyer phone';
  END IF;

  SELECT * INTO v FROM village_vendors WHERE id = (_order->>'vendor_id')::uuid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Vendor not found'; END IF;
  IF v.blocked THEN RAISE EXCEPTION 'Vendor is not accepting orders'; END IF;

  area_id := v.business_area_id;
  SELECT ba.sector_id INTO sector_id_v FROM village_business_areas ba WHERE ba.id = area_id;
  SELECT s.district_id INTO district_id_v FROM village_sectors s WHERE s.id = sector_id_v;

  -- Recompute the subtotal from authoritative vendor prices
  FOR it IN SELECT * FROM jsonb_array_elements(_items) LOOP
    IF (it->>'quantity')::numeric <= 0 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;

    IF it->>'vendor_product_id' IS NOT NULL THEN
      SELECT * INTO vp FROM village_vendor_products
       WHERE id = (it->>'vendor_product_id')::uuid AND vendor_id = v.id;
    ELSE
      SELECT * INTO vp FROM village_vendor_products
       WHERE vendor_id = v.id AND product_id = (it->>'product_id')::uuid AND unit = (it->>'unit')
       LIMIT 1;
    END IF;
    IF NOT FOUND THEN RAISE EXCEPTION 'Product is not sold by this vendor'; END IF;
    IF NOT vp.available THEN RAISE EXCEPTION 'Product is currently unavailable'; END IF;

    server_price := GREATEST(vp.price - COALESCE(vp.discount_amount, 0), 0);
    IF (it->>'unit_price')::integer <> server_price THEN
      RAISE EXCEPTION 'Price mismatch for an item; please refresh your cart';
    END IF;
    computed_subtotal := computed_subtotal + (server_price * (it->>'quantity')::numeric)::integer;
  END LOOP;

  claimed_subtotal := COALESCE((_order->>'subtotal')::integer, -1);
  IF claimed_subtotal <> computed_subtotal THEN
    RAISE EXCEPTION 'Order total mismatch; please refresh your cart';
  END IF;

  INSERT INTO village_orders (
    buyer_user_id, buyer_name, buyer_phone, vendor_id, business_area_id, sector_id, district_id,
    subtotal, transport, commission, total_paid, delivery_location, delivery_description,
    payer_same, payer_name, payer_phone, receiver_same, receiver_name, receiver_phone,
    commission_payer, pricing_snapshot
  ) VALUES (
    auth.uid(),
    trim(_order->>'buyer_name'),
    trim(_order->>'buyer_phone'),
    v.id, area_id, sector_id_v, district_id_v,
    computed_subtotal,
    GREATEST(COALESCE((_order->>'transport')::integer, 0), 0),
    GREATEST(COALESCE((_order->>'commission')::integer, 0), 0),
    GREATEST(COALESCE((_order->>'total_paid')::integer, 0), 0),
    left(COALESCE(_order->>'delivery_location', ''), 500),
    left(_order->>'delivery_description', 1000),
    COALESCE((_order->>'payer_same')::boolean, true),
    left(_order->>'payer_name', 120), left(_order->>'payer_phone', 30),
    COALESCE((_order->>'receiver_same')::boolean, true),
    left(_order->>'receiver_name', 120), left(_order->>'receiver_phone', 30),
    COALESCE(_order->>'commission_payer', 'buyer'),
    COALESCE(_order->'pricing_snapshot', '{}'::jsonb)
  ) RETURNING * INTO new_order;

  INSERT INTO village_order_items (order_id, product_id, vendor_product_id, product_name, unit, quantity, unit_price, total)
  SELECT new_order.id,
         (e->>'product_id')::uuid,
         NULLIF(e->>'vendor_product_id', '')::uuid,
         left(e->>'product_name', 200),
         left(e->>'unit', 40),
         (e->>'quantity')::numeric,
         (e->>'unit_price')::integer,
         ((e->>'unit_price')::integer * (e->>'quantity')::numeric)::integer
    FROM jsonb_array_elements(_items) e;

  RETURN QUERY SELECT new_order.id, new_order.tracking_code;
END;
$$;

REVOKE ALL ON FUNCTION public.village_create_order(jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.village_create_order(jsonb, jsonb) TO anon, authenticated;

-- 7. Lock down internal SECURITY DEFINER routines
REVOKE ALL ON FUNCTION public.post_wallet_entry(uuid, text, integer, text, uuid, text, uuid, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_wallet_balance(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_wallet_balance_at(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_available_balance(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_user_role(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.village_generate_tracking_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.credit_buyer_on_refund() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.credit_earnings_on_delivery() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_refund_status_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_withdrawal_lifecycle() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lock_buyer_credit_on_refund_create() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lock_refund_credit_on_refunds() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_order_item_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_order_status_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_withdrawal_initiator() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.unlock_buyer_credit_on_refund() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.village_orders_set_tracking_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.village_validate_vendor_product() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;

-- Admin-only definer routines: keep authenticated (they enforce role checks internally), drop anon
REVOKE ALL ON FUNCTION public.village_approve_proposal(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.village_mark_item_unavailable(uuid, integer, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.refresh_product_promotions() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.upsert_push_subscription(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.village_approve_proposal(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.village_mark_item_unavailable(uuid, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_product_promotions() TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_push_subscription(text, text, text, text) TO authenticated;