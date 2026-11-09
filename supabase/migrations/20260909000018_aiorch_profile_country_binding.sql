-- =============================================================================
-- Migration: 20260909000018_aiorch_profile_country_binding.sql
-- PROFE A+ — AI Orchestrator Economics (AIORCH-V4 Phase 2)
-- Canonical User Profile Country Binding
--
-- Introduces explicit ISO 3166-1 alpha-2 country_code on public.profiles,
-- with foreign key to public.ai_country_registry(country_code).
-- Eliminates reliance on locale inference or request-time heuristics.
-- =============================================================================

-- 1. Add country_code column to profiles with default 'CL'
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS country_code text NOT NULL DEFAULT 'CL'
  CHECK (country_code ~ '^[A-Z]{2}$');

-- 2. Add foreign key constraint to ai_country_registry
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_profiles_country_code'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT fk_profiles_country_code
      FOREIGN KEY (country_code) REFERENCES public.ai_country_registry(country_code);
  END IF;
END $$;

-- 3. Index for efficient profile country lookup
CREATE INDEX IF NOT EXISTS idx_profiles_country_code
  ON public.profiles (country_code);

-- 4. Update handle_new_user trigger to explicitly record country_code
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (user_id, country_code)
  VALUES (new.id, 'CL')
  ON CONFLICT (user_id) DO NOTHING;
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
