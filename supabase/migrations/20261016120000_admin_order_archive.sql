ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid,
  ADD COLUMN IF NOT EXISTS archived_reason text;

DROP POLICY IF EXISTS "Users can view own orders" ON public.orders;
CREATE POLICY "Users can view own unarchived orders" ON public.orders
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND archived_at IS NULL);

DROP POLICY IF EXISTS "Buyers can update own orders" ON public.orders;
CREATE POLICY "Buyers can update own unarchived orders" ON public.orders
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND archived_at IS NULL)
  WITH CHECK (auth.uid() = user_id AND archived_at IS NULL);

CREATE OR REPLACE FUNCTION public.guard_order_archive_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
    AND NOT public.has_role(auth.uid(), 'admin'::public.app_role)
    AND ROW(NEW.archived_at, NEW.archived_by, NEW.archived_reason)
      IS DISTINCT FROM ROW(OLD.archived_at, OLD.archived_by, OLD.archived_reason) THEN
    RAISE EXCEPTION 'Administrator access required to change order visibility'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_order_archive_fields() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS guard_order_archive_fields ON public.orders;
CREATE TRIGGER guard_order_archive_fields
  BEFORE UPDATE OF archived_at, archived_by, archived_reason ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_order_archive_fields();

CREATE OR REPLACE FUNCTION public.set_customer_order_archived(
  p_order_id uuid,
  p_archived boolean,
  p_reason text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_id uuid := auth.uid();
  affected_user_id uuid;
  current_archived_at timestamptz;
  clean_reason text := NULLIF(btrim(p_reason), '');
BEGIN
  IF admin_id IS NULL OR NOT public.has_role(admin_id, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;

  IF p_archived IS NULL THEN
    RAISE EXCEPTION 'Archive state is required' USING ERRCODE = '22023';
  END IF;

  IF p_archived AND (clean_reason IS NULL OR length(clean_reason) > 500) THEN
    RAISE EXCEPTION 'Provide an archive reason of up to 500 characters' USING ERRCODE = '22023';
  END IF;

  SELECT o.user_id, o.archived_at
    INTO affected_user_id, current_archived_at
    FROM public.orders AS o
    WHERE o.id = p_order_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
  END IF;

  IF (current_archived_at IS NOT NULL) = p_archived THEN
    RETURN false;
  END IF;

  UPDATE public.orders
    SET archived_at = CASE WHEN p_archived THEN now() ELSE NULL END,
        archived_by = CASE WHEN p_archived THEN admin_id ELSE NULL END,
        archived_reason = CASE WHEN p_archived THEN clean_reason ELSE NULL END
    WHERE id = p_order_id;

  INSERT INTO public.admin_activity_logs (admin_id, action, affected_user_id, reason, details)
    VALUES (
      admin_id,
      CASE WHEN p_archived THEN 'order_archived' ELSE 'order_restored' END,
      affected_user_id,
      clean_reason,
      jsonb_build_object('order_id', p_order_id)
    );

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.set_customer_order_archived(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_customer_order_archived(uuid, boolean, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
