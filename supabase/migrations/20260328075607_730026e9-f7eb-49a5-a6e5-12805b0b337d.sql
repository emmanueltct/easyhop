
-- Product discounts table
CREATE TABLE public.product_discounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.product_market_listings(id) ON DELETE CASCADE,
  discount_type TEXT NOT NULL DEFAULT 'percentage' CHECK (discount_type IN ('percentage', 'fixed')),
  discount_value NUMERIC NOT NULL DEFAULT 0,
  starts_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  expires_at TIMESTAMP WITH TIME ZONE,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.product_discounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active discounts" ON public.product_discounts FOR SELECT TO public USING (true);
CREATE POLICY "Admins can manage discounts" ON public.product_discounts FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Sellers can manage own discounts" ON public.product_discounts FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM product_market_listings WHERE product_market_listings.id = product_discounts.listing_id AND product_market_listings.seller_id = auth.uid())
) WITH CHECK (
  EXISTS (SELECT 1 FROM product_market_listings WHERE product_market_listings.id = product_discounts.listing_id AND product_market_listings.seller_id = auth.uid())
);

-- Wishlists table
CREATE TABLE public.wishlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  product_id UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(user_id, product_id)
);

ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own wishlist" ON public.wishlists FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own wishlist" ON public.wishlists FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own wishlist" ON public.wishlists FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Update platform_fees with advanced commission and delivery config
ALTER TABLE public.platform_fees 
  ADD COLUMN IF NOT EXISTS commission_mode TEXT NOT NULL DEFAULT 'buyer' CHECK (commission_mode IN ('seller', 'buyer', 'shared', 'embedded')),
  ADD COLUMN IF NOT EXISTS commission_seller_share NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS commission_buyer_share NUMERIC NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS delivery_mode TEXT NOT NULL DEFAULT 'calculated' CHECK (delivery_mode IN ('negotiable', 'calculated')),
  ADD COLUMN IF NOT EXISTS delivery_base_price INTEGER NOT NULL DEFAULT 1500,
  ADD COLUMN IF NOT EXISTS delivery_base_km NUMERIC NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS delivery_extra_per_km INTEGER NOT NULL DEFAULT 300,
  ADD COLUMN IF NOT EXISTS min_order_amount INTEGER NOT NULL DEFAULT 0;

-- Order item statuses for agent picking
CREATE TABLE public.order_item_statuses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL,
  product_name TEXT NOT NULL,
  variation_id TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price INTEGER NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'picked', 'not_available')),
  refund_amount INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.order_item_statuses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view all" ON public.order_item_statuses FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Agents can view assigned" ON public.order_item_statuses FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM orders WHERE orders.id = order_item_statuses.order_id AND orders.assigned_agent_id = auth.uid())
);
CREATE POLICY "Agents can update assigned" ON public.order_item_statuses FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM orders WHERE orders.id = order_item_statuses.order_id AND orders.assigned_agent_id = auth.uid())
);
CREATE POLICY "Agents can insert" ON public.order_item_statuses FOR INSERT TO authenticated WITH CHECK (
  has_role(auth.uid(), 'agent'::app_role) OR has_role(auth.uid(), 'admin'::app_role)
);
CREATE POLICY "Buyers can view own order items" ON public.order_item_statuses FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM orders WHERE orders.id = order_item_statuses.order_id AND orders.user_id = auth.uid())
);

-- Add refund_amount to orders
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS refund_amount INTEGER NOT NULL DEFAULT 0;
