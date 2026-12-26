-- Admin-controlled purchase locks for a whole market or seller.
CREATE TABLE public.cart_purchase_locks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id uuid REFERENCES public.markets(id) ON DELETE CASCADE,
  seller_id uuid REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT cart_purchase_locks_one_target CHECK (num_nonnulls(market_id, seller_id) = 1)
);

CREATE UNIQUE INDEX cart_purchase_locks_market_unique
  ON public.cart_purchase_locks (market_id) WHERE market_id IS NOT NULL;
CREATE UNIQUE INDEX cart_purchase_locks_seller_unique
  ON public.cart_purchase_locks (seller_id) WHERE seller_id IS NOT NULL;

ALTER TABLE public.cart_purchase_locks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view cart purchase locks"
  ON public.cart_purchase_locks FOR SELECT TO public USING (true);
CREATE POLICY "Admins can manage cart purchase locks"
  ON public.cart_purchase_locks FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.reject_locked_cart_item()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cart_market_id text;
  listing_seller_id uuid;
  lock_message text;
BEGIN
  SELECT c.market_id INTO cart_market_id
  FROM public.carts c
  WHERE c.id = NEW.cart_id;

  SELECT l.seller_id INTO listing_seller_id
  FROM public.product_variations v
  JOIN public.product_market_listings l ON l.id = v.listing_id
  WHERE v.id::text = NEW.variation_id
    AND l.product_id::text = NEW.product_id
    AND l.market_id::text = cart_market_id;

  SELECT pl.message INTO lock_message
  FROM public.cart_purchase_locks pl
  WHERE pl.market_id::text = cart_market_id
  LIMIT 1;

  IF lock_message IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = lock_message;
  END IF;

  IF listing_seller_id IS NOT NULL THEN
    SELECT pl.message INTO lock_message
    FROM public.cart_purchase_locks pl
    WHERE pl.seller_id = listing_seller_id
    LIMIT 1;

    IF lock_message IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = lock_message;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER reject_locked_cart_item
  BEFORE INSERT OR UPDATE OF cart_id, product_id, variation_id, quantity
  ON public.cart_items
  FOR EACH ROW EXECUTE FUNCTION public.reject_locked_cart_item();

NOTIFY pgrst, 'reload schema';
