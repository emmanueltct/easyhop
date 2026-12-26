-- Negotiable transport remains an unknown charge until an administrator records
-- the amount agreed with the buyer. Existing orders retain their historical totals.
ALTER TABLE public.orders
  ADD COLUMN delivery_fee_status text NOT NULL DEFAULT 'confirmed'
    CHECK (delivery_fee_status IN ('confirmed', 'pending_negotiation')),
  ADD COLUMN delivery_fee_agreed_amount integer
    CHECK (delivery_fee_agreed_amount IS NULL OR delivery_fee_agreed_amount BETWEEN 0 AND 2147483647),
  ADD COLUMN delivery_fee_agreed_by uuid REFERENCES auth.users(id),
  ADD COLUMN delivery_fee_agreed_at timestamptz,
  ADD COLUMN transport_plan_acknowledged boolean NOT NULL DEFAULT false,
  ADD COLUMN transport_plan_acknowledged_at timestamptz;

CREATE OR REPLACE FUNCTION public.mark_negotiable_delivery_pending()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  mode text;
BEGIN
  IF NEW.fulfillment_type NOT IN ('deliver_self', 'deliver_other') THEN
    NEW.delivery_fee_status := 'confirmed';
    NEW.delivery_fee_agreed_amount := NULL;
    NEW.delivery_fee_agreed_by := NULL;
    NEW.delivery_fee_agreed_at := NULL;
    RETURN NEW;
  END IF;

  IF NEW.transport_mode_id IS NULL THEN
    SELECT delivery_mode INTO mode FROM public.platform_fees LIMIT 1;
  ELSE
    SELECT p.delivery_mode INTO mode
    FROM public.transport_mode_pricing p
    WHERE p.mode_id = NEW.transport_mode_id AND p.active
      AND (p.market_id = NEW.market_id::uuid OR p.market_id IS NULL)
    ORDER BY (p.market_id IS NOT NULL) DESC
    LIMIT 1;
  END IF;

  IF mode = 'negotiable' THEN
    NEW.delivery_fee_status := 'pending_negotiation';
    NEW.delivery_fee_agreed_amount := NULL;
    NEW.delivery_fee_agreed_by := NULL;
    NEW.delivery_fee_agreed_at := NULL;
    NEW.transport_fee := 0;
    NEW.delivery_pricing_breakdown := COALESCE(NEW.delivery_pricing_breakdown, '{}'::jsonb)
      || jsonb_build_object('delivery_fee_status', 'pending_negotiation', 'transport_fee', NULL);
  ELSE
    NEW.delivery_fee_status := 'confirmed';
    NEW.delivery_fee_agreed_amount := NULL;
    NEW.delivery_fee_agreed_by := NULL;
    NEW.delivery_fee_agreed_at := NULL;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_zz_mark_negotiable_delivery_pending
  BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.mark_negotiable_delivery_pending();

CREATE OR REPLACE FUNCTION public.validate_transport_plan_acknowledgement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE needs_ack boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(NEW.delivery_pricing_breakdown->'additional_transports') = 'array'
        THEN NEW.delivery_pricing_breakdown->'additional_transports' ELSE '[]'::jsonb END
    ) allocation WHERE allocation->>'group_key' <> 'main'
  ) INTO needs_ack;
  IF needs_ack AND NOT NEW.transport_plan_acknowledged THEN
    RAISE EXCEPTION 'Review and accept the proposed additional transport plan before placing this order';
  END IF;
  NEW.transport_plan_acknowledged_at := CASE WHEN needs_ack AND NEW.transport_plan_acknowledged THEN now() ELSE NULL END;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_zz1_validate_transport_plan_acknowledgement
  BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.validate_transport_plan_acknowledgement();

CREATE OR REPLACE FUNCTION public.record_negotiated_delivery_fee(p_order_id uuid, p_amount integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  current_order public.orders%ROWTYPE;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only an administrator can record an agreed delivery fee';
  END IF;
  IF p_amount IS NULL OR p_amount < 0 OR p_amount > 2147483647 THEN
    RAISE EXCEPTION 'Enter a valid non-negative amount in RWF';
  END IF;

  SELECT * INTO current_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF current_order.delivery_fee_status <> 'pending_negotiation' THEN
    RAISE EXCEPTION 'This order does not have a pending negotiated delivery fee';
  END IF;

  UPDATE public.orders SET
    transport_fee = p_amount,
    total = total + p_amount,
    delivery_fee_status = 'confirmed',
    delivery_fee_agreed_amount = p_amount,
    delivery_fee_agreed_by = auth.uid(),
    delivery_fee_agreed_at = now(),
    delivery_pricing_breakdown = COALESCE(delivery_pricing_breakdown, '{}'::jsonb)
      || jsonb_build_object('delivery_fee_status', 'confirmed', 'agreed_transport_fee', p_amount,
        'agreed_by', auth.uid(), 'agreed_at', now())
  WHERE id = p_order_id;
END $$;

REVOKE ALL ON FUNCTION public.record_negotiated_delivery_fee(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_negotiated_delivery_fee(uuid, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
