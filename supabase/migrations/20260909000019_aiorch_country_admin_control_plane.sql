-- =============================================================================
-- Migration: 20260909000019_aiorch_country_admin_control_plane.sql
-- PROFE A+ — AI Orchestrator Economics (AIORCH-V4 Phase 3)
-- Admin Control Plane + Module Seeding + Atomic Override RPC
--
-- 1. Seeds default canonical 14 modules for Chile (CL) in ai_country_module_configs
-- 2. Privileged atomic override management RPC (apply_routing_manual_override_rpc)
-- 3. Strict least-privilege security grants
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Seed canonical 14 modules for Chile (CL)
-- ---------------------------------------------------------------------------
INSERT INTO public.ai_country_module_configs (
  country_code, module_key, operation, enabled, visibility, policy_version, created_by
) VALUES
  ('CL', 'monthly_planning', 'monthly_planning.generate_weeks', true, 'VISIBLE', 1, 'system'),
  ('CL', 'reports', 'reports.generate', true, 'VISIBLE', 1, 'system'),
  ('CL', 'messages', 'messages.generate', true, 'VISIBLE', 1, 'system'),
  ('CL', 'weekly_summary', 'weekly_summary.generate', true, 'VISIBLE', 1, 'system'),
  ('CL', 'reinforcement', 'reinforcement.generate', true, 'VISIBLE', 1, 'system'),
  ('CL', 'test_prep', 'test_prep.generate_document', true, 'VISIBLE', 1, 'system'),
  ('CL', 'institutional_documents', 'institutional_documents.generate', true, 'VISIBLE', 1, 'system'),
  ('CL', 'evaluations', 'evaluations.generate', true, 'VISIBLE', 1, 'system'),
  ('CL', 'memory', 'memory.generate', true, 'VISIBLE', 1, 'system'),
  ('CL', 'quality_checks', 'quality_checks.run', true, 'VISIBLE', 1, 'system'),
  ('CL', 'question_bank', 'question_bank.generate', true, 'VISIBLE', 1, 'system'),
  ('CL', 'resources', 'resources.generate', true, 'VISIBLE', 1, 'system'),
  ('CL', 'style', 'style.generate', true, 'VISIBLE', 1, 'system'),
  ('CL', 'admin', 'admin.ai_diagnostic', true, 'VISIBLE', 1, 'system')
ON CONFLICT (country_code, module_key, operation) DO UPDATE SET
  enabled = EXCLUDED.enabled,
  visibility = EXCLUDED.visibility,
  updated_at = now();

-- ---------------------------------------------------------------------------
-- 2. Privileged RPC: apply_routing_manual_override_rpc
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apply_routing_manual_override_rpc(
  p_environment text,
  p_mode text,
  p_country_code text,
  p_module_key text,
  p_operation text,
  p_forced_provider text,
  p_forced_model_id text,
  p_forced_transport text,
  p_reason_code text,
  p_reason_detail text,
  p_actor_id text,
  p_expires_at timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_id uuid;
BEGIN
  -- Validate mode
  IF p_mode NOT IN ('AUTO', 'MANUAL_TEMPORARY', 'MANUAL_PERMANENT') THEN
    RAISE EXCEPTION 'Invalid manual override mode: %', p_mode;
  END IF;

  -- If temporary, expires_at is required and must be in future
  IF p_mode = 'MANUAL_TEMPORARY' AND (p_expires_at IS NULL OR p_expires_at <= now()) THEN
    RAISE EXCEPTION 'Temporary override requires an expiration timestamp in the future';
  END IF;

  -- Reason code is required
  IF p_reason_code IS NULL OR trim(p_reason_code) = '' THEN
    RAISE EXCEPTION 'Reason code is required for manual override';
  END IF;

  -- 1. Deactivate / revoke existing active overrides for this matching scope
  UPDATE public.ai_routing_manual_overrides
  SET status = 'REVOKED', updated_at = now()
  WHERE environment = p_environment
    AND country_code = p_country_code
    AND module_key = p_module_key
    AND operation = p_operation
    AND status = 'ACTIVE';

  -- 2. If returning to AUTO (mode = 'AUTO'), record audit row with REVOKED status
  IF p_mode = 'AUTO' THEN
    -- Invariant: OVERRIDE_HISTORY_IMMUTABLE=True, record audit trail of returning to AUTO
    INSERT INTO public.ai_routing_manual_overrides (
      environment,
      mode,
      country_code,
      module_key,
      operation,
      forced_provider,
      forced_model_id,
      forced_transport,
      reason_code,
      reason_detail,
      actor_id,
      starts_at,
      expires_at,
      status
    ) VALUES (
      p_environment,
      'AUTO',
      p_country_code,
      p_module_key,
      p_operation,
      NULL,
      NULL,
      NULL,
      COALESCE(p_reason_code, 'RETURN_TO_AUTO'),
      p_reason_detail,
      p_actor_id,
      now(),
      NULL,
      'REVOKED'
    ) RETURNING override_id INTO v_new_id;

    RETURN v_new_id;
  END IF;

  -- 3. Insert new active override
  INSERT INTO public.ai_routing_manual_overrides (
    environment,
    mode,
    country_code,
    module_key,
    operation,
    forced_provider,
    forced_model_id,
    forced_transport,
    reason_code,
    reason_detail,
    actor_id,
    starts_at,
    expires_at,
    status
  ) VALUES (
    p_environment,
    p_mode,
    p_country_code,
    p_module_key,
    p_operation,
    p_forced_provider,
    p_forced_model_id,
    p_forced_transport,
    p_reason_code,
    p_reason_detail,
    p_actor_id,
    now(),
    p_expires_at,
    'ACTIVE'
  ) RETURNING override_id INTO v_new_id;

  RETURN v_new_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Least-Privilege Grants
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.apply_routing_manual_override_rpc(
  text, text, text, text, text, text, text, text, text, text, text, timestamptz
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.apply_routing_manual_override_rpc(
  text, text, text, text, text, text, text, text, text, text, text, timestamptz
) TO service_role;
