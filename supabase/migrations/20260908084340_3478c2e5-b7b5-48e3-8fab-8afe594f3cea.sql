CREATE TABLE public.product_recommendations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  recommended_product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_recommendations_not_self CHECK (product_id <> recommended_product_id),
  CONSTRAINT product_recommendations_unique UNIQUE (product_id, recommended_product_id, seller_id)
);

GRANT SELECT ON public.product_recommendations TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_recommendations TO authenticated;
GRANT ALL ON public.product_recommendations TO service_role;

ALTER TABLE public.product_recommendations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view recommendations"
  ON public.product_recommendations FOR SELECT USING (true);

CREATE POLICY "Sellers can add own recommendations"
  ON public.product_recommendations FOR INSERT TO authenticated
  WITH CHECK (seller_id = auth.uid());

CREATE POLICY "Sellers can update own recommendations"
  ON public.product_recommendations FOR UPDATE TO authenticated
  USING (seller_id = auth.uid()) WITH CHECK (seller_id = auth.uid());

CREATE POLICY "Sellers can delete own recommendations"
  ON public.product_recommendations FOR DELETE TO authenticated
  USING (seller_id = auth.uid());

CREATE POLICY "Admins can manage recommendations"
  ON public.product_recommendations FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_product_recommendations_product ON public.product_recommendations(product_id);

CREATE TRIGGER update_product_recommendations_updated_at
  BEFORE UPDATE ON public.product_recommendations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();