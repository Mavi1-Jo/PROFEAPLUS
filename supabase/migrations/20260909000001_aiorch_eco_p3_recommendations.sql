-- Migration: 20260909000001_aiorch_eco_p3_recommendations.sql
-- Description: AI Orchestrator Economics (AIORCH-ECO) Model Recommendations Table
-- Implements append-only persisted model recommendations resulting from benchmark scorecards.

CREATE TABLE IF NOT EXISTS public.ai_model_recommendations (
  recommendation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  routing_decision_key text NOT NULL CHECK (length(trim(routing_decision_key)) > 0),
  recommended_candidate_id uuid NULL REFERENCES public.ai_model_candidates(candidate_id),
  recommended_registry_version_id uuid NULL REFERENCES public.ai_model_registry_versions(registry_version_id),
  source_benchmark_run_id uuid NOT NULL REFERENCES public.ai_model_benchmark_runs(benchmark_run_id),
  optimizer_policy_version integer NOT NULL,
  optimizer_policy_snapshot jsonb NOT NULL,
  recommendation_status text NOT NULL CHECK (
    recommendation_status IN (
      'RECOMMEND',
      'NO_RECOMMENDATION_FAILED_HARD_GATES',
      'NO_RECOMMENDATION_INSUFFICIENT_EVIDENCE',
      'BLOCKED_MISSING_REQUIRED_EVIDENCE',
      'SUPERSEDED'
    )
  ),
  hard_gate_results jsonb NOT NULL DEFAULT '{}'::jsonb,
  quality_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  reliability_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  cost_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  latency_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  evidence_scope text NOT NULL DEFAULT 'PILOT',
  evidence_sufficiency_status text NOT NULL DEFAULT 'SUFFICIENT_FOR_PILOT',
  recommendation_reason text NOT NULL,
  supersedes_recommendation_id uuid NULL REFERENCES public.ai_model_recommendations(recommendation_id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_model_recommendations_routing_key
  ON public.ai_model_recommendations(routing_decision_key, created_at);

CREATE INDEX IF NOT EXISTS idx_ai_model_recommendations_run
  ON public.ai_model_recommendations(source_benchmark_run_id);

CREATE TRIGGER trg_ai_model_recommendations_immutable
  BEFORE UPDATE OR DELETE ON public.ai_model_recommendations
  FOR EACH ROW EXECUTE FUNCTION public.prevent_p2_benchmark_mutation();
