
ALTER TABLE public.village_vendors
  DROP CONSTRAINT IF EXISTS village_vendors_commission_payer_chk;

ALTER TABLE public.village_vendors
  ADD CONSTRAINT village_vendors_commission_payer_chk
  CHECK (commission_payer = ANY (ARRAY['buyer'::text, 'vendor'::text, 'shared'::text]));

ALTER TABLE public.village_vendors
  ADD COLUMN IF NOT EXISTS commission_buyer_share numeric NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS commission_vendor_share numeric NOT NULL DEFAULT 50;
