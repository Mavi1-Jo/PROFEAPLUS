-- PROFEA-717/718: backfill de procedencia del país.
-- Decisión del Owner (2026-12-21): todos los usuarios actuales son de Chile.
-- Los perfiles legacy_unverified con country_code='CL' pasan a admin_verified para que
-- resolveCanonicalAccountCountry los acepte como país autoritativo.
-- Los perfiles con otro país o sin país NO se tocan (revisión manual).
-- Idempotente: solo afecta filas aún legacy_unverified.
UPDATE public.profiles
SET country_source = 'admin_verified',
    country_confirmed_at = COALESCE(country_confirmed_at, now())
WHERE country_source = 'legacy_unverified'
  AND country_code = 'CL';
