
INSERT INTO storage.buckets (id, name, public) VALUES ('village-products', 'village-products', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read village product images" ON storage.objects FOR SELECT
  USING (bucket_id = 'village-products');

CREATE POLICY "Admin upload village product images" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'village-products' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admin update village product images" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'village-products' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admin delete village product images" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'village-products' AND has_role(auth.uid(), 'admin'::app_role));
