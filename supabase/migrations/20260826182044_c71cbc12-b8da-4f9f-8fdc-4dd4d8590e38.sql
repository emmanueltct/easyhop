DROP VIEW IF EXISTS public.product_reviews_public;

DROP POLICY IF EXISTS "Users view own reviews" ON public.product_reviews;
CREATE POLICY "Anyone can view reviews" ON public.product_reviews
FOR SELECT USING (true);

-- Remove table-wide SELECT and re-grant every column except user_id
REVOKE SELECT ON public.product_reviews FROM anon, authenticated;
GRANT SELECT (id, product_id, rating, comment, created_at) ON public.product_reviews TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.product_reviews TO authenticated;

CREATE OR REPLACE VIEW public.product_reviews_public
WITH (security_invoker = true) AS
  SELECT r.id, r.product_id, r.rating, r.comment, r.created_at,
         COALESCE(NULLIF(p.full_name, ''), 'Anonymous') AS reviewer_name,
         (auth.uid() IS NOT NULL AND r.user_id = auth.uid()) AS is_mine
    FROM public.product_reviews r
    LEFT JOIN public.profiles p ON p.user_id = r.user_id;

GRANT SELECT ON public.product_reviews_public TO anon, authenticated;