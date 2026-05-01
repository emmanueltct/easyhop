-- ============ Vendor pricing config ============
ALTER TABLE public.village_vendors
  ADD COLUMN IF NOT EXISTS transport_mode text NOT NULL DEFAULT 'negotiable',
  ADD COLUMN IF NOT EXISTS transport_fixed_amount integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS transport_free_above integer,
  ADD COLUMN IF NOT EXISTS transport_rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS commission_mode text NOT NULL DEFAULT 'global_percentage',
  ADD COLUMN IF NOT EXISTS commission_payer text NOT NULL DEFAULT 'buyer',
  ADD COLUMN IF NOT EXISTS commission_fixed_amount integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS commission_rules jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $$ BEGIN
  ALTER TABLE public.village_vendors
    ADD CONSTRAINT village_vendors_transport_mode_chk
    CHECK (transport_mode IN ('negotiable','fixed','distance_range','percentage'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.village_vendors
    ADD CONSTRAINT village_vendors_commission_mode_chk
    CHECK (commission_mode IN ('global_percentage','fixed','tiered'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.village_vendors
    ADD CONSTRAINT village_vendors_commission_payer_chk
    CHECK (commission_payer IN ('buyer','vendor'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============ Order snapshot fields ============
ALTER TABLE public.village_orders
  ADD COLUMN IF NOT EXISTS commission_payer text NOT NULL DEFAULT 'buyer',
  ADD COLUMN IF NOT EXISTS delivery_distance_km numeric,
  ADD COLUMN IF NOT EXISTS pricing_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb;

-- ============ Product proposals ============
CREATE TABLE IF NOT EXISTS public.village_product_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.village_vendors(id) ON DELETE CASCADE,
  proposed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  default_unit text NOT NULL DEFAULT 'piece',
  allow_amount_based boolean NOT NULL DEFAULT false,
  image_url text,
  notes text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  rejection_reason text,
  created_product_id uuid REFERENCES public.village_products(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_village_proposals_vendor ON public.village_product_proposals(vendor_id);
CREATE INDEX IF NOT EXISTS idx_village_proposals_status ON public.village_product_proposals(status);

ALTER TABLE public.village_product_proposals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage proposals" ON public.village_product_proposals;
CREATE POLICY "Admins manage proposals" ON public.village_product_proposals
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Vendors view own proposals" ON public.village_product_proposals;
CREATE POLICY "Vendors view own proposals" ON public.village_product_proposals
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.village_vendors v
    WHERE v.id = village_product_proposals.vendor_id AND v.user_id = auth.uid()
  ));

DROP POLICY IF EXISTS "Vendors insert own proposals" ON public.village_product_proposals;
CREATE POLICY "Vendors insert own proposals" ON public.village_product_proposals
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.village_vendors v
    WHERE v.id = village_product_proposals.vendor_id AND v.user_id = auth.uid()
  ));

CREATE TRIGGER trg_village_proposals_updated
BEFORE UPDATE ON public.village_product_proposals
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Approval helper: admin approves a proposal, optionally creating the product
CREATE OR REPLACE FUNCTION public.village_approve_proposal(_proposal_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p RECORD;
  new_product_id uuid;
BEGIN
  IF NOT has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Only admins can approve proposals';
  END IF;
  SELECT * INTO p FROM village_product_proposals WHERE id = _proposal_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Proposal not found'; END IF;
  IF p.status <> 'pending' THEN RAISE EXCEPTION 'Proposal already %', p.status; END IF;

  INSERT INTO village_products (name, default_unit, image_url, allow_amount_based)
  VALUES (p.name, p.default_unit, p.image_url, p.allow_amount_based)
  RETURNING id INTO new_product_id;

  -- Allow the proposed default unit by default
  INSERT INTO village_product_units (product_id, unit_code)
  VALUES (new_product_id, p.default_unit)
  ON CONFLICT DO NOTHING;

  UPDATE village_product_proposals
     SET status='approved', reviewed_by=auth.uid(), reviewed_at=now(), created_product_id=new_product_id
   WHERE id=_proposal_id;

  RETURN new_product_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.village_approve_proposal(uuid) TO authenticated;