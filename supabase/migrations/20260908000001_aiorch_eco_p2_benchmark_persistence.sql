-- Migration: 20260908000001_aiorch_eco_p2_benchmark_persistence.sql
-- Description: AI Orchestrator Economics (AIORCH-ECO-P2) Real Benchmark Execution Foundation
-- Implements immutable benchmark runs, run events, case results, traffic_class on telemetry, and private holdout storage.

-- ---------------------------------------------------------------------------
-- 1. Telemetry Traffic Class Compatibility Extension
-- ---------------------------------------------------------------------------
ALTER TABLE public.ai_gateway_metrics
  ADD COLUMN IF NOT EXISTS traffic_class text NOT NULL DEFAULT 'PRODUCT';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_gateway_metrics_traffic_class_check'
  ) THEN
    ALTER TABLE public.ai_gateway_metrics
      ADD CONSTRAINT ai_gateway_metrics_traffic_class_check
      CHECK (traffic_class IN ('PRODUCT', 'BENCHMARK', 'SHADOW', 'CANARY', 'ADMIN_DIAGNOSTIC', 'TEST'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_ai_gateway_metrics_traffic_class
  ON public.ai_gateway_metrics(traffic_class);

-- If ai_operational_telemetry exists, extend it compatibly
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ai_operational_telemetry'
  ) THEN
    ALTER TABLE public.ai_operational_telemetry
      ADD COLUMN IF NOT EXISTS traffic_class text NOT NULL DEFAULT 'PRODUCT';

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'ai_operational_telemetry_traffic_class_check'
    ) THEN
      ALTER TABLE public.ai_operational_telemetry
        ADD CONSTRAINT ai_operational_telemetry_traffic_class_check
        CHECK (traffic_class IN ('PRODUCT', 'BENCHMARK', 'SHADOW', 'CANARY', 'ADMIN_DIAGNOSTIC', 'TEST'));
    END IF;

    CREATE INDEX IF NOT EXISTS idx_ai_operational_telemetry_traffic_class
      ON public.ai_operational_telemetry(traffic_class);
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Immutability Trigger Function for P2 Benchmark Tables
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_p2_benchmark_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'P2 historical benchmark evidence is strictly immutable and append-only. UPDATE and DELETE operations are permanently prohibited on table %.', TG_TABLE_NAME
    USING ERRCODE = 'P2IMM';
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Benchmark Runs Table (Immutable Header / Authorization Snapshot)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_benchmark_runs (
  benchmark_run_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  routing_decision_key text NOT NULL CHECK (length(trim(routing_decision_key)) > 0),
  candidate_id uuid NOT NULL REFERENCES public.ai_model_candidates(candidate_id),
  registry_version_id uuid NOT NULL REFERENCES public.ai_model_registry_versions(registry_version_id),
  provider text NOT NULL,
  provider_model_id text NOT NULL,
  provider_revision text NULL,
  capability_profile_id uuid NOT NULL REFERENCES public.ai_model_capability_profiles(capability_profile_id),
  capability_profile_hash text NOT NULL,
  price_snapshot_id uuid NULL REFERENCES public.ai_model_price_snapshots(price_snapshot_id),
  suite_id text NOT NULL,
  suite_version text NOT NULL,
  suite_snapshot_hash text NOT NULL,
  benchmark_policy_version integer NOT NULL,
  benchmark_policy_snapshot jsonb NOT NULL,
  generation_parameters_snapshot jsonb NOT NULL,
  generation_parameters_hash text NOT NULL,
  budget_authorization_snapshot jsonb NOT NULL,
  authorized_by uuid NOT NULL REFERENCES public.admin_users(id),
  authorized_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_model_benchmark_runs_candidate
  ON public.ai_model_benchmark_runs(candidate_id, registry_version_id);

CREATE INDEX IF NOT EXISTS idx_ai_model_benchmark_runs_routing_key
  ON public.ai_model_benchmark_runs(routing_decision_key);

CREATE TRIGGER trg_ai_model_benchmark_runs_immutable
  BEFORE UPDATE OR DELETE ON public.ai_model_benchmark_runs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_p2_benchmark_mutation();

-- ---------------------------------------------------------------------------
-- 4. Benchmark Run Events Table (Append-Only Lifecycle Events)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_benchmark_run_events (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  benchmark_run_id uuid NOT NULL REFERENCES public.ai_model_benchmark_runs(benchmark_run_id),
  benchmark_case_execution_id uuid NULL,
  event_type text NOT NULL CHECK (
    event_type IN (
      'AUTHORIZED',
      'STARTED',
      'CASE_COMPLETED',
      'TRANSPORT_FAILURE',
      'BUDGET_EXHAUSTED',
      'RUNNER_FAILURE',
      'COMPLETED',
      'RUN_ERROR'
    )
  ),
  event_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  event_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_model_benchmark_run_events_run
  ON public.ai_model_benchmark_run_events(benchmark_run_id, created_at);

CREATE TRIGGER trg_ai_model_benchmark_run_events_immutable
  BEFORE UPDATE OR DELETE ON public.ai_model_benchmark_run_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_p2_benchmark_mutation();

-- ---------------------------------------------------------------------------
-- 5. Benchmark Case Results Table (Append-Only Per-Case Results)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_benchmark_case_results (
  benchmark_case_result_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  benchmark_case_execution_id uuid NOT NULL UNIQUE,
  benchmark_run_id uuid NOT NULL REFERENCES public.ai_model_benchmark_runs(benchmark_run_id),
  case_id text NOT NULL,
  case_version integer NOT NULL,
  case_snapshot_hash text NOT NULL,
  candidate_id uuid NOT NULL REFERENCES public.ai_model_candidates(candidate_id),
  registry_version_id uuid NOT NULL REFERENCES public.ai_model_registry_versions(registry_version_id),
  correlation_id text NOT NULL,
  attempt_index integer NOT NULL DEFAULT 0,
  output_text_hash text NULL,
  assertion_results jsonb NOT NULL DEFAULT '[]'::jsonb,
  rubric_scores jsonb NULL,
  hard_gates_passed boolean NOT NULL DEFAULT false,
  pedagogical_evaluation_status text NOT NULL CHECK (
    pedagogical_evaluation_status IN ('EVALUATED_PASS', 'EVALUATED_FAIL', 'NOT_EVALUATED_OR_UNKNOWN')
  ),
  pedagogical_score numeric(6, 4) NULL,
  reliability_status text NOT NULL CHECK (
    reliability_status IN ('SUCCESS', 'TRANSPORT_FAILURE', 'RUNNER_FAILURE')
  ),
  latency_ms integer NOT NULL DEFAULT 0,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  estimated_cost_usd numeric(12, 8) NULL,
  failure_category text NOT NULL CHECK (
    failure_category IN (
      'NONE',
      'MODEL_OUTPUT_FAILURE',
      'PROVIDER_TRANSPORT_FAILURE',
      'BENCHMARK_RUNNER_FAILURE',
      'JUDGE_FAILURE'
    )
  ),
  passed boolean NOT NULL DEFAULT false,
  generation_parameters_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  generation_parameters_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_model_benchmark_case_results_run
  ON public.ai_model_benchmark_case_results(benchmark_run_id);

CREATE INDEX IF NOT EXISTS idx_ai_model_benchmark_case_results_correlation
  ON public.ai_model_benchmark_case_results(correlation_id);

CREATE TRIGGER trg_ai_model_benchmark_case_results_immutable
  BEFORE UPDATE OR DELETE ON public.ai_model_benchmark_case_results
  FOR EACH ROW EXECUTE FUNCTION public.prevent_p2_benchmark_mutation();

-- ---------------------------------------------------------------------------
-- 6. Storage Bucket for Private Benchmark Fixtures (Hidden Holdout)
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
VALUES (
  'private-benchmark-fixtures',
  'private-benchmark-fixtures',
  false,
  ARRAY['application/json'],
  10485760
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  allowed_mime_types = ARRAY['application/json'],
  file_size_limit = 10485760;

-- ---------------------------------------------------------------------------
-- 7. Row Level Security & Authority Grants
-- ---------------------------------------------------------------------------
ALTER TABLE public.ai_model_benchmark_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_benchmark_run_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_benchmark_case_results ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.ai_model_benchmark_runs FROM anon, authenticated;
REVOKE ALL ON public.ai_model_benchmark_run_events FROM anon, authenticated;
REVOKE ALL ON public.ai_model_benchmark_case_results FROM anon, authenticated;

CREATE POLICY "Admin users can select benchmark runs"
  ON public.ai_model_benchmark_runs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE public.admin_users.id = auth.uid()
    )
  );

CREATE POLICY "Admin users can select benchmark run events"
  ON public.ai_model_benchmark_run_events
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE public.admin_users.id = auth.uid()
    )
  );

CREATE POLICY "Admin users can select benchmark case results"
  ON public.ai_model_benchmark_case_results
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE public.admin_users.id = auth.uid()
    )
  );

GRANT SELECT, INSERT ON public.ai_model_benchmark_runs TO service_role;
GRANT SELECT, INSERT ON public.ai_model_benchmark_run_events TO service_role;
GRANT SELECT, INSERT ON public.ai_model_benchmark_case_results TO service_role;
