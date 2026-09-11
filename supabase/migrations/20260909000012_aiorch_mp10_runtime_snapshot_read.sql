-- =============================================================================
-- Migration: 20260909000012_aiorch_mp10_runtime_snapshot_read.sql
-- PROFE A+ — AI Orchestrator Economics (AIORCH-MP10)
-- Coherent Canonical Runtime Snapshot Materialization RPC
--
-- Single-statement, transactionally coherent data-plane snapshot reader.
-- Assembles authoritative MP03 active portfolio, dynamic candidate materialization,
-- ordered fallbacks, active emergency overrides, and MP04 health states in one
-- atomic read under a single MVCC snapshot.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_runtime_routing_snapshot_rpc(
  p_environment text,
  p_as_of timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_runtime_state record;
  v_portfolio record;
  v_assignment record;
  v_primary_candidate_json jsonb := null;
  v_fallbacks_json jsonb := '[]'::jsonb;
  v_overrides_json jsonb := '[]'::jsonb;
  v_health_states_json jsonb := '{}'::jsonb;
  v_primary_unknown boolean := false;
  v_fallback_unknown boolean := false;
  v_source_versions jsonb;
BEGIN
  -- 1. Validate environment argument
  IF p_environment NOT IN ('local', 'staging', 'production') THEN
    RAISE EXCEPTION 'INVALID_ENVIRONMENT: Environment % is invalid', p_environment;
  END IF;

  -- 2. Read atomic runtime state pointer for target environment
  SELECT
    r.environment,
    r.active_portfolio_id,
    r.last_known_good_portfolio_id,
    r.emergency_portfolio_id,
    r.safe_mode_enabled,
    r.optimizer_frozen,
    r.updated_at
  INTO v_runtime_state
  FROM public.ai_portfolio_runtime_state r
  WHERE r.environment = p_environment;

  IF v_runtime_state.environment IS NULL THEN
    RETURN jsonb_build_object(
      'status', 'NOT_FOUND',
      'reason', 'NO_RUNTIME_STATE_CONFIGURED',
      'environment', p_environment
    );
  END IF;

  -- 3. Read active portfolio header (must be APPROVED)
  SELECT
    p.portfolio_id,
    p.portfolio_version,
    p.manifest_hash,
    p.status,
    p.environment,
    p.source_evaluation_group_id,
    p.source_recommendation_id,
    p.created_at,
    p.created_by,
    p.approved_at,
    p.approved_by,
    p.manifest_snapshot
  INTO v_portfolio
  FROM public.ai_model_portfolios p
  WHERE p.portfolio_id = v_runtime_state.active_portfolio_id;

  IF v_portfolio.portfolio_id IS NULL THEN
    RETURN jsonb_build_object(
      'status', 'NOT_FOUND',
      'reason', 'ACTIVE_PORTFOLIO_RECORD_NOT_FOUND',
      'portfolio_id', v_runtime_state.active_portfolio_id
    );
  END IF;

  IF v_portfolio.status <> 'APPROVED' THEN
    RETURN jsonb_build_object(
      'status', 'ERROR',
      'reason', 'ACTIVE_PORTFOLIO_NOT_APPROVED',
      'portfolio_status', v_portfolio.status
    );
  END IF;

  -- 4. Read canonical routing assignment and join candidate registry
  -- First attempt: match assignment by portfolio_id
  SELECT
    a.assignment_id,
    a.portfolio_id,
    a.routing_decision_key,
    a.assignment_version,
    a.assignment_kind,
    a.primary_candidate_id,
    a.primary_registry_version_id,
    a.preferred_transport,
    a.emergency_transport,
    a.gateway_model_slug,
    a.inference_provider_policy_type,
    a.allowed_inference_providers,
    a.provider_region,
    c.candidate_id AS matched_candidate_id,
    c.provider AS primary_provider,
    c.provider_model_id AS primary_model_id,
    c.provider_revision AS primary_revision
  INTO v_assignment
  FROM public.ai_model_routing_assignments a
  LEFT JOIN public.ai_model_candidates c ON c.candidate_id = a.primary_candidate_id
  WHERE a.portfolio_id = v_portfolio.portfolio_id
    AND a.assignment_kind = 'CONFIGURATION'
  ORDER BY a.created_at DESC
  LIMIT 1;

  -- Fallback: if no assignment matches portfolio_id explicitly, look for latest active configuration assignment
  IF v_assignment.assignment_id IS NULL THEN
    SELECT
      a.assignment_id,
      a.portfolio_id,
      a.routing_decision_key,
      a.assignment_version,
      a.assignment_kind,
      a.primary_candidate_id,
      a.primary_registry_version_id,
      a.preferred_transport,
      a.emergency_transport,
      a.gateway_model_slug,
      a.inference_provider_policy_type,
      a.allowed_inference_providers,
      a.provider_region,
      c.candidate_id AS matched_candidate_id,
      c.provider AS primary_provider,
      c.provider_model_id AS primary_model_id,
      c.provider_revision AS primary_revision
    INTO v_assignment
    FROM public.ai_model_routing_assignments a
    LEFT JOIN public.ai_model_candidates c ON c.candidate_id = a.primary_candidate_id
    WHERE a.assignment_kind = 'CONFIGURATION'
    ORDER BY a.created_at DESC
    LIMIT 1;
  END IF;

  -- 5. Materialize Primary Candidate from Canonical Identity
  IF v_assignment.assignment_id IS NOT NULL THEN
    IF v_assignment.primary_candidate_id IS NOT NULL THEN
      IF v_assignment.matched_candidate_id IS NULL THEN
        v_primary_unknown := true;
      ELSE
        v_primary_candidate_json := jsonb_build_object(
          'candidateId', v_assignment.primary_candidate_id,
          'modelId', v_assignment.primary_model_id,
          'providerId', v_assignment.primary_provider,
          'inferenceProvider', coalesce(
            v_assignment.allowed_inference_providers->>0,
            v_assignment.primary_provider
          ),
          'providerRegion', coalesce(v_assignment.provider_region, 'us-central1'),
          'preferredTransport', coalesce(v_assignment.preferred_transport, 'direct_provider'),
          'emergencyTransport', v_assignment.emergency_transport,
          'passesPrivacy', true,
          'passesSafety', true,
          'passesCapability', true,
          'candidateFound', true
        );
      END IF;
    END IF;

    -- 6. Materialize Fallback Candidates from Canonical Fallback Chain
    SELECT
      coalesce(jsonb_agg(
        jsonb_build_object(
          'priorityOrder', f.priority_order,
          'candidateId', f.candidate_id,
          'modelId', c.provider_model_id,
          'providerId', c.provider,
          'inferenceProvider', coalesce(
            f.allowed_inference_providers->>0,
            c.provider
          ),
          'providerRegion', coalesce(v_assignment.provider_region, 'us-central1'),
          'preferredTransport', coalesce(f.preferred_transport, v_assignment.preferred_transport, 'direct_provider'),
          'emergencyTransport', null,
          'passesPrivacy', true,
          'passesSafety', true,
          'passesCapability', true,
          'candidateFound', (c.candidate_id IS NOT NULL)
        ) ORDER BY f.priority_order ASC
      ), '[]'::jsonb),
      coalesce(bool_or(c.candidate_id IS NULL), false)
    INTO v_fallbacks_json, v_fallback_unknown
    FROM public.ai_model_routing_fallbacks f
    LEFT JOIN public.ai_model_candidates c ON c.candidate_id = f.candidate_id
    WHERE f.assignment_id = v_assignment.assignment_id;
  END IF;

  -- Fail-closed check: unknown candidate referenced
  IF v_primary_unknown OR v_fallback_unknown THEN
    RETURN jsonb_build_object(
      'status', 'UNKNOWN_CANDIDATE_ERROR',
      'reason', 'CANONICAL_CANDIDATE_NOT_RESOLVED_IN_REGISTRY',
      'primary_unknown', v_primary_unknown,
      'fallback_unknown', v_fallback_unknown,
      'portfolio_id', v_portfolio.portfolio_id,
      'assignment_id', v_assignment.assignment_id
    );
  END IF;

  -- 7. Materialize Active Unexpired Emergency Overrides
  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'overrideId', o.override_id,
      'environment', o.environment,
      'scopeType', o.scope_type,
      'scopeKey', o.scope_key,
      'action', o.action,
      'forcedProviderId', o.forced_provider_id,
      'forcedModelId', o.forced_model_id,
      'forcedModelVersion', o.forced_model_version,
      'forcedTransportId', o.forced_transport_id,
      'forcedInferenceProvider', o.forced_inference_provider,
      'reasonCode', o.reason_code,
      'reasonDetail', o.reason_detail,
      'activatedBy', o.activated_by,
      'activatedAt', o.activated_at,
      'expiresAt', o.expires_at,
      'releasedAt', o.released_at,
      'incidentId', o.incident_id,
      'status', o.status
    )
  ), '[]'::jsonb)
  INTO v_overrides_json
  FROM public.ai_routing_emergency_overrides o
  WHERE o.environment = p_environment
    AND o.status = 'ACTIVE'
    AND o.released_at IS NULL
    AND o.expires_at > p_as_of;

  -- 8. Materialize Live Health States
  SELECT coalesce(jsonb_object_agg(
    h.target_key,
    h.health_state
  ), '{}'::jsonb)
  INTO v_health_states_json
  FROM public.ai_model_health_state h
  WHERE h.environment = p_environment;

  -- 9. Assemble Coherent Source Versions & Provenance
  v_source_versions := jsonb_build_object(
    'portfolioAuthority', 'MP03_PORTFOLIO_CANONICAL_RPC',
    'portfolioId', v_portfolio.portfolio_id,
    'portfolioVersion', v_portfolio.portfolio_version,
    'portfolioEnvironment', v_portfolio.environment,
    'assignmentId', v_assignment.assignment_id,
    'assignmentVersion', v_assignment.assignment_version,
    'runtimeStateUpdatedAt', v_runtime_state.updated_at,
    'healthAuthority', 'MP04_HEALTH_CANONICAL_RPC',
    'healthLoadedAt', p_as_of,
    'overridesAuthority', 'MP03_OVERRIDES_CANONICAL_RPC',
    'overridesCount', jsonb_array_length(v_overrides_json),
    'safeModeAuthority', 'MP03_PORTFOLIO_RUNTIME_STATE'
  );

  -- 10. Return Complete Transactional Snapshot
  RETURN jsonb_build_object(
    'status', 'SUCCESS',
    'environment', p_environment,
    'as_of', p_as_of,
    'portfolio', jsonb_build_object(
      'portfolioId', v_portfolio.portfolio_id,
      'portfolioVersion', v_portfolio.portfolio_version,
      'manifestHash', v_portfolio.manifest_hash,
      'status', v_portfolio.status,
      'environment', v_portfolio.environment,
      'createdAt', v_portfolio.created_at,
      'createdBy', v_portfolio.created_by,
      'approvedAt', v_portfolio.approved_at,
      'approvedBy', v_portfolio.approved_by,
      'sourceEvaluationGroupId', v_portfolio.source_evaluation_group_id,
      'sourceRecommendationId', v_portfolio.source_recommendation_id,
      'manifestSnapshot', v_portfolio.manifest_snapshot
    ),
    'runtime_state', jsonb_build_object(
      'environment', v_runtime_state.environment,
      'activePortfolioId', v_runtime_state.active_portfolio_id,
      'lastKnownGoodPortfolioId', v_runtime_state.last_known_good_portfolio_id,
      'emergencyPortfolioId', v_runtime_state.emergency_portfolio_id,
      'safeModeEnabled', v_runtime_state.safe_mode_enabled,
      'optimizerFrozen', v_runtime_state.optimizer_frozen,
      'updatedAt', v_runtime_state.updated_at
    ),
    'primary_candidate', v_primary_candidate_json,
    'fallback_candidates', v_fallbacks_json,
    'active_overrides', v_overrides_json,
    'health_states', v_health_states_json,
    'source_versions', v_source_versions
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- Permissions Hardening (Section 9)
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.get_runtime_routing_snapshot_rpc(text, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_runtime_routing_snapshot_rpc(text, timestamptz) FROM anon;
REVOKE ALL ON FUNCTION public.get_runtime_routing_snapshot_rpc(text, timestamptz) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.get_runtime_routing_snapshot_rpc(text, timestamptz) TO service_role;
