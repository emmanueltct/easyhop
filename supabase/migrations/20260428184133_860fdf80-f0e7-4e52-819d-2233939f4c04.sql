-- 1) Drop ambiguous 7-arg overload of post_wallet_entry; keep only 8-arg with default _locked
DROP FUNCTION IF EXISTS public.post_wallet_entry(uuid, text, integer, text, uuid, text, uuid);

-- 2) Add delivery_description column on orders to capture buyer-provided directions/notes
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_description text DEFAULT '';

-- 3) Improve withdrawal lifecycle: include paid amount in description
CREATE OR REPLACE FUNCTION public.handle_withdrawal_lifecycle()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  available integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT get_wallet_balance(NEW.user_id) INTO available;
    IF available < NEW.amount THEN
      RAISE EXCEPTION 'Insufficient wallet balance: have %, need %', available, NEW.amount;
    END IF;
    PERFORM post_wallet_entry(
      NEW.user_id, 'withdrawal_pending'::text, (-NEW.amount)::integer,
      'withdrawal'::text, NEW.id,
      ('Withdrawal request: ' || NEW.amount::text || ' RWF')::text,
      NEW.user_id, false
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
      PERFORM post_wallet_entry(
        NEW.user_id, 'withdrawal_paid'::text, 0::integer,
        'withdrawal'::text, NEW.id,
        ('Withdrawal paid: ' || COALESCE(NEW.payment_amount, NEW.amount)::text || ' RWF'
          || COALESCE(' (tx: ' || NEW.payment_tx_id || ')', ''))::text,
        NEW.paid_by, false
      );
    ELSIF NEW.status IN ('rejected', 'cancelled') AND OLD.status NOT IN ('rejected', 'cancelled', 'paid') THEN
      PERFORM post_wallet_entry(
        NEW.user_id, 'withdrawal_reversed'::text, NEW.amount::integer,
        'withdrawal'::text, NEW.id,
        ('Withdrawal ' || NEW.status || ': ' || NEW.amount::text || ' RWF'
          || COALESCE(' — ' || NEW.rejection_reason, ''))::text,
        COALESCE(NEW.reviewed_by, auth.uid()), false
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- 4) Allow users to UPDATE their own push subscription rows (needed for upsert on conflict)
DROP POLICY IF EXISTS "Users manage own subs update" ON public.push_subscriptions;
CREATE POLICY "Users manage own subs update"
ON public.push_subscriptions
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);