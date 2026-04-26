
-- 1. order_activity_logs table
CREATE TABLE IF NOT EXISTS public.order_activity_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id uuid NOT NULL,
  actor_id uuid,
  actor_role text,
  action text NOT NULL,
  old_status text,
  new_status text,
  note text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_activity_order_id ON public.order_activity_logs(order_id, created_at DESC);

ALTER TABLE public.order_activity_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view all order activity"
  ON public.order_activity_logs FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Buyers view own order activity"
  ON public.order_activity_logs FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM orders WHERE orders.id = order_activity_logs.order_id AND orders.user_id = auth.uid()));

CREATE POLICY "Agents view assigned order activity"
  ON public.order_activity_logs FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM orders WHERE orders.id = order_activity_logs.order_id AND orders.assigned_agent_id = auth.uid()));

CREATE POLICY "Sellers view orders activity in their markets"
  ON public.order_activity_logs FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM orders o JOIN product_market_listings p ON p.market_id::text = o.market_id
    WHERE o.id = order_activity_logs.order_id AND p.seller_id = auth.uid()
  ));

CREATE POLICY "Drivers view assigned order activity"
  ON public.order_activity_logs FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM orders o JOIN drivers d ON d.id = o.driver_id WHERE o.id = order_activity_logs.order_id AND d.user_id = auth.uid()));

CREATE POLICY "Authenticated insert order activity"
  ON public.order_activity_logs FOR INSERT TO authenticated
  WITH CHECK (true);

-- 2. Auto-log status transitions
CREATE OR REPLACE FUNCTION public.log_order_status_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO order_activity_logs (order_id, actor_id, action, new_status, note, metadata)
    VALUES (NEW.id, NEW.user_id, 'order_created', NEW.status, 'Order placed',
            jsonb_build_object('total', NEW.total));
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF COALESCE(OLD.status, '') <> COALESCE(NEW.status, '') THEN
      INSERT INTO order_activity_logs (order_id, actor_id, action, old_status, new_status, note)
      VALUES (NEW.id, auth.uid(), 'status_changed', OLD.status, NEW.status,
              'Status changed: ' || OLD.status || ' → ' || NEW.status);
    END IF;
    IF COALESCE(OLD.assigned_agent_id::text, '') <> COALESCE(NEW.assigned_agent_id::text, '') AND NEW.assigned_agent_id IS NOT NULL THEN
      INSERT INTO order_activity_logs (order_id, actor_id, action, note, metadata)
      VALUES (NEW.id, auth.uid(), 'agent_assigned', 'Order assigned to agent',
              jsonb_build_object('agent_id', NEW.assigned_agent_id));
    END IF;
    IF COALESCE(OLD.driver_id::text, '') <> COALESCE(NEW.driver_id::text, '') AND NEW.driver_id IS NOT NULL THEN
      INSERT INTO order_activity_logs (order_id, actor_id, action, note, metadata)
      VALUES (NEW.id, auth.uid(), 'driver_assigned', 'Driver assigned',
              jsonb_build_object('driver_id', NEW.driver_id));
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_order_status ON public.orders;
CREATE TRIGGER trg_log_order_status
  AFTER INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.log_order_status_change();

-- 3. Log item-level changes
CREATE OR REPLACE FUNCTION public.log_order_item_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND COALESCE(OLD.status,'') <> COALESCE(NEW.status,'') THEN
    INSERT INTO order_activity_logs (order_id, actor_id, action, old_status, new_status, note, metadata)
    VALUES (NEW.order_id, auth.uid(), 'item_status_changed', OLD.status, NEW.status,
            COALESCE(NEW.product_name,'Item') || ' status: ' || OLD.status || ' → ' || NEW.status,
            jsonb_build_object('item_id', NEW.id, 'product_name', NEW.product_name));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_order_item_status ON public.order_item_statuses;
CREATE TRIGGER trg_log_order_item_status
  AFTER UPDATE ON public.order_item_statuses
  FOR EACH ROW EXECUTE FUNCTION public.log_order_item_change();

-- 4. Wallet ledger: locked entries
ALTER TABLE public.wallet_ledger ADD COLUMN IF NOT EXISTS locked boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user_locked ON public.wallet_ledger(user_id, locked);

-- 5. Withdrawal: who initiated
ALTER TABLE public.withdrawal_requests ADD COLUMN IF NOT EXISTS initiated_by uuid;
ALTER TABLE public.withdrawal_requests ADD COLUMN IF NOT EXISTS initiator_role text NOT NULL DEFAULT 'user';

-- Backfill initiated_by = user_id for existing rows
UPDATE public.withdrawal_requests SET initiated_by = user_id WHERE initiated_by IS NULL;

-- 6. Platform wallet owner config
CREATE TABLE IF NOT EXISTS public.platform_wallet_owner (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  owner_user_id uuid NOT NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_wallet_owner ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage platform wallet owner"
  ON public.platform_wallet_owner FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authed view platform wallet owner"
  ON public.platform_wallet_owner FOR SELECT TO authenticated
  USING (true);

-- Default owner = first admin
INSERT INTO public.platform_wallet_owner (id, owner_user_id)
SELECT 1, user_id FROM public.user_roles WHERE role = 'admin' LIMIT 1
ON CONFLICT (id) DO NOTHING;

-- 7. Helper: available (unlocked) balance
CREATE OR REPLACE FUNCTION public.get_available_balance(_user_id uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(SUM(amount), 0)::integer FROM wallet_ledger
   WHERE user_id = _user_id AND locked = false;
$$;

-- 8. Updated post_wallet_entry to support locked
CREATE OR REPLACE FUNCTION public.post_wallet_entry(
  _user_id uuid, _entry_type text, _amount integer,
  _reference_type text, _reference_id uuid, _description text, _created_by uuid,
  _locked boolean DEFAULT false
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  current_balance integer;
  new_balance integer;
  entry_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('wallet:' || _user_id::text));
  SELECT COALESCE(balance_after, 0) INTO current_balance
  FROM wallet_ledger WHERE user_id = _user_id
  ORDER BY created_at DESC, id DESC LIMIT 1;
  IF current_balance IS NULL THEN current_balance := 0; END IF;
  new_balance := current_balance + _amount;
  INSERT INTO wallet_ledger (user_id, entry_type, amount, balance_after, reference_type, reference_id, description, created_by, locked)
  VALUES (_user_id, _entry_type, _amount, new_balance, _reference_type, _reference_id, _description, _created_by, _locked)
  RETURNING id INTO entry_id;
  RETURN entry_id;
END;
$$;

-- 9. Refund credits start LOCKED at creation (when refund_report inserted as 'pending')
CREATE OR REPLACE FUNCTION public.lock_buyer_credit_on_refund_create()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE existing integer;
BEGIN
  IF NEW.refund_amount IS NULL OR NEW.refund_amount <= 0 THEN RETURN NEW; END IF;
  SELECT COUNT(*) INTO existing FROM wallet_ledger
   WHERE reference_type = 'refund' AND reference_id = NEW.id;
  IF existing > 0 THEN RETURN NEW; END IF;
  PERFORM post_wallet_entry(
    NEW.buyer_id, 'refund_credit_locked', NEW.refund_amount,
    'refund', NEW.id,
    'Refund pending: ' || COALESCE(NEW.product_name, ''),
    auth.uid(),
    true -- locked
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_lock_refund_credit ON public.refund_reports;
CREATE TRIGGER trg_lock_refund_credit
  AFTER INSERT ON public.refund_reports
  FOR EACH ROW EXECUTE FUNCTION public.lock_buyer_credit_on_refund_create();

-- 10. When refund_report becomes 'refunded': unlock the credit
CREATE OR REPLACE FUNCTION public.unlock_buyer_credit_on_refund()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status <> 'refunded' OR OLD.status = NEW.status THEN RETURN NEW; END IF;
  UPDATE wallet_ledger
     SET locked = false,
         entry_type = 'refund_credit',
         description = 'Refund approved: ' || COALESCE(NEW.product_name, '')
   WHERE reference_type = 'refund' AND reference_id = NEW.id AND locked = true;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_unlock_refund_credit ON public.refund_reports;
CREATE TRIGGER trg_unlock_refund_credit
  AFTER UPDATE ON public.refund_reports
  FOR EACH ROW EXECUTE FUNCTION public.unlock_buyer_credit_on_refund();

-- Replace previous credit_buyer_on_refund (it would create unlocked credit on refunded)
DROP TRIGGER IF EXISTS trg_credit_buyer_on_refund ON public.refund_reports;

-- 11. Updated earnings on delivery: exclude refunded items + credit platform wallet
CREATE OR REPLACE FUNCTION public.credit_earnings_on_delivery()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  item record;
  already_credited integer;
  platform_owner uuid;
  platform_total integer;
BEGIN
  IF NEW.status NOT IN ('delivered', 'completed') THEN RETURN NEW; END IF;
  IF OLD.status = NEW.status THEN RETURN NEW; END IF;

  SELECT COUNT(*) INTO already_credited FROM wallet_ledger
   WHERE reference_type = 'order' AND reference_id = NEW.id AND entry_type = 'earning';
  IF already_credited > 0 THEN RETURN NEW; END IF;

  -- Seller earnings: exclude refunded/cancelled items
  FOR item IN
    SELECT seller_id, SUM(unit_price * quantity) AS gross
      FROM order_item_statuses
     WHERE order_id = NEW.id AND seller_id IS NOT NULL
       AND status NOT IN ('refunded', 'cancelled', 'refund_pending')
     GROUP BY seller_id
  LOOP
    PERFORM post_wallet_entry(
      item.seller_id, 'earning', item.gross,
      'order', NEW.id,
      'Order delivered #' || substring(NEW.id::text, 1, 8),
      NULL, false
    );
  END LOOP;

  -- Agent commission
  IF NEW.assigned_agent_id IS NOT NULL AND COALESCE(NEW.agent_commission, 0) > 0 THEN
    PERFORM post_wallet_entry(
      NEW.assigned_agent_id, 'earning', NEW.agent_commission,
      'order', NEW.id,
      'Agent commission #' || substring(NEW.id::text, 1, 8),
      NULL, false
    );
  END IF;

  -- Driver fee
  IF NEW.driver_id IS NOT NULL AND COALESCE(NEW.transport_fee, 0) > 0 THEN
    DECLARE driver_user uuid;
    BEGIN
      SELECT user_id INTO driver_user FROM drivers WHERE id = NEW.driver_id;
      IF driver_user IS NOT NULL THEN
        PERFORM post_wallet_entry(
          driver_user, 'earning', NEW.transport_fee,
          'order', NEW.id,
          'Delivery fee #' || substring(NEW.id::text, 1, 8),
          NULL, false
        );
      END IF;
    END;
  END IF;

  -- Platform commission to platform wallet owner
  SELECT owner_user_id INTO platform_owner FROM platform_wallet_owner WHERE id = 1;
  platform_total := COALESCE(NEW.platform_fee, 0);
  IF platform_owner IS NOT NULL AND platform_total > 0 THEN
    PERFORM post_wallet_entry(
      platform_owner, 'commission', platform_total,
      'order', NEW.id,
      'Platform commission #' || substring(NEW.id::text, 1, 8),
      NULL, false
    );
  END IF;

  RETURN NEW;
END;
$$;
