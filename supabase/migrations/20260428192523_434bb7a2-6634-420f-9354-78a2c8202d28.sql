CREATE OR REPLACE FUNCTION public.upsert_push_subscription(
  _endpoint text,
  _p256dh text,
  _auth text,
  _user_agent text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid;
  new_id uuid;
BEGIN
  uid := auth.uid();
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Atomically remove any existing row for this endpoint (regardless of owner)
  DELETE FROM public.push_subscriptions WHERE endpoint = _endpoint;

  INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, last_used_at)
  VALUES (uid, _endpoint, _p256dh, _auth, _user_agent, now())
  RETURNING id INTO new_id;

  RETURN new_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_push_subscription(text, text, text, text) TO authenticated;