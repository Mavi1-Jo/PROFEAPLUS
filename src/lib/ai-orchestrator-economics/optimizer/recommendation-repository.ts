/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
 * Recommendation Persistence Repository
 *
 * Append-only repository for model recommendations.
 * SINGLE CANONICAL RECOMMENDATION AUTHORITY: public.ai_model_recommendations
 *
 * Supports:
 * - Scorecard recommendations (pilot / benchmark)
 * - Governed Promotion Guard recommendations (production / champion promotion)
 * - DB-enforced idempotency, concurrency safety, and superseding prior recommendations.
 * - Exact FK binding to Promotion Guard evaluation, champion portfolio, canary evidence, and MP05 price snapshot.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import type { RoutingKeyScorecard } from "../benchmark/scorecard-engine";
import { CANONICAL_ACTIVE_OPTIMIZER_POLICY, type OptimizerPolicy } from "./policy";
import type { PromotionGuardEvaluation } from "@/lib/ai-orchestration/promotion-guard/types";

export interface PersistedRecommendation {
  readonly recommendationId: string;
  readonly routingDecisionKey: string;
  readonly recommendedCandidateId: string | null;
  readonly recommendedRegistryVersionId: string | null;
  readonly sourceEvaluationGroupId?: string | null;
  readonly sourceBenchmarkRunId?: string | null;
  readonly promotionGuardEvaluationId?: string | null;
  readonly championPortfolioId?: string | null;
  readonly championCandidateId?: string | null;
  readonly challengerCandidateId?: string | null;
  readonly canaryEvidenceId?: string | null;
  readonly promotionPolicyId?: string | null;
  readonly promotionPolicyVersion?: number | null;
  readonly priceSnapshotId?: string | null;
  readonly optimizerPolicyVersion: number;
  readonly optimizerPolicySnapshot: OptimizerPolicy | Readonly<Record<string, unknown>>;
  readonly recommendationStatus: string;
  readonly hardGateResults: Readonly<Record<string, unknown>>;
  readonly qualityEvidence: Readonly<Record<string, unknown>>;
  readonly reliabilityEvidence: Readonly<Record<string, unknown>>;
  readonly costEvidence: Readonly<Record<string, unknown>>;
  readonly latencyEvidence: Readonly<Record<string, unknown>>;
  readonly evidenceScope: string;
  readonly evidenceSufficiencyStatus: string;
  readonly recommendationReason: string;
  readonly supersedesRecommendationId: string | null;
  readonly createdAt: string;
}

export class RecommendationRepository {
  private readonly client: SupabaseClient;

  constructor(client?: SupabaseClient) {
    this.client = client ?? createServiceClient();
  }

  /**
   * Persists a canonical recommendation resulting from a Promotion Guard evaluation.
   * Single Canonical Recommendation Authority: ai_model_recommendations
   */
  async persistPromotionRecommendation(input: {
    readonly evaluation: PromotionGuardEvaluation;
    readonly canaryEvidenceId?: string | null;
    readonly priceSnapshotId?: string | null;
    readonly supersedesRecommendationId?: string | null;
  }): Promise<PersistedRecommendation> {
    const { evaluation } = input;
    const nowIso = new Date().toISOString();

    const insertPayload: Record<string, unknown> = {
      routing_decision_key: evaluation.routingDecisionKey,
      recommended_candidate_id: evaluation.challenger.candidateId,
      recommended_registry_version_id: evaluation.challenger.registryVersionId,
      source_evaluation_group_id: evaluation.evaluationGroupId ?? null,
      source_benchmark_run_id: null,
      promotion_guard_evaluation_id: evaluation.evaluationId,
      champion_portfolio_id: evaluation.champion.portfolioId,
      champion_candidate_id: evaluation.champion.candidateId,
      challenger_candidate_id: evaluation.challenger.candidateId,
      canary_evidence_id: input.canaryEvidenceId ?? evaluation.canaryId ?? null,
      promotion_policy_id: evaluation.promotionPolicyId ?? null,
      promotion_policy_version: evaluation.policyVersion,
      price_snapshot_id: input.priceSnapshotId ?? evaluation.priceSnapshotId ?? null,
      optimizer_policy_version: evaluation.policyVersion,
      optimizer_policy_snapshot: evaluation.promotionPolicySnapshot ?? {},
      recommendation_status:
        evaluation.decisionState === "PROMOTION_READY"
          ? "RECOMMEND"
          : evaluation.decisionState === "REJECTED"
            ? "NO_RECOMMENDATION_FAILED_HARD_GATES"
            : "NO_RECOMMENDATION_INSUFFICIENT_EVIDENCE",
      hard_gate_results: evaluation.gateResults,
      quality_evidence: evaluation.gateResults.QUALITY_PASS ? { gate: evaluation.gateResults.QUALITY_PASS } : {},
      reliability_evidence: evaluation.gateResults.RELIABILITY_PASS ? { gate: evaluation.gateResults.RELIABILITY_PASS } : {},
      cost_evidence: evaluation.gateResults.ECONOMICS_PASS ? { gate: evaluation.gateResults.ECONOMICS_PASS } : {},
      latency_evidence: evaluation.gateResults.LATENCY_PASS ? { gate: evaluation.gateResults.LATENCY_PASS } : {},
      evidence_scope: "PROMOTION_GUARD",
      evidence_sufficiency_status: evaluation.decisionState === "PROMOTION_READY" ? "SUFFICIENT_FOR_PROMOTION" : "INSUFFICIENT",
      recommendation_reason: evaluation.reasonCode,
      supersedes_recommendation_id: input.supersedesRecommendationId ?? null,
      created_at: nowIso,
    };

    const { data, error } = await this.client
      .from("ai_model_recommendations")
      .insert(insertPayload)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to persist promotion recommendation: ${error?.message ?? "unknown error"}`);
    }

    return this.mapRow(data);
  }

  /**
   * Persists a recommendation resulting from a routing scorecard.
   * Ensures DB-enforced atomic idempotency for (routing_key, source_evaluation_group_id / benchmark_run_id, policy_version).
   */
  async persistScorecardRecommendation(input: {
    readonly scorecard: RoutingKeyScorecard;
    readonly sourceEvaluationGroupId?: string;
    readonly sourceBenchmarkRunId?: string;
    readonly policy?: OptimizerPolicy;
    readonly candidateIdMap?: Readonly<Record<string, { candidateId: string; registryVersionId: string }>>;
  }): Promise<PersistedRecommendation> {
    const policy = input.policy ?? CANONICAL_ACTIVE_OPTIMIZER_POLICY;
    const { scorecard, sourceEvaluationGroupId, sourceBenchmarkRunId, candidateIdMap } = input;

    // 1. Fast check for existing identical recommendation (idempotency)
    let query = this.client
      .from("ai_model_recommendations")
      .select()
      .eq("routing_decision_key", scorecard.routing_decision_key)
      .eq("optimizer_policy_version", policy.policyVersion);

    if (sourceEvaluationGroupId) {
      query = query.eq("source_evaluation_group_id", sourceEvaluationGroupId);
    } else if (sourceBenchmarkRunId) {
      query = query.eq("source_benchmark_run_id", sourceBenchmarkRunId);
    }

    const { data: existing } = await query.maybeSingle();

    if (existing) {
      return this.mapRow(existing);
    }

    // 2. Check for previous recommendation to supersede
    const { data: previous } = await this.client
      .from("ai_model_recommendations")
      .select("recommendation_id")
      .eq("routing_decision_key", scorecard.routing_decision_key)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const recommendedModelId = scorecard.recommended_model_id;
    const modelInfo = recommendedModelId && candidateIdMap ? candidateIdMap[recommendedModelId] : null;
    const winnerScore = scorecard.candidates.find((c) => c.model_id === recommendedModelId);

    const insertPayload: Record<string, unknown> = {
      routing_decision_key: scorecard.routing_decision_key,
      recommended_candidate_id: modelInfo?.candidateId ?? null,
      recommended_registry_version_id: modelInfo?.registryVersionId ?? null,
      source_evaluation_group_id: sourceEvaluationGroupId ?? null,
      source_benchmark_run_id: sourceBenchmarkRunId ?? (sourceEvaluationGroupId ? null : "legacy_run"),
      optimizer_policy_version: policy.policyVersion,
      optimizer_policy_snapshot: policy,
      recommendation_status: scorecard.recommendation_status,
      hard_gate_results: {
        candidates: scorecard.candidates.map((c) => ({
          model_id: c.model_id,
          hard_gate_pass: c.hard_gate_pass,
          results: c.hard_gate_results,
          failures: c.hard_gate_failures,
        })),
      },
      quality_evidence: {
        candidates: scorecard.candidates.map((c) => ({
          model_id: c.model_id,
          evaluated_count: c.evaluated_count,
          pass_count: c.deterministic_pass_count,
          quality_rate: c.quality_pass_rate_on_evaluated,
        })),
      },
      reliability_evidence: {
        candidates: scorecard.candidates.map((c) => ({
          model_id: c.model_id,
          attempts: c.attempts,
          success_count: c.provider_success_count,
          reliability_rate: c.reliability_rate,
        })),
      },
      cost_evidence: {
        candidates: scorecard.candidates.map((c) => ({
          model_id: c.model_id,
          estimated_cost_usd: c.estimated_cost_usd,
          cost_per_successful_case: c.cost_per_successful_evaluated_case,
        })),
      },
      latency_evidence: {
        candidates: scorecard.candidates.map((c) => ({
          model_id: c.model_id,
          latency_p50_ms: c.latency_p50_ms,
          latency_p95_ms: c.latency_p95_ms,
        })),
      },
      evidence_scope: "PILOT",
      evidence_sufficiency_status: winnerScore?.evidence_sufficiency_status ?? "SUFFICIENT_FOR_PILOT",
      recommendation_reason: scorecard.recommendation_reason,
      supersedes_recommendation_id: previous?.recommendation_id ?? null,
    };

    const { data, error } = await this.client
      .from("ai_model_recommendations")
      .insert(insertPayload)
      .select()
      .single();

    if (error) {
      // Concurrency safety (B11): If concurrent insert lost the race on unique index, re-fetch the winner
      if (error.message.includes("duplicate key") || error.code === "23505") {
        let winningQuery = this.client
          .from("ai_model_recommendations")
          .select()
          .eq("routing_decision_key", scorecard.routing_decision_key)
          .eq("optimizer_policy_version", policy.policyVersion);

        if (sourceEvaluationGroupId) {
          winningQuery = winningQuery.eq("source_evaluation_group_id", sourceEvaluationGroupId);
        } else if (sourceBenchmarkRunId) {
          winningQuery = winningQuery.eq("source_benchmark_run_id", sourceBenchmarkRunId);
        }

        const { data: winning } = await winningQuery.single();

        if (winning) {
          return this.mapRow(winning);
        }
      }
      throw new Error(`Failed to persist recommendation: ${error.message}`);
    }

    if (!data) {
      throw new Error("Failed to persist recommendation: No data returned from insert");
    }

    return this.mapRow(data);
  }

  /**
   * Retrieves the latest active recommendation for a routing key.
   */
  async getLatestRecommendation(routingDecisionKey: string): Promise<PersistedRecommendation | null> {
    const { data, error } = await this.client
      .from("ai_model_recommendations")
      .select()
      .eq("routing_decision_key", routingDecisionKey)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;
    return this.mapRow(data);
  }

  /**
   * Retrieves recommendation by exact Promotion Guard evaluation ID.
   */
  async getRecommendationByEvaluationId(evaluationId: string): Promise<PersistedRecommendation | null> {
    const { data, error } = await this.client
      .from("ai_model_recommendations")
      .select()
      .eq("promotion_guard_evaluation_id", evaluationId)
      .maybeSingle();

    if (error || !data) return null;
    return this.mapRow(data);
  }

  private mapRow(row: Record<string, unknown>): PersistedRecommendation {
    return Object.freeze({
      recommendationId: row.recommendation_id as string,
      routingDecisionKey: row.routing_decision_key as string,
      recommendedCandidateId: (row.recommended_candidate_id as string) ?? null,
      recommendedRegistryVersionId: (row.recommended_registry_version_id as string) ?? null,
      sourceEvaluationGroupId: (row.source_evaluation_group_id as string) ?? null,
      sourceBenchmarkRunId: (row.source_benchmark_run_id as string) ?? null,
      promotionGuardEvaluationId: (row.promotion_guard_evaluation_id as string) ?? null,
      championPortfolioId: (row.champion_portfolio_id as string) ?? null,
      championCandidateId: (row.champion_candidate_id as string) ?? null,
      challengerCandidateId: (row.challenger_candidate_id as string) ?? null,
      canaryEvidenceId: (row.canary_evidence_id as string) ?? null,
      promotionPolicyId: (row.promotion_policy_id as string) ?? null,
      promotionPolicyVersion: (row.promotion_policy_version as number) ?? null,
      priceSnapshotId: (row.price_snapshot_id as string) ?? null,
      optimizerPolicyVersion: row.optimizer_policy_version as number,
      optimizerPolicySnapshot: Object.freeze(row.optimizer_policy_snapshot as OptimizerPolicy),
      recommendationStatus: row.recommendation_status as PersistedRecommendation["recommendationStatus"],
      hardGateResults: Object.freeze((row.hard_gate_results as Record<string, unknown>) ?? {}),
      qualityEvidence: Object.freeze((row.quality_evidence as Record<string, unknown>) ?? {}),
      reliabilityEvidence: Object.freeze((row.reliability_evidence as Record<string, unknown>) ?? {}),
      costEvidence: Object.freeze((row.cost_evidence as Record<string, unknown>) ?? {}),
      latencyEvidence: Object.freeze((row.latency_evidence as Record<string, unknown>) ?? {}),
      evidenceScope: row.evidence_scope as PersistedRecommendation["evidenceScope"],
      evidenceSufficiencyStatus: row.evidence_sufficiency_status as PersistedRecommendation["evidenceSufficiencyStatus"],
      recommendationReason: row.recommendation_reason as string,
      supersedesRecommendationId: (row.supersedes_recommendation_id as string) ?? null,
      createdAt: row.created_at as string,
    });
  }
}
