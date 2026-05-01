-- 1. Add 'vendor' role to app_role enum
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'vendor';

-- 2. Tokenized buyer tracking links (admin can audit, anyone with token can open)
CREATE TABLE IF NOT EXISTS public.village_tracking_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_phone TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_opened_at TIMESTAMPTZ,
  open_count INTEGER NOT NULL DEFAULT 0,
  user_agent TEXT,
  ip TEXT
);
CREATE INDEX IF NOT EXISTS idx_village_tracking_links_phone ON public.village_tracking_links (buyer_phone);

ALTER TABLE public.village_tracking_links ENABLE ROW LEVEL SECURITY;

-- Anyone can create a link (buyer self-service), no auth required
DROP POLICY IF EXISTS "Anyone create tracking links" ON public.village_tracking_links;
CREATE POLICY "Anyone create tracking links" ON public.village_tracking_links
  FOR INSERT WITH CHECK (true);

-- Admins can view all
DROP POLICY IF EXISTS "Admins view all tracking links" ON public.village_tracking_links;
CREATE POLICY "Admins view all tracking links" ON public.village_tracking_links
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

-- Admins can update/delete
DROP POLICY IF EXISTS "Admins manage tracking links" ON public.village_tracking_links;
CREATE POLICY "Admins manage tracking links" ON public.village_tracking_links
  FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- 3. RPC to look up orders by token (security definer so it bypasses RLS for the token holder)
CREATE OR REPLACE FUNCTION public.village_lookup_by_token(_token TEXT)
RETURNS TABLE (
  buyer_phone TEXT,
  orders JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  link RECORD;
BEGIN
  SELECT * INTO link FROM public.village_tracking_links WHERE token = _token;
  IF NOT FOUND THEN RETURN; END IF;
  -- mark opened
  UPDATE public.village_tracking_links
     SET last_opened_at = now(), open_count = open_count + 1
   WHERE id = link.id;
  RETURN QUERY
  SELECT
    link.buyer_phone,
    COALESCE(jsonb_agg(o ORDER BY o.created_at DESC), '[]'::jsonb)
  FROM public.village_orders o
  WHERE regexp_replace(o.buyer_phone, '\D', '', 'g') = regexp_replace(link.buyer_phone, '\D', '', 'g');
END;
$$;

GRANT EXECUTE ON FUNCTION public.village_lookup_by_token(TEXT) TO anon, authenticated;

-- 4. Vendor self-service RLS on village_orders (vendor can update orders belonging to them)
DROP POLICY IF EXISTS "Vendors view own orders" ON public.village_orders;
CREATE POLICY "Vendors view own orders" ON public.village_orders
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.village_vendors v WHERE v.id = village_orders.vendor_id AND v.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Vendors update own orders" ON public.village_orders;
CREATE POLICY "Vendors update own orders" ON public.village_orders
  FOR UPDATE TO authenticated USING (
    EXISTS (SELECT 1 FROM public.village_vendors v WHERE v.id = village_orders.vendor_id AND v.user_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.village_vendors v WHERE v.id = village_orders.vendor_id AND v.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Vendors view own order items" ON public.village_order_items;
CREATE POLICY "Vendors view own order items" ON public.village_order_items
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.village_orders o JOIN public.village_vendors v ON v.id = o.vendor_id
            WHERE o.id = village_order_items.order_id AND v.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Vendors update own order items" ON public.village_order_items;
CREATE POLICY "Vendors update own order items" ON public.village_order_items
  FOR UPDATE TO authenticated USING (
    EXISTS (SELECT 1 FROM public.village_orders o JOIN public.village_vendors v ON v.id = o.vendor_id
            WHERE o.id = village_order_items.order_id AND v.user_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.village_orders o JOIN public.village_vendors v ON v.id = o.vendor_id
            WHERE o.id = village_order_items.order_id AND v.user_id = auth.uid())
  );