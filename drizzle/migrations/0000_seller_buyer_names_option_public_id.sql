ALTER TABLE public.product_variations ADD COLUMN IF NOT EXISTS option_image_public_id text;

CREATE OR REPLACE FUNCTION public.seller_order_buyer_names(_order_ids uuid[])
RETURNS TABLE(order_id uuid, full_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT o.id, NULLIF(trim(p.full_name), '')
  FROM orders o
  LEFT JOIN profiles p ON p.user_id = o.user_id
  WHERE o.id = ANY(_order_ids)
    AND auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM order_item_statuses s WHERE s.order_id = o.id AND s.seller_id = auth.uid())
      OR EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(o.cart_snapshot)='array' THEN o.cart_snapshot ELSE '[]'::jsonb END) e WHERE e->>'seller_id' = auth.uid()::text)
      OR has_role(auth.uid(), 'admin')
    );
$$;
REVOKE EXECUTE ON FUNCTION public.seller_order_buyer_names(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.seller_order_buyer_names(uuid[]) TO authenticated;