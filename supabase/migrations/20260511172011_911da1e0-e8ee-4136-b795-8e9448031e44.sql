CREATE TABLE public.shop_settings (
  id integer PRIMARY KEY DEFAULT 1,
  is_open_24h boolean NOT NULL DEFAULT false,
  opening_time time NOT NULL DEFAULT '08:00',
  closing_time time NOT NULL DEFAULT '20:00',
  closed_message text NOT NULL DEFAULT 'We are currently closed. Please come back during our working hours.',
  emergency_closed boolean NOT NULL DEFAULT false,
  emergency_message text NOT NULL DEFAULT 'The shop is temporarily closed. We''ll be back soon.',
  delivery_time_message text NOT NULL DEFAULT 'Your order will be delivered within 1-3 hours.',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CONSTRAINT shop_settings_singleton CHECK (id = 1)
);

ALTER TABLE public.shop_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view shop settings" ON public.shop_settings
  FOR SELECT TO public USING (true);

CREATE POLICY "Admins can insert shop settings" ON public.shop_settings
  FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update shop settings" ON public.shop_settings
  FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

INSERT INTO public.shop_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;