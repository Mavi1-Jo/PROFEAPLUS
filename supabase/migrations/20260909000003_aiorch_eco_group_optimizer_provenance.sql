-- PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
-- Migration: 20260909000003_aiorch_eco_group_optimizer_provenance.sql
--
-- Objective:
-- 1. Extend ai_model_recommendations with source_evaluation_group_id (FK to ai_model_benchmark_evaluation_groups) (V2-B06).
-- 2. Add DB-enforced unique constraint for recommendation group idempotency (routing_key, source_evaluation_group_id, policy_version).
-- 3. Extend ai_model_benchmark_case_results with nullable gate_evidence jsonb column (V2-B04).
-- 4. Maintain RLS and grants for service_role and authenticated/anon.

-- 1. Add source_evaluation_group_id column to ai_model_recommendations and make source_benchmark_run_id nullable
ALTER TABLE public.ai_model_recommendations
ADD COLUMN IF NOT EXISTS source_evaluation_group_id UUID REFERENCES public.ai_model_benchmark_evaluation_groups(evaluation_group_id) ON DELETE RESTRICT;

ALTER TABLE public.ai_model_recommendations
ALTER COLUMN source_benchmark_run_id DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_model_recommendations_provenance_check'
  ) THEN
    ALTER TABLE public.ai_model_recommendations
      ADD CONSTRAINT ai_model_recommendations_provenance_check
      CHECK (source_evaluation_group_id IS NOT NULL OR source_benchmark_run_id IS NOT NULL);
  END IF;
END $$;

-- Index for lookup by evaluation group
CREATE INDEX IF NOT EXISTS idx_ai_model_recommendations_source_group
ON public.ai_model_recommendations(source_evaluation_group_id);

-- 2. DB-enforced unique constraint for group-based recommendation idempotency
CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_model_recommendations_group_key_policy
ON public.ai_model_recommendations(routing_decision_key, source_evaluation_group_id, optimizer_policy_version)
WHERE source_evaluation_group_id IS NOT NULL;

-- 3. Add gate_evidence column to ai_model_benchmark_case_results
ALTER TABLE public.ai_model_benchmark_case_results
ADD COLUMN IF NOT EXISTS gate_evidence JSONB;

-- 4. Ensure RLS policies and grants are intact
GRANT SELECT, INSERT ON public.ai_model_recommendations TO authenticated;
GRANT SELECT, INSERT ON public.ai_model_benchmark_case_results TO authenticated;
