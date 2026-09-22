-- ====================================================================
-- MIGRATION: 20260922020000_p2_03_country_pack_registry.sql
-- PURPOSE: P2-03 Country Pack Pilot Frameworks (MX, CO, PE, AR)
-- SCOPE: Teacher product dynamic localization while preserving Chile as
--        the canonical GA active baseline per prompt rules.
-- ====================================================================

-- Register pilot country frameworks supported by country-pack-service.ts
INSERT INTO public.ai_country_registry (
  country_code,
  name,
  status,
  region_code,
  default_locale,
  currency,
  legal_jurisdiction
) VALUES
  ('MX', 'México', 'PILOT', 'LATAM', 'es-MX', 'MXN', 'México'),
  ('CO', 'Colombia', 'PILOT', 'LATAM', 'es-CO', 'COP', 'Colombia'),
  ('PE', 'Perú', 'PILOT', 'LATAM', 'es-PE', 'PEN', 'Perú'),
  ('AR', 'Argentina', 'PILOT', 'LATAM', 'es-AR', 'ARS', 'Argentina')
ON CONFLICT (country_code) DO NOTHING;
