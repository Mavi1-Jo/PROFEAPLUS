-- Migration: 20260908000002_aiorch_eco_p2_human_gold_validation.sql
-- Description: AI Orchestrator Economics (AIORCH-ECO) Human Gold Benchmark Case Validation Persistence.
-- Append-only historical truth binding human administrator approval to exact fixture hashes.

CREATE TABLE IF NOT EXISTS public.ai_benchmark_human_validations (
  validation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id text NOT NULL,
  case_version integer NOT NULL DEFAULT 1 CHECK (case_version >= 1),
  fixture_hash text NOT NULL,
  validator_identity text NOT NULL,
  validation_scope text NOT NULL,
  validation_decision text NOT NULL CHECK (
    validation_decision IN ('APPROVED', 'REJECTED', 'VALIDATED')
  ),
  validation_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  validated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_benchmark_human_validations_case
  ON public.ai_benchmark_human_validations(case_id, case_version, fixture_hash);

CREATE TRIGGER trg_ai_benchmark_human_validations_immutable
  BEFORE UPDATE OR DELETE ON public.ai_benchmark_human_validations
  FOR EACH ROW EXECUTE FUNCTION public.prevent_p2_benchmark_mutation();

ALTER TABLE public.ai_benchmark_human_validations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.ai_benchmark_human_validations FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_benchmark_human_validations TO service_role;
