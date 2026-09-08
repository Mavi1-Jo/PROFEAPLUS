-- Migration: 20260909000002_aiorch_eco_final_handoff_repair.sql
-- Description: AI Orchestrator Economics (AIORCH-ECO) Final Handoff Repair
-- Implements:
-- 1. Explicit RLS and grants for ai_model_recommendations (B01)
-- 2. DB-level unique constraint for atomic recommendation idempotency (B11)
-- 3. Composite candidate/registry_version relational binding (M01)
-- 4. Benchmark evaluation groups table & run grouping (B02)
-- 5. Exact routing_decision_key persistence on case results (B06)

-- ---------------------------------------------------------------------------
-- 1. Helper: Prevent mutation on evaluation groups
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_p2_eval_group_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'IMMUTABLE_ROW_ERROR: Deletes are strictly prohibited on evaluation groups table %', TG_TABLE_NAME
      USING ERRCODE = '23505';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status IN ('COMPLETED', 'COMPARABLE', 'INVALIDATED') THEN
    RAISE EXCEPTION 'IMMUTABLE_ROW_ERROR: Terminal evaluation groups cannot be mutated on table %', TG_TABLE_NAME
      USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Benchmark Evaluation Groups Table (B02)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_benchmark_evaluation_groups (
  evaluation_group_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  suite_id text NOT NULL CHECK (length(trim(suite_id)) > 0),
  suite_version text NOT NULL CHECK (length(trim(suite_version)) > 0),
  suite_snapshot_hash text NOT NULL CHECK (length(trim(suite_snapshot_hash)) > 0),
  policy_version integer NOT NULL CHECK (policy_version >= 1),
  policy_snapshot_hash text NOT NULL CHECK (length(trim(policy_snapshot_hash)) > 0),
  expected_run_count integer NOT NULL CHECK (expected_run_count > 0),
  expected_case_result_count integer NOT NULL CHECK (expected_case_result_count > 0),
  status text NOT NULL CHECK (
    status IN ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'COMPARABLE', 'INVALIDATED')
  ),
  authorization_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_model_benchmark_eval_groups_status
  ON public.ai_model_benchmark_evaluation_groups(status, created_at DESC);

CREATE TRIGGER trg_ai_model_benchmark_eval_groups_protect
  BEFORE UPDATE OR DELETE ON public.ai_model_benchmark_evaluation_groups
  FOR EACH ROW EXECUTE FUNCTION public.prevent_p2_eval_group_mutation();

-- RLS & Grants for Evaluation Groups
ALTER TABLE public.ai_model_benchmark_evaluation_groups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_model_benchmark_evaluation_groups FROM anon, authenticated;
GRANT ALL ON public.ai_model_benchmark_evaluation_groups TO service_role;
GRANT SELECT ON public.ai_model_benchmark_evaluation_groups TO authenticated;

CREATE POLICY "eval_groups_service_role_all"
  ON public.ai_model_benchmark_evaluation_groups
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

CREATE POLICY "eval_groups_admin_select"
  ON public.ai_model_benchmark_evaluation_groups
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admin_users WHERE id = auth.uid()));

-- Link benchmark runs to evaluation group
ALTER TABLE public.ai_model_benchmark_runs
  ADD COLUMN IF NOT EXISTS evaluation_group_id uuid NULL
  REFERENCES public.ai_model_benchmark_evaluation_groups(evaluation_group_id);

CREATE INDEX IF NOT EXISTS idx_ai_model_benchmark_runs_evaluation_group
  ON public.ai_model_benchmark_runs(evaluation_group_id);

-- ---------------------------------------------------------------------------
-- 3. Exact routing_decision_key on case results (B06)
-- ---------------------------------------------------------------------------
ALTER TABLE public.ai_model_benchmark_case_results
  ADD COLUMN IF NOT EXISTS routing_decision_key text NULL;

CREATE INDEX IF NOT EXISTS idx_ai_model_benchmark_case_results_routing_key
  ON public.ai_model_benchmark_case_results(routing_decision_key);

-- ---------------------------------------------------------------------------
-- 4. Secure public.ai_model_recommendations with explicit RLS & Grants (B01)
-- ---------------------------------------------------------------------------
ALTER TABLE public.ai_model_recommendations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.ai_model_recommendations FROM anon, authenticated;
GRANT ALL ON public.ai_model_recommendations TO service_role;
GRANT SELECT ON public.ai_model_recommendations TO authenticated;

CREATE POLICY "ai_model_recommendations_service_role_all"
  ON public.ai_model_recommendations
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

CREATE POLICY "ai_model_recommendations_admin_select"
  ON public.ai_model_recommendations
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admin_users WHERE id = auth.uid()));

-- ---------------------------------------------------------------------------
-- 5. Atomic Recommendation Idempotency Unique Constraint (B11)
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_model_recommendations_canonical
  ON public.ai_model_recommendations(routing_decision_key, source_benchmark_run_id, optimizer_policy_version);

-- ---------------------------------------------------------------------------
-- 6. Exact Candidate / Registry Version Relational Binding (M01)
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_model_registry_versions_candidate_regver
  ON public.ai_model_registry_versions(candidate_id, registry_version_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_ai_model_recommendations_candidate_version'
  ) THEN
    ALTER TABLE public.ai_model_recommendations
      ADD CONSTRAINT fk_ai_model_recommendations_candidate_version
      FOREIGN KEY (recommended_candidate_id, recommended_registry_version_id)
      REFERENCES public.ai_model_registry_versions(candidate_id, registry_version_id);
  END IF;
END;
$$;
