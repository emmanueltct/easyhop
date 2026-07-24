
CREATE TABLE public.commission_rule_audit_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  rule_id UUID,
  market_id UUID,
  seller_id UUID,
  action TEXT NOT NULL CHECK (action IN ('create','update','delete')),
  before JSONB,
  after JSONB,
  actor_id UUID,
  actor_name TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_commission_rule_audit_created ON public.commission_rule_audit_logs (created_at DESC);
CREATE INDEX idx_commission_rule_audit_rule ON public.commission_rule_audit_logs (rule_id);

GRANT SELECT, INSERT ON public.commission_rule_audit_logs TO authenticated;
GRANT ALL ON public.commission_rule_audit_logs TO service_role;

ALTER TABLE public.commission_rule_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view commission audit logs"
  ON public.commission_rule_audit_logs
  FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can insert commission audit logs"
  ON public.commission_rule_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role) AND actor_id = auth.uid());
