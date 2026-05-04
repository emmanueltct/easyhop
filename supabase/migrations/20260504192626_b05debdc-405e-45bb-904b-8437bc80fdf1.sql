ALTER TABLE public.platform_fees
  ADD COLUMN IF NOT EXISTS free_delivery_threshold integer NOT NULL DEFAULT 0;