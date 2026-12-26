ALTER TABLE public.product_variations
  ADD COLUMN IF NOT EXISTS option_image_public_id text;

NOTIFY pgrst, 'reload schema';
