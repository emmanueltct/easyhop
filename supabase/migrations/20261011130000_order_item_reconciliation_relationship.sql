-- Keep the existing order-item records and add the relationship required for
-- PostgREST embeds from orders. NOT VALID preserves any legacy orphan rows
-- while enforcing the relationship for new or updated rows.
ALTER TABLE public.order_item_statuses
  ADD COLUMN product_id uuid;

CREATE INDEX order_item_statuses_order_id_idx
  ON public.order_item_statuses(order_id);

ALTER TABLE public.order_item_statuses
  ADD CONSTRAINT order_item_statuses_order_id_fkey
  FOREIGN KEY (order_id) REFERENCES public.orders(id) NOT VALID;

-- Recover product IDs where the historical order snapshot retained them.
UPDATE public.order_item_statuses AS item_status
SET product_id = product.id
FROM public.orders AS order_row
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(order_row.cart_snapshot) = 'array'
    THEN order_row.cart_snapshot ELSE '[]'::jsonb END
) AS cart_item
JOIN public.products AS product
  ON product.id::text = cart_item.value->>'product_id'
WHERE item_status.order_id = order_row.id
  AND item_status.product_id IS NULL
  AND item_status.variation_id = cart_item.value->>'variation_id';

NOTIFY pgrst, 'reload schema';
