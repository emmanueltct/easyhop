-- 1. Seller can close their own listing
ALTER TABLE public.product_market_listings
  ADD COLUMN IF NOT EXISTS closed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS closed_note text;

-- 2. Platform payment settings (singleton)
CREATE TABLE IF NOT EXISTS public.payment_settings (
  id integer PRIMARY KEY DEFAULT 1,
  system_momo_number text NOT NULL DEFAULT '',
  system_momo_name text NOT NULL DEFAULT '',
  payout_mode text NOT NULL DEFAULT 'system',
  allow_seller_direct boolean NOT NULL DEFAULT false,
  instructions text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CONSTRAINT payment_settings_single CHECK (id = 1)
);
GRANT SELECT ON public.payment_settings TO anon;
GRANT SELECT, INSERT, UPDATE ON public.payment_settings TO authenticated;
GRANT ALL ON public.payment_settings TO service_role;
ALTER TABLE public.payment_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "payment_settings_read" ON public.payment_settings;
CREATE POLICY "payment_settings_read" ON public.payment_settings FOR SELECT USING (true);
DROP POLICY IF EXISTS "payment_settings_admin_write" ON public.payment_settings;
CREATE POLICY "payment_settings_admin_write" ON public.payment_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
INSERT INTO public.payment_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 3. Per-seller payment accounts
CREATE TABLE IF NOT EXISTS public.seller_payment_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL UNIQUE,
  momo_number text NOT NULL DEFAULT '',
  momo_name text NOT NULL DEFAULT '',
  direct_payment_enabled boolean NOT NULL DEFAULT false,
  approved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.seller_payment_accounts TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.seller_payment_accounts TO authenticated;
GRANT ALL ON public.seller_payment_accounts TO service_role;
ALTER TABLE public.seller_payment_accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "spa_read" ON public.seller_payment_accounts;
CREATE POLICY "spa_read" ON public.seller_payment_accounts FOR SELECT USING (true);
DROP POLICY IF EXISTS "spa_seller_manage" ON public.seller_payment_accounts;
CREATE POLICY "spa_seller_manage" ON public.seller_payment_accounts FOR ALL TO authenticated
  USING (seller_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (seller_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS trg_payment_settings_updated ON public.payment_settings;
CREATE TRIGGER trg_payment_settings_updated BEFORE UPDATE ON public.payment_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS trg_spa_updated ON public.seller_payment_accounts;
CREATE TRIGGER trg_spa_updated BEFORE UPDATE ON public.seller_payment_accounts
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();