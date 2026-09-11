/**
 * PROFE A+ — AI ORCHESTRATION (AIORCH-MP06)
 * Promotion Guard Persistence & Point-in-Time Reconstruction Repository
 *
 * Implements:
 * - Append-only immutable evaluation persistence (EVIDENCE / DECISION INPUT ONLY)
 * - Point-in-time decision reconstruction at timestamp T
 * - Deterministic recommendation staleness detection (Champion change, privacy state drift, price drift)
 * - Future Admin explainability generator (safe Spanish summaries)
 *
 * Invariants:
 * - SINGLE_CANONICAL_RECOMMENDATION_AUTHORITY = True (Canonical authority is ai_model_recommendations)
 * - PROMOTION_GUARD_EVALUATION_IS_RECOMMENDATION_AUTHORITY = False (Guard evaluation is decision input)
 * - RECOMMENDATION_BINDS_EXACT_PROMOTION_GUARD_EVALUATION = True (FK binding)
 * - PROMOTION_GUARD_AND_RECOMMENDATION_SPLIT_BRAIN_ALLOWED = False
 * - PROMOTION_RECOMMENDATION_HISTORY_IMMUTABLE = True
 * - RECOMMENDATION_BOUND_TO_EXPECTED_CHAMPION = True
 * - STALE_RECOMMENDATION_CAN_ACTIVATE = False
 * - OLD_PRIVACY_PASS_CAN_OVERRIDE_CURRENT_INELIGIBILITY = False
 * - POINT_IN_TIME_PROMOTION_GUARD_RECONSTRUCTION = True
 * - POINT_IN_TIME_PROMOTION_DECISION_RECONSTRUCTION = True
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import {
  PromotionGuardEvaluation,
  PromotionDecisionState,
  PromotionReasonCode,
  ConfidenceLevel,
  BackupDiversityStatus,
  PromotionGateName,
  PromotionGateState,
  GateResultItem,
  CanaryEvidenceOrigin,
  PromotionPolicyRecord,
  CURRENT_POLICY_DRIFT_STALES_RECOMMENDATION,
  OLD_POLICY_RECOMMENDATION_CAN_BYPASS_CURRENT_POLICY,
  POLICY_EXPIRY_STALES_RECOMMENDATION,
  POLICY_REVOCATION_STALES_RECOMMENDATION,
  POLICY_REPLACEMENT_STALES_RECOMMENDATION,
  MISSING_CURRENT_POLICY_STALES_RECOMMENDATION,
  HISTORICAL_RECOMMENDATION_REWRITTEN_ON_POLICY_CHANGE,
} from "./types";
import { DataClassKey } from "../market-discovery/types";

export const SINGLE_CANONICAL_RECOMMENDATION_AUTHORITY = true;
export const PROMOTION_GUARD_EVALUATION_IS_RECOMMENDATION_AUTHORITY = false;
export const RECOMMENDATION_BINDS_EXACT_PROMOTION_GUARD_EVALUATION = true;
export const PROMOTION_GUARD_AND_RECOMMENDATION_SPLIT_BRAIN_ALLOWED = false;
export const PROMOTION_RECOMMENDATION_HISTORY_IMMUTABLE = true;
export const RECOMMENDATION_BOUND_TO_EXPECTED_CHAMPION = true;
export const STALE_RECOMMENDATION_CAN_ACTIVATE = false;
export const OLD_PRIVACY_PASS_CAN_OVERRIDE_CURRENT_INELIGIBILITY = false;
export const POINT_IN_TIME_PROMOTION_GUARD_RECONSTRUCTION = true;
export const POINT_IN_TIME_PROMOTION_DECISION_RECONSTRUCTION = true;

export {
  CURRENT_POLICY_DRIFT_STALES_RECOMMENDATION,
  OLD_POLICY_RECOMMENDATION_CAN_BYPASS_CURRENT_POLICY,
  POLICY_EXPIRY_STALES_RECOMMENDATION,
  POLICY_REVOCATION_STALES_RECOMMENDATION,
  POLICY_REPLACEMENT_STALES_RECOMMENDATION,
  MISSING_CURRENT_POLICY_STALES_RECOMMENDATION,
  HISTORICAL_RECOMMENDATION_REWRITTEN_ON_POLICY_CHANGE,
};

export interface StalenessCheckResult {
  readonly isStale: boolean;
  readonly canActivate: boolean;
  readonly staleReasons: readonly string[];
  readonly currentChampionMismatch: boolean;
  readonly privacyEligibilityChanged: boolean;
  readonly priceEvidenceStale: boolean;
  readonly policyDriftDetected?: boolean;
  readonly policyExpired?: boolean;
  readonly policyRevoked?: boolean;
  readonly policyReplaced?: boolean;
  readonly missingCurrentPolicy?: boolean;
}

export class PromotionGuardRepository {
  private client?: SupabaseClient;

  constructor(client?: SupabaseClient) {
    this.client = client;
  }

  private getClient(): SupabaseClient {
    if (!this.client) {
      this.client = createServiceClient();
    }
    return this.client;
  }

  /**
   * Persists an immutable Promotion Guard evaluation record (Evidence / Decision Input).
   */
  async persistEvaluation(evaluation: PromotionGuardEvaluation): Promise<PromotionGuardEvaluation> {
    const { data, error } = await this.getClient()
      .from("ai_model_promotion_guard_evaluations")
      .insert({
        evaluation_id: evaluation.evaluationId,
        routing_decision_key: evaluation.routingDecisionKey,
        champion_candidate_id: evaluation.champion.candidateId,
        champion_registry_version_id: evaluation.champion.registryVersionId,
        champion_portfolio_id: evaluation.champion.portfolioId,
        champion_portfolio_version: evaluation.champion.portfolioVersion,
        challenger_candidate_id: evaluation.challenger.candidateId,
        challenger_registry_version_id: evaluation.challenger.registryVersionId,
        challenger_canonical_model_id: evaluation.challenger.canonicalModelId,
        challenger_exact_version: evaluation.challenger.exactModelVersion,
        challenger_transport: evaluation.challenger.transport,
        challenger_inference_provider: evaluation.challenger.inferenceProvider ?? null,
        data_class: evaluation.challenger.dataClass,
        evaluation_group_id: evaluation.evaluationGroupId ?? null,
        promotion_policy_id: evaluation.promotionPolicyId ?? null,
        policy_version: evaluation.policyVersion,
        promotion_policy_snapshot: evaluation.promotionPolicySnapshot ?? {},
        price_snapshot_id: evaluation.priceSnapshotId ?? null,
        canary_id: evaluation.canaryId ?? null,
        canary_origin: evaluation.canaryOrigin ?? null,
        gate_results: evaluation.gateResults,
        decision_state: evaluation.decisionState,
        confidence: evaluation.confidence,
        reason_code: evaluation.reasonCode,
        reason_detail: evaluation.reasonDetail ?? null,
        projected_savings_usd: evaluation.projectedSavingsUsd ?? null,
        backup_diversity_status: evaluation.backupDiversityStatus,
        target_environment: evaluation.environment,
        evaluated_at: evaluation.evaluatedAt,
        evaluated_by: evaluation.evaluatedBy,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to persist promotion guard evaluation: ${error?.message ?? "unknown error"}`);
    }

    return this.mapRow(data);
  }

  /**
   * Retrieves evaluation by ID.
   */
  async getEvaluationById(evaluationId: string): Promise<PromotionGuardEvaluation | null> {
    const { data, error } = await this.getClient()
      .from("ai_model_promotion_guard_evaluations")
      .select()
      .eq("evaluation_id", evaluationId)
      .maybeSingle();

    if (error || !data) return null;
    return this.mapRow(data);
  }

  /**
   * Retrieves latest evaluation for a routing key and challenger.
   */
  async getLatestEvaluation(
    routingDecisionKey: string,
    challengerCandidateId: string,
    environment = "local"
  ): Promise<PromotionGuardEvaluation | null> {
    const { data, error } = await this.getClient()
      .from("ai_model_promotion_guard_evaluations")
      .select()
      .eq("routing_decision_key", routingDecisionKey)
      .eq("challenger_candidate_id", challengerCandidateId)
      .eq("target_environment", environment)
      .order("evaluated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;
    return this.mapRow(data);
  }

  /**
   * Reconstructs Promotion Guard decision at timestamp T:
   * "At timestamp T, why was Challenger X not/promotable against Champion Y for routing key K?"
   */
  async reconstructPointInTimeEvaluation(
    routingDecisionKey: string,
    challengerCandidateId: string,
    timestamp: string,
    environment = "local"
  ): Promise<PromotionGuardEvaluation | null> {
    const { data, error } = await this.getClient()
      .from("ai_model_promotion_guard_evaluations")
      .select()
      .eq("routing_decision_key", routingDecisionKey)
      .eq("challenger_candidate_id", challengerCandidateId)
      .eq("target_environment", environment)
      .lte("evaluated_at", timestamp)
      .order("evaluated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;
    return this.mapRow(data);
  }

  /**
   * Deterministic Staleness Check:
   * Verifies if an evaluation / recommendation is still actionable or has become stale.
   */
  checkRecommendationStaleness(input: {
    readonly evaluation: PromotionGuardEvaluation;
    readonly currentChampionCandidateId: string;
    readonly currentChampionPortfolioId: string;
    readonly currentEffectivePrivacyState?: string;
    readonly currentPriceObservedAt?: string;
    readonly maxPriceAgeMs?: number;
    readonly currentPolicy?: PromotionPolicyRecord | null;
    readonly currentPolicyId?: string | null;
    readonly currentPolicyVersion?: number | null;
    readonly atTime?: string;
  }): StalenessCheckResult {
    const { evaluation, currentChampionCandidateId, currentChampionPortfolioId } = input;
    const now = input.atTime ? new Date(input.atTime).getTime() : Date.now();
    const staleReasons: string[] = [];

    // 1. Champion CAS / Binding check
    const currentChampionMismatch =
      evaluation.champion.candidateId !== currentChampionCandidateId ||
      evaluation.champion.portfolioId !== currentChampionPortfolioId;

    if (currentChampionMismatch) {
      staleReasons.push(
        `Expected Champion was ${evaluation.champion.canonicalModelId} (${evaluation.champion.candidateId}) in portfolio ${evaluation.champion.portfolioId}, but current active Champion is ${currentChampionCandidateId} in portfolio ${currentChampionPortfolioId}.`
      );
    }

    // 2. Privacy eligibility drift
    let privacyEligibilityChanged = false;
    if (input.currentEffectivePrivacyState && input.currentEffectivePrivacyState !== "ELIGIBLE") {
      privacyEligibilityChanged = true;
      staleReasons.push(
        `Privacy eligibility has drifted to '${input.currentEffectivePrivacyState}'. Historical PRIVACY_PASS cannot override current ineligibility.`
      );
    }

    // 3. Price evidence age drift
    let priceEvidenceStale = false;
    if (input.currentPriceObservedAt && input.maxPriceAgeMs) {
      const priceAge = now - new Date(input.currentPriceObservedAt).getTime();
      if (priceAge > input.maxPriceAgeMs) {
        priceEvidenceStale = true;
        staleReasons.push(`Price evidence is ${Math.round(priceAge / (1000 * 60 * 60 * 24))} days old, exceeding max allowed age.`);
      }
    }

    // 4. Policy Drift Staleness (Attempt 3 Governance)
    let policyDriftDetected = false;
    let policyExpired = false;
    let policyRevoked = false;
    let policyReplaced = false;
    let missingCurrentPolicy = false;

    // Check if governing policy snapshot expired or revoked
    const policySnapshot = evaluation.promotionPolicySnapshot as Record<string, unknown> | undefined;
    if (policySnapshot) {
      const effectiveUntil = (policySnapshot.effective_until ?? policySnapshot.effectiveUntil) as string | undefined;
      const revokedAt = (policySnapshot.revoked_at ?? policySnapshot.revokedAt) as string | undefined;
      const approvalStatus = (policySnapshot.approval_status ?? policySnapshot.approvalStatus) as string | undefined;

      if (effectiveUntil && now >= new Date(effectiveUntil).getTime()) {
        policyExpired = true;
        policyDriftDetected = true;
        staleReasons.push(`Governing promotion policy expired at ${effectiveUntil}. Policy expiry stales recommendation.`);
      }
      if (revokedAt || approvalStatus === "REVOKED") {
        policyRevoked = true;
        policyDriftDetected = true;
        staleReasons.push("Governing promotion policy has been revoked. Policy revocation stales recommendation.");
      }
    }

    if (input.currentPolicy === null) {
      // Explicitly null means no approved policy is currently active for this context
      missingCurrentPolicy = true;
      policyDriftDetected = true;
      staleReasons.push("No active approved promotion policy currently exists for this context. Missing policy stales recommendation.");
    } else if (input.currentPolicy) {
      if (input.currentPolicy.approvalStatus !== "APPROVED") {
        policyDriftDetected = true;
        staleReasons.push(`Current promotion policy is in status '${input.currentPolicy.approvalStatus}'. Only APPROVED policies can govern activation.`);
      } else if (
        input.currentPolicy.policyVersion !== evaluation.policyVersion ||
        (input.currentPolicy.promotionPolicyId && evaluation.promotionPolicyId && input.currentPolicy.promotionPolicyId !== evaluation.promotionPolicyId)
      ) {
        policyReplaced = true;
        policyDriftDetected = true;
        staleReasons.push(
          `Governing policy version ${evaluation.policyVersion} has been replaced by current policy version ${input.currentPolicy.policyVersion}. Policy replacement stales recommendation.`
        );
      }
    } else if (input.currentPolicyVersion != null && input.currentPolicyVersion !== evaluation.policyVersion) {
      policyReplaced = true;
      policyDriftDetected = true;
      staleReasons.push(
        `Governing policy version ${evaluation.policyVersion} does not match current policy version ${input.currentPolicyVersion}. Policy drift stales recommendation.`
      );
    }

    const isStale = currentChampionMismatch || privacyEligibilityChanged || priceEvidenceStale || policyDriftDetected;
    const canActivate = !isStale && evaluation.decisionState === "PROMOTION_READY";

    return Object.freeze({
      isStale,
      canActivate,
      staleReasons,
      currentChampionMismatch,
      privacyEligibilityChanged,
      priceEvidenceStale,
      policyDriftDetected,
      policyExpired,
      policyRevoked,
      policyReplaced,
      missingCurrentPolicy,
    });
  }

  /**
   * Explainability: Formats clean Spanish explanation for future Admin / audit.
   */
  getExplainableSummary(evaluation: PromotionGuardEvaluation): {
    readonly esSummary: string;
    readonly canPromote: boolean;
  } {
    if (evaluation.decisionState === "PROMOTION_READY") {
      return {
        esSummary: "Recomendación aprobada: los 9 controles de promoción fueron superados satisfactoriamente.",
        canPromote: true,
      };
    }

    if (evaluation.decisionState === "READY_FOR_CANARY") {
      return {
        esSummary: "Listo para prueba controlada: falta completar Canary.",
        canPromote: false,
      };
    }

    if (evaluation.gateResults.QUALITY_PASS.state === "FAIL" || evaluation.gateResults.QUALITY_PASS.state === "INSUFFICIENT_EVIDENCE") {
      return {
        esSummary: "No se recomienda cambiar: evidencia insuficiente de calidad o degradación fuera de rango.",
        canPromote: false,
      };
    }

    if (evaluation.gateResults.PRIVACY_PASS.state !== "PASS") {
      return {
        esSummary: "Cambio bloqueado: requisitos de privacidad o protección de datos no aprobados.",
        canPromote: false,
      };
    }

    if (evaluation.gateResults.SAFETY_PASS.state !== "PASS") {
      return {
        esSummary: "Cambio bloqueado: no superó los controles de seguridad pedagógica.",
        canPromote: false,
      };
    }

    if (evaluation.gateResults.ANTI_FLAPPING_PASS.state !== "PASS") {
      return {
        esSummary: "Cambio en espera: protección anti-flapping activa (tiempo mínimo o mejora material insuficiente).",
        canPromote: false,
      };
    }

    return {
      esSummary: `No se recomienda cambiar: estado de decisión '${evaluation.decisionState}'.`,
      canPromote: false,
    };
  }

  private mapRow(row: Record<string, unknown>): PromotionGuardEvaluation {
    const rawGates = (row.gate_results as Record<string, unknown>) ?? {};
    const gateResults = {} as Record<PromotionGateName, GateResultItem>;

    for (const [k, v] of Object.entries(rawGates)) {
      const item = v as Record<string, unknown>;
      gateResults[k as PromotionGateName] = Object.freeze({
        gateName: item.gateName as PromotionGateName,
        state: item.state as PromotionGateState,
        evaluatedAt: item.evaluatedAt as string,
        policyVersion: item.policyVersion as number,
        evidenceRefs: (item.evidenceRefs as string[]) ?? [],
        evidenceTimestamps: (item.evidenceTimestamps as string[]) ?? [],
        reasonCode: item.reasonCode as string,
        reasonDetail: (item.reasonDetail as string) ?? null,
        evaluatorVersion: item.evaluatorVersion as string,
      });
    }

    return Object.freeze({
      evaluationId: row.evaluation_id as string,
      routingDecisionKey: row.routing_decision_key as string,
      champion: Object.freeze({
        candidateId: row.champion_candidate_id as string,
        registryVersionId: row.champion_registry_version_id as string,
        modelOwner: "unknown",
        canonicalModelId: "champion",
        exactModelVersion: "v1",
        portfolioId: row.champion_portfolio_id as string,
        portfolioVersion: row.champion_portfolio_version as number,
        routingDecisionKey: row.routing_decision_key as string,
        dataClass: row.data_class as DataClassKey,
      }),
      challenger: Object.freeze({
        candidateId: row.challenger_candidate_id as string,
        registryVersionId: row.challenger_registry_version_id as string,
        modelOwner: "unknown",
        canonicalModelId: row.challenger_canonical_model_id as string,
        exactModelVersion: row.challenger_exact_version as string,
        transport: row.challenger_transport as string,
        inferenceProvider: (row.challenger_inference_provider as string) ?? null,
        dataClass: row.data_class as DataClassKey,
      }),
      evaluationGroupId: (row.evaluation_group_id as string) ?? null,
      promotionPolicyId: (row.promotion_policy_id as string) ?? null,
      policyVersion: row.policy_version as number,
      promotionPolicySnapshot: (row.promotion_policy_snapshot as Readonly<Record<string, unknown>>) ?? null,
      priceSnapshotId: (row.price_snapshot_id as string) ?? null,
      canaryId: (row.canary_id as string) ?? null,
      canaryOrigin: (row.canary_origin as CanaryEvidenceOrigin) ?? null,
      gateResults: Object.freeze(gateResults),
      decisionState: row.decision_state as PromotionDecisionState,
      confidence: row.confidence as ConfidenceLevel,
      reasonCode: row.reason_code as PromotionReasonCode,
      reasonDetail: (row.reason_detail as string) ?? null,
      projectedSavingsUsd: row.projected_savings_usd ? Number(row.projected_savings_usd) : null,
      backupDiversityStatus: row.backup_diversity_status as BackupDiversityStatus,
      evaluatedAt: row.evaluated_at as string,
      evaluatedBy: row.evaluated_by as string,
      environment: (row.target_environment as string) ?? "local",
      createdAt: row.created_at as string,
    });
  }
}
