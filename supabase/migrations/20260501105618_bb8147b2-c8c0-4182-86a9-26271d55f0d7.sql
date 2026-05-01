-- Village Community Shopping module: separate tables, isolated from main marketplace

-- Locations
CREATE TABLE public.village_districts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.village_sectors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  district_id UUID NOT NULL REFERENCES public.village_districts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (district_id, name)
);

CREATE TABLE public.village_business_areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sector_id UUID NOT NULL REFERENCES public.village_sectors(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  transport_cost INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (sector_id, name)
);

-- Vendors
CREATE TABLE public.village_vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_area_id UUID NOT NULL REFERENCES public.village_business_areas(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  business_name TEXT,
  phone TEXT NOT NULL,
  commission_percent NUMERIC NOT NULL DEFAULT 5,
  blocked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Catalog
CREATE TABLE public.village_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  default_unit TEXT NOT NULL DEFAULT 'piece',
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.village_vendor_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES public.village_vendors(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.village_products(id) ON DELETE CASCADE,
  unit TEXT NOT NULL,
  price INTEGER NOT NULL,
  available BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (vendor_id, product_id, unit)
);

-- Orders
CREATE TABLE public.village_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_user_id UUID,
  buyer_name TEXT NOT NULL,
  buyer_phone TEXT NOT NULL,
  vendor_id UUID NOT NULL REFERENCES public.village_vendors(id) ON DELETE RESTRICT,
  business_area_id UUID NOT NULL REFERENCES public.village_business_areas(id),
  sector_id UUID NOT NULL REFERENCES public.village_sectors(id),
  district_id UUID NOT NULL REFERENCES public.village_districts(id),
  subtotal INTEGER NOT NULL DEFAULT 0,
  transport INTEGER NOT NULL DEFAULT 0,
  commission INTEGER NOT NULL DEFAULT 0,
  total_paid INTEGER NOT NULL DEFAULT 0,
  refund_amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.village_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.village_orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.village_products(id),
  product_name TEXT NOT NULL,
  unit TEXT NOT NULL,
  quantity NUMERIC NOT NULL DEFAULT 1,
  unit_price INTEGER NOT NULL,
  total INTEGER NOT NULL,
  unavailable BOOLEAN NOT NULL DEFAULT false,
  refund_amount INTEGER NOT NULL DEFAULT 0,
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Settings (singleton)
CREATE TABLE public.village_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  feature_enabled BOOLEAN NOT NULL DEFAULT true,
  whatsapp_template TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT singleton CHECK (id = 1)
);
INSERT INTO public.village_settings (id) VALUES (1);

-- Triggers for updated_at
CREATE TRIGGER trg_vendors_updated BEFORE UPDATE ON public.village_vendors
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_orders_updated BEFORE UPDATE ON public.village_orders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_settings_updated BEFORE UPDATE ON public.village_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Enable RLS
ALTER TABLE public.village_districts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.village_sectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.village_business_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.village_vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.village_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.village_vendor_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.village_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.village_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.village_settings ENABLE ROW LEVEL SECURITY;

-- Public read for catalog/locations/settings
CREATE POLICY "Anyone view districts" ON public.village_districts FOR SELECT USING (true);
CREATE POLICY "Anyone view sectors" ON public.village_sectors FOR SELECT USING (true);
CREATE POLICY "Anyone view business areas" ON public.village_business_areas FOR SELECT USING (true);
CREATE POLICY "Anyone view vendors" ON public.village_vendors FOR SELECT USING (true);
CREATE POLICY "Anyone view products" ON public.village_products FOR SELECT USING (true);
CREATE POLICY "Anyone view vendor products" ON public.village_vendor_products FOR SELECT USING (true);
CREATE POLICY "Anyone view settings" ON public.village_settings FOR SELECT USING (true);

-- Admin full CRUD
CREATE POLICY "Admin manage districts" ON public.village_districts FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin manage sectors" ON public.village_sectors FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin manage areas" ON public.village_business_areas FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin manage vendors" ON public.village_vendors FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin manage products" ON public.village_products FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin manage vendor products" ON public.village_vendor_products FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin update settings" ON public.village_settings FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Orders: anyone (incl. anon guest) can insert; buyers see own; admin sees all
CREATE POLICY "Anyone create village orders" ON public.village_orders FOR INSERT WITH CHECK (true);
CREATE POLICY "Buyers view own village orders" ON public.village_orders FOR SELECT USING (auth.uid() IS NOT NULL AND buyer_user_id = auth.uid());
CREATE POLICY "Admin view all village orders" ON public.village_orders FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin update village orders" ON public.village_orders FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Anyone create village order items" ON public.village_order_items FOR INSERT WITH CHECK (true);
CREATE POLICY "Buyers view own village order items" ON public.village_order_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.village_orders o WHERE o.id = village_order_items.order_id AND o.buyer_user_id = auth.uid())
);
CREATE POLICY "Admin view all village order items" ON public.village_order_items FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin update village order items" ON public.village_order_items FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

-- Refund function: admin marks an item unavailable, posts refund credit to wallet if buyer is logged-in user
CREATE OR REPLACE FUNCTION public.village_mark_item_unavailable(_item_id UUID, _refund INTEGER, _comment TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  it RECORD;
  ord RECORD;
  total_refund INTEGER;
BEGIN
  IF NOT has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Only admins can mark items unavailable';
  END IF;

  SELECT * INTO it FROM village_order_items WHERE id = _item_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item not found'; END IF;
  IF it.unavailable THEN RETURN; END IF;

  UPDATE village_order_items
     SET unavailable = true, refund_amount = _refund, comment = _comment
   WHERE id = _item_id;

  SELECT COALESCE(SUM(refund_amount), 0)::int INTO total_refund
    FROM village_order_items WHERE order_id = it.order_id;

  UPDATE village_orders SET refund_amount = total_refund, updated_at = now()
   WHERE id = it.order_id;

  SELECT * INTO ord FROM village_orders WHERE id = it.order_id;

  IF ord.buyer_user_id IS NOT NULL AND _refund > 0 THEN
    PERFORM post_wallet_entry(
      ord.buyer_user_id, 'refund_credit'::text, _refund::integer,
      'village_order'::text, it.order_id,
      ('Village refund: ' || it.product_name)::text,
      auth.uid(), false
    );
  END IF;
END;
$$;