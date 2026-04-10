
ALTER TABLE public.commission_rules
ADD COLUMN commission_mode text DEFAULT NULL;

COMMENT ON COLUMN public.commission_rules.commission_mode IS 'Per-market commission mode override. NULL = use global platform_fees.commission_mode. Values: buyer, seller, shared, embedded';
