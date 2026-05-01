ALTER TABLE public.village_vendors DROP CONSTRAINT IF EXISTS village_vendors_transport_mode_chk;
ALTER TABLE public.village_vendors ADD CONSTRAINT village_vendors_transport_mode_chk
  CHECK (transport_mode = ANY (ARRAY['negotiable'::text, 'fixed'::text, 'distance_range'::text, 'percentage'::text, 'free_above'::text, 'self_pickup_only'::text]));