
-- Add delivery address fields to orders
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_address text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_lat numeric;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_lng numeric;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_distance_km numeric DEFAULT 0;

-- Add email to drivers so they can have login accounts
ALTER TABLE public.drivers ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE public.drivers ADD COLUMN IF NOT EXISTS user_id uuid;

-- Add "buyer_confirmed" status support (buyer confirms receipt)
-- No schema change needed, just a status value

-- Update driver RLS: drivers with user_id can view orders assigned to them
CREATE POLICY "Drivers can update assigned orders"
ON public.orders
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM drivers d WHERE d.id = orders.driver_id AND d.user_id = auth.uid()
  )
);

-- Buyers can update own orders (for confirming receipt)
CREATE POLICY "Buyers can update own orders"
ON public.orders
FOR UPDATE
USING (auth.uid() = user_id);
