
-- 1. Create refunds table
CREATE TABLE public.refunds (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID NOT NULL,
  buyer_id UUID NOT NULL,
  total_refund_amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  created_by UUID NOT NULL,
  processed_by UUID,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins full access refunds" ON public.refunds FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Agents can insert refunds for assigned orders" ON public.refunds FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'agent') AND
    EXISTS (SELECT 1 FROM public.orders WHERE orders.id = refunds.order_id AND orders.assigned_agent_id = auth.uid())
  );

CREATE POLICY "Agents can view refunds for assigned orders" ON public.refunds FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'agent') AND
    EXISTS (SELECT 1 FROM public.orders WHERE orders.id = refunds.order_id AND orders.assigned_agent_id = auth.uid())
  );

CREATE POLICY "Buyers can view own refunds" ON public.refunds FOR SELECT TO authenticated
  USING (auth.uid() = buyer_id);

-- 2. Create refund_items table
CREATE TABLE public.refund_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  refund_id UUID NOT NULL REFERENCES public.refunds(id) ON DELETE CASCADE,
  order_item_status_id UUID,
  product_id UUID,
  product_name TEXT NOT NULL DEFAULT '',
  seller_id UUID,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price INTEGER NOT NULL DEFAULT 0,
  refund_amount INTEGER NOT NULL DEFAULT 0,
  reason TEXT DEFAULT ''
);

ALTER TABLE public.refund_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins full access refund_items" ON public.refund_items FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Agents can insert refund_items for assigned orders" ON public.refund_items FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'agent') AND
    EXISTS (
      SELECT 1 FROM public.refunds r
      JOIN public.orders o ON o.id = r.order_id
      WHERE r.id = refund_items.refund_id AND o.assigned_agent_id = auth.uid()
    )
  );

CREATE POLICY "Agents can view refund_items for assigned orders" ON public.refund_items FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'agent') AND
    EXISTS (
      SELECT 1 FROM public.refunds r
      JOIN public.orders o ON o.id = r.order_id
      WHERE r.id = refund_items.refund_id AND o.assigned_agent_id = auth.uid()
    )
  );

CREATE POLICY "Sellers can view own refund_items" ON public.refund_items FOR SELECT TO authenticated
  USING (seller_id = auth.uid());

CREATE POLICY "Buyers can view own refund_items" ON public.refund_items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.refunds r WHERE r.id = refund_items.refund_id AND r.buyer_id = auth.uid()
    )
  );

-- 3. Create refund_logs table
CREATE TABLE public.refund_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  refund_id UUID NOT NULL REFERENCES public.refunds(id) ON DELETE CASCADE,
  action TEXT NOT NULL DEFAULT 'created',
  performed_by UUID NOT NULL,
  old_status TEXT,
  new_status TEXT,
  note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.refund_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins full access refund_logs" ON public.refund_logs FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Agents can insert refund_logs for assigned orders" ON public.refund_logs FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'agent') AND
    EXISTS (
      SELECT 1 FROM public.refunds r
      JOIN public.orders o ON o.id = r.order_id
      WHERE r.id = refund_logs.refund_id AND o.assigned_agent_id = auth.uid()
    )
  );

CREATE POLICY "Agents can view refund_logs for assigned orders" ON public.refund_logs FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'agent') AND
    EXISTS (
      SELECT 1 FROM public.refunds r
      JOIN public.orders o ON o.id = r.order_id
      WHERE r.id = refund_logs.refund_id AND o.assigned_agent_id = auth.uid()
    )
  );

CREATE POLICY "Buyers can view own refund_logs" ON public.refund_logs FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.refunds r WHERE r.id = refund_logs.refund_id AND r.buyer_id = auth.uid()
    )
  );

-- 4. Add columns to orders
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS distance_cost INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS quantity_fee INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS commission_snapshot JSONB NOT NULL DEFAULT '{}';

-- 5. Add seller_id to order_item_statuses
ALTER TABLE public.order_item_statuses ADD COLUMN IF NOT EXISTS seller_id UUID;

-- 6. Indexes
CREATE INDEX idx_refunds_order_id ON public.refunds(order_id);
CREATE INDEX idx_refunds_buyer_id ON public.refunds(buyer_id);
CREATE INDEX idx_refunds_status ON public.refunds(status);
CREATE INDEX idx_refund_items_refund_id ON public.refund_items(refund_id);
CREATE INDEX idx_refund_items_seller_id ON public.refund_items(seller_id);
CREATE INDEX idx_refund_logs_refund_id ON public.refund_logs(refund_id);
