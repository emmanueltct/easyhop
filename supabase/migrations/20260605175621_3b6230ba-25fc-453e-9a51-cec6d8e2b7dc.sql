ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS min_request_amount integer,
  ADD COLUMN IF NOT EXISTS max_request_amount integer;