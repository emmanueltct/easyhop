ALTER TABLE public.village_vendors DROP CONSTRAINT IF EXISTS village_vendors_commission_payer_chk;
ALTER TABLE public.village_vendors ADD CONSTRAINT village_vendors_commission_payer_chk
  CHECK (commission_payer = ANY (ARRAY['buyer'::text, 'vendor'::text, 'shared'::text, 'embedded'::text]));