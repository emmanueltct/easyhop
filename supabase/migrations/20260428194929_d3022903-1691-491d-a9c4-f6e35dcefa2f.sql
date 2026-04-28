-- Move refund-credit wallet automation from unused refund_reports to actual refunds table

-- 1) Drop old triggers on refund_reports (table is unused, 0 rows)
DROP TRIGGER IF EXISTS trg_lock_refund_credit ON public.refund_reports;
DROP TRIGGER IF EXISTS trg_unlock_refund_credit ON public.refund_reports;

-- 2) When a refund is created, post a LOCKED refund_credit to the buyer's wallet
CREATE OR REPLACE FUNCTION public.lock_refund_credit_on_refunds()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.total_refund_amount IS NULL OR NEW.total_refund_amount <= 0 THEN
    RETURN NEW;
  END IF;
  -- Avoid duplicate
  IF EXISTS (
    SELECT 1 FROM wallet_ledger
    WHERE reference_type = 'refund' AND reference_id = NEW.id
  ) THEN
    RETURN NEW;
  END IF;
  PERFORM post_wallet_entry(
    NEW.buyer_id,
    'refund_credit_locked'::text,
    NEW.total_refund_amount::integer,
    'refund'::text,
    NEW.id,
    'Refund pending admin approval'::text,
    NEW.created_by,
    true
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_refunds_lock_credit ON public.refunds;
CREATE TRIGGER trg_refunds_lock_credit
AFTER INSERT ON public.refunds
FOR EACH ROW EXECUTE FUNCTION public.lock_refund_credit_on_refunds();

-- 3) When refund status transitions, unlock (refunded) or reverse (rejected)
CREATE OR REPLACE FUNCTION public.handle_refund_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  locked_entry record;
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  -- Approved/Refunded => unlock the held credit
  IF NEW.status = 'refunded' THEN
    UPDATE wallet_ledger
       SET locked = false,
           entry_type = 'refund_credit',
           description = 'Refund approved and credited to wallet'
     WHERE reference_type = 'refund'
       AND reference_id = NEW.id
       AND locked = true;
    RETURN NEW;
  END IF;

  -- Rejected => reverse the held credit (post a negative entry, mark it as reversed)
  IF NEW.status = 'rejected' THEN
    SELECT * INTO locked_entry
      FROM wallet_ledger
     WHERE reference_type = 'refund'
       AND reference_id = NEW.id
       AND locked = true
     LIMIT 1;
    IF FOUND THEN
      -- Mark original locked row as no longer locked (so balance recompute is clean)
      -- and post a reversing entry
      PERFORM post_wallet_entry(
        locked_entry.user_id,
        'refund_reversed'::text,
        -locked_entry.amount,
        'refund'::text,
        NEW.id,
        'Refund rejected by admin'::text,
        NEW.processed_by,
        false
      );
      UPDATE wallet_ledger
         SET locked = false,
             entry_type = 'refund_credit_reversed',
             description = 'Refund rejected'
       WHERE id = locked_entry.id;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_refunds_status_change ON public.refunds;
CREATE TRIGGER trg_refunds_status_change
AFTER UPDATE ON public.refunds
FOR EACH ROW EXECUTE FUNCTION public.handle_refund_status_change();

-- 4) Backfill existing refunds (only those without a wallet_ledger row)
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT * FROM refunds
    WHERE total_refund_amount > 0
      AND NOT EXISTS (
        SELECT 1 FROM wallet_ledger
        WHERE reference_type = 'refund' AND reference_id = refunds.id
      )
  LOOP
    IF r.status = 'refunded' THEN
      PERFORM post_wallet_entry(
        r.buyer_id, 'refund_credit'::text, r.total_refund_amount::integer,
        'refund'::text, r.id, 'Refund approved and credited (backfill)'::text,
        COALESCE(r.processed_by, r.created_by), false
      );
    ELSIF r.status IN ('pending', 'processing') THEN
      PERFORM post_wallet_entry(
        r.buyer_id, 'refund_credit_locked'::text, r.total_refund_amount::integer,
        'refund'::text, r.id, 'Refund pending admin approval (backfill)'::text,
        r.created_by, true
      );
    END IF;
  END LOOP;
END $$;