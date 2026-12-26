-- Fail closed when a cart item cannot be tied to a listing in that cart's market.
-- This ensures seller purchase locks cannot be skipped by a missing/mismatched listing lookup.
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

  IF cart_market_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Cart market could not be verified.';
  END IF;

  SELECT l.seller_id INTO listing_seller_id
  FROM public.product_variations v
  JOIN public.product_market_listings l ON l.id = v.listing_id
  WHERE v.id::text = NEW.variation_id
    AND l.product_id::text = NEW.product_id
    AND l.market_id::text = cart_market_id;

  IF NOT FOUND OR listing_seller_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Product is not available in this cart market.';
  END IF;

  SELECT pl.message INTO lock_message
  FROM public.cart_purchase_locks pl
  WHERE pl.market_id::text = cart_market_id
  LIMIT 1;

  IF lock_message IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = lock_message;
  END IF;

  SELECT pl.message INTO lock_message
  FROM public.cart_purchase_locks pl
  WHERE pl.seller_id = listing_seller_id
  LIMIT 1;

  IF lock_message IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = lock_message;
  END IF;

  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';
