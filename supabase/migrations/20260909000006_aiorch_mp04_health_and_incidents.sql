-- =============================================================================
-- Migration: 20260909000006_aiorch_mp04_health_and_incidents.sql
-- PROFE A+ — AI Orchestrator Economics
-- MP04: Live Health Plane + Incident Control + Multi-Scope Circuit Breakers
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. AI Model Health State Table (Durable Current State per Target)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_health_state (
  target_key text PRIMARY KEY,
  environment text NOT NULL CHECK (environment IN ('local', 'staging', 'production')),
  scope_type text NOT NULL CHECK (
    scope_type IN ('MODEL_DEPLOYMENT', 'MODEL', 'MODEL_OWNER', 'INFERENCE_PROVIDER', 'REGION', 'TRANSPORT')
  ),
  scope_key text NOT NULL,
  model_owner text NULL,
  canonical_model text NULL,
  exact_model_version text NULL,
  inference_provider text NULL,
  provider_region text NULL,
  transport text NULL,
  endpoint_scope text NULL,
  health_state text NOT NULL DEFAULT 'HEALTHY' CHECK (
    health_state IN ('HEALTHY', 'SUSPECT', 'DEGRADED', 'CIRCUIT_OPEN', 'RECOVERING')
  ),
  consecutive_failures integer NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
  consecutive_successes integer NOT NULL DEFAULT 0 CHECK (consecutive_successes >= 0),
  failure_count_window integer NOT NULL DEFAULT 0 CHECK (failure_count_window >= 0),
  total_requests_window integer NOT NULL DEFAULT 0 CHECK (total_requests_window >= 0),
  last_failure_category text NULL,
  last_failure_at timestamptz NULL,
  last_success_at timestamptz NULL,
  circuit_opened_at timestamptz NULL,
  cooldown_until timestamptz NULL,
  recovery_confirmations integer NOT NULL DEFAULT 0 CHECK (recovery_confirmations >= 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_model_health_state_env_scope
  ON public.ai_model_health_state (environment, scope_type, scope_key);

CREATE INDEX IF NOT EXISTS idx_ai_model_health_state_status
  ON public.ai_model_health_state (environment, health_state);

-- -----------------------------------------------------------------------------
-- 2. AI Model Health Probes (Low-Retention Active/Synthetic Probe Samples)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_health_probes (
  probe_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL CHECK (environment IN ('local', 'staging', 'production')),
  target_key text NOT NULL,
  probe_type text NOT NULL CHECK (
    probe_type IN ('SYNTHETIC_INFERENCE', 'STATUS_ENDPOINT', 'MODEL_LIST')
  ),
  success boolean NOT NULL,
  duration_ms integer NOT NULL CHECK (duration_ms >= 0),
  failure_category text NULL,
  error_code text NULL,
  retention_expires_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_model_health_probes_target_time
  ON public.ai_model_health_probes (target_key, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_model_health_probes_retention
  ON public.ai_model_health_probes (retention_expires_at);

-- -----------------------------------------------------------------------------
-- 3. AI Model Incidents Authority (Deduplicated, Permanent Incident History)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_incidents (
  incident_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint text NOT NULL,
  status text NOT NULL CHECK (status IN ('OPEN', 'MONITORING', 'RESOLVED')),
  severity text NOT NULL CHECK (severity IN ('INFO', 'WARNING', 'HIGH', 'CRITICAL')),
  environment text NOT NULL CHECK (environment IN ('local', 'staging', 'production')),
  primary_scope_type text NOT NULL CHECK (
    primary_scope_type IN ('MODEL_DEPLOYMENT', 'MODEL', 'MODEL_OWNER', 'INFERENCE_PROVIDER', 'REGION', 'TRANSPORT')
  ),
  primary_scope_key text NOT NULL,
  provider text NULL,
  model text NULL,
  inference_provider text NULL,
  region text NULL,
  transport text NULL,
  failure_category text NOT NULL,
  occurrence_count integer NOT NULL DEFAULT 1 CHECK (occurrence_count >= 1),
  affected_routing_key_count integer NOT NULL DEFAULT 1 CHECK (affected_routing_key_count >= 1),
  summary_code text NOT NULL,
  configured_portfolio_id uuid NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  routing_decision_key text NULL,
  opened_at timestamptz NOT NULL DEFAULT now(),
  last_observed_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz NULL,
  resolved_by uuid NULL REFERENCES public.admin_users(id),
  resolution_reason text NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Partial Unique Index for Active Incident Deduplication
CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_model_incidents_active_fingerprint
  ON public.ai_model_incidents (fingerprint, environment)
  WHERE status IN ('OPEN', 'MONITORING');

CREATE INDEX IF NOT EXISTS idx_ai_model_incidents_scope_status
  ON public.ai_model_incidents (environment, primary_scope_type, primary_scope_key, status);

CREATE INDEX IF NOT EXISTS idx_ai_model_incidents_portfolio
  ON public.ai_model_incidents (configured_portfolio_id);

-- -----------------------------------------------------------------------------
-- 4. Expand ai_routing_audit_events for Operational Failover / Recovery
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  -- Add incident_id column if not exists
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'ai_routing_audit_events'
       AND column_name = 'incident_id'
  ) THEN
    ALTER TABLE public.ai_routing_audit_events
      ADD COLUMN incident_id uuid NULL REFERENCES public.ai_model_incidents(incident_id);
  END IF;

  -- Expand event_type check constraint
  ALTER TABLE public.ai_routing_audit_events
    DROP CONSTRAINT IF EXISTS ai_routing_audit_events_event_type_check;

  ALTER TABLE public.ai_routing_audit_events
    ADD CONSTRAINT ai_routing_audit_events_event_type_check CHECK (
      event_type IN (
        'ASSIGNMENT_CREATED',
        'ASSIGNMENT_REVOKED',
        'FALLBACK_CHAIN_REPLACED',
        'SAFE_MODE_ENTERED',
        'SAFE_MODE_EXITED',
        'OPTIMIZER_FROZEN',
        'OPTIMIZER_UNFROZEN',
        'EMERGENCY_OVERRIDE_ACTIVATED',
        'EMERGENCY_OVERRIDE_RELEASED',
        'OUTAGE_FAILOVER',
        'OUTAGE_RECOVERY'
      )
    );
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;

-- -----------------------------------------------------------------------------
-- 5. Row Level Security & Explicit Access Control
-- -----------------------------------------------------------------------------
ALTER TABLE public.ai_model_health_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_health_probes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_incidents ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ai_model_health_state FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_model_health_probes FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_model_incidents FROM anon, authenticated;

-- Service role has full access
GRANT ALL ON TABLE public.ai_model_health_state TO service_role;
GRANT ALL ON TABLE public.ai_model_health_probes TO service_role;
GRANT ALL ON TABLE public.ai_model_incidents TO service_role;

-- Authenticated users (admin inspection) have read access
GRANT SELECT ON TABLE public.ai_model_health_state TO authenticated;
GRANT SELECT ON TABLE public.ai_model_incidents TO authenticated;

-- Policies for admin inspection
CREATE POLICY "admin_select_ai_model_health_state"
  ON public.ai_model_health_state FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
       WHERE admin_users.id = auth.uid()
         AND admin_users.is_active = true
    )
  );

CREATE POLICY "admin_select_ai_model_incidents"
  ON public.ai_model_incidents FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
       WHERE admin_users.id = auth.uid()
         AND admin_users.is_active = true
    )
  );
