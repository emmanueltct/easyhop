
-- Add auth_provider column to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS auth_provider text NOT NULL DEFAULT 'manual';

-- Update handle_new_user to capture email and auth_provider
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  user_count int;
  provider text;
BEGIN
  -- Determine auth provider
  IF NEW.raw_app_meta_data->>'provider' = 'google' THEN
    provider := 'google';
  ELSE
    provider := 'manual';
  END IF;

  INSERT INTO public.profiles (user_id, full_name, email, auth_provider)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
    COALESCE(NEW.email, ''),
    provider
  );

  SELECT count(*) INTO user_count FROM public.user_roles;

  IF user_count = 0 THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin');
  ELSE
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'buyer');
  END IF;

  RETURN NEW;
END;
$$;

-- Recreate the trigger
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
