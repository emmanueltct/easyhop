-- Vendors view their own orders
DROP POLICY IF EXISTS "Vendors view own orders" ON public.village_orders;
CREATE POLICY "Vendors view own orders" ON public.village_orders
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.village_vendors v
    WHERE v.id = village_orders.vendor_id AND v.user_id = auth.uid()
  ));

-- Vendors update their own orders (status, etc.)
DROP POLICY IF EXISTS "Vendors update own orders" ON public.village_orders;
CREATE POLICY "Vendors update own orders" ON public.village_orders
  FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.village_vendors v
    WHERE v.id = village_orders.vendor_id AND v.user_id = auth.uid()
  ));

-- Vendors view items of their orders
DROP POLICY IF EXISTS "Vendors view own order items" ON public.village_order_items;
CREATE POLICY "Vendors view own order items" ON public.village_order_items
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.village_orders o
    JOIN public.village_vendors v ON v.id = o.vendor_id
    WHERE o.id = village_order_items.order_id AND v.user_id = auth.uid()
  ));

-- Vendors update items of their orders (mark unavailable, add comment)
DROP POLICY IF EXISTS "Vendors update own order items" ON public.village_order_items;
CREATE POLICY "Vendors update own order items" ON public.village_order_items
  FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.village_orders o
    JOIN public.village_vendors v ON v.id = o.vendor_id
    WHERE o.id = village_order_items.order_id AND v.user_id = auth.uid()
  ));

-- Vendors update their own row (for pricing/transport config)
DROP POLICY IF EXISTS "Vendors update own row" ON public.village_vendors;
CREATE POLICY "Vendors update own row" ON public.village_vendors
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());