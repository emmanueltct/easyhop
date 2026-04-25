-- ============================================================
-- WALLET & WITHDRAWAL SYSTEM
-- ============================================================

-- 1. Wallet ledger: append-only journal of every balance change
CREATE TABLE public.wallet_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  entry_type text NOT NULL, -- 'earning', 'refund_credit', 'withdrawal_pending', 'withdrawal_paid', 'withdrawal_reversed', 'adjustment'
  amount integer NOT NULL, -- positive = credit, negative = debit (in smallest currency unit)
  balance_after integer NOT NULL,
  reference_type text, -- 'order', 'refund', 'withdrawal', 'manual'
  reference_id uuid,
  description text NOT NULL DEFAULT '',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_wallet_ledger_user_created ON public.wallet_ledger(user_id, created_at DESC);
CREATE INDEX idx_wallet_ledger_reference ON public.wallet_ledger(reference_type, reference_id);

ALTER TABLE public.wallet_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own ledger" ON public.wallet_ledger
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins view all ledger" ON public.wallet_ledger
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins insert ledger" ON public.wallet_ledger
  FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- 2. Withdrawal requests
CREATE TABLE public.withdrawal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  amount integer NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'pending', -- pending, approved, paid, rejected, cancelled
  payment_method text NOT NULL DEFAULT 'mobile_money',
  payment_destination text NOT NULL DEFAULT '', -- phone or account number
  notes text NOT NULL DEFAULT '',
  reviewed_by uuid,
  reviewed_at timestamptz,
  rejection_reason text,
  paid_by uuid,
  paid_at timestamptz,
  payment_tx_id text,
  payment_amount integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_withdrawals_user_status ON public.withdrawal_requests(user_id, status);
CREATE INDEX idx_withdrawals_status_created ON public.withdrawal_requests(status, created_at DESC);

ALTER TABLE public.withdrawal_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own withdrawals" ON public.withdrawal_requests
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users create own withdrawals" ON public.withdrawal_requests
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users cancel own pending withdrawals" ON public.withdrawal_requests
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND status = 'pending')
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins view all withdrawals" ON public.withdrawal_requests
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins update withdrawals" ON public.withdrawal_requests
  FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins insert withdrawals" ON public.withdrawal_requests
  FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_withdrawals_updated_at
  BEFORE UPDATE ON public.withdrawal_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Withdrawal audit logs
CREATE TABLE public.withdrawal_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  withdrawal_id uuid NOT NULL,
  action text NOT NULL, -- created, approved, rejected, paid, cancelled
  performed_by uuid NOT NULL,
  old_status text,
  new_status text,
  details jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_withdrawal_audit_wid ON public.withdrawal_audit_logs(withdrawal_id, created_at DESC);

ALTER TABLE public.withdrawal_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view all withdrawal audit" ON public.withdrawal_audit_logs
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Users view own withdrawal audit" ON public.withdrawal_audit_logs
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM withdrawal_requests w WHERE w.id = withdrawal_audit_logs.withdrawal_id AND w.user_id = auth.uid()));
CREATE POLICY "Authenticated insert withdrawal audit" ON public.withdrawal_audit_logs
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = performed_by);

-- 4. FCM tokens (separate from web-push subscriptions)
CREATE TABLE public.fcm_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  token text NOT NULL UNIQUE,
  device_type text NOT NULL DEFAULT 'web', -- web, android, ios
  user_agent text,
  last_used_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_fcm_tokens_user ON public.fcm_tokens(user_id);

ALTER TABLE public.fcm_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own fcm tokens select" ON public.fcm_tokens
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users manage own fcm tokens insert" ON public.fcm_tokens
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users manage own fcm tokens delete" ON public.fcm_tokens
  FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users manage own fcm tokens update" ON public.fcm_tokens
  FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins view all fcm tokens" ON public.fcm_tokens
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

-- 5. Helper function: get current wallet balance for a user
CREATE OR REPLACE FUNCTION public.get_wallet_balance(_user_id uuid)
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT balance_after FROM wallet_ledger WHERE user_id = _user_id ORDER BY created_at DESC, id DESC LIMIT 1),
    0
  );
$$;

-- 6. Helper function: get balance on a given date
CREATE OR REPLACE FUNCTION public.get_wallet_balance_at(_user_id uuid, _at timestamptz)
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT balance_after FROM wallet_ledger WHERE user_id = _user_id AND created_at <= _at ORDER BY created_at DESC, id DESC LIMIT 1),
    0
  );
$$;

-- 7. Function: post a wallet entry (atomic, computes balance_after)
CREATE OR REPLACE FUNCTION public.post_wallet_entry(
  _user_id uuid,
  _entry_type text,
  _amount integer,
  _reference_type text,
  _reference_id uuid,
  _description text,
  _created_by uuid
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  current_balance integer;
  new_balance integer;
  entry_id uuid;
BEGIN
  -- Lock by serializing on user_id via advisory lock
  PERFORM pg_advisory_xact_lock(hashtext('wallet:' || _user_id::text));

  SELECT COALESCE(balance_after, 0) INTO current_balance
  FROM wallet_ledger WHERE user_id = _user_id
  ORDER BY created_at DESC, id DESC LIMIT 1;
  IF current_balance IS NULL THEN current_balance := 0; END IF;

  new_balance := current_balance + _amount;

  INSERT INTO wallet_ledger (user_id, entry_type, amount, balance_after, reference_type, reference_id, description, created_by)
  VALUES (_user_id, _entry_type, _amount, new_balance, _reference_type, _reference_id, _description, _created_by)
  RETURNING id INTO entry_id;

  RETURN entry_id;
END;
$$;

-- 8. Trigger: when an order moves to 'delivered' (or 'completed'), credit seller(s) + agent
CREATE OR REPLACE FUNCTION public.credit_earnings_on_delivery()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  item record;
  seller_amount integer;
  agent_amount integer;
  already_credited integer;
BEGIN
  -- Only fire when status transitions to delivered/completed
  IF NEW.status NOT IN ('delivered', 'completed') THEN RETURN NEW; END IF;
  IF OLD.status = NEW.status THEN RETURN NEW; END IF;

  -- Idempotency: skip if any earning entries already exist for this order
  SELECT COUNT(*) INTO already_credited FROM wallet_ledger
  WHERE reference_type = 'order' AND reference_id = NEW.id AND entry_type = 'earning';
  IF already_credited > 0 THEN RETURN NEW; END IF;

  -- Credit each seller for their items (unit_price * quantity, minus seller commission share if available)
  FOR item IN
    SELECT seller_id, SUM(unit_price * quantity) AS gross
    FROM order_item_statuses
    WHERE order_id = NEW.id AND seller_id IS NOT NULL AND status NOT IN ('refunded', 'cancelled')
    GROUP BY seller_id
  LOOP
    seller_amount := item.gross;
    PERFORM post_wallet_entry(
      item.seller_id, 'earning', seller_amount,
      'order', NEW.id,
      'Order delivered #' || substring(NEW.id::text, 1, 8),
      NULL
    );
  END LOOP;

  -- Credit agent commission if assigned
  IF NEW.assigned_agent_id IS NOT NULL AND COALESCE(NEW.agent_commission, 0) > 0 THEN
    PERFORM post_wallet_entry(
      NEW.assigned_agent_id, 'earning', NEW.agent_commission,
      'order', NEW.id,
      'Agent commission for order #' || substring(NEW.id::text, 1, 8),
      NULL
    );
  END IF;

  -- Credit driver flat fee if assigned (use transport_fee as driver earning placeholder)
  IF NEW.driver_id IS NOT NULL AND COALESCE(NEW.transport_fee, 0) > 0 THEN
    DECLARE driver_user uuid;
    BEGIN
      SELECT user_id INTO driver_user FROM drivers WHERE id = NEW.driver_id;
      IF driver_user IS NOT NULL THEN
        PERFORM post_wallet_entry(
          driver_user, 'earning', NEW.transport_fee,
          'order', NEW.id,
          'Delivery fee for order #' || substring(NEW.id::text, 1, 8),
          NULL
        );
      END IF;
    END;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_credit_earnings_on_delivery
  AFTER UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.credit_earnings_on_delivery();

-- 9. Trigger: when a refund_report transitions to 'refunded', credit buyer wallet
CREATE OR REPLACE FUNCTION public.credit_buyer_on_refund()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  already integer;
BEGIN
  IF NEW.status <> 'refunded' THEN RETURN NEW; END IF;
  IF OLD.status = NEW.status THEN RETURN NEW; END IF;

  SELECT COUNT(*) INTO already FROM wallet_ledger
  WHERE reference_type = 'refund' AND reference_id = NEW.id AND entry_type = 'refund_credit';
  IF already > 0 THEN RETURN NEW; END IF;

  PERFORM post_wallet_entry(
    NEW.buyer_id, 'refund_credit', NEW.refund_amount,
    'refund', NEW.id,
    'Refund: ' || COALESCE(NEW.product_name, ''),
    NEW.confirmed_by
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_credit_buyer_on_refund
  AFTER UPDATE ON public.refund_reports
  FOR EACH ROW EXECUTE FUNCTION public.credit_buyer_on_refund();

-- 10. Trigger: when a withdrawal is created, debit pending balance
CREATE OR REPLACE FUNCTION public.handle_withdrawal_lifecycle()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  available integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT get_wallet_balance(NEW.user_id) INTO available;
    IF available < NEW.amount THEN
      RAISE EXCEPTION 'Insufficient wallet balance: have %, need %', available, NEW.amount;
    END IF;
    PERFORM post_wallet_entry(
      NEW.user_id, 'withdrawal_pending', -NEW.amount,
      'withdrawal', NEW.id,
      'Withdrawal request',
      NEW.user_id
    );
    INSERT INTO withdrawal_audit_logs (withdrawal_id, action, performed_by, new_status, details)
    VALUES (NEW.id, 'created', NEW.user_id, NEW.status, jsonb_build_object('amount', NEW.amount));
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status <> NEW.status THEN
    INSERT INTO withdrawal_audit_logs (withdrawal_id, action, performed_by, old_status, new_status, details)
    VALUES (NEW.id, NEW.status, COALESCE(NEW.reviewed_by, NEW.paid_by, auth.uid()), OLD.status, NEW.status,
            jsonb_build_object('payment_tx_id', NEW.payment_tx_id, 'payment_amount', NEW.payment_amount));

    IF NEW.status = 'paid' AND OLD.status <> 'paid' THEN
      -- Convert pending hold to paid (no balance change, just reclassify)
      PERFORM post_wallet_entry(
        NEW.user_id, 'withdrawal_paid', 0,
        'withdrawal', NEW.id,
        'Withdrawal paid' || COALESCE(' (tx: ' || NEW.payment_tx_id || ')', ''),
        NEW.paid_by
      );
    ELSIF NEW.status IN ('rejected', 'cancelled') AND OLD.status NOT IN ('rejected', 'cancelled', 'paid') THEN
      -- Reverse the pending hold
      PERFORM post_wallet_entry(
        NEW.user_id, 'withdrawal_reversed', NEW.amount,
        'withdrawal', NEW.id,
        'Withdrawal ' || NEW.status || COALESCE(': ' || NEW.rejection_reason, ''),
        COALESCE(NEW.reviewed_by, auth.uid())
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_withdrawal_insert
  AFTER INSERT ON public.withdrawal_requests
  FOR EACH ROW EXECUTE FUNCTION public.handle_withdrawal_lifecycle();
CREATE TRIGGER trg_withdrawal_update
  AFTER UPDATE ON public.withdrawal_requests
  FOR EACH ROW EXECUTE FUNCTION public.handle_withdrawal_lifecycle();