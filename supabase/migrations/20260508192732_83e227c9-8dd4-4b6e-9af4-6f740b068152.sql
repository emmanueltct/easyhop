ALTER TABLE public.village_order_items
ADD COLUMN IF NOT EXISTS vendor_product_id UUID REFERENCES public.village_vendor_products(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_village_order_items_vendor_product_id
ON public.village_order_items(vendor_product_id);