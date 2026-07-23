
ALTER TABLE public.commission_rules DROP CONSTRAINT IF EXISTS commission_rules_seller_id_fkey;
ALTER TABLE public.commission_rules
  ADD CONSTRAINT commission_rules_seller_id_fkey
  FOREIGN KEY (seller_id) REFERENCES auth.users(id) ON DELETE CASCADE;
