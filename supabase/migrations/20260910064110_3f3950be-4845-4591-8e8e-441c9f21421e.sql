
CREATE OR REPLACE FUNCTION public.is_driver_of_order(_driver_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.drivers d WHERE d.id = _driver_id AND d.user_id = _user_id)
$$;

CREATE OR REPLACE FUNCTION public.buyer_has_order_with_driver(_driver_id uuid, _buyer_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.orders o WHERE o.driver_id = _driver_id AND o.user_id = _buyer_id)
$$;

CREATE OR REPLACE FUNCTION public.driver_can_see_buyer_profile(_driver_user_id uuid, _profile_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.orders o
    JOIN public.drivers d ON d.id = o.driver_id
    WHERE o.user_id = _profile_user_id AND d.user_id = _driver_user_id
  )
$$;

GRANT EXECUTE ON FUNCTION public.is_driver_of_order(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.buyer_has_order_with_driver(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.driver_can_see_buyer_profile(uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "Drivers view profiles for assigned orders" ON public.profiles;
CREATE POLICY "Drivers view profiles for assigned orders" ON public.profiles
FOR SELECT USING (
  has_role(auth.uid(), 'driver'::app_role)
  AND public.driver_can_see_buyer_profile(auth.uid(), profiles.user_id)
);

DROP POLICY IF EXISTS "Drivers can view assigned orders" ON public.orders;
CREATE POLICY "Drivers can view assigned orders" ON public.orders
FOR SELECT USING (
  (driver_id IN (SELECT d.id FROM public.drivers d WHERE d.registered_by = auth.uid()))
  OR public.is_driver_of_order(orders.driver_id, auth.uid())
);

DROP POLICY IF EXISTS "Drivers can update assigned orders" ON public.orders;
CREATE POLICY "Drivers can update assigned orders" ON public.orders
FOR UPDATE USING (public.is_driver_of_order(orders.driver_id, auth.uid()));

DROP POLICY IF EXISTS "Scoped driver visibility" ON public.drivers;
CREATE POLICY "Scoped driver visibility" ON public.drivers
FOR SELECT USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'agent'::app_role)
  OR registered_by = auth.uid()
  OR user_id = auth.uid()
  OR public.buyer_has_order_with_driver(drivers.id, auth.uid())
);
