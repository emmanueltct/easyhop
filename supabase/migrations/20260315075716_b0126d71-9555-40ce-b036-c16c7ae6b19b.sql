
-- Categories table
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  icon text NOT NULL DEFAULT '🛒',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view categories" ON public.categories FOR SELECT TO public USING (true);
CREATE POLICY "Admins can insert categories" ON public.categories FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update categories" ON public.categories FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete categories" ON public.categories FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'));

-- Seed default categories
INSERT INTO public.categories (name, icon) VALUES
  ('Fruits', '🍎'),
  ('Vegetables', '🥕'),
  ('Grains & Cereals', '🌾'),
  ('Dairy & Eggs', '🥚'),
  ('Meat & Fish', '🥩'),
  ('Spices & Herbs', '🌿'),
  ('Beverages', '🥤'),
  ('Snacks', '🍿');

-- Markets table
CREATE TABLE public.markets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  image_url text,
  lat numeric NOT NULL DEFAULT 0,
  lng numeric NOT NULL DEFAULT 0,
  address text,
  nearest_street text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.markets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view markets" ON public.markets FOR SELECT TO public USING (true);
CREATE POLICY "Admins can insert markets" ON public.markets FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update markets" ON public.markets FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete markets" ON public.markets FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_markets_updated_at BEFORE UPDATE ON public.markets FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Products table
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  image_url text,
  created_by uuid NOT NULL,
  allow_amount_request boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view products" ON public.products FOR SELECT TO public USING (true);
CREATE POLICY "Admins can insert products" ON public.products FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Sellers can insert products" ON public.products FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'seller'));
CREATE POLICY "Admins can update products" ON public.products FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Sellers can update own products" ON public.products FOR UPDATE TO authenticated USING (created_by = auth.uid());
CREATE POLICY "Admins can delete products" ON public.products FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Sellers can delete own products" ON public.products FOR DELETE TO authenticated USING (created_by = auth.uid());

CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Product market listings (links product to market with seller and status)
CREATE TABLE public.product_market_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  market_id uuid NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(product_id, market_id, seller_id)
);

ALTER TABLE public.product_market_listings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view listings" ON public.product_market_listings FOR SELECT TO public USING (true);
CREATE POLICY "Admins can insert listings" ON public.product_market_listings FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Sellers can insert own listings" ON public.product_market_listings FOR INSERT TO authenticated WITH CHECK (seller_id = auth.uid());
CREATE POLICY "Admins can update listings" ON public.product_market_listings FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Sellers can update own listings" ON public.product_market_listings FOR UPDATE TO authenticated USING (seller_id = auth.uid());
CREATE POLICY "Admins can delete listings" ON public.product_market_listings FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Sellers can delete own listings" ON public.product_market_listings FOR DELETE TO authenticated USING (seller_id = auth.uid());

CREATE TRIGGER update_listings_updated_at BEFORE UPDATE ON public.product_market_listings FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Product variations (per listing)
CREATE TABLE public.product_variations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.product_market_listings(id) ON DELETE CASCADE,
  unit text NOT NULL,
  quantity numeric NOT NULL DEFAULT 1,
  price integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.product_variations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view variations" ON public.product_variations FOR SELECT TO public USING (true);
CREATE POLICY "Admins can insert variations" ON public.product_variations FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Sellers can insert own variations" ON public.product_variations FOR INSERT TO authenticated 
  WITH CHECK (EXISTS (SELECT 1 FROM public.product_market_listings WHERE id = listing_id AND seller_id = auth.uid()));
CREATE POLICY "Admins can update variations" ON public.product_variations FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Sellers can update own variations" ON public.product_variations FOR UPDATE TO authenticated 
  USING (EXISTS (SELECT 1 FROM public.product_market_listings WHERE id = product_variations.listing_id AND seller_id = auth.uid()));
CREATE POLICY "Admins can delete variations" ON public.product_variations FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Sellers can delete own variations" ON public.product_variations FOR DELETE TO authenticated 
  USING (EXISTS (SELECT 1 FROM public.product_market_listings WHERE id = product_variations.listing_id AND seller_id = auth.uid()));
