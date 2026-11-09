-- =============================================================================
-- Migration: 20260909000007_aiorch_mp05_market_discovery_and_cost.sql
-- PROFE A+ — AI Orchestrator Economics
-- MP05: Versioned Market Discovery + Contextual Privacy Approvals + Internal Cost Ledger
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Helper: Prevent Mutation on Immutable Market Evidence and Internal Cost Ledger
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_mp05_evidence_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'IMMUTABLE_EVIDENCE_ERROR: Updates and deletes are permanently prohibited on market evidence table %', TG_TABLE_NAME
    USING ERRCODE = '23505';
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_mp05_internal_cost_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'IMMUTABLE_LEDGER_ERROR: Updates and deletes are permanently prohibited on internal cost events table %', TG_TABLE_NAME
    USING ERRCODE = '23505';
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. AI Market Discovery Runs (Append-Only Execution History)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_market_discovery_runs (
  discovery_run_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type text NOT NULL,
  source_identifier text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NULL,
  status text NOT NULL CHECK (status IN ('RUNNING', 'COMPLETED', 'FAILED')),
  evidence_item_count integer NOT NULL DEFAULT 0 CHECK (evidence_item_count >= 0),
  created_candidate_count integer NOT NULL DEFAULT 0 CHECK (created_candidate_count >= 0),
  changed_candidate_count integer NOT NULL DEFAULT 0 CHECK (changed_candidate_count >= 0),
  unchanged_candidate_count integer NOT NULL DEFAULT 0 CHECK (unchanged_candidate_count >= 0),
  source_snapshot_hash text NOT NULL,
  parser_version text NOT NULL,
  failure_code text NULL,
  environment text NOT NULL DEFAULT 'local' CHECK (environment IN ('local', 'staging', 'production')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_market_discovery_runs_env_started
  ON public.ai_market_discovery_runs (environment, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_market_discovery_runs_snapshot
  ON public.ai_market_discovery_runs (source_type, source_snapshot_hash);

-- -----------------------------------------------------------------------------
-- 3. AI Market Evidence (Immutable Provenance-Preserving Facts)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_market_evidence (
  evidence_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  discovery_run_id uuid NOT NULL REFERENCES public.ai_market_discovery_runs(discovery_run_id),
  canonical_model_candidate_id uuid NULL REFERENCES public.ai_model_candidates(candidate_id),
  canonical_model_id text NOT NULL CHECK (length(trim(canonical_model_id)) > 0),
  fact_domain text NOT NULL CHECK (
    fact_domain IN (
      'PRICE',
      'CAPABILITY',
      'PRIVACY_CLAIM',
      'PROVIDER_AVAILABILITY',
      'RELEASE_LIFECYCLE',
      'MODEL_METADATA'
    )
  ),
  fact_key text NOT NULL CHECK (length(trim(fact_key)) > 0),
  normalized_value jsonb NOT NULL,
  raw_evidence_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_type text NOT NULL,
  source_identifier text NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  effective_at timestamptz NULL,
  stale_after timestamptz NULL,
  source_snapshot_hash text NOT NULL,
  evidence_confidence text NOT NULL DEFAULT 'HIGH' CHECK (
    evidence_confidence IN ('HIGH', 'MEDIUM', 'LOW', 'UNVERIFIED')
  ),
  supersedes_evidence_id uuid NULL REFERENCES public.ai_market_evidence(evidence_id),
  environment text NOT NULL DEFAULT 'local' CHECK (environment IN ('local', 'staging', 'production')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_market_evidence_lookup
  ON public.ai_market_evidence (environment, canonical_model_id, fact_domain, observed_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_market_evidence_run
  ON public.ai_market_evidence (discovery_run_id);

CREATE INDEX IF NOT EXISTS idx_ai_market_evidence_snapshot
  ON public.ai_market_evidence (source_snapshot_hash, fact_key);

CREATE TRIGGER trg_ai_market_evidence_immutable
  BEFORE UPDATE OR DELETE ON public.ai_market_evidence
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mp05_evidence_mutation();

-- -----------------------------------------------------------------------------
-- 4. AI Internal Cost Events (Append-Only Internal Cost Ledger)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_internal_cost_events (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cost_category text NOT NULL CHECK (
    cost_category IN (
      'MARKET_DISCOVERY',
      'HEALTH_PROBE',
      'BENCHMARK',
      'SHADOW',
      'CHALLENGER_EVALUATION',
      'CONTROL_PLANE',
      'ATTRIBUTABLE_INFRA',
      'OTHER_TYPED_INTERNAL'
    )
  ),
  environment text NOT NULL DEFAULT 'local' CHECK (environment IN ('local', 'staging', 'production')),
  operation_ref text NULL,
  provider text NULL,
  model_id text NULL,
  transport text NULL,
  inference_provider text NULL,
  amount numeric(14, 6) NOT NULL CHECK (amount >= 0),
  currency text NOT NULL DEFAULT 'USD',
  normalized_usd_amount numeric(14, 6) NULL CHECK (normalized_usd_amount IS NULL OR normalized_usd_amount >= 0),
  cost_provenance text NOT NULL CHECK (
    cost_provenance IN ('DIRECT_MEASURED', 'CONFIGURED_ESTIMATE', 'ALLOCATED_ESTIMATE', 'UNKNOWN')
  ),
  fx_rate numeric(14, 6) NULL CHECK (fx_rate IS NULL OR fx_rate > 0),
  fx_source text NULL,
  fx_observed_at timestamptz NULL,
  price_snapshot_id uuid NULL REFERENCES public.ai_model_price_snapshots(price_snapshot_id),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_internal_cost_events_env_cat_time
  ON public.ai_internal_cost_events (environment, cost_category, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_internal_cost_events_time
  ON public.ai_internal_cost_events (occurred_at DESC);

CREATE TRIGGER trg_ai_internal_cost_events_immutable
  BEFORE UPDATE OR DELETE ON public.ai_internal_cost_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mp05_internal_cost_mutation();

-- -----------------------------------------------------------------------------
-- 5. AI Model Privacy Approvals (Human-Governed Contextual Approval Authority)
-- Invariant: Binds to immutable candidate_id / registry_version_id, model_owner,
-- and contextual transport/provider/region/data-class conditions.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_privacy_approvals (
  privacy_approval_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NULL REFERENCES public.ai_model_candidates(candidate_id),
  registry_version_id uuid NULL REFERENCES public.ai_model_registry_versions(registry_version_id),
  model_owner text NOT NULL CHECK (length(trim(model_owner)) > 0),
  canonical_model_id text NOT NULL CHECK (length(trim(canonical_model_id)) > 0),
  exact_model_version text NULL,
  transport text NOT NULL CHECK (length(trim(transport)) > 0),
  inference_provider text NULL,
  provider_region text NULL,
  deployment_scope text NULL,
  upstream_credential_type text NULL,
  zero_data_retention_required boolean NOT NULL DEFAULT true,
  no_prompt_training_required boolean NOT NULL DEFAULT true,
  allowed_data_classes jsonb NOT NULL DEFAULT '{}'::jsonb,
  approval_status text NOT NULL CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED', 'REVOKED')),
  evidence_reference text NULL,
  evidence_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  approval_basis_hash text NULL,
  approved_by uuid NULL REFERENCES public.admin_users(id),
  approved_at timestamptz NULL,
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_until timestamptz NULL,
  revoked_by uuid NULL REFERENCES public.admin_users(id),
  revoked_at timestamptz NULL,
  revocation_reason text NULL,
  environment text NOT NULL DEFAULT 'local' CHECK (environment IN ('local', 'staging', 'production')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_model_privacy_approvals_lookup
  ON public.ai_model_privacy_approvals (environment, model_owner, canonical_model_id, transport, approval_status, effective_from DESC);

CREATE INDEX IF NOT EXISTS idx_ai_model_privacy_approvals_candidate
  ON public.ai_model_privacy_approvals (candidate_id);

CREATE INDEX IF NOT EXISTS idx_ai_model_privacy_approvals_reg_ver
  ON public.ai_model_privacy_approvals (registry_version_id);

-- -----------------------------------------------------------------------------
-- 6. AI Self-Budget Policies (Environment-Scoped Internal Budget Limits)
-- Invariant: USD 5 applies to DEVELOPMENT only. Staging and Production are UNSET.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_self_budget_policies (
  policy_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL UNIQUE CHECK (environment IN ('local', 'staging', 'production')),
  monthly_budget_usd numeric(10, 2) NOT NULL CHECK (monthly_budget_usd >= 0),
  warning_threshold_pct numeric(5, 2) NOT NULL DEFAULT 80.00 CHECK (warning_threshold_pct >= 0 AND warning_threshold_pct <= 100),
  effective_from timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Development budget seed ONLY. Staging and Production MUST remain UNSET.
INSERT INTO public.ai_self_budget_policies (environment, monthly_budget_usd, warning_threshold_pct)
VALUES ('local', 5.00, 80.00)
ON CONFLICT (environment) DO UPDATE
  SET monthly_budget_usd = 5.00, warning_threshold_pct = 80.00;

-- -----------------------------------------------------------------------------
-- 7. Row Level Security & Explicit Access Control
-- -----------------------------------------------------------------------------
ALTER TABLE public.ai_market_discovery_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_market_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_internal_cost_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_privacy_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_self_budget_policies ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ai_market_discovery_runs FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_market_evidence FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_internal_cost_events FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_model_privacy_approvals FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_self_budget_policies FROM anon, authenticated;

-- Service role has full access
GRANT ALL ON TABLE public.ai_market_discovery_runs TO service_role;
GRANT ALL ON TABLE public.ai_market_evidence TO service_role;
GRANT ALL ON TABLE public.ai_internal_cost_events TO service_role;
GRANT ALL ON TABLE public.ai_model_privacy_approvals TO service_role;
GRANT ALL ON TABLE public.ai_self_budget_policies TO service_role;

-- Authenticated users (admins only) have read access
GRANT SELECT ON TABLE public.ai_market_discovery_runs TO authenticated;
GRANT SELECT ON TABLE public.ai_market_evidence TO authenticated;
GRANT SELECT ON TABLE public.ai_internal_cost_events TO authenticated;
GRANT SELECT ON TABLE public.ai_model_privacy_approvals TO authenticated;
GRANT SELECT ON TABLE public.ai_self_budget_policies TO authenticated;

CREATE POLICY "admin_select_ai_market_discovery_runs"
  ON public.ai_market_discovery_runs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
       WHERE admin_users.id = auth.uid()
         AND admin_users.is_active = true
    )
  );

CREATE POLICY "admin_select_ai_market_evidence"
  ON public.ai_market_evidence FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
       WHERE admin_users.id = auth.uid()
         AND admin_users.is_active = true
    )
  );

CREATE POLICY "admin_select_ai_internal_cost_events"
  ON public.ai_internal_cost_events FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
       WHERE admin_users.id = auth.uid()
         AND admin_users.is_active = true
    )
  );

CREATE POLICY "admin_select_ai_model_privacy_approvals"
  ON public.ai_model_privacy_approvals FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
       WHERE admin_users.id = auth.uid()
         AND admin_users.is_active = true
    )
  );

CREATE POLICY "admin_select_ai_self_budget_policies"
  ON public.ai_self_budget_policies FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
       WHERE admin_users.id = auth.uid()
         AND admin_users.is_active = true
    )
  );
