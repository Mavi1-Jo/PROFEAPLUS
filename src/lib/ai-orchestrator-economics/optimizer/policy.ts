/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
 * Versioned Optimizer & Scorecard Policy
 *
 * Configurable thresholds, multi-dimensional ranking weights, and evaluation cadence.
 * Invariant: Zero magic numbers or hardcoded weights embedded in algorithm code.
 */

export type OptimizerCadence = "daily" | "weekly" | "biweekly" | "monthly";

export interface OptimizerBudgetPolicy {
  readonly maxEstimatedCostUsd: number;
  readonly maxTokens: number;
  readonly maxDispatches: number;
}

export interface OptimizerRankingWeights {
  readonly qualityWeight: number;
  readonly reliabilityWeight: number;
  readonly latencyWeight: number;
  readonly costWeight: number;
}

export interface OptimizerPolicy {
  readonly policyVersion: number;
  readonly effectiveFrom: string;
  readonly qualityGateMinimum: number;
  readonly reliabilityGateMinimum: number;
  readonly minimumEvidenceAttempts: number;
  readonly minimumEvaluatedResponses: number;
  readonly rankingWeights: OptimizerRankingWeights;
  readonly latencyNormalizationTargetMs: number;
  readonly costNormalizationTargetUsd: number;
  readonly evaluationCadence: OptimizerCadence;
  readonly budgetPolicy: OptimizerBudgetPolicy;
}

export const DEFAULT_OPTIMIZER_POLICY_V1: OptimizerPolicy = Object.freeze({
  policyVersion: 1,
  effectiveFrom: "2026-09-07T00:00:00.000Z",
  qualityGateMinimum: 0.60,
  reliabilityGateMinimum: 0.60,
  minimumEvidenceAttempts: 3,
  minimumEvaluatedResponses: 2,
  rankingWeights: Object.freeze({
    qualityWeight: 0.40,
    reliabilityWeight: 0.30,
    latencyWeight: 0.15,
    costWeight: 0.15,
  }),
  latencyNormalizationTargetMs: 5000,
  costNormalizationTargetUsd: 0.05,
  evaluationCadence: "weekly",
  budgetPolicy: Object.freeze({
    maxEstimatedCostUsd: 0.50,
    maxTokens: 200000,
    maxDispatches: 27,
  }),
});

export const DEFAULT_OPTIMIZER_POLICY_V2: OptimizerPolicy = Object.freeze({
  policyVersion: 2,
  effectiveFrom: "2026-09-07T21:00:00.000Z",
  qualityGateMinimum: 0.70,
  reliabilityGateMinimum: 0.70,
  minimumEvidenceAttempts: 3,
  minimumEvaluatedResponses: 2,
  rankingWeights: Object.freeze({
    qualityWeight: 0.45,
    reliabilityWeight: 0.25,
    latencyWeight: 0.15,
    costWeight: 0.15,
  }),
  latencyNormalizationTargetMs: 5000,
  costNormalizationTargetUsd: 0.05,
  evaluationCadence: "weekly",
  budgetPolicy: Object.freeze({
    maxEstimatedCostUsd: 0.50,
    maxTokens: 200000,
    maxDispatches: 27,
  }),
});

export const DEFAULT_OPTIMIZER_POLICY_V3: OptimizerPolicy = Object.freeze({
  policyVersion: 3,
  effectiveFrom: "2026-09-08T00:00:00.000Z",
  qualityGateMinimum: 0.60,
  reliabilityGateMinimum: 0.60,
  minimumEvidenceAttempts: 3,
  minimumEvaluatedResponses: 2,
  rankingWeights: Object.freeze({
    qualityWeight: 0.40,
    reliabilityWeight: 0.30,
    latencyWeight: 0.15,
    costWeight: 0.15,
  }),
  latencyNormalizationTargetMs: 5000,
  costNormalizationTargetUsd: 0.05,
  evaluationCadence: "weekly",
  budgetPolicy: Object.freeze({
    maxEstimatedCostUsd: 0.50,
    maxTokens: 200000,
    maxDispatches: 27,
  }),
});

/**
 * Single authoritative active default optimizer policy (Section 15).
 */
export const CANONICAL_ACTIVE_OPTIMIZER_POLICY: OptimizerPolicy = DEFAULT_OPTIMIZER_POLICY_V3;
