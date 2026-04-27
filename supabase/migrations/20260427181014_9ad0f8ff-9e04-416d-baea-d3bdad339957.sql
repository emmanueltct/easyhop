-- Fix bigint vs integer mismatch when calling post_wallet_entry from credit_earnings_on_delivery
CREATE OR REPLACE FUNCTION public.credit_earnings_on_delivery()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  item record;
  already_credited integer;
  platform_owner uuid;
  platform_total integer;
BEGIN
  IF NEW.status NOT IN ('delivered', 'completed', 'buyer_confirmed') THEN RETURN NEW; END IF;
  IF OLD.status = NEW.status THEN RETURN NEW; END IF;

  SELECT COUNT(*) INTO already_credited FROM wallet_ledger
   WHERE reference_type = 'order' AND reference_id = NEW.id AND entry_type = 'earning';
  IF already_credited > 0 THEN RETURN NEW; END IF;

  -- Seller earnings: exclude refunded/cancelled items (cast SUM to integer)
  FOR item IN
    SELECT seller_id, SUM(unit_price * quantity)::integer AS gross
      FROM order_item_statuses
     WHERE order_id = NEW.id AND seller_id IS NOT NULL
       AND status NOT IN ('refunded', 'cancelled', 'refund_pending')
     GROUP BY seller_id
  LOOP
    PERFORM post_wallet_entry(
      item.seller_id, 'earning'::text, item.gross::integer,
      'order'::text, NEW.id,
      ('Order delivered #' || substring(NEW.id::text, 1, 8))::text,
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
$$;

-- Same casting safety for refund credit lock function
CREATE OR REPLACE FUNCTION public.lock_buyer_credit_on_refund_create()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE existing integer;
BEGIN
  IF NEW.refund_amount IS NULL OR NEW.refund_amount <= 0 THEN RETURN NEW; END IF;
  SELECT COUNT(*) INTO existing FROM wallet_ledger
   WHERE reference_type = 'refund' AND reference_id = NEW.id;
  IF existing > 0 THEN RETURN NEW; END IF;
  PERFORM post_wallet_entry(
    NEW.buyer_id, 'refund_credit_locked'::text, NEW.refund_amount::integer,
    'refund'::text, NEW.id,
    ('Refund pending: ' || COALESCE(NEW.product_name, ''))::text,
    auth.uid(), true
  );
  RETURN NEW;
END;
$$;