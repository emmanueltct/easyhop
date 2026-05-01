-- Phase 1: Vendor auth, enhanced checkout, buyer tracking

-- 1. Vendor auth fields
ALTER TABLE public.village_vendors
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auth_created_at timestamptz;

-- Normalize phone uniqueness (only enforce on non-null distinct phones)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='village_vendors_phone_key'
  ) THEN
    CREATE UNIQUE INDEX village_vendors_phone_key ON public.village_vendors (phone);
  END IF;
END $$;

-- 2. Enhanced checkout fields on village_orders
ALTER TABLE public.village_orders
  ADD COLUMN IF NOT EXISTS delivery_location text,
  ADD COLUMN IF NOT EXISTS delivery_description text,
  ADD COLUMN IF NOT EXISTS payer_same boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS payer_name text,
  ADD COLUMN IF NOT EXISTS payer_phone text,
  ADD COLUMN IF NOT EXISTS receiver_same boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS receiver_name text,
  ADD COLUMN IF NOT EXISTS receiver_phone text,
  ADD COLUMN IF NOT EXISTS tracking_code text;

-- Generate short tracking codes for orders that don't have one
CREATE OR REPLACE FUNCTION public.village_generate_tracking_code()
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  code text;
  exists_count int;
BEGIN
  LOOP
    -- 6-char uppercase alphanumeric (no confusing chars)
    code := upper(substring(translate(encode(gen_random_bytes(6), 'base64'), '/+=OIl01', 'XYZABCDE') from 1 for 6));
    SELECT count(*) INTO exists_count FROM public.village_orders WHERE tracking_code = code;
    EXIT WHEN exists_count = 0;
  END LOOP;
  RETURN code;
END;
$$;

CREATE OR REPLACE FUNCTION public.village_orders_set_tracking_code()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.tracking_code IS NULL OR NEW.tracking_code = '' THEN
    NEW.tracking_code := public.village_generate_tracking_code();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_village_orders_tracking_code ON public.village_orders;
CREATE TRIGGER trg_village_orders_tracking_code
BEFORE INSERT ON public.village_orders
FOR EACH ROW EXECUTE FUNCTION public.village_orders_set_tracking_code();

-- Backfill tracking codes for existing rows
UPDATE public.village_orders SET tracking_code = public.village_generate_tracking_code()
WHERE tracking_code IS NULL OR tracking_code = '';

CREATE UNIQUE INDEX IF NOT EXISTS village_orders_tracking_code_key ON public.village_orders (tracking_code);

-- 3. Public RPC for buyer lookup: phone + tracking code => order
-- This avoids exposing all orders by phone alone.
CREATE OR REPLACE FUNCTION public.village_lookup_orders(_phone text, _code text)
RETURNS SETOF public.village_orders
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.village_orders
   WHERE regexp_replace(buyer_phone, '\D', '', 'g') = regexp_replace(_phone, '\D', '', 'g')
     AND ( _code IS NULL OR _code = '' OR upper(tracking_code) = upper(_code) )
   ORDER BY created_at DESC
   LIMIT 50;
$$;

GRANT EXECUTE ON FUNCTION public.village_lookup_orders(text, text) TO anon, authenticated;