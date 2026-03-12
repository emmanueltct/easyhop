
-- Add status and blacklist fields to profiles
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
ADD COLUMN IF NOT EXISTS blacklist_reason text,
ADD COLUMN IF NOT EXISTS email text;

-- Create admin_activity_logs table
CREATE TABLE public.admin_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL,
  action text NOT NULL,
  affected_user_id uuid,
  reason text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_activity_logs ENABLE ROW LEVEL SECURITY;

-- Only admins can view/insert logs
CREATE POLICY "Admins can view all logs"
ON public.admin_activity_logs FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert logs"
ON public.admin_activity_logs FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Admin can update profiles (for status/blacklist)
CREATE POLICY "Admins can update all profiles"
ON public.profiles FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Admin can delete profiles
CREATE POLICY "Admins can delete profiles"
ON public.profiles FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Admin can delete cart items
CREATE POLICY "Admins can delete cart items"
ON public.cart_items FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Admin can delete carts
CREATE POLICY "Admins can delete carts"
ON public.carts FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
