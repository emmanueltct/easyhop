-- Allow agents and drivers to view profiles (needed to display seller info on orders)
CREATE POLICY "Agents can view profiles"
ON public.profiles FOR SELECT
USING (public.has_role(auth.uid(), 'agent'));

CREATE POLICY "Drivers can view profiles"
ON public.profiles FOR SELECT
USING (public.has_role(auth.uid(), 'driver'));