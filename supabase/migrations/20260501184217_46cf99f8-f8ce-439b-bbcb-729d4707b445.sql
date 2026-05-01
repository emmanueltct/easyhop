-- Fix gen_random_bytes (pgcrypto not enabled). Use safer pure-SQL random code.
CREATE OR REPLACE FUNCTION public.village_generate_tracking_code()
RETURNS text
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i int;
  exists_count int;
BEGIN
  LOOP
    code := '';
    FOR i IN 1..6 LOOP
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    END LOOP;
    SELECT count(*) INTO exists_count FROM public.village_orders WHERE tracking_code = code;
    EXIT WHEN exists_count = 0;
  END LOOP;
  RETURN code;
END;
$function$;