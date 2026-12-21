-- PROFEA-717/718: nuevo origen de país 'ip_geolocation' (cabecera x-vercel-ip-country al registrarse).
-- Solo amplía el dominio permitido de profiles.country_source; no modifica filas.
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%country_source%'
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_country_source_check
  CHECK (country_source IN ('unconfirmed', 'signup_explicit', 'user_confirmed', 'admin_verified', 'legacy_unverified', 'ip_geolocation'));
