
-- Push subscriptions per device/browser
CREATE TABLE public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own subs select" ON public.push_subscriptions FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users manage own subs insert" ON public.push_subscriptions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users manage own subs delete" ON public.push_subscriptions FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins view all subs" ON public.push_subscriptions FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

-- Notification templates (admin-managed)
CREATE TABLE public.notification_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL,
  event_key TEXT NOT NULL UNIQUE,
  title_template TEXT NOT NULL,
  body_template TEXT NOT NULL,
  action_url_template TEXT DEFAULT '',
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone authed view templates" ON public.notification_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage templates" ON public.notification_templates FOR ALL TO authenticated USING (has_role(auth.uid(),'admin'::app_role)) WITH CHECK (has_role(auth.uid(),'admin'::app_role));

-- Category enable/disable per role
CREATE TABLE public.notification_category_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL,
  role app_role NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(category, role)
);
ALTER TABLE public.notification_category_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone authed view cat settings" ON public.notification_category_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage cat settings" ON public.notification_category_settings FOR ALL TO authenticated USING (has_role(auth.uid(),'admin'::app_role)) WITH CHECK (has_role(auth.uid(),'admin'::app_role));

-- Audit log for sent notifications
CREATE TABLE public.notification_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  category TEXT NOT NULL,
  event_key TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  action_url TEXT DEFAULT '',
  channels JSONB NOT NULL DEFAULT '{}'::jsonb,
  dedup_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX notif_audit_dedup_idx ON public.notification_audit_logs(user_id, dedup_key) WHERE dedup_key IS NOT NULL;
ALTER TABLE public.notification_audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own audit" ON public.notification_audit_logs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins view all audit" ON public.notification_audit_logs FOR SELECT TO authenticated USING (has_role(auth.uid(),'admin'::app_role));
CREATE POLICY "System inserts audit" ON public.notification_audit_logs FOR INSERT TO authenticated WITH CHECK (true);

-- Add action_url + category to existing notifications
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS action_url TEXT DEFAULT '';
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'general';

-- Updated_at trigger
CREATE TRIGGER trg_notif_templates_updated BEFORE UPDATE ON public.notification_templates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed default templates
INSERT INTO public.notification_templates (category, event_key, title_template, body_template, action_url_template) VALUES
  ('order','order.created','New order #{{order_short}}','Your order has been placed and is awaiting payment.','/my-orders'),
  ('order','order.status_changed','Order #{{order_short}} updated','Status changed to {{status}}.','/my-orders'),
  ('order','order.assigned_agent','Order #{{order_short}} assigned','An agent has been assigned to your order.','/my-orders'),
  ('order','order.assigned_driver','Order #{{order_short}} out for delivery','A driver has been assigned. Track your delivery.','/my-orders'),
  ('refund','refund.created','Refund requested','A refund has been initiated for order #{{order_short}}.','/my-orders'),
  ('refund','refund.processed','Refund processed','Your refund of {{amount}} RWF has been processed.','/my-orders'),
  ('payment','payment.confirmed','Payment confirmed','Payment of {{amount}} RWF received for order #{{order_short}}.','/my-orders'),
  ('payment','payment.failed','Payment failed','We could not verify payment for order #{{order_short}}.','/my-orders'),
  ('account','account.role_changed','Account role updated','Your role has been changed to {{role}}.','/profile'),
  ('account','account.status_changed','Account status updated','Your account status is now {{status}}.','/profile'),
  ('admin','admin.alert','{{title}}','{{body}}','/')
ON CONFLICT (event_key) DO NOTHING;

-- Seed default category settings (all enabled for all roles)
INSERT INTO public.notification_category_settings (category, role, enabled)
SELECT c.cat, r.role, true
FROM (VALUES ('order'),('refund'),('payment'),('account'),('admin')) AS c(cat)
CROSS JOIN (VALUES ('admin'::app_role),('seller'::app_role),('buyer'::app_role),('agent'::app_role),('driver'::app_role)) AS r(role)
ON CONFLICT (category, role) DO NOTHING;
