-- =============================================================================
-- Migration: 20260909000009_aiorch_mp07_governed_activation.sql
-- PROFE A+ — AI Orchestrator Economics
-- MP07: Governed Promotion Activation + Atomic Control-Plane Execution
--       + Change-Impact / Rollback Evidence Foundation
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. AI Portfolio Activation Requests (Workflow & Governance Authority)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_portfolio_activation_requests (
  activation_request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL CHECK (environment IN ('local', 'staging', 'production')),
  recommendation_id uuid NOT NULL REFERENCES public.ai_model_recommendations(recommendation_id),
  promotion_guard_evaluation_id uuid NOT NULL REFERENCES public.ai_model_promotion_guard_evaluations(evaluation_id),
  expected_champion_portfolio_id uuid NOT NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  expected_champion_portfolio_version integer NOT NULL CHECK (expected_champion_portfolio_version >= 1),
  proposed_portfolio_id uuid NOT NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  routing_decision_key text NOT NULL CHECK (length(trim(routing_decision_key)) > 0),
  promotion_policy_id uuid NOT NULL REFERENCES public.ai_model_promotion_policies(promotion_policy_id),
  policy_version integer NOT NULL CHECK (policy_version >= 1),
  canary_id uuid NOT NULL REFERENCES public.ai_model_canary_evidence(canary_id),
  privacy_approval_id text NULL,
  privacy_profile_version text NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  requested_by uuid NOT NULL REFERENCES public.admin_users(id),
  approved_at timestamptz NULL,
  approved_by uuid NULL REFERENCES public.admin_users(id),
  executed_at timestamptz NULL,
  executed_by uuid NULL REFERENCES public.admin_users(id),
  rejection_reason text NULL,
  status text NOT NULL DEFAULT 'REQUESTED' CHECK (
    status IN ('REQUESTED', 'APPROVED', 'REJECTED', 'STALE', 'EXECUTED', 'CANCELLED')
  ),
  evidence_hash text NOT NULL CHECK (length(trim(evidence_hash)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_ai_portfolio_activation_requests_approval CHECK (
    (status = 'APPROVED' AND approved_by IS NOT NULL AND approved_at IS NOT NULL) OR
    (status = 'EXECUTED' AND approved_by IS NOT NULL AND approved_at IS NOT NULL AND executed_at IS NOT NULL AND executed_by IS NOT NULL) OR
    (status IN ('REQUESTED', 'REJECTED', 'STALE', 'CANCELLED'))
  )
);

CREATE INDEX IF NOT EXISTS idx_activation_requests_env_status
  ON public.ai_portfolio_activation_requests (environment, status, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_activation_requests_rec
  ON public.ai_portfolio_activation_requests (recommendation_id);

CREATE INDEX IF NOT EXISTS idx_activation_requests_champion
  ON public.ai_portfolio_activation_requests (expected_champion_portfolio_id);

-- Immutability trigger for activation requests
CREATE OR REPLACE FUNCTION public.prevent_activation_request_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'IMMUTABLE_ACTIVATION_REQUEST_ERROR: Activation requests cannot be deleted'
      USING ERRCODE = '23505';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'EXECUTED' THEN
      RAISE EXCEPTION 'IMMUTABLE_ACTIVATION_REQUEST_ERROR: Executed activation requests cannot be modified'
        USING ERRCODE = '23505';
    END IF;
    IF OLD.status IN ('REJECTED', 'CANCELLED', 'STALE') AND NEW.status <> OLD.status THEN
      RAISE EXCEPTION 'IMMUTABLE_ACTIVATION_REQUEST_ERROR: Terminal activation requests cannot be transitioned'
        USING ERRCODE = '23505';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_ai_portfolio_activation_requests_immutable
  BEFORE UPDATE OR DELETE ON public.ai_portfolio_activation_requests
  FOR EACH ROW EXECUTE FUNCTION public.prevent_activation_request_mutation();

-- -----------------------------------------------------------------------------
-- 2. Extend Canonical Portfolio Transitions with Activation Request Link
-- -----------------------------------------------------------------------------
ALTER TABLE public.ai_portfolio_transitions
  ADD COLUMN IF NOT EXISTS activation_request_id uuid NULL REFERENCES public.ai_portfolio_activation_requests(activation_request_id);

CREATE INDEX IF NOT EXISTS idx_ai_portfolio_transitions_activation_request
  ON public.ai_portfolio_transitions (activation_request_id);

-- -----------------------------------------------------------------------------
-- 3. AI Portfolio Change Impacts (Post-Activation Impact Foundation)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_portfolio_change_impacts (
  impact_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transition_id uuid NOT NULL REFERENCES public.ai_portfolio_transitions(transition_id),
  activation_request_id uuid NOT NULL REFERENCES public.ai_portfolio_activation_requests(activation_request_id),
  recommendation_id uuid NOT NULL REFERENCES public.ai_model_recommendations(recommendation_id),
  previous_portfolio_id uuid NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  previous_portfolio_version integer NULL,
  new_portfolio_id uuid NOT NULL REFERENCES public.ai_model_portfolios(portfolio_id),
  new_portfolio_version integer NOT NULL,
  routing_decision_key text NOT NULL CHECK (length(trim(routing_decision_key)) > 0),
  window_type text NOT NULL CHECK (window_type IN ('+15m', '+1h', '+6h', '+24h', '+7d')),
  window_start timestamptz NOT NULL,
  window_end timestamptz NOT NULL,
  baseline_window_start timestamptz NULL,
  baseline_window_end timestamptz NULL,
  evaluation_status text NOT NULL DEFAULT 'PENDING' CHECK (
    evaluation_status IN ('PENDING', 'MEASURED', 'INSUFFICIENT_EVIDENCE', 'REGRESSION_DETECTED', 'HEALTHY')
  ),
  error_rate numeric NULL,
  schema_failure_rate numeric NULL,
  latency_p95_ms numeric NULL,
  fallback_rate numeric NULL,
  expected_cost_per_success_usd numeric NULL,
  actual_cost_per_success_usd numeric NULL,
  projected_savings_usd numeric NULL,
  realized_savings_usd numeric NULL,
  actual_quality_score numeric NULL,
  quality_change numeric NULL,
  quality_status text NOT NULL DEFAULT 'UNKNOWN' CHECK (
    quality_status IN ('UNKNOWN', 'IMPROVED', 'UNCHANGED', 'DEGRADED')
  ),
  regression_detected boolean NOT NULL DEFAULT false,
  evidence_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  evaluated_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_ai_portfolio_change_impacts_transition_window UNIQUE (transition_id, window_type)
);

CREATE INDEX IF NOT EXISTS idx_change_impacts_transition
  ON public.ai_portfolio_change_impacts (transition_id, window_type);

CREATE INDEX IF NOT EXISTS idx_change_impacts_status
  ON public.ai_portfolio_change_impacts (evaluation_status);

CREATE OR REPLACE FUNCTION public.prevent_change_impact_deletion()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'IMMUTABLE_CHANGE_IMPACT_ERROR: Change impact records cannot be deleted'
    USING ERRCODE = '23505';
END;
$$;

CREATE TRIGGER trg_ai_portfolio_change_impacts_no_delete
  BEFORE DELETE ON public.ai_portfolio_change_impacts
  FOR EACH ROW EXECUTE FUNCTION public.prevent_change_impact_deletion();

-- -----------------------------------------------------------------------------
-- -----------------------------------------------------------------------------
-- 4. Atomic Governed Promotion RPC Function (Attempt 3 Transactional Authority Closure)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.execute_governed_promotion_atomic_rpc(
  p_activation_request_id uuid,
  p_actor_id uuid,
  p_environment text,
  p_expected_champion_portfolio_id uuid,
  p_reason_code text,
  p_reason_detail text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_request record;
  v_actor record;
  v_approver record;
  v_runtime_state record;
  v_new_portfolio record;
  v_prev_portfolio record;
  v_existing_transition record;
  v_transition_id uuid;
  v_prev_active_id uuid;
  v_prev_lkg_id uuid;
  v_override record;
  v_policy record;
  v_latest_policy record;
  v_canary record;
  v_rec record;
  v_eval record;
  v_price_snap record;
  v_priv record;
  v_assignment record;
BEGIN
  -- 1. Validate Admin Actor (Lock FOR SHARE)
  SELECT id, is_active, role INTO v_actor
    FROM public.admin_users
   WHERE id = p_actor_id
     FOR SHARE;

  IF v_actor.id IS NULL OR v_actor.is_active <> true THEN
    RAISE EXCEPTION 'UNAUTHORIZED_ADMIN_ACTOR: Admin actor % is not active or does not exist', p_actor_id;
  END IF;

  -- 2. Lock and fetch Activation Request (Deterministic Lock Order #1)
  SELECT * INTO v_request
    FROM public.ai_portfolio_activation_requests
   WHERE activation_request_id = p_activation_request_id
     FOR UPDATE;

  IF v_request.activation_request_id IS NULL THEN
    RAISE EXCEPTION 'ACTIVATION_REQUEST_NOT_FOUND: Activation request % does not exist', p_activation_request_id;
  END IF;

  IF v_request.environment <> p_environment THEN
    RAISE EXCEPTION 'CROSS_ENVIRONMENT_ERROR: Activation request environment % does not match target environment %',
      v_request.environment, p_environment;
  END IF;

  -- 3. Idempotency / At-Most-Once Check: if already executed, return deterministic success
  IF v_request.status = 'EXECUTED' THEN
    SELECT * INTO v_existing_transition
      FROM public.ai_portfolio_transitions
     WHERE activation_request_id = p_activation_request_id
     ORDER BY activated_at DESC
     LIMIT 1;

    RETURN jsonb_build_object(
      'success', true,
      'already_executed', true,
      'transition_id', v_existing_transition.transition_id,
      'activation_request_id', p_activation_request_id,
      'previous_portfolio_id', v_existing_transition.previous_active_portfolio_id,
      'new_portfolio_id', v_existing_transition.new_active_portfolio_id
    );
  END IF;

  -- Must be APPROVED to execute
  IF v_request.status <> 'APPROVED' THEN
    RAISE EXCEPTION 'ACTIVATION_REQUEST_NOT_APPROVED: Cannot execute activation request in status %', v_request.status;
  END IF;

  -- Validate Approver is still an active admin (Lock FOR SHARE)
  SELECT id, is_active INTO v_approver
    FROM public.admin_users
   WHERE id = v_request.approved_by
     FOR SHARE;

  IF v_approver.id IS NULL OR v_approver.is_active <> true THEN
    RAISE EXCEPTION 'UNAUTHORIZED_APPROVER: Activation request approver % is no longer an active admin', v_request.approved_by;
  END IF;

  -- 4. Lock and validate Runtime State for environment (Deterministic Lock Order #2)
  SELECT * INTO v_runtime_state
    FROM public.ai_portfolio_runtime_state
   WHERE environment = p_environment
     FOR UPDATE;

  IF v_runtime_state.environment IS NULL THEN
    RAISE EXCEPTION 'RUNTIME_STATE_NOT_FOUND: No runtime state found for environment %', p_environment;
  END IF;

  IF v_runtime_state.safe_mode_enabled = true THEN
    RAISE EXCEPTION 'SAFE_MODE_ACTIVE: Cannot execute permanent promotion when Safe Mode is active';
  END IF;

  IF v_runtime_state.optimizer_frozen = true THEN
    RAISE EXCEPTION 'OPTIMIZER_FROZEN: Cannot execute permanent promotion when portfolio optimizer is frozen';
  END IF;

  -- 4b. GE01: Transaction-scoped table locks in fixed deterministic order before authority predicate reads
  LOCK TABLE public.ai_routing_emergency_overrides IN SHARE MODE;
  LOCK TABLE public.ai_model_promotion_policies IN SHARE MODE;
  LOCK TABLE public.ai_market_evidence IN SHARE MODE;

  -- 5. Emergency Overrides check: fail closed if conflicting active emergency override exists (Lock FOR SHARE)
  SELECT * INTO v_override
    FROM public.ai_routing_emergency_overrides
   WHERE environment = p_environment
     AND status = 'ACTIVE'
     AND (expires_at IS NULL OR expires_at > now())
     AND action IN ('freeze_optimizer', 'enable_safe_mode', 'force_approved_model', 'disable_model')
   LIMIT 1
     FOR SHARE;

  IF v_override.override_id IS NOT NULL THEN
    RAISE EXCEPTION 'CONFLICTING_EMERGENCY_OVERRIDE: Active emergency override % (%) prohibits permanent promotion',
      v_override.override_id, v_override.action;
  END IF;

  -- 6. EXPECTED-CHAMPION CAS Check
  IF v_runtime_state.active_portfolio_id IS DISTINCT FROM v_request.expected_champion_portfolio_id OR
     v_runtime_state.active_portfolio_id IS DISTINCT FROM p_expected_champion_portfolio_id THEN
    UPDATE public.ai_portfolio_activation_requests
       SET status = 'STALE',
           rejection_reason = format('CHAMPION_CAS_MISMATCH: Current active portfolio %s does not match expected champion %s',
                                     v_runtime_state.active_portfolio_id, v_request.expected_champion_portfolio_id)
     WHERE activation_request_id = p_activation_request_id;

    RAISE EXCEPTION 'CHAMPION_CAS_MISMATCH: Current active portfolio % does not match expected champion %',
      v_runtime_state.active_portfolio_id, v_request.expected_champion_portfolio_id;
  END IF;

  -- 7. ATOMIC REVALIDATION: Promotion Policy (Lock FOR SHARE)
  SELECT * INTO v_policy
    FROM public.ai_model_promotion_policies
   WHERE promotion_policy_id = v_request.promotion_policy_id
     FOR SHARE;

  IF v_policy.promotion_policy_id IS NULL THEN
    RAISE EXCEPTION 'POLICY_NOT_FOUND: Promotion policy % does not exist', v_request.promotion_policy_id;
  END IF;

  IF v_policy.policy_version <> v_request.policy_version THEN
    UPDATE public.ai_portfolio_activation_requests
       SET status = 'STALE',
           rejection_reason = 'POLICY_DRIFT: Promotion policy version mismatch'
     WHERE activation_request_id = p_activation_request_id;
    RAISE EXCEPTION 'POLICY_DRIFT_DETECTED: Promotion policy % version % does not match request version %',
      v_policy.promotion_policy_id, v_policy.policy_version, v_request.policy_version;
  END IF;

  IF v_policy.approval_status <> 'APPROVED' THEN
    RAISE EXCEPTION 'POLICY_NOT_APPROVED: Promotion policy % is in status %', v_policy.promotion_policy_id, v_policy.approval_status;
  END IF;

  IF v_policy.revoked_at IS NOT NULL THEN
    UPDATE public.ai_portfolio_activation_requests
       SET status = 'STALE',
           rejection_reason = 'POLICY_REVOKED: Promotion policy has been revoked'
     WHERE activation_request_id = p_activation_request_id;
    RAISE EXCEPTION 'POLICY_REVOKED: Promotion policy % was revoked at %', v_policy.promotion_policy_id, v_policy.revoked_at;
  END IF;

  -- Expiry using database time
  IF v_policy.effective_until IS NOT NULL AND v_policy.effective_until <= now() THEN
    UPDATE public.ai_portfolio_activation_requests
       SET status = 'STALE',
           rejection_reason = 'POLICY_EXPIRED: Promotion policy has expired'
     WHERE activation_request_id = p_activation_request_id;
    RAISE EXCEPTION 'POLICY_EXPIRED: Promotion policy % expired at %', v_policy.promotion_policy_id, v_policy.effective_until;
  END IF;

  -- Active policy drift check: is there a newer approved policy for this routing decision key? (Lock FOR SHARE)
  SELECT * INTO v_latest_policy
    FROM public.ai_model_promotion_policies
   WHERE environment = p_environment
     AND routing_decision_key = v_request.routing_decision_key
     AND approval_status = 'APPROVED'
     AND revoked_at IS NULL
     AND (effective_until IS NULL OR effective_until > now())
   ORDER BY policy_version DESC
   LIMIT 1
     FOR SHARE;

  IF v_latest_policy.promotion_policy_id IS NOT NULL AND
     (v_latest_policy.policy_version <> v_request.policy_version OR
      v_latest_policy.promotion_policy_id <> v_request.promotion_policy_id) THEN
    UPDATE public.ai_portfolio_activation_requests
       SET status = 'STALE',
           rejection_reason = format('POLICY_DRIFT: Active policy drifted to version %s (policy %s)',
                                     v_latest_policy.policy_version, v_latest_policy.promotion_policy_id)
     WHERE activation_request_id = p_activation_request_id;
    RAISE EXCEPTION 'POLICY_DRIFT_DETECTED: Active policy for % has drifted to version %',
      v_request.routing_decision_key, v_latest_policy.policy_version;
  END IF;

  -- 8. ATOMIC REVALIDATION: Canary Evidence (Lock FOR SHARE)
  SELECT * INTO v_canary
    FROM public.ai_model_canary_evidence
   WHERE canary_id = v_request.canary_id
     FOR SHARE;

  IF v_canary.canary_id IS NULL THEN
    RAISE EXCEPTION 'CANARY_NOT_FOUND: Canary evidence % does not exist', v_request.canary_id;
  END IF;

  IF v_canary.status <> 'PASSED' THEN
    RAISE EXCEPTION 'CANARY_STATUS_INVALID: Canary evidence % has status % (must be PASSED)',
      v_canary.canary_id, v_canary.status;
  END IF;

  -- Canary expiry using database time
  IF v_canary.expires_at <= now() THEN
    UPDATE public.ai_portfolio_activation_requests
       SET status = 'STALE',
           rejection_reason = 'CANARY_EXPIRED: Canary evidence has expired'
     WHERE activation_request_id = p_activation_request_id;
    RAISE EXCEPTION 'CANARY_EXPIRED: Canary evidence % expired at %', v_canary.canary_id, v_canary.expires_at;
  END IF;

  IF p_environment = 'production' AND v_canary.origin <> 'REAL_PRODUCT_CANARY' THEN
    RAISE EXCEPTION 'SYNTHETIC_CANARY_CANNOT_ACTIVATE_PRODUCTION: Origin % cannot activate Production', v_canary.origin;
  END IF;

  -- 9. ATOMIC REVALIDATION: Recommendation & Guard Evaluation (Lock FOR SHARE)
  SELECT * INTO v_rec
    FROM public.ai_model_recommendations
   WHERE recommendation_id = v_request.recommendation_id
     FOR SHARE;

  IF v_rec.recommendation_id IS NULL THEN
    RAISE EXCEPTION 'RECOMMENDATION_NOT_FOUND: Recommendation % does not exist', v_request.recommendation_id;
  END IF;

  IF v_rec.recommendation_status IN ('STALE', 'REJECTED', 'SUPERSEDED', 'NO_RECOMMENDATION_FAILED_HARD_GATES', 'BLOCKED_MISSING_REQUIRED_EVIDENCE') THEN
    UPDATE public.ai_portfolio_activation_requests
       SET status = 'STALE',
           rejection_reason = format('RECOMMENDATION_STALE: Recommendation %s is in status %s',
                                     v_rec.recommendation_id, v_rec.recommendation_status)
     WHERE activation_request_id = p_activation_request_id;
    RAISE EXCEPTION 'OLD_APPROVAL_STALE_RECOMMENDATION: Recommendation % is in status %',
      v_rec.recommendation_id, v_rec.recommendation_status;
  END IF;

  SELECT * INTO v_eval
    FROM public.ai_model_promotion_guard_evaluations
   WHERE evaluation_id = v_request.promotion_guard_evaluation_id
     FOR SHARE;

  IF v_eval.evaluation_id IS NULL THEN
    RAISE EXCEPTION 'EVALUATION_NOT_FOUND: Promotion guard evaluation % does not exist', v_request.promotion_guard_evaluation_id;
  END IF;

  IF v_eval.decision_state <> 'PROMOTION_READY' THEN
    RAISE EXCEPTION 'EVALUATION_NOT_PROMOTION_READY: Evaluation % is in state %',
      v_eval.evaluation_id, v_eval.decision_state;
  END IF;

  -- Reconstruct Recommendation Actionability Basis (Section 9)
  IF v_eval.champion_portfolio_id IS DISTINCT FROM v_runtime_state.active_portfolio_id THEN
    UPDATE public.ai_portfolio_activation_requests
       SET status = 'STALE',
           rejection_reason = format('RECOMMENDATION_STALE: Champion portfolio changed from %s to %s',
                                     v_eval.champion_portfolio_id, v_runtime_state.active_portfolio_id)
     WHERE activation_request_id = p_activation_request_id;
    RAISE EXCEPTION 'OLD_APPROVAL_STALE_RECOMMENDATION: Champion portfolio changed from % to %',
      v_eval.champion_portfolio_id, v_runtime_state.active_portfolio_id;
  END IF;

  IF (v_eval.promotion_policy_id IS NOT NULL AND v_eval.promotion_policy_id IS DISTINCT FROM v_request.promotion_policy_id) OR
     v_eval.policy_version IS DISTINCT FROM v_request.policy_version THEN
    UPDATE public.ai_portfolio_activation_requests
       SET status = 'STALE',
           rejection_reason = 'RECOMMENDATION_STALE: Policy version mismatch between evaluation and activation request'
     WHERE activation_request_id = p_activation_request_id;
    RAISE EXCEPTION 'OLD_APPROVAL_STALE_RECOMMENDATION: Policy version mismatch between evaluation and activation request';
  END IF;

  IF v_eval.canary_id IS NOT NULL AND v_eval.canary_id IS DISTINCT FROM v_request.canary_id THEN
    UPDATE public.ai_portfolio_activation_requests
       SET status = 'STALE',
           rejection_reason = 'RECOMMENDATION_STALE: Canary evidence mismatch between evaluation and activation request'
     WHERE activation_request_id = p_activation_request_id;
    RAISE EXCEPTION 'OLD_APPROVAL_STALE_RECOMMENDATION: Canary evidence mismatch between evaluation and activation request';
  END IF;

  -- Price Evidence Freshness Check (Section 10)
  IF v_eval.price_snapshot_id IS NOT NULL THEN
    SELECT * INTO v_price_snap
      FROM public.ai_model_price_snapshots
     WHERE price_snapshot_id = v_eval.price_snapshot_id
       FOR SHARE;

    IF v_price_snap.price_snapshot_id IS NOT NULL AND v_price_snap.effective_from <= (now() - interval '30 days') THEN
      UPDATE public.ai_portfolio_activation_requests
         SET status = 'STALE',
             rejection_reason = 'PRICE_EVIDENCE_STALE: Price snapshot is older than 30 days'
       WHERE activation_request_id = p_activation_request_id;
      RAISE EXCEPTION 'OLD_APPROVAL_STALE_RECOMMENDATION: Price snapshot % is older than 30 days (effective_from %)',
        v_eval.price_snapshot_id, v_price_snap.effective_from;
    END IF;
  END IF;

  -- 10. ATOMIC REVALIDATION: Effective Privacy Eligibility (Blocker 2)
  IF v_request.privacy_approval_id IS NOT NULL THEN
    SELECT * INTO v_priv
      FROM public.ai_model_privacy_approvals
     WHERE privacy_approval_id::text = v_request.privacy_approval_id
       FOR SHARE;

    IF v_priv.privacy_approval_id IS NOT NULL THEN
      IF v_priv.approval_status <> 'APPROVED' OR v_priv.revoked_at IS NOT NULL THEN
        UPDATE public.ai_portfolio_activation_requests
           SET status = 'STALE',
               rejection_reason = 'PRIVACY_REVOKED: Privacy approval is revoked or not approved'
         WHERE activation_request_id = p_activation_request_id;
        RAISE EXCEPTION 'PRIVACY_APPROVAL_INVALID_OR_REVOKED: Privacy approval % is not approved or was revoked',
          v_request.privacy_approval_id;
      END IF;

      IF v_priv.effective_until IS NOT NULL AND v_priv.effective_until <= now() THEN
        UPDATE public.ai_portfolio_activation_requests
           SET status = 'STALE',
               rejection_reason = 'PRIVACY_EXPIRED: Privacy approval has expired'
         WHERE activation_request_id = p_activation_request_id;
        RAISE EXCEPTION 'PRIVACY_APPROVAL_EXPIRED: Privacy approval % expired at %',
          v_request.privacy_approval_id, v_priv.effective_until;
      END IF;

      -- Effective privacy verification against newer contradicting evidence (Blocker 2)
      IF v_priv.zero_data_retention_required = true THEN
        IF EXISTS (
          SELECT 1 FROM public.ai_market_evidence
           WHERE canonical_model_id = v_priv.canonical_model_id
             AND environment = p_environment
             AND fact_domain = 'PRIVACY_CLAIM'
             AND observed_at > COALESCE(v_priv.approved_at, '-infinity'::timestamptz)
             AND ((normalized_value->>'zeroDataRetentionClaimed')::boolean = false OR
                  (normalized_value->'claim'->>'zeroDataRetentionClaimed')::boolean = false)
        ) THEN
          UPDATE public.ai_portfolio_activation_requests
             SET status = 'STALE',
                 rejection_reason = 'PRIVACY_REVIEW_REQUIRED: Contradicting privacy evidence received since approval'
           WHERE activation_request_id = p_activation_request_id;
          RAISE EXCEPTION 'EFFECTIVE_PRIVACY_REVIEW_REQUIRED: Material change in privacy evidence: Zero Data Retention contradicted for %',
            v_priv.canonical_model_id;
        END IF;
      END IF;

      IF v_priv.no_prompt_training_required = true THEN
        IF EXISTS (
          SELECT 1 FROM public.ai_market_evidence
           WHERE canonical_model_id = v_priv.canonical_model_id
             AND environment = p_environment
             AND fact_domain = 'PRIVACY_CLAIM'
             AND observed_at > COALESCE(v_priv.approved_at, '-infinity'::timestamptz)
             AND ((normalized_value->>'noPromptTrainingClaimed')::boolean = false OR
                  (normalized_value->'claim'->>'noPromptTrainingClaimed')::boolean = false)
        ) THEN
          UPDATE public.ai_portfolio_activation_requests
             SET status = 'STALE',
                 rejection_reason = 'PRIVACY_REVIEW_REQUIRED: Contradicting privacy evidence received since approval'
           WHERE activation_request_id = p_activation_request_id;
          RAISE EXCEPTION 'EFFECTIVE_PRIVACY_REVIEW_REQUIRED: Material change in privacy evidence: No Prompt Training contradicted for %',
            v_priv.canonical_model_id;
        END IF;
      END IF;
    END IF;
  END IF;

  -- 11. ATOMIC REVALIDATION: Target Portfolio Integrity (MP03 Semantics, Lock FOR SHARE)
  SELECT * INTO v_new_portfolio
    FROM public.ai_model_portfolios
   WHERE portfolio_id = v_request.proposed_portfolio_id
     FOR SHARE;

  IF v_new_portfolio.portfolio_id IS NULL THEN
    RAISE EXCEPTION 'TARGET_PORTFOLIO_NOT_FOUND: Portfolio % does not exist', v_request.proposed_portfolio_id;
  END IF;

  IF v_new_portfolio.status <> 'APPROVED' OR
     v_new_portfolio.approved_by IS NULL OR
     v_new_portfolio.manifest_hash IS NULL OR
     length(trim(v_new_portfolio.manifest_hash)) = 0 THEN
    RAISE EXCEPTION 'MALFORMED_TARGET_PORTFOLIO: Portfolio % is not approved or is malformed (status=%, approved_by=%)',
      v_new_portfolio.portfolio_id, v_new_portfolio.status, v_new_portfolio.approved_by;
  END IF;

  IF v_new_portfolio.environment <> p_environment THEN
    RAISE EXCEPTION 'CROSS_ENVIRONMENT_ERROR: Target portfolio environment % does not match %',
      v_new_portfolio.environment, p_environment;
  END IF;

  -- 12. ATOMIC REVALIDATION: Target Execution Route Binding (Blocker 3, Lock FOR SHARE)
  SELECT * INTO v_assignment
    FROM public.ai_model_routing_assignments
   WHERE portfolio_id = v_request.proposed_portfolio_id
     AND routing_decision_key = v_request.routing_decision_key
   LIMIT 1
     FOR SHARE;

  IF v_assignment.assignment_id IS NULL THEN
    RAISE EXCEPTION 'TARGET_PORTFOLIO_ROUTE_MISSING: Target portfolio % has no routing assignment for %',
      v_request.proposed_portfolio_id, v_request.routing_decision_key;
  END IF;

  -- Candidate & Version binding
  IF v_assignment.primary_candidate_id IS DISTINCT FROM COALESCE(v_eval.challenger_candidate_id, v_rec.recommended_candidate_id) OR
     v_assignment.primary_registry_version_id IS DISTINCT FROM COALESCE(v_eval.challenger_registry_version_id, v_rec.recommended_registry_version_id) THEN
    RAISE EXCEPTION 'TARGET_PORTFOLIO_CHALLENGER_MISMATCH: Target portfolio % routing assignment for % maps to candidate % (version %), but recommendation requires candidate % (version %)',
      v_request.proposed_portfolio_id, v_request.routing_decision_key,
      v_assignment.primary_candidate_id, v_assignment.primary_registry_version_id,
      COALESCE(v_eval.challenger_candidate_id, v_rec.recommended_candidate_id),
      COALESCE(v_eval.challenger_registry_version_id, v_rec.recommended_registry_version_id);
  END IF;

  -- Transport binding (Blocker 3)
  IF v_eval.challenger_transport IS NOT NULL AND
     v_assignment.preferred_transport IS DISTINCT FROM v_eval.challenger_transport THEN
    RAISE EXCEPTION 'TARGET_TRANSPORT_MISMATCH: Target portfolio routing assignment transport % does not match evaluated challenger transport %',
      v_assignment.preferred_transport, v_eval.challenger_transport;
  END IF;

  -- Inference provider policy binding (Blocker 3)
  IF v_eval.challenger_inference_provider IS NOT NULL THEN
    IF v_assignment.inference_provider_policy_type IN ('NO_PROVIDER_APPROVED', 'no_provider_approved') THEN
      RAISE EXCEPTION 'TARGET_INFERENCE_PROVIDER_MISMATCH: Target portfolio has NO_PROVIDER_APPROVED for route %',
        v_request.routing_decision_key;
    END IF;

    IF v_assignment.inference_provider_policy_type IN ('RESTRICTED_ALLOWLIST', 'restricted') THEN
      IF NOT (v_assignment.allowed_inference_providers ? v_eval.challenger_inference_provider) THEN
        RAISE EXCEPTION 'TARGET_INFERENCE_PROVIDER_MISMATCH: Evaluated provider % is not in target portfolio allowlist %',
          v_eval.challenger_inference_provider, v_assignment.allowed_inference_providers;
      END IF;
    END IF;
  END IF;

  -- Fetch previous portfolio version if exists
  IF v_runtime_state.active_portfolio_id IS NOT NULL THEN
    SELECT * INTO v_prev_portfolio
      FROM public.ai_model_portfolios
     WHERE portfolio_id = v_runtime_state.active_portfolio_id
       FOR SHARE;
  END IF;

  v_prev_active_id := v_runtime_state.active_portfolio_id;
  v_prev_lkg_id := v_runtime_state.last_known_good_portfolio_id;

  -- 13. MUTATIONS (Single Atomic Transaction Commit Boundary)
  -- Deactivate previous active transition record
  UPDATE public.ai_portfolio_transitions
     SET deactivated_at = now()
   WHERE environment = p_environment
     AND new_active_portfolio_id = v_prev_active_id
     AND deactivated_at IS NULL;

  -- Update runtime state atomically
  UPDATE public.ai_portfolio_runtime_state
     SET active_portfolio_id = v_request.proposed_portfolio_id,
         last_known_good_portfolio_id = v_prev_active_id,
         updated_at = now(),
         updated_by = p_actor_id
   WHERE environment = p_environment;

  -- Record append-only portfolio transition with activation_request_id link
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
    activation_request_id,
    activated_at
  ) VALUES (
    p_environment,
    v_prev_active_id,
    v_request.proposed_portfolio_id,
    v_prev_lkg_id,
    v_prev_active_id,
    p_reason_code,
    p_reason_detail,
    'OPTIMIZER_PROMOTION',
    p_actor_id,
    p_activation_request_id,
    now()
  ) RETURNING transition_id INTO v_transition_id;

  -- Mark activation request as EXECUTED
  UPDATE public.ai_portfolio_activation_requests
     SET status = 'EXECUTED',
         executed_at = now(),
         executed_by = p_actor_id
   WHERE activation_request_id = p_activation_request_id;

  -- Seed the 5 canonical change-impact windows
  INSERT INTO public.ai_portfolio_change_impacts (
    transition_id,
    activation_request_id,
    recommendation_id,
    previous_portfolio_id,
    previous_portfolio_version,
    new_portfolio_id,
    new_portfolio_version,
    routing_decision_key,
    window_type,
    window_start,
    window_end,
    evaluation_status
  ) VALUES
    (v_transition_id, p_activation_request_id, v_request.recommendation_id, v_prev_active_id, COALESCE(v_prev_portfolio.portfolio_version, 1), v_request.proposed_portfolio_id, v_new_portfolio.portfolio_version, v_request.routing_decision_key, '+15m', now(), now() + interval '15 minutes', 'PENDING'),
    (v_transition_id, p_activation_request_id, v_request.recommendation_id, v_prev_active_id, COALESCE(v_prev_portfolio.portfolio_version, 1), v_request.proposed_portfolio_id, v_new_portfolio.portfolio_version, v_request.routing_decision_key, '+1h', now(), now() + interval '1 hour', 'PENDING'),
    (v_transition_id, p_activation_request_id, v_request.recommendation_id, v_prev_active_id, COALESCE(v_prev_portfolio.portfolio_version, 1), v_request.proposed_portfolio_id, v_new_portfolio.portfolio_version, v_request.routing_decision_key, '+6h', now(), now() + interval '6 hours', 'PENDING'),
    (v_transition_id, p_activation_request_id, v_request.recommendation_id, v_prev_active_id, COALESCE(v_prev_portfolio.portfolio_version, 1), v_request.proposed_portfolio_id, v_new_portfolio.portfolio_version, v_request.routing_decision_key, '+24h', now(), now() + interval '24 hours', 'PENDING'),
    (v_transition_id, p_activation_request_id, v_request.recommendation_id, v_prev_active_id, COALESCE(v_prev_portfolio.portfolio_version, 1), v_request.proposed_portfolio_id, v_new_portfolio.portfolio_version, v_request.routing_decision_key, '+7d', now(), now() + interval '7 days', 'PENDING');

  RETURN jsonb_build_object(
    'success', true,
    'already_executed', false,
    'transition_id', v_transition_id,
    'activation_request_id', p_activation_request_id,
    'previous_portfolio_id', v_prev_active_id,
    'new_portfolio_id', v_request.proposed_portfolio_id
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Row Level Security & Access Control
-- -----------------------------------------------------------------------------
ALTER TABLE public.ai_portfolio_activation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_portfolio_change_impacts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ai_portfolio_activation_requests FROM anon, authenticated;
REVOKE ALL ON TABLE public.ai_portfolio_change_impacts FROM anon, authenticated;

-- Service role has full access
GRANT ALL ON TABLE public.ai_portfolio_activation_requests TO service_role;
GRANT ALL ON TABLE public.ai_portfolio_change_impacts TO service_role;

-- Authenticated users (admin only) have select
GRANT SELECT ON TABLE public.ai_portfolio_activation_requests TO authenticated;
GRANT SELECT ON TABLE public.ai_portfolio_change_impacts TO authenticated;

CREATE POLICY "admin_select_activation_requests"
  ON public.ai_portfolio_activation_requests FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
       WHERE admin_users.id = auth.uid()
         AND admin_users.is_active = true
    )
  );

CREATE POLICY "admin_select_change_impacts"
  ON public.ai_portfolio_change_impacts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
       WHERE admin_users.id = auth.uid()
         AND admin_users.is_active = true
    )
  );

-- Schema creation privilege revocation (Blocker 4: untrusted roles cannot create public objects)
REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;

-- Function execution security (Section 23 least-privilege)
REVOKE ALL ON FUNCTION public.execute_governed_promotion_atomic_rpc(uuid, uuid, text, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.execute_governed_promotion_atomic_rpc(uuid, uuid, text, uuid, text, text) TO service_role;
