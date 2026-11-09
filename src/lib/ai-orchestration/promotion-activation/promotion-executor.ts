/**
 * @file promotion-executor.ts
 * @description The ONLY canonical governed executor for permanent portfolio promotions.
 *              Enforces human admin approval, multi-dimensional pre-activation revalidation,
 *              expected-champion compare-and-swap (CAS), database-level atomicity,
 *              idempotency, and strict environment firewalls.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ONE_CANONICAL_PERMANENT_PROMOTION_EXECUTOR,
  MP07_PRODUCTION_EXECUTOR_ENABLED,
  MP07_STAGING_EXECUTOR_ENABLED,
  type ExecuteGovernedPromotionInput,
  type GovernedPromotionExecutionResult,
} from "./types";
import { AiPortfolioActivationRequestRepository } from "./activation-request-repository";
import { PromotionGuardRepository } from "../promotion-guard/promotion-guard-repository";
import type { PromotionGuardEvaluation } from "../promotion-guard/types";
import type { PermanentPortfolioTransitionReason } from "../../ai-orchestrator-economics/portfolio/types";

export class GovernedPromotionExecutor {
  private readonly requestRepo: AiPortfolioActivationRequestRepository;
  private readonly guardRepo: PromotionGuardRepository;

  constructor(private readonly client: SupabaseClient) {
    this.requestRepo = new AiPortfolioActivationRequestRepository(client);
    this.guardRepo = new PromotionGuardRepository(client);
  }

  /**
   * The ONE canonical permanent promotion execution method.
   * Direct activation from product modules, recommendation engines,
   * or promotion guards is strictly prohibited.
   */
  async executeGovernedPromotion(
    input: ExecuteGovernedPromotionInput
  ): Promise<GovernedPromotionExecutionResult> {
    if (!ONE_CANONICAL_PERMANENT_PROMOTION_EXECUTOR) {
      throw new Error(
        "GOVERNANCE_INVARIANT_VIOLATION: ONE_CANONICAL_PERMANENT_PROMOTION_EXECUTOR must be True."
      );
    }

    // -------------------------------------------------------------------------
    // 0. ENVIRONMENT FIREWALL
    // -------------------------------------------------------------------------
    if (input.environment === "production" && !MP07_PRODUCTION_EXECUTOR_ENABLED) {
      throw new Error(
        "PRODUCTION_EXECUTION_PROHIBITED: Promotion executor is firewalled against Production in MP07."
      );
    }

    if (input.environment === "staging" && !MP07_STAGING_EXECUTOR_ENABLED) {
      throw new Error(
        "STAGING_EXECUTION_PROHIBITED: Promotion executor is firewalled against Staging in MP07."
      );
    }

    // -------------------------------------------------------------------------
    // 1. ACTOR & HUMAN APPROVAL VALIDATION
    // -------------------------------------------------------------------------
    const { data: adminUser, error: adminErr } = await this.client
      .from("admin_users")
      .select("id, is_active")
      .eq("id", input.actorId)
      .single();

    if (adminErr || !adminUser || !adminUser.is_active) {
      throw new Error(
        `UNAUTHORIZED_ADMIN_ACTOR: Actor '${input.actorId}' is not an active admin.`
      );
    }

    const request = await this.requestRepo.getActivationRequest(
      input.activationRequestId
    );

    if (!request) {
      throw new Error(
        `ACTIVATION_REQUEST_NOT_FOUND: Activation request '${input.activationRequestId}' not found.`
      );
    }

    // Idempotency / At-most-once check: if already executed, return deterministic result
    if (request.status === "EXECUTED") {
      const { data: transition } = await this.client
        .from("ai_portfolio_transitions")
        .select("*")
        .eq("activation_request_id", input.activationRequestId)
        .order("activated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      return Object.freeze({
        success: true,
        alreadyExecuted: true,
        transitionId: transition?.transition_id ?? "",
        activationRequestId: request.activationRequestId,
        previousPortfolioId: transition?.previous_active_portfolio_id ?? null,
        newPortfolioId: request.proposedPortfolioId,
        environment: request.environment,
        executedAt: request.executedAt ?? new Date().toISOString(),
        executedBy: request.executedBy ?? input.actorId,
      });
    }

    if (request.status === "REQUESTED") {
      throw new Error(
        `MISSING_HUMAN_APPROVAL: Activation request '${request.activationRequestId}' has not been approved by an authorized admin. Current status is 'REQUESTED'.`
      );
    }

    if (request.status !== "APPROVED") {
      throw new Error(
        `ACTIVATION_REQUEST_NOT_APPROVED: Cannot execute activation request in status '${request.status}'.`
      );
    }

    // -------------------------------------------------------------------------
    // 2. PRE-ACTIVATION REVALIDATION (CURRENT TRUTH IMMEDIATELY BEFORE EXECUTION)
    // -------------------------------------------------------------------------
    const nowIso = new Date().toISOString();

    // 2a. Revalidate Canonical Recommendation non-staleness
    const { data: rec, error: recErr } = await this.client
      .from("ai_model_recommendations")
      .select("*")
      .eq("recommendation_id", request.recommendationId)
      .maybeSingle();

    const recTyped = rec as {
      status?: string;
      recommendation_status?: string;
      recommended_candidate_id?: string;
      recommended_registry_version_id?: string;
    } | null;
    const recStatus = recTyped?.status ?? rec?.recommendation_status;
    if (
      recErr ||
      !rec ||
      recStatus === "STALE" ||
      recStatus === "REJECTED" ||
      recStatus === "SUPERSEDED" ||
      recStatus === "NO_RECOMMENDATION_FAILED_HARD_GATES" ||
      recStatus === "BLOCKED_MISSING_REQUIRED_EVIDENCE"
    ) {
      await this.requestRepo.markActivationRequestStale(
        request.activationRequestId,
        `STALE_RECOMMENDATION: Recommendation ${request.recommendationId} is stale or superseded.`
      );
      throw new Error(
        `OLD_APPROVAL_STALE_RECOMMENDATION: Canonical recommendation '${request.recommendationId}' is stale or superseded.`
      );
    }

    // 2b. Revalidate Safe Mode and Optimizer Freeze
    const { data: runtimeState, error: stateErr } = await this.client
      .from("ai_portfolio_runtime_state")
      .select("active_portfolio_id, safe_mode_enabled, optimizer_frozen")
      .eq("environment", input.environment)
      .maybeSingle();

    if (stateErr || !runtimeState) {
      throw new Error(
        `RUNTIME_STATE_NOT_FOUND: No runtime state found for environment '${input.environment}'.`
      );
    }

    if (runtimeState.safe_mode_enabled) {
      throw new Error(
        "SAFE_MODE_BLOCKS_NORMAL_PERMANENT_PROMOTION: Cannot execute permanent promotion while Safe Mode is active."
      );
    }

    if (runtimeState.optimizer_frozen) {
      throw new Error(
        "PORTFOLIO_FREEZE_BLOCKS_PERMANENT_PROMOTION: Cannot execute permanent promotion while portfolio optimizer is frozen."
      );
    }

    // 2c. Revalidate Conflicting Emergency Overrides
    const { data: activeOverrides } = await this.client
      .from("ai_routing_emergency_overrides")
      .select("override_id, action, status, expires_at")
      .eq("environment", input.environment)
      .in("action", [
        "force_approved_model",
        "disable_model",
        "freeze_optimizer",
        "enable_safe_mode",
      ]);

    const hasConflictingOverride = (activeOverrides ?? []).some(
      (o: { status?: string; is_active?: boolean; expires_at?: string | null }) => {
      const isActive =
        (o.status === "ACTIVE" || o.is_active === true) &&
        o.status !== "EXPIRED" &&
        o.status !== "RELEASED";
      if (!isActive) return false;
      if (!o.expires_at) return true;
      return new Date(o.expires_at).getTime() > Date.now();
    });

    if (hasConflictingOverride) {
      throw new Error(
        "NORMAL_PROMOTION_BLOCKED_BY_EMERGENCY_OVERRIDE: Conflicting active emergency override prohibits permanent promotion."
      );
    }

    // 2d. EXPECTED-CHAMPION CAS Check
    if (
      runtimeState.active_portfolio_id !== request.expectedChampionPortfolioId ||
      runtimeState.active_portfolio_id !== input.expectedChampionPortfolioId
    ) {
      await this.requestRepo.markActivationRequestStale(
        request.activationRequestId,
        `CHAMPION_CAS_MISMATCH: Current active portfolio ${runtimeState.active_portfolio_id} does not match expected champion ${request.expectedChampionPortfolioId}.`
      );
      throw new Error(
        `CHAMPION_CAS_MISMATCH: Current active portfolio '${runtimeState.active_portfolio_id}' does not match expected champion '${request.expectedChampionPortfolioId}'.`
      );
    }

    // 2e. Revalidate Promotion Policy Drift
    const { data: currentPolicies } = await this.client
      .from("ai_model_promotion_policies")
      .select("promotion_policy_id, policy_version, approval_status, effective_until, revoked_at, routing_decision_key")
      .eq("environment", input.environment)
      .eq("routing_decision_key", request.routingDecisionKey)
      .eq("approval_status", "APPROVED")
      .order("policy_version", { ascending: false })
      .limit(1);

    const activePolicy = currentPolicies?.[0];
    if (
      !activePolicy ||
      activePolicy.policy_version !== request.policyVersion ||
      activePolicy.approval_status !== "APPROVED" ||
      (activePolicy.effective_until && new Date(activePolicy.effective_until) < new Date()) ||
      activePolicy.revoked_at != null
    ) {
      await this.requestRepo.markActivationRequestStale(
        request.activationRequestId,
        `POLICY_DRIFT: Active promotion policy has changed, expired, or been revoked since approval.`
      );
      throw new Error(
        `OLD_APPROVED_REQUEST_BLOCKED_BY_POLICY_DRIFT: Promotion policy has drifted or expired since request was approved.`
      );
    }

    // 2f. Canonical MP06 Staleness Revalidation (Blocker B)
    let evaluation = await this.guardRepo.getEvaluationById(request.promotionGuardEvaluationId);
    if (!evaluation) {
      const { data: evRow } = await this.client
        .from("ai_model_promotion_guard_evaluations")
        .select("*")
        .eq("evaluation_id", request.promotionGuardEvaluationId)
        .maybeSingle();
      if (evRow) {
        const repoInternal = this.guardRepo as unknown;
        if (
          repoInternal &&
          typeof repoInternal === "object" &&
          "mapRow" in repoInternal &&
          typeof (repoInternal as { mapRow(row: Record<string, unknown>): PromotionGuardEvaluation }).mapRow === "function"
        ) {
          evaluation = (repoInternal as { mapRow(row: Record<string, unknown>): PromotionGuardEvaluation }).mapRow(evRow as Record<string, unknown>);
        }
      }
    }

    if (evaluation) {
      let currentPrivacyState = "ELIGIBLE";
      if (request.privacyApprovalId) {
        const { data: privAppr } = await this.client
          .from("ai_model_privacy_approvals")
          .select("approval_status, revoked_at, effective_until, approved_at, canonical_model_id, zero_data_retention_required, no_prompt_training_required")
          .eq("privacy_approval_id", request.privacyApprovalId)
          .maybeSingle();

        if (privAppr) {
          if (
            privAppr.approval_status !== "APPROVED" ||
            privAppr.revoked_at != null ||
            (privAppr.effective_until && new Date(privAppr.effective_until) <= new Date())
          ) {
            currentPrivacyState = "REVIEW_REQUIRED";
          } else {
            // Check for newer contradicting PRIVACY_CLAIM evidence in ai_market_evidence (Blocker 2)
            const { data: claims } = await this.client
              .from("ai_market_evidence")
              .select("normalized_value, observed_at")
              .eq("canonical_model_id", privAppr.canonical_model_id)
              .eq("environment", request.environment)
              .eq("fact_domain", "PRIVACY_CLAIM")
              .gt("observed_at", privAppr.approved_at ?? new Date(0).toISOString())
              .order("observed_at", { ascending: false });

            if (claims && claims.length > 0) {
              for (const c of claims) {
                const norm = (c.normalized_value ?? {}) as Record<string, unknown>;
                const claim = (norm.claim ?? norm) as Record<string, unknown>;
                if (privAppr.zero_data_retention_required && claim.zeroDataRetentionClaimed === false) {
                  currentPrivacyState = "REVIEW_REQUIRED";
                  break;
                }
                if (privAppr.no_prompt_training_required && claim.noPromptTrainingClaimed === false) {
                  currentPrivacyState = "REVIEW_REQUIRED";
                  break;
                }
              }
            }
          }
        }
      }

      if (currentPrivacyState !== "ELIGIBLE") {
        await this.requestRepo.markActivationRequestStale(
          request.activationRequestId,
          `EFFECTIVE_PRIVACY_REVIEW_REQUIRED: Effective privacy state is '${currentPrivacyState}'.`
        );
        throw new Error(
          `EFFECTIVE_PRIVACY_REVIEW_REQUIRED: Effective privacy state is '${currentPrivacyState}'. Human approval cannot override current ineligibility.`
        );
      }

      const evWithPrice = evaluation as { priceObservedAt?: string; price_observed_at?: string };
      let currentPriceObservedAt: string | undefined =
        evWithPrice.priceObservedAt ?? evWithPrice.price_observed_at;
      if (evaluation.priceSnapshotId) {
        const { data: priceSnap } = await this.client
          .from("ai_model_price_snapshots")
          .select("effective_from, created_at")
          .eq("price_snapshot_id", evaluation.priceSnapshotId)
          .maybeSingle();
        if (priceSnap) {
          currentPriceObservedAt = priceSnap.effective_from ?? priceSnap.created_at;
        }
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const activePolicyRecord: any = activePolicy
        ? {
            promotionPolicyId: activePolicy.promotion_policy_id,
            policyVersion: activePolicy.policy_version,
            routingDecisionKey: activePolicy.routing_decision_key,
            approvalStatus: activePolicy.approval_status,
            effectiveUntil: activePolicy.effective_until ?? undefined,
            revokedAt: activePolicy.revoked_at ?? undefined,
          }
        : null;

      const staleness = this.guardRepo.checkRecommendationStaleness({
        evaluation,
        currentChampionCandidateId: evaluation.champion.candidateId,
        currentChampionPortfolioId: runtimeState.active_portfolio_id,
        currentEffectivePrivacyState: currentPrivacyState,
        currentPriceObservedAt,
        maxPriceAgeMs: 30 * 24 * 60 * 60 * 1000,
        currentPolicy: activePolicyRecord,
        currentPolicyId: activePolicyRecord?.promotionPolicyId,
        currentPolicyVersion: activePolicyRecord?.policyVersion,
        atTime: nowIso,
      });

      if (staleness.isStale) {
        await this.requestRepo.markActivationRequestStale(
          request.activationRequestId,
          `STALE_RECOMMENDATION: ${staleness.staleReasons.join("; ")}`
        );
        throw new Error(
          `OLD_APPROVAL_STALE_RECOMMENDATION: Canonical recommendation '${request.recommendationId}' is stale. ${staleness.staleReasons.join("; ")}`
        );
      }
    }

    // 2g. Revalidate Canary Evidence Non-Expiry and Origin
    const { data: canary, error: canaryErr } = await this.client
      .from("ai_model_canary_evidence")
      .select("*")
      .eq("canary_id", request.canaryId)
      .maybeSingle();

    if (canaryErr || !canary) {
      throw new Error(`CANARY_NOT_FOUND: Canary evidence '${request.canaryId}' not found.`);
    }

    if (new Date(canary.expires_at).getTime() <= Date.now() || canary.status === "EXPIRED") {
      await this.requestRepo.markActivationRequestStale(
        request.activationRequestId,
        `CANARY_EXPIRED: Canary evidence ${request.canaryId} has expired.`
      );
      throw new Error(
        `STALE_CANARY_CANNOT_ACTIVATE: Canary evidence '${request.canaryId}' has expired.`
      );
    }

    if (input.environment === "production" && canary.origin !== "REAL_PRODUCT_CANARY") {
      throw new Error(
        `SYNTHETIC_CANARY_CANNOT_ACTIVATE_PRODUCTION: Origin '${canary.origin}' cannot activate Production.`
      );
    }

    // 2h. Revalidate Target Portfolio Integrity & Mechanical Challenger Route Binding (Blockers C & 3)
    const { data: targetPortfolio, error: portErr } = await this.client
      .from("ai_model_portfolios")
      .select("portfolio_id, status, environment, portfolio_version, manifest_hash, approved_by")
      .eq("portfolio_id", request.proposedPortfolioId)
      .maybeSingle();

    if (
      portErr ||
      !targetPortfolio ||
      targetPortfolio.status !== "APPROVED" ||
      !targetPortfolio.approved_by ||
      !targetPortfolio.manifest_hash ||
      targetPortfolio.manifest_hash.trim() === ""
    ) {
      throw new Error(
        `MALFORMED_TARGET_PORTFOLIO: Target portfolio '${request.proposedPortfolioId}' is not approved or is malformed.`
      );
    }

    const { data: targetAssignment } = await this.client
      .from("ai_model_routing_assignments")
      .select("primary_candidate_id, primary_registry_version_id, preferred_transport, inference_provider_policy_type, allowed_inference_providers")
      .eq("portfolio_id", request.proposedPortfolioId)
      .eq("routing_decision_key", request.routingDecisionKey)
      .maybeSingle();

    if (!targetAssignment) {
      throw new Error(
        `TARGET_PORTFOLIO_ROUTE_MISSING: Target portfolio '${request.proposedPortfolioId}' has no routing assignment for '${request.routingDecisionKey}'.`
      );
    }

    const expectedChallengerCandidateId =
      evaluation?.challenger?.candidateId ?? recTyped?.recommended_candidate_id;
    const expectedChallengerVersionId =
      evaluation?.challenger?.registryVersionId ?? recTyped?.recommended_registry_version_id;

    if (expectedChallengerCandidateId) {
      if (
        targetAssignment.primary_candidate_id !== expectedChallengerCandidateId ||
        (expectedChallengerVersionId &&
          targetAssignment.primary_registry_version_id !== expectedChallengerVersionId)
      ) {
        throw new Error(
          `TARGET_PORTFOLIO_CHALLENGER_MISMATCH: Target portfolio '${request.proposedPortfolioId}' routes '${request.routingDecisionKey}' to candidate '${targetAssignment.primary_candidate_id}' (version '${targetAssignment.primary_registry_version_id}'), but recommendation authorizes challenger '${expectedChallengerCandidateId}' (version '${expectedChallengerVersionId}').`
        );
      }
    }

    // Transport binding check (Blocker 3)
    if (evaluation?.challenger?.transport) {
      if (
        targetAssignment.preferred_transport &&
        targetAssignment.preferred_transport !== evaluation.challenger.transport
      ) {
        throw new Error(
          `TARGET_TRANSPORT_MISMATCH: Target portfolio transport '${targetAssignment.preferred_transport}' does not match evaluated challenger transport '${evaluation.challenger.transport}'.`
        );
      }
    }

    // Inference provider policy binding check (Blocker 3)
    const challengerProvider =
      evaluation?.challenger?.inferenceProvider ??
      (evaluation?.challenger?.canonicalModelId?.startsWith("google/")
        ? "google_gemini"
        : evaluation?.challenger?.canonicalModelId?.startsWith("anthropic/")
        ? "anthropic"
        : evaluation?.challenger?.canonicalModelId?.startsWith("openai/")
        ? "openai"
        : null);

    if (challengerProvider) {
      const polType = targetAssignment.inference_provider_policy_type;
      if (polType === "NO_PROVIDER_APPROVED" || polType === "no_provider_approved") {
        throw new Error(
          `TARGET_INFERENCE_PROVIDER_MISMATCH: Target portfolio prohibits all inference providers (NO_PROVIDER_APPROVED) for route '${request.routingDecisionKey}'.`
        );
      }
      if (
        polType === "RESTRICTED_ALLOWLIST" ||
        polType === "restricted" ||
        polType === "RESTRICTED"
      ) {
        const allowed = Array.isArray(targetAssignment.allowed_inference_providers)
          ? targetAssignment.allowed_inference_providers
          : [];
        if (!allowed.includes(challengerProvider)) {
          throw new Error(
            `TARGET_INFERENCE_PROVIDER_MISMATCH: Target portfolio allowed providers [${allowed.join(", ")}] do not include evaluated provider '${challengerProvider}'.`
          );
        }
      }
    }

    // -------------------------------------------------------------------------
    // 3. ATOMIC DATABASE RPC EXECUTION
    // -------------------------------------------------------------------------
    const reasonCode: PermanentPortfolioTransitionReason =
      input.reasonCode ?? "NEW_WINNER";
    const reasonDetail =
      input.reasonDetail ??
      `Governed promotion executed via request ${request.activationRequestId}.`;

    const { data: rpcResult, error: rpcError } = await this.client.rpc(
      "execute_governed_promotion_atomic_rpc",
      {
        p_activation_request_id: request.activationRequestId,
        p_actor_id: input.actorId,
        p_environment: input.environment,
        p_expected_champion_portfolio_id: request.expectedChampionPortfolioId,
        p_reason_code: reasonCode,
        p_reason_detail: reasonDetail,
      }
    );

    if (rpcError) {
      // If the RPC failed due to CAS mismatch during concurrent race:
      if (rpcError.message.includes("CHAMPION_CAS_MISMATCH")) {
        throw new Error(
          `CONCURRENT_PROMOTION_CONFLICT: ${rpcError.message}`
        );
      }
      throw new Error(`ATOMIC_PROMOTION_FAILED: ${rpcError.message}`);
    }

    const parsed = rpcResult as {
      success: boolean;
      already_executed: boolean;
      transition_id: string;
      activation_request_id: string;
      previous_portfolio_id: string | null;
      new_portfolio_id: string;
    };

    return Object.freeze({
      success: parsed.success,
      alreadyExecuted: parsed.already_executed,
      transitionId: parsed.transition_id,
      activationRequestId: parsed.activation_request_id,
      previousPortfolioId: parsed.previous_portfolio_id,
      newPortfolioId: parsed.new_portfolio_id,
      environment: input.environment,
      executedAt: nowIso,
      executedBy: input.actorId,
    });
  }
}
