-- =============================================================================
-- Migration: 20260909000017_aiorch_country_aware_model_universe.sql
-- PROFE A+ — AI Orchestrator Economics (AIORCH-V4 Phase 1)
-- Model Universe + Country Eligibility + Explainability Foundation
--
-- Introduces:
-- 1. Country & Market Lifecycle Registry (ISO 3166-1 alpha-2)
-- 2. Module & Operation Country Configuration
-- 3. Hierarchical Country Model Eligibility
-- 4. Reconstructible Decision Explanation Persistence (No Black Box)
-- 5. Manual Override Administrative Governance
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Country & Market Registry
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_country_registry (
  country_code text PRIMARY KEY CHECK (country_code ~ '^[A-Z]{2}$'),
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('DRAFT', 'PILOT', 'ACTIVE', 'SUSPENDED')),
  region_code text NOT NULL DEFAULT 'LATAM',
  default_locale text NOT NULL DEFAULT 'es-CL',
  currency text NOT NULL DEFAULT 'CLP',
  legal_jurisdiction text NOT NULL DEFAULT 'Chile',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_country_registry_status
  ON public.ai_country_registry (status);

-- Seed canonical active country: Chile (CL)
INSERT INTO public.ai_country_registry (
  country_code, name, status, region_code, default_locale, currency, legal_jurisdiction
) VALUES (
  'CL', 'Chile', 'ACTIVE', 'LATAM', 'es-CL', 'CLP', 'Chile'
) ON CONFLICT (country_code) DO UPDATE SET
  status = 'ACTIVE',
  updated_at = now();

-- ---------------------------------------------------------------------------
-- 2. Module & Operation Availability by Country
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_country_module_configs (
  config_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code text NOT NULL REFERENCES public.ai_country_registry(country_code) ON DELETE CASCADE,
  module_key text NOT NULL,
  operation text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  visibility text NOT NULL DEFAULT 'VISIBLE' CHECK (visibility IN ('VISIBLE', 'HIDDEN', 'PILOT_ONLY')),
  policy_version integer NOT NULL DEFAULT 1,
  created_by text NOT NULL DEFAULT 'system',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_ai_country_module_operation UNIQUE (country_code, module_key, operation)
);

CREATE INDEX IF NOT EXISTS idx_ai_country_module_configs_lookup
  ON public.ai_country_module_configs (country_code, module_key, operation);

-- ---------------------------------------------------------------------------
-- 3. Hierarchical Country Model Eligibility
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_country_model_eligibility (
  eligibility_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hierarchy_level text NOT NULL CHECK (hierarchy_level IN ('GLOBAL', 'REGION', 'COUNTRY', 'OPERATION')),
  scope_key text NOT NULL, -- e.g. 'GLOBAL', 'LATAM', 'CL', 'CL::style.generate'
  provider text NOT NULL,
  provider_model_id text NOT NULL,
  allowed boolean NOT NULL,
  reason_code text NOT NULL,
  reason_detail text NULL,
  allowed_privacy_classes text[] NOT NULL DEFAULT ARRAY['public_curricular', 'educational_context', 'student_safe_alias', 'institutional_document']::text[],
  allowed_transports text[] NOT NULL DEFAULT ARRAY['direct_provider', 'vercel_ai_gateway']::text[],
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_until timestamptz NULL,
  evidence_source text NOT NULL DEFAULT 'REGULATORY_COMPLIANCE',
  evidence_verified_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT 'system',
  updated_by text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_ai_eligibility_scope_model UNIQUE (hierarchy_level, scope_key, provider, provider_model_id)
);

CREATE INDEX IF NOT EXISTS idx_ai_country_model_eligibility_lookup
  ON public.ai_country_model_eligibility (hierarchy_level, scope_key, provider, provider_model_id);

-- ---------------------------------------------------------------------------
-- 4. Reconstructible Decision Explanation Persistence (No Black Box)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_decision_explanations (
  explanation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  decision_id text NOT NULL,
  environment text NOT NULL CHECK (environment IN ('local', 'staging', 'production')),
  country_code text NOT NULL,
  region_code text NOT NULL,
  country_policy_version integer NOT NULL DEFAULT 1,
  module_key text NOT NULL,
  operation text NOT NULL,
  task_class text NOT NULL,
  step_role text NOT NULL,
  privacy_class text NOT NULL,
  required_capabilities text[] NOT NULL DEFAULT '{}'::text[],
  candidates_before_filter_count integer NOT NULL DEFAULT 0,
  candidate_evaluations jsonb NOT NULL,
  manual_override_evaluation jsonb NULL,
  selected_candidate_id text NULL,
  selected_model text NOT NULL,
  selected_provider text NOT NULL,
  selected_transport text NOT NULL,
  selected_route_identity text NOT NULL,
  backup_routes jsonb NOT NULL DEFAULT '[]'::jsonb,
  final_reason_codes text[] NOT NULL,
  policy_version integer NOT NULL DEFAULT 1,
  portfolio_version text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_no_raw_data_in_explanation CHECK (
    NOT (candidate_evaluations::text ~* 'raw_prompt|user_prompt|system_prompt|student_name|raw_output')
  )
);

CREATE INDEX IF NOT EXISTS idx_ai_decision_explanations_lookup
  ON public.ai_decision_explanations (environment, country_code, operation, created_at DESC);

-- ---------------------------------------------------------------------------
-- 5. Administrative Manual Overrides Foundation
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_routing_manual_overrides (
  override_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL CHECK (environment IN ('local', 'staging', 'production')),
  mode text NOT NULL CHECK (mode IN ('AUTO', 'MANUAL_TEMPORARY', 'MANUAL_PERMANENT')),
  country_code text NOT NULL, -- 'GLOBAL' or country_code
  module_key text NOT NULL, -- 'ALL' or module_key
  operation text NOT NULL, -- 'ALL' or operation_key
  forced_provider text NULL,
  forced_model_id text NULL,
  forced_transport text NULL CHECK (forced_transport IS NULL OR forced_transport IN ('direct_provider', 'vercel_ai_gateway')),
  reason_code text NOT NULL,
  reason_detail text NULL,
  actor_id text NOT NULL,
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NULL,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'REVOKED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_override_mode_expiry CHECK (
    (mode = 'MANUAL_TEMPORARY' AND expires_at IS NOT NULL) OR
    (mode != 'MANUAL_TEMPORARY')
  )
);

CREATE INDEX IF NOT EXISTS idx_ai_routing_manual_overrides_lookup
  ON public.ai_routing_manual_overrides (environment, status, country_code, module_key, operation);

-- ---------------------------------------------------------------------------
-- 6. Row Level Security (RLS)
-- ---------------------------------------------------------------------------
ALTER TABLE public.ai_country_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_country_module_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_country_model_eligibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_decision_explanations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_routing_manual_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY ai_country_registry_service_role_all
  ON public.ai_country_registry FOR ALL
  TO service_role USING (true) WITH CHECK (true);

CREATE POLICY ai_country_module_configs_service_role_all
  ON public.ai_country_module_configs FOR ALL
  TO service_role USING (true) WITH CHECK (true);

CREATE POLICY ai_country_model_eligibility_service_role_all
  ON public.ai_country_model_eligibility FOR ALL
  TO service_role USING (true) WITH CHECK (true);

CREATE POLICY ai_decision_explanations_service_role_all
  ON public.ai_decision_explanations FOR ALL
  TO service_role USING (true) WITH CHECK (true);

CREATE POLICY ai_routing_manual_overrides_service_role_all
  ON public.ai_routing_manual_overrides FOR ALL
  TO service_role USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 7. Stored Procedures / RPCs
-- ---------------------------------------------------------------------------

-- RPC 1: Normal Admin Country Visibility Rule (status == ACTIVE only)
CREATE OR REPLACE FUNCTION public.get_active_countries_for_admin_rpc()
RETURNS SETOF public.ai_country_registry
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT *
  FROM public.ai_country_registry
  WHERE status = 'ACTIVE'
  ORDER BY country_code ASC;
$$;

-- RPC 2: Hierarchical Country Model Eligibility Resolver
CREATE OR REPLACE FUNCTION public.resolve_country_model_eligibility_rpc(
  p_country_code text,
  p_region_code text,
  p_operation text,
  p_provider text,
  p_model_id text
)
RETURNS TABLE (
  allowed boolean,
  reason_code text,
  matched_hierarchy text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_op_scope text := upper(p_country_code) || '::' || p_operation;
  v_row record;
BEGIN
  -- 1. OPERATION level
  SELECT e.allowed, e.reason_code INTO v_row
  FROM public.ai_country_model_eligibility e
  WHERE e.hierarchy_level = 'OPERATION'
    AND e.scope_key = v_op_scope
    AND e.provider = p_provider
    AND e.provider_model_id = p_model_id
  LIMIT 1;

  IF FOUND THEN
    RETURN QUERY SELECT v_row.allowed, v_row.reason_code, 'OPERATION'::text;
    RETURN;
  END IF;

  -- 2. COUNTRY level
  SELECT e.allowed, e.reason_code INTO v_row
  FROM public.ai_country_model_eligibility e
  WHERE e.hierarchy_level = 'COUNTRY'
    AND e.scope_key = upper(p_country_code)
    AND e.provider = p_provider
    AND e.provider_model_id = p_model_id
  LIMIT 1;

  IF FOUND THEN
    RETURN QUERY SELECT v_row.allowed, v_row.reason_code, 'COUNTRY'::text;
    RETURN;
  END IF;

  -- 3. REGION level
  SELECT e.allowed, e.reason_code INTO v_row
  FROM public.ai_country_model_eligibility e
  WHERE e.hierarchy_level = 'REGION'
    AND e.scope_key = upper(p_region_code)
    AND e.provider = p_provider
    AND e.provider_model_id = p_model_id
  LIMIT 1;

  IF FOUND THEN
    RETURN QUERY SELECT v_row.allowed, v_row.reason_code, 'REGION'::text;
    RETURN;
  END IF;

  -- 4. GLOBAL level
  SELECT e.allowed, e.reason_code INTO v_row
  FROM public.ai_country_model_eligibility e
  WHERE e.hierarchy_level = 'GLOBAL'
    AND e.scope_key = 'GLOBAL'
    AND e.provider = p_provider
    AND e.provider_model_id = p_model_id
  LIMIT 1;

  IF FOUND THEN
    RETURN QUERY SELECT v_row.allowed, v_row.reason_code, 'GLOBAL'::text;
    RETURN;
  END IF;

  -- Default fallback: Allowed through inherited platform baseline
  RETURN QUERY SELECT true, 'COUNTRY_POLICY_INHERITED'::text, 'DEFAULT'::text;
END;
$$;

-- RPC 3: Reconstructible Decision Explanation Recorder
CREATE OR REPLACE FUNCTION public.record_decision_explanation_rpc(
  p_explanation jsonb
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  -- Assert safety: check that raw prompt/output/PII are excluded
  IF p_explanation::text ~* 'raw_prompt|user_prompt|system_prompt|student_name|raw_output' THEN
    RAISE EXCEPTION 'Safety Violation: raw prompt, output, or student PII detected in decision explanation';
  END IF;

  INSERT INTO public.ai_decision_explanations (
    decision_id,
    environment,
    country_code,
    region_code,
    country_policy_version,
    module_key,
    operation,
    task_class,
    step_role,
    privacy_class,
    required_capabilities,
    candidates_before_filter_count,
    candidate_evaluations,
    manual_override_evaluation,
    selected_candidate_id,
    selected_model,
    selected_provider,
    selected_transport,
    selected_route_identity,
    backup_routes,
    final_reason_codes,
    policy_version,
    portfolio_version
  ) VALUES (
    (p_explanation->>'decision_id'),
    (p_explanation->>'environment'),
    (p_explanation->>'country_code'),
    (p_explanation->>'region_code'),
    COALESCE((p_explanation->>'country_policy_version')::integer, 1),
    (p_explanation->>'module_key'),
    (p_explanation->>'operation'),
    (p_explanation->>'task_class'),
    (p_explanation->>'step_role'),
    (p_explanation->>'privacy_class'),
    ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_explanation->'required_capabilities', '[]'::jsonb))),
    COALESCE((p_explanation->>'candidates_before_filter_count')::integer, 0),
    (p_explanation->'candidate_evaluations'),
    (p_explanation->'manual_override_evaluation'),
    (p_explanation->>'selected_candidate_id'),
    (p_explanation->>'selected_model'),
    (p_explanation->>'selected_provider'),
    (p_explanation->>'selected_transport'),
    (p_explanation->>'selected_route_identity'),
    COALESCE(p_explanation->'backup_routes', '[]'::jsonb),
    ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_explanation->'final_reason_codes', '[]'::jsonb))),
    COALESCE((p_explanation->>'policy_version')::integer, 1),
    (p_explanation->>'portfolio_version')
  )
  RETURNING explanation_id INTO v_id;

  RETURN v_id;
END;
$$;

-- Grant execution to service_role
REVOKE ALL ON FUNCTION public.get_active_countries_for_admin_rpc() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_active_countries_for_admin_rpc() TO service_role;

REVOKE ALL ON FUNCTION public.resolve_country_model_eligibility_rpc(text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_country_model_eligibility_rpc(text, text, text, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.record_decision_explanation_rpc(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_decision_explanation_rpc(jsonb) TO service_role;
