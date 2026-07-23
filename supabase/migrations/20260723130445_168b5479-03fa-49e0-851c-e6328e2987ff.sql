
ALTER TABLE public.commission_rules
  ADD COLUMN IF NOT EXISTS seller_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS commission_rules_scope_unique
  ON public.commission_rules (
    COALESCE(market_id::text, ''),
    COALESCE(seller_id::text, '')
  );
