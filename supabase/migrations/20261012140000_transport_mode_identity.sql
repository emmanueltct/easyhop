ALTER TABLE public.transport_modes
  ADD COLUMN description text NOT NULL DEFAULT '',
  ADD COLUMN image_url text;

ALTER TABLE public.transport_modes
  ADD CONSTRAINT transport_modes_description_length
    CHECK (char_length(description) <= 240),
  ADD CONSTRAINT transport_modes_image_url_scheme
    CHECK (image_url IS NULL OR image_url ~ '^https?://');

CREATE OR REPLACE FUNCTION public.get_transport_options(
  p_market_id text, p_quote_id uuid, p_subtotal integer, p_cart_snapshot jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q public.delivery_quotes%ROWTYPE; result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO q FROM public.delivery_quotes
  WHERE id = p_quote_id AND user_id = auth.uid() AND market_id = p_market_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid delivery quote'; END IF;
  IF q.created_at < now() - interval '2 hours' THEN RAISE EXCEPTION 'Delivery quote expired; please recalculate'; END IF;
  SELECT COALESCE(jsonb_agg(
    public.calculate_transport_allocation(m.id, p_market_id, q.distance_km, p_subtotal, p_cart_snapshot)
      || jsonb_build_object('image_url', m.image_url, 'description', m.description,
        'max_weight_kg', scoped_pricing.max_weight_kg, 'max_volume_liters', scoped_pricing.max_volume_liters)
    ORDER BY m.name
  ), '[]'::jsonb)
  INTO result FROM public.transport_modes m
  LEFT JOIN LATERAL (
    SELECT p.max_weight_kg, p.max_volume_liters
    FROM public.transport_mode_pricing p
    WHERE p.mode_id = m.id AND p.active
      AND (p.market_id = p_market_id::uuid OR p.market_id IS NULL)
    ORDER BY (p.market_id IS NOT NULL) DESC
    LIMIT 1
  ) scoped_pricing ON true
  WHERE m.active;
  RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.get_transport_options(text,uuid,integer,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_transport_options(text,uuid,integer,jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';
