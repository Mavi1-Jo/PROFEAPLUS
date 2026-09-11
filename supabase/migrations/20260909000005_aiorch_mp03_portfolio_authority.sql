-- Migration: 20260909000005_aiorch_mp03_portfolio_authority.sql
-- Description: AI Orchestrator Economics (MP03) Immutable Portfolio Authority, Lifecycle History & Expiring Overrides.
-- Additive migration only. Implements versioned portfolio manifests, atomic runtime pointers, point-in-time transitions, and manual overrides.

-- ---------------------------------------------------------------------------
-- 1. Portfolio Header Entity
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_portfolios (
  portfolio_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_version integer NOT NULL UNIQUE CHECK (portfolio_version >= 1),
  manifest_hash text NOT NULL CHECK (length(trim(manifest_hash)) > 0),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SEALED', 'APPROVED', 'SUPERSEDED', 'DEPRECATED')),
  environment text NOT NULL DEFAULT 'local' CHECK (environment IN ('local', 'staging', 'production')),
  source_evaluation_group_id uuid NULL REFERENCES public.ai_model_benchmark_evaluation_groups(evaluation_group_id),
  source_recommendation_id uuid NULL REFERENCES public.ai_model_recommendations(recommendation_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES public.admin_users(id),
  approved_at timestamptz NULL,
  approved_by uuid NULL REFERENCES public.admin_users(id),
  manifest_snapshot jsonb NULL,
  CONSTRAINT chk_portfolio_approval_integrity CHECK (
    (status IN ('APPROVED', 'SUPERSEDED', 'DEPRECATED') AND approved_at IS NOT NULL AND approved_by IS NOT NULL) OR
    (status IN ('DRAFT', 'SEALED'))
  )
);

CREATE INDEX IF NOT EXISTS idx_ai_model_portfolios_env_status
  ON public.ai_model_portfolios (environment, status, portfolio_version);

-- Immutability enforcement trigger for approved/sealed portfolios
CREATE OR REPLACE FUNCTION public.prevent_sealed_portfolio_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'IMMUTABLE_PORTFOLIO_ERROR: Deletion of portfolio records is prohibited: %', OLD.portfolio_id
      USING ERRCODE = '23505';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Allow status transition from APPROVED -> SUPERSEDED or DEPRECATED, but manifest and version cannot mutate
    IF OLD.status IN ('APPROVED', 'SUPERSEDED', 'DEPRECATED') THEN
      IF NEW.portfolio_version <> OLD.portfolio_version OR
         NEW.manifest_hash <> OLD.manifest_hash OR
         NEW.environment <> OLD.environment OR
         NEW.created_at <> OLD.created_at OR
         NEW.created_by <> OLD.created_by OR
         NEW.approved_at <> OLD.approved_at OR
         NEW.approved_by <> OLD.approved_by THEN
        RAISE EXCEPTION 'IMMUTABLE_PORTFOLIO_ERROR: Material attributes of approved portfolio % cannot be mutated', OLD.portfolio_id
          USING ERRCODE = '23505';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_ai_model_portfolios_immutable
  BEFORE UPDATE OR DELETE ON public.ai_model_portfolios
  FOR EACH ROW EXECUTE FUNCTION public.prevent_sealed_portfolio_mutation();

-- ---------------------------------------------------------------------------
-- 2. Extend ai_model_routing_assignments for Transport & Portfolio Awareness
-- ---------------------------------------------------------------------------
ALTER TABLE public.ai_model_routing_assignments
  ADD COLUMN IF NOT EXISTS portfolio_id uuid NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  ADD COLUMN IF NOT EXISTS preferred_transport text NOT NULL DEFAULT 'direct_provider'
    CHECK (preferred_transport IN ('direct_provider', 'vercel_ai_gateway')),
  ADD COLUMN IF NOT EXISTS emergency_transport text NULL
    CHECK (emergency_transport IS NULL OR emergency_transport IN ('direct_provider', 'vercel_ai_gateway')),
  ADD COLUMN IF NOT EXISTS gateway_model_slug text NULL,
  ADD COLUMN IF NOT EXISTS inference_provider_policy_type text NOT NULL DEFAULT 'UNRESTRICTED_BY_AIORCH_POLICY'
    CHECK (inference_provider_policy_type IN (
      'UNRESTRICTED_BY_AIORCH_POLICY', 'unrestricted',
      'RESTRICTED_ALLOWLIST', 'restricted',
      'NO_PROVIDER_APPROVED', 'no_provider_approved'
    )),
  ADD COLUMN IF NOT EXISTS allowed_inference_providers jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS zero_data_retention_required boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS disallow_prompt_training_required boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deployment_scope text NOT NULL DEFAULT 'unknown'
    CHECK (deployment_scope IN ('global', 'regional', 'sovereign', 'unknown')),
  ADD COLUMN IF NOT EXISTS provider_region text NOT NULL DEFAULT 'unknown';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_inference_provider_policy'
  ) THEN
    ALTER TABLE public.ai_model_routing_assignments
      ADD CONSTRAINT chk_inference_provider_policy CHECK (
        (inference_provider_policy_type IN ('UNRESTRICTED_BY_AIORCH_POLICY', 'unrestricted')) OR
        (inference_provider_policy_type IN ('NO_PROVIDER_APPROVED', 'no_provider_approved') AND (allowed_inference_providers = '[]'::jsonb OR allowed_inference_providers IS NULL)) OR
        (inference_provider_policy_type IN ('RESTRICTED_ALLOWLIST', 'restricted') AND jsonb_typeof(allowed_inference_providers) = 'array' AND jsonb_array_length(allowed_inference_providers) > 0)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_ai_model_routing_assignments_portfolio
  ON public.ai_model_routing_assignments (portfolio_id);

-- ---------------------------------------------------------------------------
-- 3. Extend ai_model_routing_fallbacks for Transport Awareness
-- ---------------------------------------------------------------------------
ALTER TABLE public.ai_model_routing_fallbacks
  ADD COLUMN IF NOT EXISTS preferred_transport text NOT NULL DEFAULT 'direct_provider'
    CHECK (preferred_transport IN ('direct_provider', 'vercel_ai_gateway')),
  ADD COLUMN IF NOT EXISTS gateway_model_slug text NULL,
  ADD COLUMN IF NOT EXISTS allowed_inference_providers jsonb NOT NULL DEFAULT '[]'::jsonb;

-- ---------------------------------------------------------------------------
-- 4. Atomic Runtime State Authority (Current Configured Active / LKG / Emergency)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_portfolio_runtime_state (
  environment text PRIMARY KEY CHECK (environment IN ('local', 'staging', 'production')),
  active_portfolio_id uuid NOT NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  last_known_good_portfolio_id uuid NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  emergency_portfolio_id uuid NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  safe_mode_enabled boolean NOT NULL DEFAULT false,
  optimizer_frozen boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES public.admin_users(id)
);

-- ---------------------------------------------------------------------------
-- 5. Append-Only Permanent Portfolio Transition History Authority
-- ---------------------------------------------------------------------------
-- Note: Represents ONLY permanent configured portfolio transitions.
-- Temporary operational events (failover, recovery, override, safe mode) do not belong here.
CREATE TABLE IF NOT EXISTS public.ai_portfolio_transitions (
  transition_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL CHECK (environment IN ('local', 'staging', 'production')),
  previous_active_portfolio_id uuid NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  new_active_portfolio_id uuid NOT NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  previous_lkg_portfolio_id uuid NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  new_lkg_portfolio_id uuid NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  reason_code text NOT NULL CHECK (
    reason_code IN (
      'INITIAL_BOOTSTRAP',
      'NEW_WINNER',
      'QUALITY_ROLLBACK',
      'PRICE_OPTIMIZATION',
      'DEPRECATION_MIGRATION',
      'PRIVACY_BLOCK',
      'CAPABILITY_CHANGE',
      'MANUAL_PROMOTION',
      'MANUAL_ROLLBACK'
    )
  ),
  reason_detail text NULL,
  transition_source text NOT NULL CHECK (
    transition_source IN (
      'MANUAL_APPROVAL',
      'OPTIMIZER_PROMOTION',
      'QUALITY_ROLLBACK',
      'PRICE_OPTIMIZATION',
      'DEPRECATION_MIGRATION',
      'PRIVACY_BLOCK',
      'CAPABILITY_CHANGE'
    )
  ),
  actor_id uuid NOT NULL REFERENCES public.admin_users(id),
  incident_id text NULL,
  activated_at timestamptz NOT NULL DEFAULT now(),
  deactivated_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_portfolio_transitions_time
  ON public.ai_portfolio_transitions (environment, activated_at, deactivated_at);

-- Trigger: protect transition history immutability (only deactivated_at can be updated when superseded)
CREATE OR REPLACE FUNCTION public.prevent_transition_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'IMMUTABLE_TRANSITION_ERROR: Portfolio transition history cannot be deleted'
      USING ERRCODE = '23505';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.deactivated_at IS NOT NULL AND NEW.deactivated_at <> OLD.deactivated_at THEN
      RAISE EXCEPTION 'IMMUTABLE_TRANSITION_ERROR: Closed transition deactivated_at cannot be modified'
        USING ERRCODE = '23505';
    END IF;
    IF NEW.transition_id <> OLD.transition_id OR
       NEW.environment <> OLD.environment OR
       NEW.new_active_portfolio_id <> OLD.new_active_portfolio_id OR
       NEW.reason_code <> OLD.reason_code OR
       NEW.actor_id <> OLD.actor_id OR
       NEW.activated_at <> OLD.activated_at THEN
      RAISE EXCEPTION 'IMMUTABLE_TRANSITION_ERROR: Transition record fields are immutable'
        USING ERRCODE = '23505';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_ai_portfolio_transitions_immutable
  BEFORE UPDATE OR DELETE ON public.ai_portfolio_transitions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_transition_mutation();

-- ---------------------------------------------------------------------------
-- 6. Expiring Manual Emergency Overrides Authority (Temporary Overlay)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_routing_emergency_overrides (
  override_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL CHECK (environment IN ('local', 'staging', 'production')),
  scope_type text NOT NULL CHECK (
    scope_type IN (
      'global',
      'operation',
      'ai_mode',
      'step_role',
      'provider',
      'model',
      'region',
      'inference_provider',
      'transport'
    )
  ),
  scope_key text NOT NULL CHECK (length(trim(scope_key)) > 0),
  action text NOT NULL CHECK (
    action IN (
      'disable_model',
      'disable_provider',
      'disable_region',
      'disable_inference_provider',
      'disable_transport',
      'force_approved_model',
      'force_approved_transport',
      'freeze_optimizer',
      'enable_safe_mode'
    )
  ),
  forced_provider_id text NULL,
  forced_model_id text NULL,
  forced_model_version text NULL,
  forced_transport_id text NULL CHECK (forced_transport_id IS NULL OR forced_transport_id IN ('direct_provider', 'vercel_ai_gateway')),
  forced_inference_provider text NULL,
  reason_code text NOT NULL CHECK (
    reason_code IN (
      'OUTAGE_FAILOVER',
      'OUTAGE_RECOVERY',
      'QUALITY_ROLLBACK',
      'PRICE_OPTIMIZATION',
      'DEPRECATION_MIGRATION',
      'PRIVACY_BLOCK',
      'CAPABILITY_CHANGE',
      'MANUAL_OVERRIDE',
      'SAFE_MODE'
    )
  ),
  reason_detail text NULL,
  activated_at timestamptz NOT NULL DEFAULT now(),
  activated_by uuid NOT NULL REFERENCES public.admin_users(id),
  expires_at timestamptz NOT NULL,
  released_at timestamptz NULL,
  released_by uuid NULL REFERENCES public.admin_users(id),
  incident_id text NULL,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'RELEASED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_override_release_integrity CHECK (
    (released_at IS NULL AND released_by IS NULL) OR
    (released_at IS NOT NULL AND released_by IS NOT NULL)
  ),
  CONSTRAINT chk_override_safety_length CHECK (
    length(coalesce(reason_detail, '')) <= 2000
  )
);

CREATE INDEX IF NOT EXISTS idx_ai_routing_overrides_lookup
  ON public.ai_routing_emergency_overrides (environment, status, scope_type, scope_key, expires_at);

-- ---------------------------------------------------------------------------
-- 7. Audit Authority Expansion for Operational Routing Events
-- ---------------------------------------------------------------------------
-- Allows recording Safe Mode, Overrides, and Optimizer events in ai_routing_audit_events
DO $$
BEGIN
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
        'EMERGENCY_OVERRIDE_RELEASED'
      )
    );
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;

-- ---------------------------------------------------------------------------
-- 8. Atomic Portfolio Activation RPC Function (Permanent Transitions Only)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.activate_portfolio_atomic_rpc(
  p_environment text,
  p_new_portfolio_id uuid,
  p_actor_id uuid,
  p_reason_code text,
  p_reason_detail text,
  p_transition_source text,
  p_incident_id text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_portfolio record;
  v_prev_state record;
  v_transition_id uuid;
  v_prev_active_id uuid := NULL;
  v_prev_lkg_id uuid := NULL;
BEGIN
  -- 1. Validate admin actor
  IF NOT EXISTS (SELECT 1 FROM public.admin_users WHERE id = p_actor_id AND is_active = true) THEN
    RAISE EXCEPTION 'UNAUTHORIZED_ADMIN_ACTOR: Admin actor % is not active or does not exist', p_actor_id;
  END IF;

  -- 2. Reject temporary operational events or invalid transition reasons
  IF p_reason_code NOT IN (
    'INITIAL_BOOTSTRAP',
    'NEW_WINNER',
    'QUALITY_ROLLBACK',
    'PRICE_OPTIMIZATION',
    'DEPRECATION_MIGRATION',
    'PRIVACY_BLOCK',
    'CAPABILITY_CHANGE',
    'MANUAL_PROMOTION',
    'MANUAL_ROLLBACK'
  ) THEN
    RAISE EXCEPTION 'INVALID_PORTFOLIO_TRANSITION_REASON: Reason % is not a permanent portfolio transition reason', p_reason_code;
  END IF;

  -- 3. Validate portfolio exists, is approved, and environment matches
  SELECT * INTO v_portfolio
    FROM public.ai_model_portfolios
   WHERE portfolio_id = p_new_portfolio_id;

  IF v_portfolio.portfolio_id IS NULL THEN
    RAISE EXCEPTION 'PORTFOLIO_NOT_FOUND: Portfolio % does not exist', p_new_portfolio_id;
  END IF;

  IF v_portfolio.status <> 'APPROVED' THEN
    RAISE EXCEPTION 'PORTFOLIO_NOT_APPROVED: Cannot activate portfolio with status %', v_portfolio.status;
  END IF;

  IF v_portfolio.environment <> p_environment THEN
    RAISE EXCEPTION 'CROSS_ENVIRONMENT_ERROR: Portfolio environment % does not match target environment %',
      v_portfolio.environment, p_environment;
  END IF;

  -- 4. Fetch existing runtime state for environment
  SELECT * INTO v_prev_state
    FROM public.ai_portfolio_runtime_state
   WHERE environment = p_environment;

  IF v_prev_state.environment IS NOT NULL THEN
    v_prev_active_id := v_prev_state.active_portfolio_id;
    v_prev_lkg_id := v_prev_state.last_known_good_portfolio_id;

    -- Close previous active transition
    UPDATE public.ai_portfolio_transitions
       SET deactivated_at = now()
     WHERE environment = p_environment
       AND new_active_portfolio_id = v_prev_active_id
       AND deactivated_at IS NULL;

    -- Update runtime state atomically (preserves safe_mode_enabled and optimizer_frozen)
    UPDATE public.ai_portfolio_runtime_state
       SET active_portfolio_id = p_new_portfolio_id,
           last_known_good_portfolio_id = v_prev_active_id,
           updated_at = now(),
           updated_by = p_actor_id
     WHERE environment = p_environment;
  ELSE
    -- Initial bootstrap row for this environment
    INSERT INTO public.ai_portfolio_runtime_state (
      environment,
      active_portfolio_id,
      last_known_good_portfolio_id,
      emergency_portfolio_id,
      safe_mode_enabled,
      optimizer_frozen,
      updated_at,
      updated_by
    ) VALUES (
      p_environment,
      p_new_portfolio_id,
      NULL,
      NULL,
      false,
      false,
      now(),
      p_actor_id
    );
  END IF;

  -- 5. Record append-only transition record
  INSERT INTO public.ai_portfolio_transitions (
    environment,
    previous_active_portfolio_id,
    new_active_portfolio_id,
    previous_lkg_portfolio_id,
    new_lkg_portfolio_id,
    reason_code,
    reason_detail,
    transition_source,
    actor_id,
    incident_id,
    activated_at
  ) VALUES (
    p_environment,
    v_prev_active_id,
    p_new_portfolio_id,
    v_prev_lkg_id,
    v_prev_active_id,
    p_reason_code,
    p_reason_detail,
    p_transition_source,
    p_actor_id,
    p_incident_id,
    now()
  ) RETURNING transition_id INTO v_transition_id;

  RETURN v_transition_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 9. Atomic Safe Mode Control RPC Function (Operational Overlay)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_safe_mode_atomic_rpc(
  p_environment text,
  p_enabled boolean,
  p_actor_id uuid,
  p_reason text,
  p_audit_event_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_state record;
BEGIN
  -- Validate admin
  IF NOT EXISTS (SELECT 1 FROM public.admin_users WHERE id = p_actor_id AND is_active = true) THEN
    RAISE EXCEPTION 'UNAUTHORIZED_ADMIN_ACTOR: Admin actor % is not active or does not exist', p_actor_id;
  END IF;

  SELECT * INTO v_state
    FROM public.ai_portfolio_runtime_state
   WHERE environment = p_environment;

  IF v_state.environment IS NULL THEN
    RAISE EXCEPTION 'RUNTIME_STATE_NOT_FOUND: No runtime state for environment %', p_environment;
  END IF;

  -- Update Safe Mode without changing active_portfolio_id
  UPDATE public.ai_portfolio_runtime_state
     SET safe_mode_enabled = p_enabled,
         updated_at = now(),
         updated_by = p_actor_id
   WHERE environment = p_environment;

  -- Insert audit event into ai_routing_audit_events
  INSERT INTO public.ai_routing_audit_events (
    routing_decision_key,
    assignment_id,
    actor_id,
    event_type,
    reason,
    metadata,
    event_hash
  ) VALUES (
    'GLOBAL:SAFE_MODE',
    NULL,
    p_actor_id,
    CASE WHEN p_enabled THEN 'SAFE_MODE_ENTERED' ELSE 'SAFE_MODE_EXITED' END,
    p_reason,
    jsonb_build_object(
      'environment', p_environment,
      'safe_mode_enabled', p_enabled,
      'active_portfolio_id', v_state.active_portfolio_id,
      'emergency_portfolio_id', v_state.emergency_portfolio_id
    ),
    p_audit_event_hash
  );

  RETURN p_enabled;
END;
$$;

-- ---------------------------------------------------------------------------
-- 10. Row Level Security & Explicit Grants
-- ---------------------------------------------------------------------------
ALTER TABLE public.ai_model_portfolios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_portfolio_runtime_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_portfolio_transitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_routing_emergency_overrides ENABLE ROW LEVEL SECURITY;

-- Read policies for verified administrators only
CREATE POLICY "admin_select_ai_model_portfolios"
  ON public.ai_model_portfolios FOR SELECT
  USING (public.is_current_user_admin());

CREATE POLICY "admin_select_ai_portfolio_runtime_state"
  ON public.ai_portfolio_runtime_state FOR SELECT
  USING (public.is_current_user_admin());

CREATE POLICY "admin_select_ai_portfolio_transitions"
  ON public.ai_portfolio_transitions FOR SELECT
  USING (public.is_current_user_admin());

CREATE POLICY "admin_select_ai_routing_emergency_overrides"
  ON public.ai_routing_emergency_overrides FOR SELECT
  USING (public.is_current_user_admin());

-- Explicit grants
REVOKE ALL ON TABLE public.ai_model_portfolios FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_portfolio_runtime_state FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_portfolio_transitions FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_routing_emergency_overrides FROM anon, authenticated;

GRANT SELECT ON TABLE public.ai_model_portfolios TO authenticated;
GRANT SELECT ON TABLE public.ai_portfolio_runtime_state TO authenticated;
GRANT SELECT ON TABLE public.ai_portfolio_transitions TO authenticated;
GRANT SELECT ON TABLE public.ai_routing_emergency_overrides TO authenticated;

GRANT ALL ON TABLE public.ai_model_portfolios TO service_role;
GRANT ALL ON TABLE public.ai_portfolio_runtime_state TO service_role;
GRANT ALL ON TABLE public.ai_portfolio_transitions TO service_role;
GRANT ALL ON TABLE public.ai_routing_emergency_overrides TO service_role;
