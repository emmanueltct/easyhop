ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS support_brief text,
  ADD COLUMN IF NOT EXISTS support_brief_by uuid,
  ADD COLUMN IF NOT EXISTS support_brief_at timestamptz;

CREATE POLICY "Order support can view all orders" ON public.orders
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'order_support'::app_role));

CREATE POLICY "Order support can update orders" ON public.orders
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'order_support'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'order_support'::app_role));

CREATE POLICY "Order support can view profiles" ON public.profiles
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'order_support'::app_role));

CREATE POLICY "Order support can view order items" ON public.order_item_statuses
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'order_support'::app_role));

CREATE POLICY "Order support can view order logs" ON public.order_activity_logs
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'order_support'::app_role));

CREATE POLICY "Order support can view roles" ON public.user_roles
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'order_support'::app_role));