-- Recreate INSERT policies explicitly for anon + authenticated
DROP POLICY IF EXISTS "Anyone create village orders" ON public.village_orders;
CREATE POLICY "Anyone create village orders"
  ON public.village_orders
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone create village order items" ON public.village_order_items;
CREATE POLICY "Anyone create village order items"
  ON public.village_order_items
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Allow the inserter to read back the row they just created
-- (needed for .select().single() to return tracking_code after insert)
DROP POLICY IF EXISTS "Buyers view own village orders" ON public.village_orders;
CREATE POLICY "Buyers view own village orders"
  ON public.village_orders
  FOR SELECT
  TO anon, authenticated
  USING (
    buyer_user_id IS NULL
    OR (auth.uid() IS NOT NULL AND buyer_user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Buyers view own village order items" ON public.village_order_items;
CREATE POLICY "Buyers view own village order items"
  ON public.village_order_items
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.village_orders o
      WHERE o.id = village_order_items.order_id
        AND (
          o.buyer_user_id IS NULL
          OR (auth.uid() IS NOT NULL AND o.buyer_user_id = auth.uid())
        )
    )
  );