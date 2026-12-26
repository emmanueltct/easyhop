CREATE OR REPLACE FUNCTION public.admin_delete_order(
  p_order_id uuid,
  p_reason text DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_id uuid := auth.uid();
  affected_user_id uuid;
  old_status text;
  old_total integer;
  old_created_at timestamptz;
  clean_reason text := NULLIF(btrim(p_reason), '');
BEGIN
  IF admin_id IS NULL OR NOT public.has_role(admin_id, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;
  IF clean_reason IS NOT NULL AND length(clean_reason) > 500 THEN
    RAISE EXCEPTION 'Deletion reason must be at most 500 characters' USING ERRCODE = '22023';
  END IF;

  SELECT user_id, status, total, created_at
    INTO affected_user_id, old_status, old_total, old_created_at
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
  END IF;

  -- Remove all order-owned operational records before deleting the order row.
  DELETE FROM public.order_activity_logs WHERE order_id = p_order_id;
  DELETE FROM public.refund_reports WHERE order_id = p_order_id;
  DELETE FROM public.order_item_statuses WHERE order_id = p_order_id;
  DELETE FROM public.refunds WHERE order_id = p_order_id;
  DELETE FROM public.orders WHERE id = p_order_id;

  -- Keep only a minimal admin audit entry so the destructive action remains traceable.
  INSERT INTO public.admin_activity_logs (admin_id, action, affected_user_id, reason, details)
  VALUES (
    admin_id,
    'order_deleted',
    affected_user_id,
    clean_reason,
    jsonb_build_object('order_id', p_order_id, 'previous_status', old_status,
      'previous_total', old_total, 'created_at', old_created_at)
  );
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_order(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_order(uuid, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
