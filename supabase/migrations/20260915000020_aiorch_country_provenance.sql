-- =============================================================================
-- Migration: 20260915000020_aiorch_country_provenance.sql
-- PROFE A+ — AI Orchestrator Economics (AIORCH-V4 Phase 6 / Attempt 3)
-- Canonical Country Provenance & Fail-Closed Profile Lifecycle
--
-- Invariants:
-- 1. Missing/unknown country remains physically UNKNOWN (NULL / unconfirmed).
-- 2. No new profile silently becomes CL: remove 'CL' column default and NOT NULL.
-- 3. Existing rows are explicitly marked 'legacy_unverified' for audit.
-- 4. public.handle_new_user() no longer hardcodes 'CL'.
-- 5. Safe search_path and SECURITY DEFINER preserved.
-- =============================================================================

-- 1. Add provenance fields to public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS country_source text NOT NULL DEFAULT 'unconfirmed'
  CHECK (country_source IN ('unconfirmed', 'signup_explicit', 'user_confirmed', 'admin_verified', 'legacy_unverified'));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS country_confirmed_at timestamptz NULL;

-- 2. Relax NOT NULL on country_code and remove default 'CL'
ALTER TABLE public.profiles
  ALTER COLUMN country_code DROP NOT NULL,
  ALTER COLUMN country_code DROP DEFAULT;

-- 3. Backfill existing legacy rows safely with 'legacy_unverified'
-- Existing rows preserve their historical country_code for audit, but their
-- country_source is explicitly set to 'legacy_unverified' so runtime treats them as UNKNOWN.
UPDATE public.profiles
SET country_source = 'legacy_unverified',
    country_confirmed_at = NULL
WHERE country_source = 'unconfirmed' OR country_source IS NULL;

-- 4. Ensure index on country_source for fast provenance lookups
CREATE INDEX IF NOT EXISTS idx_profiles_country_source
  ON public.profiles (country_source);

-- 5. Replace handle_new_user() with fail-closed non-defaulting behavior
-- Checks if explicit signup metadata was passed via raw_user_meta_data->>'country_code'
-- If valid ISO format and supported, records as signup_explicit; otherwise defaults to NULL and 'unconfirmed'.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_raw_country text;
  v_clean_country text;
BEGIN
  v_raw_country := NULLIF(TRIM(new.raw_user_meta_data->>'country_code'), '');

  IF v_raw_country IS NOT NULL AND v_raw_country ~ '^[A-Z]{2}$' THEN
    -- Check if it exists in ai_country_registry
    IF EXISTS (SELECT 1 FROM public.ai_country_registry WHERE country_code = v_raw_country) THEN
      v_clean_country := v_raw_country;
    ELSE
      v_clean_country := NULL;
    END IF;
  ELSE
    v_clean_country := NULL;
  END IF;

  IF v_clean_country IS NOT NULL THEN
    INSERT INTO public.profiles (
      user_id,
      country_code,
      country_source,
      country_confirmed_at
    )
    VALUES (
      new.id,
      v_clean_country,
      'signup_explicit',
      now()
    )
    ON CONFLICT (user_id) DO UPDATE
    SET country_code = EXCLUDED.country_code,
        country_source = EXCLUDED.country_source,
        country_confirmed_at = EXCLUDED.country_confirmed_at;
  ELSE
    INSERT INTO public.profiles (
      user_id,
      country_code,
      country_source,
      country_confirmed_at
    )
    VALUES (
      new.id,
      NULL,
      'unconfirmed',
      NULL
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN new;
END;
$$;
