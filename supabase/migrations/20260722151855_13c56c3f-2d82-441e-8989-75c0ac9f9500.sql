
-- 1) Orders: fulfillment fields
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS fulfillment_type text NOT NULL DEFAULT 'deliver_self',
  ADD COLUMN IF NOT EXISTS recipient_name text,
  ADD COLUMN IF NOT EXISTS recipient_phone text,
  ADD COLUMN IF NOT EXISTS pickup_note text;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_fulfillment_type_chk
  CHECK (fulfillment_type IN ('deliver_self','call_pickup','deliver_other','self_pickup'));

-- 2) i18n columns (nullable)
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS name_rw text, ADD COLUMN IF NOT EXISTS description_rw text;
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS name_rw text;
ALTER TABLE public.markets ADD COLUMN IF NOT EXISTS name_rw text, ADD COLUMN IF NOT EXISTS description_rw text;
ALTER TABLE public.cms_pages ADD COLUMN IF NOT EXISTS title_rw text, ADD COLUMN IF NOT EXISTS subtitle_rw text, ADD COLUMN IF NOT EXISTS content_rw text;
ALTER TABLE public.village_products ADD COLUMN IF NOT EXISTS name_rw text;

-- 3) Promotions
CREATE TABLE IF NOT EXISTS public.product_promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('discount','promotional','recommended','trending_today','trending_yesterday')),
  auto_generated boolean NOT NULL DEFAULT true,
  hidden boolean NOT NULL DEFAULT false,
  score integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, reason)
);

GRANT SELECT ON public.product_promotions TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.product_promotions TO authenticated;
GRANT ALL ON public.product_promotions TO service_role;

ALTER TABLE public.product_promotions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view visible promotions"
  ON public.product_promotions FOR SELECT
  USING (hidden = false OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins manage promotions"
  ON public.product_promotions FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER product_promotions_updated_at
  BEFORE UPDATE ON public.product_promotions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4) Refresh function (safe to call on demand)
CREATE OR REPLACE FUNCTION public.refresh_product_promotions()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Wipe auto-generated rows that are not admin-hidden; keep hidden overrides
  DELETE FROM product_promotions WHERE auto_generated = true AND hidden = false;

  -- Discounts
  INSERT INTO product_promotions (product_id, reason, auto_generated, score)
  SELECT DISTINCT pd.product_id, 'discount', true, 100
    FROM product_discounts pd
   WHERE pd.status = 'active'
     AND (pd.starts_at IS NULL OR pd.starts_at <= now())
     AND (pd.ends_at IS NULL OR pd.ends_at >= now())
  ON CONFLICT (product_id, reason) DO NOTHING;

  -- Trending today
  INSERT INTO product_promotions (product_id, reason, auto_generated, score)
  SELECT ois.product_id, 'trending_today', true, COUNT(*)::int
    FROM order_item_statuses ois
    JOIN orders o ON o.id = ois.order_id
   WHERE o.created_at >= now() - interval '24 hours'
     AND ois.product_id IS NOT NULL
   GROUP BY ois.product_id
   ORDER BY COUNT(*) DESC
   LIMIT 10
  ON CONFLICT (product_id, reason) DO UPDATE SET score = EXCLUDED.score;

  -- Trending yesterday
  INSERT INTO product_promotions (product_id, reason, auto_generated, score)
  SELECT ois.product_id, 'trending_yesterday', true, COUNT(*)::int
    FROM order_item_statuses ois
    JOIN orders o ON o.id = ois.order_id
   WHERE o.created_at >= now() - interval '48 hours'
     AND o.created_at <  now() - interval '24 hours'
     AND ois.product_id IS NOT NULL
   GROUP BY ois.product_id
   ORDER BY COUNT(*) DESC
   LIMIT 10
  ON CONFLICT (product_id, reason) DO UPDATE SET score = EXCLUDED.score;
END;
$$;

GRANT EXECUTE ON FUNCTION public.refresh_product_promotions() TO authenticated;
