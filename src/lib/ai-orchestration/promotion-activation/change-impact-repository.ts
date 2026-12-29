/**
 * @file change-impact-repository.ts
 * @description Change-impact evidence foundation and point-in-time promotion lineage reconstruction.
 *              Evaluates realized performance against baselines for canonical windows (+15m, +1h, +6h, +24h, +7d).
 *              Preserves distinction between projected and realized metrics (unknown != zero).
 *              Generates rollback recommendation foundation on material regression without auto-execution.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PROJECTED_SAVINGS_TREATED_AS_REALIZED,
  PROJECTED_QUALITY_TREATED_AS_REALIZED,
  CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK,
  COST_PER_SUCCESS_MULTIPLIED_BY_GENERIC_SAMPLE_COUNT,
  POST_CHANGE_ESTIMATE_LABELED_AS_MEASURED,
  REALIZED_SAVINGS_DENOMINATOR_RECONSTRUCTABLE,
  type ChangeImpactWindowType,
  type ChangeImpactStatus,
  type ChangeImpactQualityStatus,
  type AiPortfolioChangeImpact,
  type ChangeImpactEvaluationInput,
  type PointInTimePromotionActivationLineage,
} from "./types";
import { AiPortfolioActivationRequestRepository } from "./activation-request-repository";

interface ChangeImpactRow {
  impact_id: string;
  transition_id: string;
  activation_request_id: string;
  recommendation_id: string;
  previous_portfolio_id: string | null;
  previous_portfolio_version: number | null;
  new_portfolio_id: string;
  new_portfolio_version: number;
  routing_decision_key: string;
  window_type: string;
  window_start: string;
  window_end: string;
  baseline_window_start: string | null;
  baseline_window_end: string | null;
  evaluation_status: string;
  error_rate: number | null;
  schema_failure_rate: number | null;
  latency_p95_ms: number | null;
  fallback_rate: number | null;
  expected_cost_per_success_usd: number | null;
  actual_cost_per_success_usd: number | null;
  projected_savings_usd: number | null;
  realized_savings_usd: number | null;
  actual_quality_score: number | null;
  quality_change: number | null;
  quality_status: string;
  regression_detected: boolean;
  evidence_summary: Record<string, unknown>;
  evaluated_at: string | null;
  created_at: string;
}

export class AiPortfolioChangeImpactRepository {
  private readonly requestRepo: AiPortfolioActivationRequestRepository;

  constructor(private readonly client: SupabaseClient) {
    this.requestRepo = new AiPortfolioActivationRequestRepository(client);
  }

  private mapRow(row: ChangeImpactRow): AiPortfolioChangeImpact {
    return Object.freeze({
      impactId: row.impact_id,
      transitionId: row.transition_id,
      activationRequestId: row.activation_request_id,
      recommendationId: row.recommendation_id,
      previousPortfolioId: row.previous_portfolio_id,
      previousPortfolioVersion: row.previous_portfolio_version,
      newPortfolioId: row.new_portfolio_id,
      newPortfolioVersion: row.new_portfolio_version,
      routingDecisionKey: row.routing_decision_key,
      windowType: row.window_type as ChangeImpactWindowType,
      windowStart: row.window_start,
      windowEnd: row.window_end,
      baselineWindowStart: row.baseline_window_start,
      baselineWindowEnd: row.baseline_window_end,
      evaluationStatus: row.evaluation_status as ChangeImpactStatus,
      errorRate: row.error_rate !== null ? Number(row.error_rate) : null,
      schemaFailureRate: row.schema_failure_rate !== null ? Number(row.schema_failure_rate) : null,
      latencyP95Ms: row.latency_p95_ms !== null ? Number(row.latency_p95_ms) : null,
      fallbackRate: row.fallback_rate !== null ? Number(row.fallback_rate) : null,
      expectedCostPerSuccessUsd: row.expected_cost_per_success_usd !== null ? Number(row.expected_cost_per_success_usd) : null,
      actualCostPerSuccessUsd: row.actual_cost_per_success_usd !== null ? Number(row.actual_cost_per_success_usd) : null,
      projectedSavingsUsd: row.projected_savings_usd !== null ? Number(row.projected_savings_usd) : null,
      realizedSavingsUsd: row.realized_savings_usd !== null ? Number(row.realized_savings_usd) : null,
      actualQualityScore: row.actual_quality_score !== null ? Number(row.actual_quality_score) : null,
      qualityChange: row.quality_change !== null ? Number(row.quality_change) : null,
      qualityStatus: row.quality_status as ChangeImpactQualityStatus,
      regressionDetected: Boolean(row.regression_detected),
      evidenceSummary: row.evidence_summary ?? {},
      evaluatedAt: row.evaluated_at,
      createdAt: row.created_at,
    });
  }

  /**
   * Retrieves all 5 change-impact window records for a given portfolio transition.
   */
  async getChangeImpactsByTransition(
    transitionId: string
  ): Promise<readonly AiPortfolioChangeImpact[]> {
    const { data, error } = await this.client
      .from("ai_portfolio_change_impacts")
      .select("*")
      .eq("transition_id", transitionId)
      .order("created_at", { ascending: true });

    if (error) {
      throw new Error(`FAILED_TO_GET_CHANGE_IMPACTS: ${error.message}`);
    }

    return (data ?? []).map((r) => this.mapRow(r as ChangeImpactRow));
  }

  /**
   * Retrieves a single change-impact record by ID.
   */
  async getChangeImpactById(
    impactId: string
  ): Promise<AiPortfolioChangeImpact | null> {
    const { data, error } = await this.client
      .from("ai_portfolio_change_impacts")
      .select("*")
      .eq("impact_id", impactId)
      .maybeSingle();

    if (error) {
      throw new Error(`FAILED_TO_GET_CHANGE_IMPACT: ${error.message}`);
    }

    return data ? this.mapRow(data as ChangeImpactRow) : null;
  }

  /**
   * Evaluates post-change evidence for a specific time window.
   * Enforces:
   * - PROJECTED_SAVINGS_TREATED_AS_REALIZED = False
   * - PROJECTED_QUALITY_TREATED_AS_REALIZED = False
   * - If baseline missing, realized savings and quality change are UNKNOWN (null, NOT zero).
   * - If regression detected, marks status REGRESSION_DETECTED, but NEVER auto-rolls back.
   */
  async evaluateChangeImpact(
    input: ChangeImpactEvaluationInput
  ): Promise<{
    readonly changeImpact: AiPortfolioChangeImpact;
    readonly rollbackRecommendationFoundation?: {
      readonly proposedReasonCode: "QUALITY_ROLLBACK";
      readonly targetPortfolioId: string;
      readonly regressionSummary: string;
    };
  }> {
    if (PROJECTED_SAVINGS_TREATED_AS_REALIZED) {
      throw new Error("INVARIANT_VIOLATION: Projected savings must NOT be treated as realized.");
    }
    if (PROJECTED_QUALITY_TREATED_AS_REALIZED) {
      throw new Error("INVARIANT_VIOLATION: Projected quality must NOT be treated as realized.");
    }

    const current = await this.getChangeImpactById(input.impactId);
    if (!current) {
      throw new Error(`CHANGE_IMPACT_NOT_FOUND: Record '${input.impactId}' not found.`);
    }

    const minSamples = input.minRequiredSamples ?? 10;
    if (input.sampleCount < minSamples) {
      // Insufficient evidence
      const { data, error } = await this.client
        .from("ai_portfolio_change_impacts")
        .update({
          evaluation_status: "INSUFFICIENT_EVIDENCE",
          evaluated_at: new Date().toISOString(),
          evidence_summary: {
            sampleCount: input.sampleCount,
            minRequiredSamples: minSamples,
            reason: "Sample count below required statistical significance threshold.",
          },
        })
        .eq("impact_id", input.impactId)
        .select()
        .single();

      if (error || !data) {
        throw new Error(`FAILED_TO_UPDATE_CHANGE_IMPACT: ${error?.message}`);
      }

      return { changeImpact: this.mapRow(data as ChangeImpactRow) };
    }

    // Baseline validation: If baseline is not available, realized metrics are UNKNOWN (null, not 0!)
    let realizedSavingsUsd: number | null = null;
    let actualQualityScore: number | null = null;
    let qualityChange: number | null = null;
    let qualityStatus: ChangeImpactQualityStatus = "UNKNOWN";
    let savingsModel: "TOTAL_COST_COMPARISON" | "NORMALIZED_COST_PER_SUCCESS" | "UNKNOWN" = "UNKNOWN";

    if (input.baselineAvailable) {
      if (input.baselineTotalCostUsd != null && input.observedTotalCostUsd != null) {
        // Preferred Form A: TOTAL COST COMPARISON
        // realized_savings_usd = comparable_baseline_total_cost_usd - observed_total_cost_usd
        realizedSavingsUsd = Math.round((input.baselineTotalCostUsd - input.observedTotalCostUsd) * 10000) / 10000;
        savingsModel = "TOTAL_COST_COMPARISON";
      } else if (
        input.baselineCostPerSuccessUsd != null &&
        input.observedCostPerSuccessUsd != null &&
        input.successfulUsableResultCount != null &&
        input.successfulUsableResultCount > 0
      ) {
        // Preferred Form B: NORMALIZED COST-PER-SUCCESS COMPARISON
        // Multiplied ONLY by comparable_successful_usable_result_count (never generic sample/attempt count!)
        const savingsPerSuccess = input.baselineCostPerSuccessUsd - input.observedCostPerSuccessUsd;
        realizedSavingsUsd = Math.round(savingsPerSuccess * input.successfulUsableResultCount * 10000) / 10000;
        savingsModel = "NORMALIZED_COST_PER_SUCCESS";
      }
      // If only cost per success is available without successfulUsableResultCount, or baseline missing,
      // realizedSavingsUsd remains null (UNKNOWN). Generic sample count is NEVER multiplied!
    }

    if (
      input.baselineAvailable &&
      input.baselineQualityScore !== undefined &&
      input.observedQualityScore !== undefined
    ) {
      actualQualityScore = input.observedQualityScore;
      qualityChange = input.observedQualityScore - input.baselineQualityScore;
      if (qualityChange > 0.005) {
        qualityStatus = "IMPROVED";
      } else if (qualityChange < -0.005) {
        qualityStatus = "DEGRADED";
      } else {
        qualityStatus = "UNCHANGED";
      }
    }

    // Check for material regressions
    let regressionDetected = false;
    const regressionReasons: string[] = [];

    // Error regression check
    if (
      input.baselineAvailable &&
      input.baselineErrorRate !== undefined &&
      input.observedErrorRate !== undefined
    ) {
      const allowedErrorRatio = input.errorRegressionThresholdRatio ?? 1.5;
      if (input.observedErrorRate > input.baselineErrorRate * allowedErrorRatio && input.observedErrorRate > 0.05) {
        regressionDetected = true;
        regressionReasons.push(
          `Error rate increased from ${(input.baselineErrorRate * 100).toFixed(1)}% to ${(input.observedErrorRate * 100).toFixed(1)}% (ratio: ${(input.observedErrorRate / input.baselineErrorRate).toFixed(2)}x).`
        );
      }
    }

    // Latency regression check
    if (
      input.baselineAvailable &&
      input.baselineLatencyP95Ms !== undefined &&
      input.observedLatencyP95Ms !== undefined
    ) {
      const allowedLatencyRatio = input.latencyRegressionThresholdRatio ?? 1.35;
      if (input.observedLatencyP95Ms > input.baselineLatencyP95Ms * allowedLatencyRatio) {
        regressionDetected = true;
        regressionReasons.push(
          `P95 latency degraded from ${input.baselineLatencyP95Ms}ms to ${input.observedLatencyP95Ms}ms.`
        );
      }
    }

    // Quality degradation check
    if (qualityStatus === "DEGRADED") {
      const allowedQualityDrop = input.qualityDegradationThreshold ?? 0.05;
      if (qualityChange !== null && qualityChange < -allowedQualityDrop) {
        regressionDetected = true;
        regressionReasons.push(
          `Quality score degraded by ${Math.abs(qualityChange).toFixed(4)} points beyond allowed threshold ${allowedQualityDrop}.`
        );
      }
    }

    // PROFEA-944: sin linea base no hay con que comparar, asi que no se declara saludable.
    const evaluationStatus: ChangeImpactStatus = regressionDetected
      ? "REGRESSION_DETECTED"
      : input.baselineAvailable
      ? "HEALTHY"
      : "INSUFFICIENT_EVIDENCE";

    const { data, error } = await this.client
      .from("ai_portfolio_change_impacts")
      .update({
        evaluation_status: evaluationStatus,
        error_rate: input.observedErrorRate ?? null,
        schema_failure_rate: input.observedSchemaFailureRate ?? null,
        latency_p95_ms: input.observedLatencyP95Ms ?? null,
        fallback_rate: input.observedFallbackRate ?? null,
        actual_cost_per_success_usd: input.observedCostPerSuccessUsd ?? null,
        realized_savings_usd: realizedSavingsUsd,
        actual_quality_score: actualQualityScore,
        quality_change: qualityChange,
        quality_status: qualityStatus,
        regression_detected: regressionDetected,
        evidence_summary: {
          sampleCount: input.sampleCount,
          attemptCount: input.attemptCount ?? input.sampleCount,
          successfulUsableResultCount: input.successfulUsableResultCount ?? null,
          fallbackCount: input.fallbackCount ?? null,
          retryCount: input.retryCount ?? null,
          baselineAttemptCount: input.baselineAttemptCount ?? null,
          baselineSuccessfulUsableResultCount: input.baselineSuccessfulUsableResultCount ?? null,
          baselineTotalCostUsd: input.baselineTotalCostUsd ?? null,
          observedTotalCostUsd: input.observedTotalCostUsd ?? null,
          costProvenance: input.costProvenance ?? "UNKNOWN",
          savingsModel,
          costPerSuccessMultipliedByGenericSampleCount: COST_PER_SUCCESS_MULTIPLIED_BY_GENERIC_SAMPLE_COUNT,
          postChangeEstimateLabeledAsMeasured: POST_CHANGE_ESTIMATE_LABELED_AS_MEASURED,
          denominatorReconstructable: REALIZED_SAVINGS_DENOMINATOR_RECONSTRUCTABLE,
          baselineAvailable: input.baselineAvailable,
          regressionDetected,
          regressionReasons,
          evaluatedBy: input.evaluatedBy,
        },
        evaluated_at: new Date().toISOString(),
      })
      .eq("impact_id", input.impactId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`FAILED_TO_UPDATE_CHANGE_IMPACT: ${error?.message}`);
    }

    const mapped = this.mapRow(data as ChangeImpactRow);

    // If material regression detected, create rollback recommendation foundation
    // But NEVER auto-execute permanent rollback (CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK = False)
    let rollbackRecommendationFoundation: {
      proposedReasonCode: "QUALITY_ROLLBACK";
      targetPortfolioId: string;
      regressionSummary: string;
    } | undefined;

    if (regressionDetected && current.previousPortfolioId) {
      if (CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK) {
        throw new Error("INVARIANT_VIOLATION: Automatic permanent rollback is strictly prohibited.");
      }

      rollbackRecommendationFoundation = {
        proposedReasonCode: "QUALITY_ROLLBACK",
        targetPortfolioId: current.previousPortfolioId,
        regressionSummary: regressionReasons.join("; "),
      };
    }

    return {
      changeImpact: mapped,
      rollbackRecommendationFoundation,
    };
  }

  /**
   * Reconstructs point-in-time promotion activation lineage:
   * "Why did portfolio P2 replace P1 at timestamp T?"
   */
  async reconstructPointInTimeLineage(
    transitionId: string
  ): Promise<PointInTimePromotionActivationLineage> {
    // 1. Fetch Transition
    const { data: transition, error: transErr } = await this.client
      .from("ai_portfolio_transitions")
      .select("*")
      .eq("transition_id", transitionId)
      .single();

    if (transErr || !transition) {
      throw new Error(`TRANSITION_NOT_FOUND: Transition '${transitionId}' not found.`);
    }

    // 2. Fetch Activation Request
    const activationRequestId = transition.activation_request_id;
    if (!activationRequestId) {
      throw new Error(
        `NO_ACTIVATION_REQUEST_LINK: Transition '${transitionId}' does not have a linked activation request.`
      );
    }

    const activationRequest = await this.requestRepo.getActivationRequest(activationRequestId);
    if (!activationRequest) {
      throw new Error(`ACTIVATION_REQUEST_NOT_FOUND: Request '${activationRequestId}' not found.`);
    }

    // 3. Fetch Recommendation
    const { data: recommendation } = await this.client
      .from("ai_model_recommendations")
      .select("*")
      .eq("recommendation_id", activationRequest.recommendationId)
      .maybeSingle();

    // 4. Fetch Promotion Guard Evaluation
    const { data: evaluation } = await this.client
      .from("ai_model_promotion_guard_evaluations")
      .select("*")
      .eq("evaluation_id", activationRequest.promotionGuardEvaluationId)
      .maybeSingle();

    // 5. Fetch Policy
    const { data: policy } = await this.client
      .from("ai_model_promotion_policies")
      .select("*")
      .eq("promotion_policy_id", activationRequest.promotionPolicyId)
      .maybeSingle();

    // 6. Fetch Canary Evidence
    const { data: canary } = await this.client
      .from("ai_model_canary_evidence")
      .select("*")
      .eq("canary_id", activationRequest.canaryId)
      .maybeSingle();

    // 7. Fetch Change Impacts
    const changeImpacts = await this.getChangeImpactsByTransition(transitionId);

    // 8. Construct structured Spanish explainability summary
    const spanishExplanation =
      `Cambio a portafolio ${transition.new_active_portfolio_id} ejecutado el ${transition.activated_at} ` +
      `reemplazando a ${transition.previous_active_portfolio_id ?? "ninguno (bootstrap)"} con motivo '${transition.reason_code}'. ` +
      `Aprobado por el administrador ${activationRequest.approvedBy ?? "N/A"} el ${activationRequest.approvedAt ?? "N/A"} ` +
      `bajo la política de promoción v${activationRequest.policyVersion} y evidencia de canary ${activationRequest.canaryId}.`;

    return Object.freeze({
      activationRequest,
      recommendation: recommendation ?? {},
      promotionGuardEvaluation: evaluation ?? {},
      promotionPolicy: policy ?? {},
      canaryEvidence: canary ?? {},
      transition,
      changeImpacts,
      explainabilitySummary: {
        spanishExplanation,
        approvedBy: activationRequest.approvedBy ?? "",
        approvedAt: activationRequest.approvedAt ?? "",
        executedBy: activationRequest.executedBy ?? transition.actor_id,
        executedAt: activationRequest.executedAt ?? transition.activated_at,
        previousChampion: transition.previous_active_portfolio_id ?? "",
        newChampion: transition.new_active_portfolio_id,
        reasonCode: transition.reason_code,
      },
    });
  }
}
