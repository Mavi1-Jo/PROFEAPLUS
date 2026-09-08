-- Migration: 20260907000001_aiorch_eco_p1_model_registry.sql
-- Description: AI Orchestrator Economics (P1) Model Registry & Routing Authority Foundation.
-- Server-authoritative, append-only, provider-neutral model registry with strict RLS and immutability triggers.

-- ---------------------------------------------------------------------------
-- 1. Helper: Prevent Mutation on Historical Tables Trigger
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_p1_row_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'IMMUTABLE_ROW_ERROR: Updates and deletes are strictly prohibited on historical AI registry table %', TG_TABLE_NAME
    USING ERRCODE = '23505';
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Model Candidates
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_candidates (
  candidate_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (length(trim(provider)) > 0),
  provider_model_id text NOT NULL CHECK (length(trim(provider_model_id)) > 0),
  provider_revision text NULL CHECK (provider_revision IS NULL OR length(trim(provider_revision)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Partial unique index for versioned models (provider_revision is NOT NULL)
CREATE UNIQUE INDEX IF NOT EXISTS idx_ai_model_candidates_versioned_uniq
  ON public.ai_model_candidates (provider, provider_model_id, provider_revision)
  WHERE provider_revision IS NOT NULL;

-- Partial unique index for floating/unversioned aliases (provider_revision is NULL)
CREATE UNIQUE INDEX IF NOT EXISTS idx_ai_model_candidates_unversioned_uniq
  ON public.ai_model_candidates (provider, provider_model_id)
  WHERE provider_revision IS NULL;

CREATE TRIGGER trg_ai_model_candidates_immutable
  BEFORE UPDATE OR DELETE ON public.ai_model_candidates
  FOR EACH ROW EXECUTE FUNCTION public.prevent_p1_row_mutation();

-- ---------------------------------------------------------------------------
-- 3. Capability Profiles
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_capability_profiles (
  capability_profile_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  text_generation text NOT NULL DEFAULT 'SUPPORTED' CHECK (text_generation IN ('SUPPORTED', 'UNSUPPORTED', 'UNKNOWN')),
  structured_output text NOT NULL DEFAULT 'SUPPORTED' CHECK (structured_output IN ('SUPPORTED', 'UNSUPPORTED', 'UNKNOWN')),
  json_mode_native text NOT NULL DEFAULT 'SUPPORTED' CHECK (json_mode_native IN ('SUPPORTED', 'UNSUPPORTED', 'UNKNOWN')),
  system_instruction text NOT NULL DEFAULT 'SUPPORTED' CHECK (system_instruction IN ('SUPPORTED', 'UNSUPPORTED', 'UNKNOWN')),
  tool_calling text NOT NULL DEFAULT 'UNKNOWN' CHECK (tool_calling IN ('SUPPORTED', 'UNSUPPORTED', 'UNKNOWN')),
  multimodal text NOT NULL DEFAULT 'UNKNOWN' CHECK (multimodal IN ('SUPPORTED', 'UNSUPPORTED', 'UNKNOWN')),
  reasoning_budget text NOT NULL DEFAULT 'UNKNOWN' CHECK (reasoning_budget IN ('SUPPORTED', 'UNSUPPORTED', 'UNKNOWN')),
  context_window_tokens integer NULL CHECK (context_window_tokens IS NULL OR context_window_tokens > 0),
  max_output_tokens integer NULL CHECK (max_output_tokens IS NULL OR max_output_tokens > 0),
  compliance_flags jsonb NOT NULL DEFAULT '{}'::jsonb,
  data_retention_days integer NULL CHECK (data_retention_days IS NULL OR data_retention_days >= 0),
  provenance_source text NOT NULL DEFAULT 'CONFIGURED',
  observed_at timestamptz NOT NULL DEFAULT now(),
  capability_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_ai_model_capability_profiles_immutable
  BEFORE UPDATE OR DELETE ON public.ai_model_capability_profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_p1_row_mutation();

-- ---------------------------------------------------------------------------
-- 4. Registry Versions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_registry_versions (
  registry_version_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL REFERENCES public.ai_model_candidates(candidate_id),
  version_number integer NOT NULL CHECK (version_number >= 1),
  capability_profile_id uuid NOT NULL REFERENCES public.ai_model_capability_profiles(capability_profile_id),
  capability_profile_hash text NOT NULL,
  metadata_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NULL REFERENCES public.admin_users(id),
  CONSTRAINT uq_ai_model_registry_versions_candidate_version UNIQUE (candidate_id, version_number)
);

CREATE TRIGGER trg_ai_model_registry_versions_immutable
  BEFORE UPDATE OR DELETE ON public.ai_model_registry_versions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_p1_row_mutation();

-- ---------------------------------------------------------------------------
-- 5. Price Snapshots
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_price_snapshots (
  price_snapshot_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL REFERENCES public.ai_model_candidates(candidate_id),
  registry_version_id uuid NOT NULL REFERENCES public.ai_model_registry_versions(registry_version_id),
  input_cost_per_1m_usd numeric(12, 6) NULL CHECK (input_cost_per_1m_usd IS NULL OR input_cost_per_1m_usd >= 0),
  cached_input_cost_per_1m_usd numeric(12, 6) NULL CHECK (cached_input_cost_per_1m_usd IS NULL OR cached_input_cost_per_1m_usd >= 0),
  output_cost_per_1m_usd numeric(12, 6) NULL CHECK (output_cost_per_1m_usd IS NULL OR output_cost_per_1m_usd >= 0),
  reasoning_cost_per_1m_usd numeric(12, 6) NULL CHECK (reasoning_cost_per_1m_usd IS NULL OR reasoning_cost_per_1m_usd >= 0),
  provider_meter_rates_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  cost_basis_id text NOT NULL,
  cost_basis_source text NOT NULL,
  cost_basis_version text NOT NULL,
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_until timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_ai_model_price_snapshots_immutable
  BEFORE UPDATE OR DELETE ON public.ai_model_price_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.prevent_p1_row_mutation();

-- ---------------------------------------------------------------------------
-- 6. Model Routing Assignments
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_routing_assignments (
  assignment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  routing_decision_key text NOT NULL CHECK (length(trim(routing_decision_key)) > 0),
  assignment_version integer NOT NULL CHECK (assignment_version >= 1),
  assignment_kind text NOT NULL CHECK (assignment_kind IN ('CONFIGURATION', 'REVOCATION')),
  primary_candidate_id uuid NULL REFERENCES public.ai_model_candidates(candidate_id),
  primary_registry_version_id uuid NULL REFERENCES public.ai_model_registry_versions(registry_version_id),
  effective_from timestamptz NOT NULL DEFAULT now(),
  authorized_by uuid NOT NULL REFERENCES public.admin_users(id),
  authorized_at timestamptz NOT NULL DEFAULT now(),
  supersedes_assignment_id uuid NULL REFERENCES public.ai_model_routing_assignments(assignment_id),
  reason text NULL,
  assignment_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_ai_model_routing_assignments_key_version UNIQUE (routing_decision_key, assignment_version),
  CONSTRAINT chk_routing_assignment_kind_payload CHECK (
    (assignment_kind = 'CONFIGURATION' AND primary_candidate_id IS NOT NULL AND primary_registry_version_id IS NOT NULL) OR
    (assignment_kind = 'REVOCATION')
  )
);

CREATE TRIGGER trg_ai_model_routing_assignments_immutable
  BEFORE UPDATE OR DELETE ON public.ai_model_routing_assignments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_p1_row_mutation();

-- ---------------------------------------------------------------------------
-- 7. Model Routing Fallbacks (Child of Assignment Snapshot)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_model_routing_fallbacks (
  fallback_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES public.ai_model_routing_assignments(assignment_id),
  priority_order integer NOT NULL CHECK (priority_order >= 1),
  candidate_id uuid NOT NULL REFERENCES public.ai_model_candidates(candidate_id),
  registry_version_id uuid NOT NULL REFERENCES public.ai_model_registry_versions(registry_version_id),
  approved_by uuid NOT NULL REFERENCES public.admin_users(id),
  approved_at timestamptz NOT NULL DEFAULT now(),
  supporting_scorecard_id text NULL,
  approval_policy_version text NULL,
  configured_expiry timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_ai_model_routing_fallbacks_assignment_priority UNIQUE (assignment_id, priority_order),
  CONSTRAINT uq_ai_model_routing_fallbacks_assignment_target UNIQUE (assignment_id, candidate_id, registry_version_id)
);

CREATE TRIGGER trg_ai_model_routing_fallbacks_immutable
  BEFORE UPDATE OR DELETE ON public.ai_model_routing_fallbacks
  FOR EACH ROW EXECUTE FUNCTION public.prevent_p1_row_mutation();

-- ---------------------------------------------------------------------------
-- 8. Routing Audit Events (Append-Only Audit Log)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_routing_audit_events (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  routing_decision_key text NOT NULL,
  assignment_id uuid NULL REFERENCES public.ai_model_routing_assignments(assignment_id),
  actor_id uuid NOT NULL REFERENCES public.admin_users(id),
  event_type text NOT NULL CHECK (event_type IN ('ASSIGNMENT_CREATED', 'ASSIGNMENT_REVOKED', 'FALLBACK_CHAIN_REPLACED')),
  reason text NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  event_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_ai_routing_audit_events_immutable
  BEFORE UPDATE OR DELETE ON public.ai_routing_audit_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_p1_row_mutation();

-- ---------------------------------------------------------------------------
-- 9. Row Level Security & Explicit Permissions
-- ---------------------------------------------------------------------------
ALTER TABLE public.ai_model_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_capability_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_registry_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_price_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_routing_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_routing_fallbacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_routing_audit_events ENABLE ROW LEVEL SECURITY;

-- Read policies for verified administrators only
CREATE POLICY "admin_select_ai_model_candidates"
  ON public.ai_model_candidates FOR SELECT
  USING (public.is_current_user_admin());

CREATE POLICY "admin_select_ai_model_capability_profiles"
  ON public.ai_model_capability_profiles FOR SELECT
  USING (public.is_current_user_admin());

CREATE POLICY "admin_select_ai_model_registry_versions"
  ON public.ai_model_registry_versions FOR SELECT
  USING (public.is_current_user_admin());

CREATE POLICY "admin_select_ai_model_price_snapshots"
  ON public.ai_model_price_snapshots FOR SELECT
  USING (public.is_current_user_admin());

CREATE POLICY "admin_select_ai_model_routing_assignments"
  ON public.ai_model_routing_assignments FOR SELECT
  USING (public.is_current_user_admin());

CREATE POLICY "admin_select_ai_model_routing_fallbacks"
  ON public.ai_model_routing_fallbacks FOR SELECT
  USING (public.is_current_user_admin());

CREATE POLICY "admin_select_ai_routing_audit_events"
  ON public.ai_routing_audit_events FOR SELECT
  USING (public.is_current_user_admin());

-- Zero direct client/admin write policies (Service Role only)

-- Explicit Grants
REVOKE ALL ON TABLE public.ai_model_candidates FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_model_capability_profiles FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_model_registry_versions FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_model_price_snapshots FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_model_routing_assignments FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_model_routing_fallbacks FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_routing_audit_events FROM anon, authenticated;

GRANT SELECT ON TABLE public.ai_model_candidates TO authenticated;
GRANT SELECT ON TABLE public.ai_model_capability_profiles TO authenticated;
GRANT SELECT ON TABLE public.ai_model_registry_versions TO authenticated;
GRANT SELECT ON TABLE public.ai_model_price_snapshots TO authenticated;
GRANT SELECT ON TABLE public.ai_model_routing_assignments TO authenticated;
GRANT SELECT ON TABLE public.ai_model_routing_fallbacks TO authenticated;
GRANT SELECT ON TABLE public.ai_routing_audit_events TO authenticated;

GRANT ALL ON TABLE public.ai_model_candidates TO service_role;
GRANT ALL ON TABLE public.ai_model_capability_profiles TO service_role;
GRANT ALL ON TABLE public.ai_model_registry_versions TO service_role;
GRANT ALL ON TABLE public.ai_model_price_snapshots TO service_role;
GRANT ALL ON TABLE public.ai_model_routing_assignments TO service_role;
GRANT ALL ON TABLE public.ai_model_routing_fallbacks TO service_role;
GRANT ALL ON TABLE public.ai_routing_audit_events TO service_role;

-- ---------------------------------------------------------------------------
-- 10. Atomic Routing Assignment Authorization RPC Function
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_authorized_routing_assignment_rpc(
  p_routing_decision_key text,
  p_assignment_version integer,
  p_assignment_kind text,
  p_primary_candidate_id uuid,
  p_primary_registry_version_id uuid,
  p_effective_from timestamptz,
  p_authorized_by uuid,
  p_authorized_at timestamptz,
  p_supersedes_assignment_id uuid,
  p_reason text,
  p_assignment_hash text,
  p_fallbacks jsonb,
  p_audit_event_hash text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_assignment_id uuid;
  v_fallback record;
BEGIN
  -- Verify authorized_by admin exists
  IF NOT EXISTS (SELECT 1 FROM public.admin_users WHERE id = p_authorized_by AND is_active = true) THEN
    RAISE EXCEPTION 'UNAUTHORIZED_ADMIN_ACTOR: Admin actor % is not active or does not exist', p_authorized_by;
  END IF;

  -- Insert assignment snapshot
  INSERT INTO public.ai_model_routing_assignments (
    routing_decision_key,
    assignment_version,
    assignment_kind,
    primary_candidate_id,
    primary_registry_version_id,
    effective_from,
    authorized_by,
    authorized_at,
    supersedes_assignment_id,
    reason,
    assignment_hash
  ) VALUES (
    p_routing_decision_key,
    p_assignment_version,
    p_assignment_kind,
    p_primary_candidate_id,
    p_primary_registry_version_id,
    COALESCE(p_effective_from, now()),
    p_authorized_by,
    COALESCE(p_authorized_at, now()),
    p_supersedes_assignment_id,
    p_reason,
    p_assignment_hash
  ) RETURNING assignment_id INTO v_assignment_id;

  -- Insert fallback chain entries if provided
  IF p_fallbacks IS NOT NULL AND jsonb_array_length(p_fallbacks) > 0 THEN
    FOR v_fallback IN SELECT * FROM jsonb_to_recordset(p_fallbacks) AS x(
      priority_order int,
      candidate_id uuid,
      registry_version_id uuid,
      approved_by uuid,
      approved_at timestamptz,
      supporting_scorecard_id text,
      approval_policy_version text,
      configured_expiry timestamptz
    )
    LOOP
      INSERT INTO public.ai_model_routing_fallbacks (
        assignment_id,
        priority_order,
        candidate_id,
        registry_version_id,
        approved_by,
        approved_at,
        supporting_scorecard_id,
        approval_policy_version,
        configured_expiry
      ) VALUES (
        v_assignment_id,
        v_fallback.priority_order,
        v_fallback.candidate_id,
        v_fallback.registry_version_id,
        COALESCE(v_fallback.approved_by, p_authorized_by),
        COALESCE(v_fallback.approved_at, now()),
        v_fallback.supporting_scorecard_id,
        v_fallback.approval_policy_version,
        v_fallback.configured_expiry
      );
    END LOOP;
  END IF;

  -- Insert append-only audit event
  INSERT INTO public.ai_routing_audit_events (
    routing_decision_key,
    assignment_id,
    actor_id,
    event_type,
    reason,
    metadata,
    event_hash
  ) VALUES (
    p_routing_decision_key,
    v_assignment_id,
    p_authorized_by,
    CASE WHEN p_assignment_kind = 'REVOCATION' THEN 'ASSIGNMENT_REVOKED' ELSE 'ASSIGNMENT_CREATED' END,
    p_reason,
    jsonb_build_object(
      'assignment_version', p_assignment_version,
      'assignment_kind', p_assignment_kind,
      'primary_candidate_id', p_primary_candidate_id,
      'primary_registry_version_id', p_primary_registry_version_id,
      'supersedes_assignment_id', p_supersedes_assignment_id
    ),
    p_audit_event_hash
  );

  RETURN v_assignment_id;
END;
$$;
