ALTER TABLE public.cms_pages 
  ADD COLUMN IF NOT EXISTS subtitle text,
  ADD COLUMN IF NOT EXISTS hero_image_url text,
  ADD COLUMN IF NOT EXISTS badge_label text,
  ADD COLUMN IF NOT EXISTS contact_email text,
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS is_visible boolean NOT NULL DEFAULT true;

UPDATE public.cms_pages SET 
  subtitle = COALESCE(subtitle, CASE slug 
    WHEN 'about-us' THEN 'Connecting communities through fresh produce.'
    WHEN 'privacy-policy' THEN 'Your privacy is important to us. This policy explains how SokoFresh collects, uses, protects, and shares your information.'
    WHEN 'terms-and-conditions' THEN 'These terms and conditions outline the rules and regulations for the use of SokoFresh platform and services.'
  END),
  badge_label = COALESCE(badge_label, title),
  contact_email = COALESCE(contact_email, 'support@sokofresh.rw'),
  contact_phone = COALESCE(contact_phone, '+250 787394116');