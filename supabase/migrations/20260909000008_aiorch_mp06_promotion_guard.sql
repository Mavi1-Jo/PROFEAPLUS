-- =============================================================================
-- Migration: 20260909000008_aiorch_mp06_promotion_guard.sql
-- PROFE A+ — AI Orchestrator Economics
-- MP06: Champion/Challenger + Promotion Guard (9 Independent Gates)
--       + Versioned Promotion Policies + Canary Evidence Foundation (Origin-Scoped)
--       + Canonical Recommendation Binding (ai_model_recommendations)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Helper: Prevent Mutation on Immutable Promotion Guard Entities
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_mp06_immutable_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'IMMUTABLE_PROMOTION_GUARD_ERROR: Updates and deletes are permanently prohibited on table %', TG_TABLE_NAME
    USING ERRCODE = '23505';
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. AI Model Promotion Policies (Versioned & Scoped Threshold Authority)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_promotion_policies (
  promotion_policy_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_version integer NOT NULL CHECK (policy_version >= 1),
  environment text NOT NULL CHECK (environment IN ('local', 'staging', 'production')),
  routing_decision_key text NOT NULL DEFAULT '*' CHECK (length(trim(routing_decision_key)) > 0),
  quality_non_inferiority_threshold numeric NOT NULL,
  quality_threshold_unit text NOT NULL DEFAULT 'normalized_0_1' CHECK (
    quality_threshold_unit IN ('normalized_0_1', 'percentage_points', 'ratio')
  ),
  reliability_minimum numeric NOT NULL CHECK (reliability_minimum >= 0 AND reliability_minimum <= 1),
  latency_metric text NOT NULL DEFAULT 'p95_ms' CHECK (
    latency_metric IN ('p50_ms', 'p95_ms', 'p99_ms', 'mean_ms')
  ),
  latency_allowed_ratio numeric NOT NULL DEFAULT 1.25 CHECK (latency_allowed_ratio > 0),
  economics_material_improvement_ratio numeric NOT NULL DEFAULT 0.05,
  min_quality_sample_count integer NOT NULL CHECK (min_quality_sample_count >= 1),
  min_reliability_sample_count integer NOT NULL CHECK (min_reliability_sample_count >= 1),
  min_latency_sample_count integer NOT NULL CHECK (min_latency_sample_count >= 1),
  required_confidence text NOT NULL DEFAULT 'MEDIUM' CHECK (
    required_confidence IN ('HIGH', 'MEDIUM', 'LOW', 'INSUFFICIENT')
  ),
  minimum_dwell_ms bigint NOT NULL CHECK (minimum_dwell_ms >= 0),
  promotion_cooldown_ms bigint NOT NULL CHECK (promotion_cooldown_ms >= 0),
  max_recent_reversals integer NOT NULL CHECK (max_recent_reversals >= 0),
  canary_validity_duration_ms bigint NOT NULL CHECK (canary_validity_duration_ms >= 0),
  approval_status text NOT NULL DEFAULT 'DRAFT' CHECK (approval_status IN ('DRAFT', 'APPROVED', 'REVOKED')),
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_until timestamptz NULL,
  approved_by uuid NULL REFERENCES public.admin_users(id),
  approved_at timestamptz NULL,
  revoked_at timestamptz NULL,
  revocation_reason text NULL,
  created_by uuid NOT NULL REFERENCES public.admin_users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_ai_model_promotion_policies_env_key_version UNIQUE (environment, routing_decision_key, policy_version),
  CONSTRAINT ck_ai_model_promotion_policies_approval_provenance CHECK (
    (approval_status = 'APPROVED' AND approved_by IS NOT NULL AND approved_at IS NOT NULL) OR
    (approval_status IN ('DRAFT', 'REVOKED'))
  )
);

CREATE INDEX IF NOT EXISTS idx_promotion_policies_env_key
  ON public.ai_model_promotion_policies (environment, routing_decision_key, policy_version DESC);

CREATE TRIGGER trg_ai_model_promotion_policies_immutable
  BEFORE UPDATE OR DELETE ON public.ai_model_promotion_policies
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mp06_immutable_mutation();

-- -----------------------------------------------------------------------------
-- 3. AI Model Canary Evidence (Immutable Canary Execution History with Origin)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_canary_evidence (
  canary_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  routing_decision_key text NOT NULL CHECK (length(trim(routing_decision_key)) > 0),
  champion_candidate_id uuid NOT NULL REFERENCES public.ai_model_candidates(candidate_id),
  champion_registry_version_id uuid NOT NULL REFERENCES public.ai_model_registry_versions(registry_version_id),
  champion_portfolio_id uuid NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  champion_portfolio_version integer NULL,
  challenger_candidate_id uuid NOT NULL REFERENCES public.ai_model_candidates(candidate_id),
  challenger_registry_version_id uuid NOT NULL REFERENCES public.ai_model_registry_versions(registry_version_id),
  challenger_transport text NOT NULL CHECK (challenger_transport IN ('direct_provider', 'vercel_ai_gateway')),
  challenger_inference_provider text NULL,
  traffic_scope text NOT NULL DEFAULT 'SYNTHETIC_CANARY',
  origin text NOT NULL DEFAULT 'SYNTHETIC_TEST' CHECK (
    origin IN ('SYNTHETIC_TEST', 'REAL_PRODUCT_CANARY', 'MANUAL_IMPORTED_VERIFIED')
  ),
  sample_count integer NOT NULL CHECK (sample_count >= 0),
  error_count integer NOT NULL DEFAULT 0 CHECK (error_count >= 0),
  schema_failure_count integer NOT NULL DEFAULT 0 CHECK (schema_failure_count >= 0),
  fallback_count integer NOT NULL DEFAULT 0 CHECK (fallback_count >= 0),
  latency_p50_ms numeric NULL,
  latency_p95_ms numeric NULL,
  cost_per_success_usd numeric NULL,
  quality_score numeric NULL,
  promotion_policy_id uuid NULL REFERENCES public.ai_model_promotion_policies(promotion_policy_id),
  policy_version integer NOT NULL CHECK (policy_version >= 1),
  privacy_approval_id text NULL,
  privacy_profile_version text NOT NULL,
  source_execution_id text NULL,
  imported_by uuid NULL REFERENCES public.admin_users(id),
  imported_at timestamptz NULL,
  verified_by uuid NULL REFERENCES public.admin_users(id),
  verified_at timestamptz NULL,
  source_system text NULL,
  status text NOT NULL CHECK (
    status IN ('PASSED', 'FAILED', 'ABORTED', 'INSUFFICIENT_EVIDENCE', 'EXPIRED')
  ),
  started_at timestamptz NOT NULL,
  completed_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  evidence_hash text NOT NULL CHECK (length(trim(evidence_hash)) > 0),
  environment text NOT NULL DEFAULT 'local' CHECK (environment IN ('local', 'staging', 'production')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_model_canary_evidence_routing_key
  ON public.ai_model_canary_evidence (routing_decision_key, completed_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_model_canary_evidence_status
  ON public.ai_model_canary_evidence (status, completed_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_model_canary_evidence_origin
  ON public.ai_model_canary_evidence (origin, environment);

CREATE TRIGGER trg_ai_model_canary_evidence_immutable
  BEFORE UPDATE OR DELETE ON public.ai_model_canary_evidence
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mp06_immutable_mutation();

-- -----------------------------------------------------------------------------
-- 4. AI Model Promotion Guard Evaluations (Append-Only Decision Evidence)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_promotion_guard_evaluations (
  evaluation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  routing_decision_key text NOT NULL CHECK (length(trim(routing_decision_key)) > 0),
  champion_candidate_id uuid NOT NULL REFERENCES public.ai_model_candidates(candidate_id),
  champion_registry_version_id uuid NOT NULL REFERENCES public.ai_model_registry_versions(registry_version_id),
  champion_portfolio_id uuid NOT NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  champion_portfolio_version integer NOT NULL CHECK (champion_portfolio_version >= 1),
  challenger_candidate_id uuid NOT NULL REFERENCES public.ai_model_candidates(candidate_id),
  challenger_registry_version_id uuid NOT NULL REFERENCES public.ai_model_registry_versions(registry_version_id),
  challenger_canonical_model_id text NOT NULL CHECK (length(trim(challenger_canonical_model_id)) > 0),
  challenger_exact_version text NOT NULL CHECK (length(trim(challenger_exact_version)) > 0),
  challenger_transport text NOT NULL CHECK (challenger_transport IN ('direct_provider', 'vercel_ai_gateway')),
  challenger_inference_provider text NULL,
  data_class text NOT NULL DEFAULT 'PUBLIC_PEDAGOGICAL' CHECK (
    data_class IN ('PUBLIC_PEDAGOGICAL', 'TEACHER_INTERNAL', 'PSEUDONYMIZED_STUDENT', 'SENSITIVE_STUDENT')
  ),
  evaluation_group_id uuid NULL REFERENCES public.ai_model_benchmark_evaluation_groups(evaluation_group_id),
  promotion_policy_id uuid NULL REFERENCES public.ai_model_promotion_policies(promotion_policy_id),
  policy_version integer NOT NULL CHECK (policy_version >= 1),
  promotion_policy_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  price_snapshot_id uuid NULL REFERENCES public.ai_model_price_snapshots(price_snapshot_id),
  canary_id uuid NULL REFERENCES public.ai_model_canary_evidence(canary_id),
  canary_origin text NULL,
  gate_results jsonb NOT NULL DEFAULT '{}'::jsonb,
  decision_state text NOT NULL CHECK (
    decision_state IN (
      'INSUFFICIENT_EVIDENCE',
      'REJECTED',
      'WATCHLIST',
      'READY_FOR_EVALUATION',
      'READY_FOR_CANARY',
      'PROMOTION_READY',
      'NO_CHANGE'
    )
  ),
  confidence text NOT NULL CHECK (
    confidence IN ('HIGH', 'MEDIUM', 'LOW', 'INSUFFICIENT')
  ),
  reason_code text NOT NULL CHECK (
    reason_code IN (
      'NEW_WINNER',
      'QUALITY_ROLLBACK',
      'PRICE_OPTIMIZATION',
      'DEPRECATION_MIGRATION',
      'PRIVACY_BLOCK',
      'CAPABILITY_CHANGE',
      'MANUAL_PROMOTION',
      'MANUAL_ROLLBACK',
      'NO_RECOMMENDATION'
    )
  ),
  reason_detail text NULL,
  projected_savings_usd numeric NULL,
  backup_diversity_status text NOT NULL CHECK (
    backup_diversity_status IN ('DIVERSE', 'SAME_PROVIDER_ONLY_AVAILABLE', 'NO_ELIGIBLE_BACKUP')
  ),
  target_environment text NOT NULL DEFAULT 'local' CHECK (target_environment IN ('local', 'staging', 'production')),
  evaluated_at timestamptz NOT NULL DEFAULT now(),
  evaluated_by uuid NOT NULL REFERENCES public.admin_users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_promotion_guard_routing_key
  ON public.ai_model_promotion_guard_evaluations (routing_decision_key, evaluated_at DESC);

CREATE INDEX IF NOT EXISTS idx_promotion_guard_champion_challenger
  ON public.ai_model_promotion_guard_evaluations (champion_candidate_id, challenger_candidate_id);

CREATE INDEX IF NOT EXISTS idx_promotion_guard_decision
  ON public.ai_model_promotion_guard_evaluations (decision_state, evaluated_at DESC);

CREATE TRIGGER trg_ai_model_promotion_guard_evaluations_immutable
  BEFORE UPDATE OR DELETE ON public.ai_model_promotion_guard_evaluations
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mp06_immutable_mutation();

-- -----------------------------------------------------------------------------
-- 5. Extend Canonical Recommendation Authority (ai_model_recommendations)
-- -----------------------------------------------------------------------------
ALTER TABLE public.ai_model_recommendations
  ADD COLUMN IF NOT EXISTS promotion_guard_evaluation_id uuid NULL REFERENCES public.ai_model_promotion_guard_evaluations(evaluation_id),
  ADD COLUMN IF NOT EXISTS champion_portfolio_id uuid NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  ADD COLUMN IF NOT EXISTS champion_candidate_id uuid NULL REFERENCES public.ai_model_candidates(candidate_id),
  ADD COLUMN IF NOT EXISTS challenger_candidate_id uuid NULL REFERENCES public.ai_model_candidates(candidate_id),
  ADD COLUMN IF NOT EXISTS canary_evidence_id uuid NULL REFERENCES public.ai_model_canary_evidence(canary_id),
  ADD COLUMN IF NOT EXISTS promotion_policy_id uuid NULL REFERENCES public.ai_model_promotion_policies(promotion_policy_id),
  ADD COLUMN IF NOT EXISTS promotion_policy_version integer NULL,
  ADD COLUMN IF NOT EXISTS price_snapshot_id uuid NULL REFERENCES public.ai_model_price_snapshots(price_snapshot_id);

CREATE INDEX IF NOT EXISTS idx_ai_model_recommendations_promotion_guard
  ON public.ai_model_recommendations (promotion_guard_evaluation_id);

ALTER TABLE public.ai_model_recommendations
  DROP CONSTRAINT IF EXISTS ai_model_recommendations_provenance_check;

ALTER TABLE public.ai_model_recommendations
  ADD CONSTRAINT ai_model_recommendations_provenance_check
  CHECK (
    source_evaluation_group_id IS NOT NULL OR
    source_benchmark_run_id IS NOT NULL OR
    promotion_guard_evaluation_id IS NOT NULL
  );

-- -----------------------------------------------------------------------------
-- 6. Row Level Security & Access Control
-- -----------------------------------------------------------------------------
ALTER TABLE public.ai_model_promotion_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_canary_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_promotion_guard_evaluations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ai_model_promotion_policies FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_model_canary_evidence FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_model_promotion_guard_evaluations FROM anon, authenticated;

-- Service role has full access
GRANT ALL ON TABLE public.ai_model_promotion_policies TO service_role;
GRANT ALL ON TABLE public.ai_model_canary_evidence TO service_role;
GRANT ALL ON TABLE public.ai_model_promotion_guard_evaluations TO service_role;

-- Authenticated users (admin only) have select
GRANT SELECT ON TABLE public.ai_model_promotion_policies TO authenticated;
GRANT SELECT ON TABLE public.ai_model_canary_evidence TO authenticated;
GRANT SELECT ON TABLE public.ai_model_promotion_guard_evaluations TO authenticated;

CREATE POLICY "admin_select_promotion_policies"
  ON public.ai_model_promotion_policies FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
       WHERE admin_users.id = auth.uid()
         AND admin_users.is_active = true
    )
  );

CREATE POLICY "admin_select_canary_evidence"
  ON public.ai_model_canary_evidence FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
       WHERE admin_users.id = auth.uid()
         AND admin_users.is_active = true
    )
  );

CREATE POLICY "admin_select_promotion_guard_evaluations"
  ON public.ai_model_promotion_guard_evaluations FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
       WHERE admin_users.id = auth.uid()
         AND admin_users.is_active = true
    )
  );
