-- Add FK from wishlists.product_id to products.id
ALTER TABLE public.wishlists
ADD CONSTRAINT wishlists_product_id_fkey
FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;

-- Add FK from product_market_listings.seller_id to profiles.user_id
ALTER TABLE public.product_market_listings
ADD CONSTRAINT product_market_listings_seller_id_fkey
FOREIGN KEY (seller_id) REFERENCES public.profiles(user_id) ON DELETE CASCADE;