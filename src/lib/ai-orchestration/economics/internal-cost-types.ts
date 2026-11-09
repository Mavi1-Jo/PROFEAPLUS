/**
 * PROFE A+ — AI ORCHESTRATION (AIORCH-MP05)
 * Internal Cost Ledger, Self-Budget & ROI Foundation Types
 *
 * Immutable append-only ledger for AIORCH internal operational costs,
 * transport-agnostic budget breaker, FX conversion provenance, and ROI semantics.
 */

export type AiOrchInternalCostCategory =
  | "MARKET_DISCOVERY"
  | "HEALTH_PROBE"
  | "BENCHMARK"
  | "SHADOW"
  | "CHALLENGER_EVALUATION"
  | "CONTROL_PLANE"
  | "ATTRIBUTABLE_INFRA"
  | "OTHER_TYPED_INTERNAL";

export type CogsProvenance =
  | "DIRECT_MEASURED"
  | "CONFIGURED_ESTIMATE"
  | "ALLOCATED_ESTIMATE"
  | "UNKNOWN";

export type SelfBudgetState = "OK" | "WARNING" | "EXHAUSTED" | "UNKNOWN";

export interface AiInternalCostEvent {
  readonly eventId: string;
  readonly costCategory: AiOrchInternalCostCategory;
  readonly environment: string;
  readonly operationRef: string | null;
  readonly provider: string | null;
  readonly modelId: string | null;
  readonly transport: string | null;
  readonly inferenceProvider: string | null;
  readonly amount: number;
  readonly currency: string;
  readonly normalizedUsdAmount: number | null;
  readonly costProvenance: CogsProvenance;
  readonly fxRate: number | null;
  readonly fxSource: string | null;
  readonly fxObservedAt: string | null;
  readonly priceSnapshotId: string | null;
  readonly occurredAt: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

export interface RecordInternalCostEventInput {
  readonly costCategory: AiOrchInternalCostCategory;
  readonly environment?: string;
  readonly operationRef?: string | null;
  readonly provider?: string | null;
  readonly modelId?: string | null;
  readonly transport?: string | null;
  readonly inferenceProvider?: string | null;
  readonly amount: number;
  readonly currency?: string;
  readonly normalizedUsdAmount?: number | null;
  readonly costProvenance: CogsProvenance;
  readonly fxRate?: number | null;
  readonly fxSource?: string | null;
  readonly fxObservedAt?: string | null;
  readonly priceSnapshotId?: string | null;
  readonly occurredAt?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface SelfBudgetPolicy {
  readonly policyId: string;
  readonly environment: string;
  readonly monthlyBudgetUsd: number;
  readonly warningThresholdPct: number;
  readonly effectiveFrom: string;
}

export interface AiOrchSelfBudgetEvaluation {
  readonly environment: string;
  readonly monthlyBudgetUsd: number | null;
  readonly policyConfigured: boolean;
  readonly measuredSpendUsd: number;
  readonly estimatedSpendUsd: number;
  readonly totalSpendUsd: number;
  readonly remainingBudgetUsd: number | null;
  readonly hasUnknownCosts: boolean;
  readonly budgetState: SelfBudgetState;
  readonly isOptimizationAllowed: boolean;
  readonly isProductTrafficAffected: false; // Invariant: teacher traffic NEVER disabled by self-budget
  readonly isPassiveHealthDisabled: false; // Invariant: core passive health NEVER disabled by self-budget
}

export interface SavingsComparisonInput {
  readonly baselinePortfolioVersion: number;
  readonly currentPortfolioVersion: number;
  readonly measurementWindowStart: string;
  readonly measurementWindowEnd: string;
  readonly comparablePopulationCount: number;
  readonly baselineTotalCostUsd: number;
  readonly currentTotalCostUsd: number;
  readonly isComparable: boolean;
}

export interface AiOrchRoiComputationResult {
  readonly aiOrchSelfCostUsd: number | null;
  readonly savingsGeneratedUsd: number | "UNKNOWN";
  readonly netAiOrchBenefitUsd: number | "UNKNOWN";
  readonly roi: number | "NOT_APPLICABLE_ZERO_COST" | "UNKNOWN";
  readonly confidence: "HIGH" | "MEDIUM" | "LOW" | "UNKNOWN";
  readonly semanticState: string;
  readonly reason: string;
}
