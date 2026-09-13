DROP POLICY IF EXISTS "Admins/agents/sellers insert order activity" ON public.order_activity_logs;
CREATE POLICY "Admins/agents/sellers insert order activity"
ON public.order_activity_logs FOR INSERT TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'agent'::app_role)
  OR has_role(auth.uid(), 'seller'::app_role)
  OR has_role(auth.uid(), 'driver'::app_role)
  OR has_role(auth.uid(), 'order_support'::app_role)
);