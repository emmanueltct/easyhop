
-- Drivers table for registered drivers
CREATE TABLE public.drivers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL,
  vehicle_plate text NOT NULL,
  registered_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view drivers" ON public.drivers FOR SELECT TO authenticated USING (true);
CREATE POLICY "Sellers and admins can insert drivers" ON public.drivers FOR INSERT TO authenticated WITH CHECK (
  has_role(auth.uid(), 'seller') OR has_role(auth.uid(), 'admin')
);
CREATE POLICY "Admins can update drivers" ON public.drivers FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete drivers" ON public.drivers FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'));

-- Platform fees config table (single row)
CREATE TABLE public.platform_fees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transport_fee_per_km integer NOT NULL DEFAULT 200,
  agent_commission_percent numeric NOT NULL DEFAULT 5,
  client_fee_percent numeric NOT NULL DEFAULT 3,
  seller_fee_percent numeric NOT NULL DEFAULT 2,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_fees ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can view fees" ON public.platform_fees FOR SELECT TO authenticated USING (true);
CREATE POLICY "Public can view fees" ON public.platform_fees FOR SELECT TO public USING (true);
CREATE POLICY "Admins can insert fees" ON public.platform_fees FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update fees" ON public.platform_fees FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'));

-- Insert default fee config
INSERT INTO public.platform_fees (transport_fee_per_km, agent_commission_percent, client_fee_percent, seller_fee_percent) VALUES (200, 5, 3, 2);

-- Add columns to orders for driver and fees
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS driver_id uuid REFERENCES public.drivers(id);
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS transport_fee integer NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS agent_commission integer NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS platform_fee integer NOT NULL DEFAULT 0;

-- Sellers can view orders from markets where they have listings
CREATE POLICY "Sellers can view orders from their markets" ON public.orders FOR SELECT TO authenticated USING (
  EXISTS (
    SELECT 1 FROM product_market_listings
    WHERE product_market_listings.seller_id = auth.uid()
    AND product_market_listings.market_id::text = orders.market_id
  )
);

-- Sellers can update driver assignment on orders
CREATE POLICY "Sellers can update driver on orders" ON public.orders FOR UPDATE TO authenticated USING (
  EXISTS (
    SELECT 1 FROM product_market_listings
    WHERE product_market_listings.seller_id = auth.uid()
    AND product_market_listings.market_id::text = orders.market_id
  )
);

-- Drivers can view their assigned orders
CREATE POLICY "Drivers can view assigned orders" ON public.orders FOR SELECT TO authenticated USING (
  driver_id IN (SELECT d.id FROM drivers d WHERE d.registered_by = auth.uid()) 
  OR EXISTS (SELECT 1 FROM drivers d WHERE d.id = orders.driver_id AND d.registered_by IS NOT NULL AND has_role(auth.uid(), 'driver'))
);

-- Enable realtime for orders
ALTER PUBLICATION supabase_realtime ADD TABLE public.drivers;
ALTER PUBLICATION supabase_realtime ADD TABLE public.platform_fees;
