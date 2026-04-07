
-- 1. commission_rules
CREATE TABLE public.commission_rules (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  market_id UUID REFERENCES public.markets(id) ON DELETE CASCADE,
  rule_type TEXT NOT NULL DEFAULT 'global_percentage',
  ranges JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.commission_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view commission rules" ON public.commission_rules FOR SELECT USING (true);
CREATE POLICY "Admins can insert commission rules" ON public.commission_rules FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update commission rules" ON public.commission_rules FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete commission rules" ON public.commission_rules FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER update_commission_rules_updated_at BEFORE UPDATE ON public.commission_rules FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. transport_quantity_rules
CREATE TABLE public.transport_quantity_rules (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  min_qty NUMERIC NOT NULL DEFAULT 0,
  max_qty NUMERIC NOT NULL DEFAULT 0,
  unit_type TEXT NOT NULL DEFAULT 'kg',
  extra_cost INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.transport_quantity_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view transport rules" ON public.transport_quantity_rules FOR SELECT USING (true);
CREATE POLICY "Admins can insert transport rules" ON public.transport_quantity_rules FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update transport rules" ON public.transport_quantity_rules FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete transport rules" ON public.transport_quantity_rules FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- 3. product_reviews
CREATE TABLE public.product_reviews (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id UUID NOT NULL,
  user_id UUID NOT NULL,
  rating INTEGER NOT NULL DEFAULT 5,
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view reviews" ON public.product_reviews FOR SELECT USING (true);
CREATE POLICY "Authenticated users can insert reviews" ON public.product_reviews FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own reviews" ON public.product_reviews FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own reviews" ON public.product_reviews FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- 4. cms_pages
CREATE TABLE public.cms_pages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  updated_by UUID,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.cms_pages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view cms pages" ON public.cms_pages FOR SELECT USING (true);
CREATE POLICY "Admins can insert cms pages" ON public.cms_pages FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update cms pages" ON public.cms_pages FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete cms pages" ON public.cms_pages FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- 5. dynamic_sections
CREATE TABLE public.dynamic_sections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  section_type TEXT NOT NULL DEFAULT 'partners',
  title TEXT NOT NULL DEFAULT '',
  content JSONB NOT NULL DEFAULT '{}'::jsonb,
  image_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.dynamic_sections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view active sections" ON public.dynamic_sections FOR SELECT USING (true);
CREATE POLICY "Admins can insert sections" ON public.dynamic_sections FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update sections" ON public.dynamic_sections FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete sections" ON public.dynamic_sections FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER update_dynamic_sections_updated_at BEFORE UPDATE ON public.dynamic_sections FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 6. refund_reports
CREATE TABLE public.refund_reports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID NOT NULL,
  order_item_status_id UUID,
  buyer_id UUID NOT NULL,
  seller_id UUID,
  product_name TEXT NOT NULL DEFAULT '',
  refund_amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  confirmed_by UUID,
  confirmed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.refund_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view all refunds" ON public.refund_reports FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can insert refunds" ON public.refund_reports FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'agent'));
CREATE POLICY "Admins can update refunds" ON public.refund_reports FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Buyers can view own refunds" ON public.refund_reports FOR SELECT TO authenticated USING (auth.uid() = buyer_id);
CREATE POLICY "Sellers can view own refunds" ON public.refund_reports FOR SELECT TO authenticated USING (auth.uid() = seller_id);

-- 7. Modify profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS district TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS sector TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS street_address TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS location_description TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS profile_completed BOOLEAN DEFAULT false;

-- 8. Modify categories
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS image_url TEXT;

-- 9. Allow users to delete own notifications
CREATE POLICY "Users can delete own notifications" ON public.notifications FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Seed default CMS pages
INSERT INTO public.cms_pages (slug, title, content) VALUES
  ('about-us', 'About Us', '<h2>About SokoFresh</h2><p>We connect buyers with fresh produce from local markets.</p>'),
  ('privacy-policy', 'Privacy Policy', '<h2>Privacy Policy</h2><p>Your privacy is important to us.</p>'),
  ('terms-and-conditions', 'Terms & Conditions', '<h2>Terms & Conditions</h2><p>By using our platform, you agree to our terms.</p>')
ON CONFLICT (slug) DO NOTHING;
