ALTER TABLE public.product_variations
  ADD COLUMN IF NOT EXISTS option_title text,
  ADD COLUMN IF NOT EXISTS option_description text,
  ADD COLUMN IF NOT EXISTS option_image text;

ALTER TABLE public.cart_items
  ADD COLUMN IF NOT EXISTS note text;

ALTER TABLE public.order_item_statuses
  ADD COLUMN IF NOT EXISTS note text;