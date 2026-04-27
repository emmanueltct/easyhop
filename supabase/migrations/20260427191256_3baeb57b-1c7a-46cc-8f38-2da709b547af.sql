
-- 1) Only credit earnings when buyer confirms
CREATE OR REPLACE FUNCTION public.credit_earnings_on_delivery()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  item record;
  already_credited integer;
  platform_owner uuid;
  platform_total integer;
BEGIN
  -- Only credit when buyer explicitly confirms receipt
  IF NEW.status <> 'buyer_confirmed' THEN RETURN NEW; END IF;
  IF OLD.status = NEW.status THEN RETURN NEW; END IF;

  SELECT COUNT(*) INTO already_credited FROM wallet_ledger
   WHERE reference_type = 'order' AND reference_id = NEW.id AND entry_type = 'earning';
  IF already_credited > 0 THEN RETURN NEW; END IF;

  FOR item IN
    SELECT seller_id, SUM(unit_price * quantity)::integer AS gross
      FROM order_item_statuses
     WHERE order_id = NEW.id AND seller_id IS NOT NULL
       AND status NOT IN ('refunded', 'cancelled', 'refund_pending', 'not_available')
     GROUP BY seller_id
  LOOP
    PERFORM post_wallet_entry(
      item.seller_id, 'earning'::text, item.gross::integer,
      'order'::text, NEW.id,
      ('Order confirmed #' || substring(NEW.id::text, 1, 8))::text,
      NULL::uuid, false
    );
  END LOOP;

  IF NEW.assigned_agent_id IS NOT NULL AND COALESCE(NEW.agent_commission, 0) > 0 THEN
    PERFORM post_wallet_entry(
      NEW.assigned_agent_id, 'earning'::text, NEW.agent_commission::integer,
      'order'::text, NEW.id,
      ('Agent commission #' || substring(NEW.id::text, 1, 8))::text,
      NULL::uuid, false
    );
  END IF;

  IF NEW.driver_id IS NOT NULL AND COALESCE(NEW.transport_fee, 0) > 0 THEN
    DECLARE driver_user uuid;
    BEGIN
      SELECT user_id INTO driver_user FROM drivers WHERE id = NEW.driver_id;
      IF driver_user IS NOT NULL THEN
        PERFORM post_wallet_entry(
          driver_user, 'earning'::text, NEW.transport_fee::integer,
          'order'::text, NEW.id,
          ('Delivery fee #' || substring(NEW.id::text, 1, 8))::text,
          NULL::uuid, false
        );
      END IF;
    END;
  END IF;

  SELECT owner_user_id INTO platform_owner FROM platform_wallet_owner WHERE id = 1;
  platform_total := COALESCE(NEW.platform_fee, 0)::integer;
  IF platform_owner IS NOT NULL AND platform_total > 0 THEN
    PERFORM post_wallet_entry(
      platform_owner, 'commission'::text, platform_total::integer,
      'order'::text, NEW.id,
      ('Platform commission #' || substring(NEW.id::text, 1, 8))::text,
      NULL::uuid, false
    );
  END IF;

  RETURN NEW;
END;
$function$;

-- 2) Allow admins to insert withdrawal_requests on behalf of any user
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname='public' AND tablename='withdrawal_requests'
       AND policyname='Admins can create withdrawals for any user'
  ) THEN
    DROP POLICY "Admins can create withdrawals for any user" ON public.withdrawal_requests;
  END IF;
END $$;

CREATE POLICY "Admins can create withdrawals for any user"
ON public.withdrawal_requests
FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 3) Default initiated_by / initiator_role on insert
CREATE OR REPLACE FUNCTION public.set_withdrawal_initiator()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.initiated_by IS NULL THEN
    NEW.initiated_by := COALESCE(auth.uid(), NEW.user_id);
  END IF;
  IF NEW.initiator_role IS NULL OR NEW.initiator_role = '' THEN
    IF NEW.initiated_by = NEW.user_id THEN
      NEW.initiator_role := 'user';
    ELSIF public.has_role(NEW.initiated_by, 'admin') THEN
      NEW.initiator_role := 'admin';
    ELSE
      NEW.initiator_role := 'user';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_set_withdrawal_initiator ON public.withdrawal_requests;
CREATE TRIGGER trg_set_withdrawal_initiator
BEFORE INSERT ON public.withdrawal_requests
FOR EACH ROW EXECUTE FUNCTION public.set_withdrawal_initiator();
