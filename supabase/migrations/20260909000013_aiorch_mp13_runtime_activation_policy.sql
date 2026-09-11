-- =============================================================================
-- Migration: 20260909000013_aiorch_mp13_runtime_activation_policy.sql
-- PROFE A+ — AI Orchestrator Economics (AIORCH-MP13)
-- Distributed Runtime Activation Governance Authority
--
-- Durable environment-scoped activation policy, distributed kill switch,
-- versioned rollout policy, deterministic cohorts, append-only audit provenance.
-- Defaults strictly fail-closed: enabled=false, rollout_percent=0.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Table: ai_runtime_activation_policies
-- Canonical durable runtime-activation policy authority per environment.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_runtime_activation_policies (
  environment text PRIMARY KEY CHECK (environment IN ('local', 'staging', 'production')),
  policy_version bigint NOT NULL DEFAULT 1 CHECK (policy_version > 0),
  desired_mode text NOT NULL DEFAULT 'LEGACY_OR_SHADOW' CHECK (desired_mode IN ('LEGACY_OR_SHADOW', 'AIORCH_AUTHORITY', 'AIORCH_AUTHORITY_LOCAL_ONLY')),
  enabled boolean NOT NULL DEFAULT false,
  kill_switch boolean NOT NULL DEFAULT false,
  rollout_percent integer NOT NULL DEFAULT 0 CHECK (rollout_percent >= 0 AND rollout_percent <= 100),
  rollout_salt text NOT NULL DEFAULT 'aiorch-rollout-v1',
  effective_from timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NULL,
  reason text NOT NULL DEFAULT 'initial bootstrap',
  changed_by text NOT NULL DEFAULT 'system_migration',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.ai_runtime_activation_policies IS 'Authoritative distributed runtime activation policy per environment.';

-- -----------------------------------------------------------------------------
-- 2. Table: ai_runtime_activation_audits
-- Append-only audit log for every activation policy mutation.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_runtime_activation_audits (
  audit_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  environment text NOT NULL CHECK (environment IN ('local', 'staging', 'production')),
  previous_policy_version bigint NULL,
  new_policy_version bigint NOT NULL,
  previous_mode text NULL,
  new_mode text NOT NULL,
  previous_enabled boolean NULL,
  new_enabled boolean NOT NULL,
  previous_kill_switch boolean NULL,
  new_kill_switch boolean NOT NULL,
  rollout_percent integer NOT NULL CHECK (rollout_percent >= 0 AND rollout_percent <= 100),
  kill_switch_transition text NOT NULL CHECK (kill_switch_transition IN ('NONE', 'ACTIVATED', 'DEACTIVATED')),
  changed_by text NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.ai_runtime_activation_audits IS 'Append-only audit trail of runtime activation policy transitions.';

CREATE INDEX IF NOT EXISTS idx_ai_runtime_activation_audits_env_created
  ON public.ai_runtime_activation_audits (environment, created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. Row Level Security (RLS)
-- Deny all direct client mutation (anon, authenticated, PUBLIC).
-- Service role only.
-- -----------------------------------------------------------------------------
ALTER TABLE public.ai_runtime_activation_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_runtime_activation_audits ENABLE ROW LEVEL SECURITY;

-- Deny all policy for anon and authenticated
DROP POLICY IF EXISTS "Deny anon/auth mutation on activation policies" ON public.ai_runtime_activation_policies;
DROP POLICY IF EXISTS "Deny anon/auth mutation on activation audits" ON public.ai_runtime_activation_audits;

-- Safe service_role policies
DROP POLICY IF EXISTS "Service role full access on activation policies" ON public.ai_runtime_activation_policies;
CREATE POLICY "Service role full access on activation policies"
  ON public.ai_runtime_activation_policies
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access on activation audits" ON public.ai_runtime_activation_audits;
CREATE POLICY "Service role full access on activation audits"
  ON public.ai_runtime_activation_audits
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- -----------------------------------------------------------------------------
-- 4. RPC: get_runtime_activation_policy_rpc
-- Bounded single-statement canonical reader for activation policy.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_runtime_activation_policy_rpc(
  p_environment text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_row record;
BEGIN
  IF p_environment NOT IN ('local', 'staging', 'production') THEN
    RAISE EXCEPTION 'INVALID_ENVIRONMENT: Environment % is invalid', p_environment;
  END IF;

  SELECT
    p.environment,
    p.policy_version,
    p.desired_mode,
    p.enabled,
    p.kill_switch,
    p.rollout_percent,
    p.rollout_salt,
    p.effective_from,
    p.expires_at,
    p.reason,
    p.changed_by,
    p.created_at,
    p.updated_at
  INTO v_row
  FROM public.ai_runtime_activation_policies p
  WHERE p.environment = p_environment;

  IF v_row.environment IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'environment', v_row.environment,
    'policy_version', v_row.policy_version,
    'desired_mode', v_row.desired_mode,
    'enabled', v_row.enabled,
    'kill_switch', v_row.kill_switch,
    'rollout_percent', v_row.rollout_percent,
    'rollout_salt', v_row.rollout_salt,
    'effective_from', v_row.effective_from,
    'expires_at', v_row.expires_at,
    'reason', v_row.reason,
    'changed_by', v_row.changed_by,
    'created_at', v_row.created_at,
    'updated_at', v_row.updated_at
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. RPC: set_runtime_activation_policy_rpc
-- Privileged, atomic, version-incrementing mutation with audit entry.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_runtime_activation_policy_rpc(
  p_environment text,
  p_desired_mode text,
  p_enabled boolean,
  p_kill_switch boolean,
  p_rollout_percent integer,
  p_rollout_salt text DEFAULT 'aiorch-rollout-v1',
  p_effective_from timestamptz DEFAULT now(),
  p_expires_at timestamptz DEFAULT NULL,
  p_reason text DEFAULT 'policy update',
  p_changed_by text DEFAULT 'admin'
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_current record;
  v_new_version bigint;
  v_kill_transition text := 'NONE';
  v_updated record;
BEGIN
  -- 1. Validation
  IF p_environment NOT IN ('local', 'staging', 'production') THEN
    RAISE EXCEPTION 'INVALID_ENVIRONMENT: Environment % is invalid', p_environment;
  END IF;

  IF p_desired_mode NOT IN ('LEGACY_OR_SHADOW', 'AIORCH_AUTHORITY', 'AIORCH_AUTHORITY_LOCAL_ONLY') THEN
    RAISE EXCEPTION 'INVALID_DESIRED_MODE: Mode % is invalid', p_desired_mode;
  END IF;

  IF p_rollout_percent < 0 OR p_rollout_percent > 100 THEN
    RAISE EXCEPTION 'INVALID_ROLLOUT_PERCENT: Percent % must be 0..100', p_rollout_percent;
  END IF;

  IF p_expires_at IS NOT NULL AND p_expires_at <= p_effective_from THEN
    RAISE EXCEPTION 'INVALID_EXPIRY: expires_at must be strictly after effective_from';
  END IF;

  -- 2. Lock current row
  SELECT *
  INTO v_current
  FROM public.ai_runtime_activation_policies
  WHERE environment = p_environment
  FOR UPDATE;

  IF v_current.environment IS NOT NULL THEN
    v_new_version := v_current.policy_version + 1;
    IF v_current.kill_switch = false AND p_kill_switch = true THEN
      v_kill_transition := 'ACTIVATED';
    ELSIF v_current.kill_switch = true AND p_kill_switch = false THEN
      v_kill_transition := 'DEACTIVATED';
    ELSE
      v_kill_transition := 'NONE';
    END IF;

    UPDATE public.ai_runtime_activation_policies
    SET
      policy_version = v_new_version,
      desired_mode = p_desired_mode,
      enabled = p_enabled,
      kill_switch = p_kill_switch,
      rollout_percent = p_rollout_percent,
      rollout_salt = p_rollout_salt,
      effective_from = p_effective_from,
      expires_at = p_expires_at,
      reason = p_reason,
      changed_by = p_changed_by,
      updated_at = now()
    WHERE environment = p_environment
    RETURNING * INTO v_updated;
  ELSE
    v_new_version := 1;
    IF p_kill_switch THEN
      v_kill_transition := 'ACTIVATED';
    END IF;

    INSERT INTO public.ai_runtime_activation_policies (
      environment,
      policy_version,
      desired_mode,
      enabled,
      kill_switch,
      rollout_percent,
      rollout_salt,
      effective_from,
      expires_at,
      reason,
      changed_by,
      created_at,
      updated_at
    ) VALUES (
      p_environment,
      v_new_version,
      p_desired_mode,
      p_enabled,
      p_kill_switch,
      p_rollout_percent,
      p_rollout_salt,
      p_effective_from,
      p_expires_at,
      p_reason,
      p_changed_by,
      now(),
      now()
    )
    RETURNING * INTO v_updated;
  END IF;

  -- 3. Insert append-only audit record
  INSERT INTO public.ai_runtime_activation_audits (
    environment,
    previous_policy_version,
    new_policy_version,
    previous_mode,
    new_mode,
    previous_enabled,
    new_enabled,
    previous_kill_switch,
    new_kill_switch,
    rollout_percent,
    kill_switch_transition,
    changed_by,
    reason,
    created_at
  ) VALUES (
    p_environment,
    v_current.policy_version,
    v_new_version,
    v_current.desired_mode,
    p_desired_mode,
    v_current.enabled,
    p_enabled,
    v_current.kill_switch,
    p_kill_switch,
    p_rollout_percent,
    v_kill_transition,
    p_changed_by,
    p_reason,
    now()
  );

  RETURN jsonb_build_object(
    'environment', v_updated.environment,
    'policy_version', v_updated.policy_version,
    'desired_mode', v_updated.desired_mode,
    'enabled', v_updated.enabled,
    'kill_switch', v_updated.kill_switch,
    'rollout_percent', v_updated.rollout_percent,
    'rollout_salt', v_updated.rollout_salt,
    'effective_from', v_updated.effective_from,
    'expires_at', v_updated.expires_at,
    'reason', v_updated.reason,
    'changed_by', v_updated.changed_by,
    'created_at', v_updated.created_at,
    'updated_at', v_updated.updated_at
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Permissions Hardening
-- Revoke ALL from PUBLIC, anon, authenticated.
-- Grant EXECUTE to service_role ONLY.
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.get_runtime_activation_policy_rpc(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_runtime_activation_policy_rpc(text) FROM anon;
REVOKE ALL ON FUNCTION public.get_runtime_activation_policy_rpc(text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.get_runtime_activation_policy_rpc(text) TO service_role;

REVOKE ALL ON FUNCTION public.set_runtime_activation_policy_rpc(text, text, boolean, boolean, integer, text, timestamptz, timestamptz, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_runtime_activation_policy_rpc(text, text, boolean, boolean, integer, text, timestamptz, timestamptz, text, text) FROM anon;
REVOKE ALL ON FUNCTION public.set_runtime_activation_policy_rpc(text, text, boolean, boolean, integer, text, timestamptz, timestamptz, text, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.set_runtime_activation_policy_rpc(text, text, boolean, boolean, integer, text, timestamptz, timestamptz, text, text) TO service_role;

-- Revoke direct table mutations
REVOKE ALL ON TABLE public.ai_runtime_activation_policies FROM PUBLIC;
REVOKE ALL ON TABLE public.ai_runtime_activation_policies FROM anon;
REVOKE ALL ON TABLE public.ai_runtime_activation_policies FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_runtime_activation_policies TO service_role;

REVOKE ALL ON TABLE public.ai_runtime_activation_audits FROM PUBLIC;
REVOKE ALL ON TABLE public.ai_runtime_activation_audits FROM anon;
REVOKE ALL ON TABLE public.ai_runtime_activation_audits FROM authenticated;
GRANT SELECT, INSERT ON TABLE public.ai_runtime_activation_audits TO service_role;

-- -----------------------------------------------------------------------------
-- 7. Seed Initial Baseline Rows
-- Strict fail-closed defaults for all environments:
-- enabled = false, kill_switch = false, rollout_percent = 0, desired_mode = 'LEGACY_OR_SHADOW'
-- -----------------------------------------------------------------------------
INSERT INTO public.ai_runtime_activation_policies (
  environment,
  policy_version,
  desired_mode,
  enabled,
  kill_switch,
  rollout_percent,
  rollout_salt,
  effective_from,
  expires_at,
  reason,
  changed_by,
  created_at,
  updated_at
) VALUES
  ('local', 1, 'LEGACY_OR_SHADOW', false, false, 0, 'aiorch-rollout-v1', now(), NULL, 'initial bootstrap', 'system_migration', now(), now()),
  ('staging', 1, 'LEGACY_OR_SHADOW', false, false, 0, 'aiorch-rollout-v1', now(), NULL, 'initial bootstrap', 'system_migration', now(), now()),
  ('production', 1, 'LEGACY_OR_SHADOW', false, false, 0, 'aiorch-rollout-v1', now(), NULL, 'initial bootstrap', 'system_migration', now(), now())
ON CONFLICT (environment) DO NOTHING;

INSERT INTO public.ai_runtime_activation_audits (
  environment,
  previous_policy_version,
  new_policy_version,
  previous_mode,
  new_mode,
  previous_enabled,
  new_enabled,
  previous_kill_switch,
  new_kill_switch,
  rollout_percent,
  kill_switch_transition,
  changed_by,
  reason,
  created_at
) VALUES
  ('local', NULL, 1, NULL, 'LEGACY_OR_SHADOW', NULL, false, NULL, false, 0, 'NONE', 'system_migration', 'initial bootstrap', now()),
  ('staging', NULL, 1, NULL, 'LEGACY_OR_SHADOW', NULL, false, NULL, false, 0, 'NONE', 'system_migration', 'initial bootstrap', now()),
  ('production', NULL, 1, NULL, 'LEGACY_OR_SHADOW', NULL, false, NULL, false, 0, 'NONE', 'system_migration', 'initial bootstrap', now());
