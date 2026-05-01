
-- 1. Global units catalog
CREATE TABLE IF NOT EXISTS public.village_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.village_units ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone view units" ON public.village_units FOR SELECT USING (true);
CREATE POLICY "Admin manage units" ON public.village_units FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

INSERT INTO public.village_units (code, label) VALUES
  ('kg','Kilogram'),('l','Liter'),('piece','Piece'),('pack','Pack'),('bundle','Bundle')
ON CONFLICT (code) DO NOTHING;

-- 2. Per-product allowed units (admin assigns which units a product supports)
CREATE TABLE IF NOT EXISTS public.village_product_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.village_products(id) ON DELETE CASCADE,
  unit_code TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(product_id, unit_code)
);
ALTER TABLE public.village_product_units ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone view product units" ON public.village_product_units FOR SELECT USING (true);
CREATE POLICY "Admin manage product units" ON public.village_product_units FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- 3. Allow admin to also support amount-based pricing per product (no unit, custom amount)
ALTER TABLE public.village_products
  ADD COLUMN IF NOT EXISTS allow_amount_based BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS image_url TEXT;

-- 4. Link vendor to a user account (so vendor can self-manage)
ALTER TABLE public.village_vendors
  ADD COLUMN IF NOT EXISTS user_id UUID;
CREATE INDEX IF NOT EXISTS idx_village_vendors_user_id ON public.village_vendors(user_id);

-- 5. Pricing modes + discount on vendor offerings
ALTER TABLE public.village_vendor_products
  ADD COLUMN IF NOT EXISTS pricing_mode TEXT NOT NULL DEFAULT 'unit',
  ADD COLUMN IF NOT EXISTS discount_amount INTEGER NOT NULL DEFAULT 0;

-- Validation: discount cannot exceed price; pricing_mode must be 'unit' or 'amount'
CREATE OR REPLACE FUNCTION public.village_validate_vendor_product()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  allowed BOOLEAN;
  amt_ok BOOLEAN;
BEGIN
  IF NEW.pricing_mode NOT IN ('unit','amount') THEN
    RAISE EXCEPTION 'pricing_mode must be unit or amount';
  END IF;
  IF NEW.price IS NULL OR NEW.price <= 0 THEN
    RAISE EXCEPTION 'Price must be positive';
  END IF;
  IF NEW.discount_amount < 0 OR NEW.discount_amount >= NEW.price THEN
    RAISE EXCEPTION 'Discount must be >= 0 and less than price';
  END IF;

  IF NEW.pricing_mode = 'unit' THEN
    SELECT EXISTS (
      SELECT 1 FROM village_product_units
      WHERE product_id = NEW.product_id AND unit_code = NEW.unit
    ) INTO allowed;
    IF NOT allowed THEN
      RAISE EXCEPTION 'Unit % is not allowed for this product', NEW.unit;
    END IF;
  ELSE
    SELECT allow_amount_based INTO amt_ok FROM village_products WHERE id = NEW.product_id;
    IF NOT amt_ok THEN
      RAISE EXCEPTION 'Amount-based pricing is not enabled for this product';
    END IF;
    NEW.unit := 'amount';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_village_validate_vp ON public.village_vendor_products;
CREATE TRIGGER trg_village_validate_vp
BEFORE INSERT OR UPDATE ON public.village_vendor_products
FOR EACH ROW EXECUTE FUNCTION public.village_validate_vendor_product();

-- 6. Allow vendors to self-manage their own offerings via user_id link
DROP POLICY IF EXISTS "Vendor manage own offerings" ON public.village_vendor_products;
CREATE POLICY "Vendor manage own offerings" ON public.village_vendor_products
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM village_vendors v WHERE v.id = vendor_id AND v.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM village_vendors v WHERE v.id = vendor_id AND v.user_id = auth.uid()));

-- 7. Allow vendors to view/update their own vendor row
DROP POLICY IF EXISTS "Vendor view own row" ON public.village_vendors;
CREATE POLICY "Vendor view own row" ON public.village_vendors
  FOR SELECT TO authenticated USING (user_id = auth.uid());
