/**
 * @file types.ts
 * @description MP07: Governed Promotion Activation + Atomic Control-Plane Execution
 *              + Change-Impact / Rollback Evidence Foundation Types & Governance Constants.
 */

import type {
  PortfolioEnvironment,
  PermanentPortfolioTransitionReason,
} from "../../ai-orchestrator-economics/portfolio/types";

// =============================================================================
// GOVERNANCE INVARIANTS & CONSTANTS
// =============================================================================

export const ONE_CANONICAL_PERMANENT_PROMOTION_EXECUTOR = true as const;
export const PRODUCT_MODULE_DIRECT_PORTFOLIO_PROMOTION_ALLOWED = false as const;
export const RECOMMENDATION_AUTOMATICALLY_AUTHORIZES_ACTIVATION = false as const;
export { PROMOTION_READY_AUTO_ACTIVATES } from "../promotion-guard/promotion-guard-evaluator";
export const APPROVED_REQUEST_AUTOMATICALLY_EXECUTES = false as const;
export const PERMANENT_PROMOTION_REQUIRES_HUMAN_APPROVAL = true as const;
export const TEACHER_CAN_APPROVE_PROMOTION = false as const;
export const INVALID_ADMIN_CAN_APPROVE_PROMOTION = false as const;
export const APPROVAL_PROVENANCE_RECONSTRUCTABLE = true as const;
export const EXECUTION_REVALIDATES_CURRENT_TRUTH = true as const;
export const OLD_APPROVAL_CAN_BYPASS_CURRENT_STALENESS = false as const;
export const PERMANENT_ACTIVATION_USES_EXPECTED_CHAMPION_CAS = true as const;
export const STALE_CHAMPION_ACTIVATION_ALLOWED = false as const;
export const CONCURRENT_PERMANENT_PROMOTIONS_BOTH_SUCCEED = false as const;
export const LOST_PROMOTION_RACE_AUTO_REBASE_ALLOWED = false as const;
export const PERMANENT_PROMOTION_TRANSACTION_ATOMIC = true as const;
export const PARTIAL_ACTIVATION_STATE_ALLOWED = false as const;
export const ACTIVATION_REQUEST_AT_MOST_ONCE = true as const;
export const PERMANENT_TRANSITION_AUTHORITY_REMAINS_MP03 = true as const;
export const ACTIVATION_TO_TRANSITION_PROVENANCE_RECONSTRUCTABLE = true as const;
export const SAFE_MODE_BLOCKS_NORMAL_PERMANENT_PROMOTION = true as const;
export const SAFE_MODE_BLOCKS_TEMPORARY_HEALTH_FAILOVER = false as const;
export const PORTFOLIO_FREEZE_BLOCKS_PERMANENT_PROMOTION = true as const;
export const NORMAL_PROMOTION_BYPASSES_CONFLICTING_EMERGENCY_OVERRIDE = false as const;
export const HISTORICAL_PRIVACY_PASS_CAN_BYPASS_CURRENT_PRIVACY = false as const;
export const STALE_CANARY_CAN_ACTIVATE = false as const;
export const MANUAL_IMPORTED_CANARY_CAN_ACTIVATE_PRODUCTION = false as const;
export const SYNTHETIC_CANARY_CAN_ACTIVATE_PRODUCTION = false as const;
export const OLD_APPROVED_REQUEST_CAN_BYPASS_POLICY_DRIFT = false as const;
export const MP07_PRODUCTION_EXECUTOR_ENABLED = false as const;
export const MP07_STAGING_EXECUTOR_ENABLED = false as const;
export const MP07_REAL_PRODUCTION_PROMOTIONS_EXECUTED = 0 as const;
export const MP07_REAL_STAGING_PROMOTIONS_EXECUTED = 0 as const;
export const CHANGE_IMPACT_SCHEDULER_ENABLED = false as const;
export const PROJECTED_SAVINGS_TREATED_AS_REALIZED = false as const;
export const PROJECTED_QUALITY_TREATED_AS_REALIZED = false as const;
export const CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK = false as const;
export const POINT_IN_TIME_PROMOTION_ACTIVATION_RECONSTRUCTION = true as const;

// Attempt 2 Canonical Sentinels & Invariants
export const PROMOTION_CRITICAL_PRECONDITIONS_ATOMIC_WITH_ACTIVATION = true as const;
export const CALLER_SUPPLIED_PREVALIDATED_BOOLEAN_IS_ACTIVATION_AUTHORITY = false as const;
export const ACTIVATION_EXPIRY_CHECKS_USE_DATABASE_TIME = true as const;
export const FAILED_ATOMIC_REVALIDATION_PARTIAL_ACTIVATION_ALLOWED = false as const;
export const ACTIVATION_USES_CANONICAL_MP06_RECOMMENDATION_STALENESS = true as const;
export const HISTORICAL_RECOMMENDATION_STATUS_IS_CURRENT_ACTIONABILITY = false as const;
export const MP07_STALENESS_IS_STRICTER_OR_EQUAL_TO_MP06 = true as const;
export const TARGET_PORTFOLIO_BINDS_RECOMMENDED_CHALLENGER = true as const;
export const TARGET_PORTFOLIO_MATCH_USES_CANONICAL_IDS = true as const;
export const TARGET_PORTFOLIO_BINDING_TOCTOU_ALLOWED = false as const;
export const MALFORMED_TARGET_PORTFOLIO_CAN_ACTIVATE = false as const;
export const COST_PER_SUCCESS_MULTIPLIED_BY_GENERIC_SAMPLE_COUNT = false as const;
export const POST_CHANGE_ESTIMATE_LABELED_AS_MEASURED = false as const;
export const REALIZED_SAVINGS_DENOMINATOR_RECONSTRUCTABLE = true as const;
export const TEACHER_CAN_DIRECTLY_EXECUTE_PROMOTION_RPC = false as const;
export const PROMOTION_RPC_SEARCH_PATH_SAFE = true as const;
export const PROMOTION_RPC_EXECUTE_PRIVILEGES_LEAST_PRIVILEGE = true as const;

// Attempt 3 Canonical Sentinels & Invariants
export const PROMOTION_MUTABLE_AUTHORITY_TOCTOU_CLOSED = true as const;
export const PLAIN_EARLY_SELECT_IS_FINAL_ACTIVATION_AUTHORITY = false as const;
export const CONCURRENT_POLICY_DRIFT_CAN_SLIP_PAST_ACTIVATION = false as const;
export const CONCURRENT_CANARY_INVALIDATION_CAN_SLIP_PAST_ACTIVATION = false as const;
export const CONCURRENT_SAFE_MODE_CAN_SLIP_PAST_ACTIVATION = false as const;
export const CONCURRENT_FREEZE_CAN_SLIP_PAST_ACTIVATION = false as const;
export const CONCURRENT_EMERGENCY_OVERRIDE_CAN_SLIP_PAST_ACTIVATION = false as const;
export const ATOMIC_ACTIVATION_DOES_NOT_REDUCE_MP06_STALENESS_TO_STATUS_ONLY = true as const;
export const RECOMMENDATION_ACTIONABILITY_BASIS_RECONSTRUCTABLE_AT_ACTIVATION = true as const;
export const PRICE_ECONOMICS_STALENESS_ATOMICALLY_RESPECTED = true as const;
export const ATOMIC_ACTIVATION_USES_EFFECTIVE_MP05_PRIVACY_ELIGIBILITY = true as const;
export const HUMAN_APPROVAL_APPROVED_BUT_REVIEW_REQUIRED_CAN_ACTIVATE = false as const;
export const HISTORICAL_MP06_PRIVACY_PASS_CAN_OVERRIDE_CURRENT_EFFECTIVE_PRIVACY = false as const;
export const TARGET_EXECUTION_ROUTE_BINDS_RECOMMENDATION = true as const;
export const TARGET_ROUTE_MATCH_INCLUDES_TRANSPORT = true as const;
export const TARGET_ROUTE_MATCH_INCLUDES_INFERENCE_PROVIDER_POLICY = true as const;
export const TARGET_EXECUTION_ROUTE_TOCTOU_ALLOWED = false as const;
export const PROMOTION_RPC_SEARCH_PATH_TRUST_PHYSICALLY_PROVEN = true as const;
export const UNTRUSTED_ROLE_CAN_CREATE_PUBLIC_SCHEMA_OBJECT = false as const;
export const FINAL_WORKTREE_STABLE_DURING_CERTIFICATION = true as const;

// GE01 Phantom-Race & Table-Lock Sentinels
export const RPC_USES_TABLE_LOCK = true as const;
export const PHANTOM_GOVERNANCE_LOCK_MODE = "SHARE" as const;
export const PHANTOM_GOVERNANCE_LOCK_TABLES = [
  "public.ai_routing_emergency_overrides",
  "public.ai_model_promotion_policies",
  "public.ai_market_evidence",
] as const;
export const PHANTOM_GOVERNANCE_LOCK_ORDER = [
  "public.ai_routing_emergency_overrides",
  "public.ai_model_promotion_policies",
  "public.ai_market_evidence",
] as const;
export const PHANTOM_GOVERNANCE_LOCKS_ACQUIRED_BEFORE_AUTHORITY_READS = true as const;
export const PHANTOM_GOVERNANCE_LOCKS_ARE_TRANSACTION_SCOPED = true as const;
export const PHANTOM_RACE_ORDERING_IS_DETERMINISTIC = true as const;
export const EMERGENCY_OVERRIDE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION = false as const;
export const POLICY_V2_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION = false as const;
export const PRIVACY_EVIDENCE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION = false as const;
export const PRICE_EVIDENCE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION = false as const;
export const GE01_LOCK_ORDER_DETERMINISTIC = true as const;
export const CONCURRENT_PRIVACY_DRIFT_CAN_SLIP_PAST_ACTIVATION = false as const;

export const CANONICAL_CHANGE_IMPACT_WINDOWS = [
  "+15m",
  "+1h",
  "+6h",
  "+24h",
  "+7d",
] as const;

export type ChangeImpactWindowType = (typeof CANONICAL_CHANGE_IMPACT_WINDOWS)[number];

// =============================================================================
// ACTIVATION REQUEST TYPES
// =============================================================================

export type ActivationRequestStatus =
  | "REQUESTED"
  | "APPROVED"
  | "REJECTED"
  | "STALE"
  | "EXECUTED"
  | "CANCELLED";

export interface AiPortfolioActivationRequest {
  readonly activationRequestId: string;
  readonly environment: PortfolioEnvironment;
  readonly recommendationId: string;
  readonly promotionGuardEvaluationId: string;
  readonly expectedChampionPortfolioId: string;
  readonly expectedChampionPortfolioVersion: number;
  readonly proposedPortfolioId: string;
  readonly routingDecisionKey: string;
  readonly promotionPolicyId: string;
  readonly policyVersion: number;
  readonly canaryId: string;
  readonly privacyApprovalId: string | null;
  readonly privacyProfileVersion: string;
  readonly requestedAt: string;
  readonly requestedBy: string;
  readonly approvedAt: string | null;
  readonly approvedBy: string | null;
  readonly executedAt: string | null;
  readonly executedBy: string | null;
  readonly rejectionReason: string | null;
  readonly status: ActivationRequestStatus;
  readonly evidenceHash: string;
  readonly createdAt: string;
}

export interface CreateActivationRequestInput {
  readonly environment: PortfolioEnvironment;
  readonly recommendationId: string;
  readonly promotionGuardEvaluationId: string;
  readonly expectedChampionPortfolioId: string;
  readonly expectedChampionPortfolioVersion: number;
  readonly proposedPortfolioId: string;
  readonly routingDecisionKey: string;
  readonly promotionPolicyId: string;
  readonly policyVersion: number;
  readonly canaryId: string;
  readonly privacyApprovalId?: string | null;
  readonly privacyProfileVersion: string;
  readonly requestedBy: string;
}

export interface ApproveActivationRequestInput {
  readonly activationRequestId: string;
  readonly approvedBy: string; // admin user ID
}

export interface RejectActivationRequestInput {
  readonly activationRequestId: string;
  readonly rejectedBy: string; // admin user ID
  readonly reason: string;
}

// =============================================================================
// PROMOTION EXECUTION TYPES
// =============================================================================

export interface ExecuteGovernedPromotionInput {
  readonly activationRequestId: string;
  readonly actorId: string; // admin user executing the transition
  readonly environment: PortfolioEnvironment;
  readonly expectedChampionPortfolioId: string;
  readonly reasonCode?: PermanentPortfolioTransitionReason;
  readonly reasonDetail?: string | null;
  readonly forceEnvironmentSafetyCheck?: boolean;
}

export interface GovernedPromotionExecutionResult {
  readonly success: boolean;
  readonly alreadyExecuted: boolean;
  readonly transitionId: string;
  readonly activationRequestId: string;
  readonly previousPortfolioId: string | null;
  readonly newPortfolioId: string;
  readonly environment: PortfolioEnvironment;
  readonly executedAt: string;
  readonly executedBy: string;
  readonly changeImpactWindowIds?: readonly string[];
}

// =============================================================================
// CHANGE-IMPACT FOUNDATION TYPES
// =============================================================================

export type ChangeImpactStatus =
  | "PENDING"
  | "MEASURED"
  | "INSUFFICIENT_EVIDENCE"
  | "REGRESSION_DETECTED"
  | "HEALTHY";

export type ChangeImpactQualityStatus =
  | "UNKNOWN"
  | "IMPROVED"
  | "UNCHANGED"
  | "DEGRADED";

export interface AiPortfolioChangeImpact {
  readonly impactId: string;
  readonly transitionId: string;
  readonly activationRequestId: string;
  readonly recommendationId: string;
  readonly previousPortfolioId: string | null;
  readonly previousPortfolioVersion: number | null;
  readonly newPortfolioId: string;
  readonly newPortfolioVersion: number;
  readonly routingDecisionKey: string;
  readonly windowType: ChangeImpactWindowType;
  readonly windowStart: string;
  readonly windowEnd: string;
  readonly baselineWindowStart: string | null;
  readonly baselineWindowEnd: string | null;
  readonly evaluationStatus: ChangeImpactStatus;
  readonly errorRate: number | null;
  readonly schemaFailureRate: number | null;
  readonly latencyP95Ms: number | null;
  readonly fallbackRate: number | null;
  readonly expectedCostPerSuccessUsd: number | null;
  readonly actualCostPerSuccessUsd: number | null;
  readonly projectedSavingsUsd: number | null;
  readonly realizedSavingsUsd: number | null; // NULL if UNKNOWN, never 0 if unknown!
  readonly actualQualityScore: number | null; // NULL if UNKNOWN
  readonly qualityChange: number | null; // NULL if UNKNOWN
  readonly qualityStatus: ChangeImpactQualityStatus;
  readonly regressionDetected: boolean;
  readonly evidenceSummary: Record<string, unknown>;
  readonly evaluatedAt: string | null;
  readonly createdAt: string;
}

export interface ChangeImpactEvaluationInput {
  readonly impactId: string;
  readonly evaluatedBy: string;
  readonly baselineAvailable: boolean;
  readonly baselineErrorRate?: number;
  readonly baselineLatencyP95Ms?: number;
  readonly baselineCostPerSuccessUsd?: number;
  readonly baselineQualityScore?: number;
  readonly observedErrorRate?: number;
  readonly observedSchemaFailureRate?: number;
  readonly observedLatencyP95Ms?: number;
  readonly observedFallbackRate?: number;
  readonly observedCostPerSuccessUsd?: number;
  readonly observedQualityScore?: number;
  readonly sampleCount: number;
  readonly minRequiredSamples?: number;
  readonly errorRegressionThresholdRatio?: number;
  readonly latencyRegressionThresholdRatio?: number;
  readonly qualityDegradationThreshold?: number;
  // Blocker D Dimensional & Provenance Additions
  readonly observedTotalCostUsd?: number | null;
  readonly baselineTotalCostUsd?: number | null;
  readonly successfulUsableResultCount?: number | null;
  readonly attemptCount?: number | null;
  readonly fallbackCount?: number | null;
  readonly retryCount?: number | null;
  readonly baselineAttemptCount?: number | null;
  readonly baselineSuccessfulUsableResultCount?: number | null;
  readonly costProvenance?: "DIRECT_MEASURED" | "CONFIGURED_ESTIMATE" | "ALLOCATED_ESTIMATE" | "UNKNOWN";
}

export interface PointInTimePromotionActivationLineage {
  readonly activationRequest: AiPortfolioActivationRequest;
  readonly recommendation: Record<string, unknown>;
  readonly promotionGuardEvaluation: Record<string, unknown>;
  readonly promotionPolicy: Record<string, unknown>;
  readonly canaryEvidence: Record<string, unknown>;
  readonly transition: Record<string, unknown>;
  readonly changeImpacts: readonly AiPortfolioChangeImpact[];
  readonly explainabilitySummary: {
    readonly spanishExplanation: string;
    readonly approvedBy: string;
    readonly approvedAt: string;
    readonly executedBy: string;
    readonly executedAt: string;
    readonly previousChampion: string;
    readonly newChampion: string;
    readonly reasonCode: string;
  };
}
