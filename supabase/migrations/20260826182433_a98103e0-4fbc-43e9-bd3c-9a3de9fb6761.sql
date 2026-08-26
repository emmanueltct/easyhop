CREATE OR REPLACE FUNCTION public.village_lookup_orders(_phone text, _code text)
RETURNS SETOF village_orders
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT * FROM public.village_orders
   WHERE COALESCE(trim(_code), '') <> ''
     AND regexp_replace(buyer_phone, '\D', '', 'g') = regexp_replace(COALESCE(_phone,''), '\D', '', 'g')
     AND regexp_replace(COALESCE(_phone,''), '\D', '', 'g') <> ''
     AND upper(tracking_code) = upper(trim(_code))
   ORDER BY created_at DESC
   LIMIT 50;
$$;

CREATE OR REPLACE FUNCTION public.village_track_items(_order_ids uuid[], _phone text)
RETURNS SETOF village_order_items
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT i.* FROM public.village_order_items i
    JOIN public.village_orders o ON o.id = i.order_id
   WHERE i.order_id = ANY(_order_ids)
     AND regexp_replace(COALESCE(_phone,''), '\D', '', 'g') <> ''
     AND regexp_replace(o.buyer_phone, '\D', '', 'g') = regexp_replace(COALESCE(_phone,''), '\D', '', 'g');
$$;

REVOKE ALL ON FUNCTION public.village_track_items(uuid[], text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.village_track_items(uuid[], text) TO anon, authenticated;