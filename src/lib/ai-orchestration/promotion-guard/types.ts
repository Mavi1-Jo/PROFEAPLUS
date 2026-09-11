/**
 * PROFE A+ — AI ORCHESTRATION (AIORCH-MP06)
 * Promotion Guard, Champion/Challenger & Canary Evidence Types
 */

import { DataClassKey } from "../market-discovery/types";

// Exactly 9 canonical promotion guard gates
export const PROMOTION_GUARD_GATES = [
  "QUALITY_PASS",
  "PRIVACY_PASS",
  "SAFETY_PASS",
  "RELIABILITY_PASS",
  "LATENCY_PASS",
  "ECONOMICS_PASS",
  "SAMPLE_SUFFICIENT",
  "ANTI_FLAPPING_PASS",
  "CANARY_PASS",
] as const;

export type PromotionGateName = (typeof PROMOTION_GUARD_GATES)[number];
export const PROMOTION_GUARD_GATE_COUNT = 9;

// Non-boolean gate states
export const PROMOTION_GATE_STATES = [
  "PASS",
  "FAIL",
  "NOT_EVALUATED",
  "INSUFFICIENT_EVIDENCE",
  "STALE_EVIDENCE",
  "NOT_APPLICABLE",
] as const;

export type PromotionGateState = (typeof PROMOTION_GATE_STATES)[number];

// Decision states
export const PROMOTION_DECISION_STATES = [
  "INSUFFICIENT_EVIDENCE",
  "REJECTED",
  "WATCHLIST",
  "READY_FOR_EVALUATION",
  "READY_FOR_CANARY",
  "PROMOTION_READY",
  "NO_CHANGE",
] as const;

export type PromotionDecisionState = (typeof PROMOTION_DECISION_STATES)[number];

// Structured promotion reasons
export const PROMOTION_REASON_CODES = [
  "NEW_WINNER",
  "QUALITY_ROLLBACK",
  "PRICE_OPTIMIZATION",
  "DEPRECATION_MIGRATION",
  "PRIVACY_BLOCK",
  "CAPABILITY_CHANGE",
  "MANUAL_PROMOTION",
  "MANUAL_ROLLBACK",
  "NO_RECOMMENDATION",
] as const;

export type PromotionReasonCode = (typeof PROMOTION_REASON_CODES)[number];

export const CONFIDENCE_LEVELS = ["HIGH", "MEDIUM", "LOW", "INSUFFICIENT"] as const;
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];

export const BACKUP_DIVERSITY_STATUSES = [
  "DIVERSE",
  "SAME_PROVIDER_ONLY_AVAILABLE",
  "NO_ELIGIBLE_BACKUP",
] as const;
export type BackupDiversityStatus = (typeof BACKUP_DIVERSITY_STATUSES)[number];

export const CANARY_STATUSES = [
  "PASSED",
  "FAILED",
  "ABORTED",
  "INSUFFICIENT_EVIDENCE",
  "EXPIRED",
] as const;
export type CanaryStatus = (typeof CANARY_STATUSES)[number];

// Bounded canary evidence origins (Blocker D)
export const CANARY_EVIDENCE_ORIGINS = [
  "SYNTHETIC_TEST",
  "REAL_PRODUCT_CANARY",
  "MANUAL_IMPORTED_VERIFIED",
] as const;
export type CanaryEvidenceOrigin = (typeof CANARY_EVIDENCE_ORIGINS)[number];

export const PRODUCTION_CANARY_ACCEPTED_ORIGINS: readonly CanaryEvidenceOrigin[] = [
  "REAL_PRODUCT_CANARY",
] as const;

// Policy approval lifecycle
export const PROMOTION_POLICY_APPROVAL_STATUSES = [
  "DRAFT",
  "APPROVED",
  "REVOKED",
] as const;
export type PolicyApprovalStatus = (typeof PROMOTION_POLICY_APPROVAL_STATUSES)[number];

// Promotion threshold units and metrics (Blocker B)
export const THRESHOLD_UNITS = [
  "normalized_0_1",
  "percentage_points",
  "ratio",
] as const;
export type ThresholdUnit = (typeof THRESHOLD_UNITS)[number];

export const LATENCY_METRICS = [
  "p50_ms",
  "p95_ms",
  "p99_ms",
  "mean_ms",
] as const;
export type LatencyMetric = (typeof LATENCY_METRICS)[number];

export interface ChampionIdentity {
  readonly candidateId: string;
  readonly registryVersionId: string;
  readonly modelOwner: string;
  readonly canonicalModelId: string;
  readonly exactModelVersion: string;
  readonly portfolioId: string;
  readonly portfolioVersion: number;
  readonly routingDecisionKey: string;
  readonly dataClass: DataClassKey;
  readonly transport?: string;
  readonly inferenceProvider?: string | null;
  readonly activatedAt?: string;
}

export interface ChallengerIdentity {
  readonly candidateId: string;
  readonly registryVersionId: string;
  readonly modelOwner: string;
  readonly canonicalModelId: string;
  readonly exactModelVersion: string;
  readonly transport: string;
  readonly inferenceProvider?: string | null;
  readonly dataClass: DataClassKey;
  readonly origin?: string;
}

export interface GateResultItem {
  readonly gateName: PromotionGateName;
  readonly state: PromotionGateState;
  readonly evaluatedAt: string;
  readonly policyVersion: number;
  readonly evidenceRefs: readonly string[];
  readonly evidenceTimestamps: readonly string[];
  readonly reasonCode: string;
  readonly reasonDetail?: string | null;
  readonly evaluatorVersion: string;
}

export interface AntiFlappingPolicy {
  readonly policyVersion: number;
  readonly minimumDwellMs: number;
  readonly promotionCooldownMs: number;
  readonly materialQualityDelta: number;
  readonly materialCostDeltaRatio: number;
  readonly materialLatencyDeltaRatio: number;
  readonly maxRecentReversals: number;
  readonly requireConfidence: ConfidenceLevel;
}

export interface PromotionPolicyRecord {
  readonly promotionPolicyId: string;
  readonly policyVersion: number;
  readonly environment: string;
  readonly routingDecisionKey: string;
  readonly qualityNonInferiorityThreshold: number;
  readonly qualityThresholdUnit: ThresholdUnit;
  readonly reliabilityMinimum: number;
  readonly latencyMetric: LatencyMetric;
  readonly latencyAllowedRatio: number;
  readonly economicsMaterialImprovementRatio: number;
  readonly minQualitySampleCount: number;
  readonly minReliabilitySampleCount: number;
  readonly minLatencySampleCount: number;
  readonly requiredConfidence: ConfidenceLevel;
  readonly minimumDwellMs: number;
  readonly promotionCooldownMs: number;
  readonly maxRecentReversals: number;
  readonly canaryValidityDurationMs: number;
  readonly maxPriceAgeMs?: number;
  readonly approvalStatus: PolicyApprovalStatus;
  readonly effectiveFrom: string;
  readonly effectiveUntil?: string | null;
  readonly approvedBy?: string | null;
  readonly approvedAt?: string | null;
  readonly revokedAt?: string | null;
  readonly revocationReason?: string | null;
  readonly createdBy: string;
  readonly createdAt: string;
}

export interface CanaryEvidenceRecord {
  readonly canaryId: string;
  readonly routingDecisionKey: string;
  readonly championCandidateId: string;
  readonly championRegistryVersionId: string;
  readonly championPortfolioId?: string | null;
  readonly championPortfolioVersion?: number | null;
  readonly challengerCandidateId: string;
  readonly challengerRegistryVersionId: string;
  readonly challengerTransport: string;
  readonly challengerInferenceProvider?: string | null;
  readonly origin: CanaryEvidenceOrigin;
  readonly trafficScope: string;
  readonly sampleCount: number;
  readonly errorCount: number;
  readonly schemaFailureCount: number;
  readonly fallbackCount: number;
  readonly latencyP50Ms?: number | null;
  readonly latencyP95Ms?: number | null;
  readonly costPerSuccessUsd?: number | null;
  readonly qualityScore?: number | null;
  readonly promotionPolicyId?: string | null;
  readonly policyVersion: number;
  readonly privacyApprovalId?: string | null;
  readonly privacyProfileVersion: string;
  readonly sourceExecutionId?: string | null;
  readonly importedBy?: string | null;
  readonly importedAt?: string | null;
  readonly verifiedBy?: string | null;
  readonly verifiedAt?: string | null;
  readonly sourceSystem?: string | null;
  readonly status: CanaryStatus;
  readonly startedAt: string;
  readonly completedAt: string;
  readonly expiresAt: string;
  readonly evidenceHash: string;
  readonly environment: string;
  readonly createdAt: string;
}

export interface EconomicsEvidenceInput {
  readonly priceSnapshotId?: string | null;
  readonly championCostPerSuccessUsd?: number | null;
  readonly challengerCostPerSuccessUsd?: number | null;
  readonly championRawTokenPriceUsd?: number | null;
  readonly challengerRawTokenPriceUsd?: number | null;
  readonly priceObservedAt?: string;
  readonly isPriceStale?: boolean;
  readonly isCostUnknown?: boolean;
  readonly isConflicting?: boolean;
  readonly transport?: string;
  readonly inferenceProvider?: string | null;
  readonly providerRegion?: string | null;
  readonly deploymentScope?: string | null;
  readonly billingUnit?: string | null;
  readonly rateClassification?: string | null;
  readonly effectiveWindow?: {
    readonly effectiveFrom: string;
    readonly effectiveUntil?: string | null;
  } | null;
  readonly evidenceProvenance?: string | null;
}

export interface PromotionGuardEvaluation {
  readonly evaluationId: string;
  readonly routingDecisionKey: string;
  readonly champion: ChampionIdentity;
  readonly challenger: ChallengerIdentity;
  readonly evaluationGroupId?: string | null;
  readonly promotionPolicyId?: string | null;
  readonly policyVersion: number;
  readonly promotionPolicySnapshot?: Readonly<Record<string, unknown>> | null;
  readonly priceSnapshotId?: string | null;
  readonly canaryId?: string | null;
  readonly canaryOrigin?: CanaryEvidenceOrigin | null;
  readonly gateResults: Readonly<Record<PromotionGateName, GateResultItem>>;
  readonly decisionState: PromotionDecisionState;
  readonly confidence: ConfidenceLevel;
  readonly reasonCode: PromotionReasonCode;
  readonly reasonDetail?: string | null;
  readonly projectedSavingsUsd?: number | null;
  readonly backupDiversityStatus: BackupDiversityStatus;
  readonly evaluatedAt: string;
  readonly evaluatedBy: string;
  readonly environment: string;
  readonly createdAt: string;
}

/**
 * Explicit test/development promotion policy fixture.
 * NEVER auto-seeded in staging or production.
 */
export const SYNTHETIC_TEST_PROMOTION_POLICY: PromotionPolicyRecord = Object.freeze({
  promotionPolicyId: "00000000-0000-0000-0000-000000000001",
  policyVersion: 1,
  environment: "local",
  routingDecisionKey: "*",
  qualityNonInferiorityThreshold: 0.02, // 2% allowable degradation
  qualityThresholdUnit: "ratio",
  reliabilityMinimum: 0.95, // 95%
  latencyMetric: "p95_ms",
  latencyAllowedRatio: 1.25, // challenger p95 <= 1.25 * champion p95
  economicsMaterialImprovementRatio: 0.05, // 5% cost reduction
  minQualitySampleCount: 20,
  minReliabilitySampleCount: 20,
  minLatencySampleCount: 20,
  requiredConfidence: "MEDIUM",
  minimumDwellMs: 24 * 60 * 60 * 1000, // 24h
  promotionCooldownMs: 12 * 60 * 60 * 1000, // 12h
  maxRecentReversals: 2,
  canaryValidityDurationMs: 7 * 24 * 60 * 60 * 1000, // 7 days
  maxPriceAgeMs: 30 * 24 * 60 * 60 * 1000, // 30 days
  approvalStatus: "APPROVED",
  effectiveFrom: "2026-01-01T00:00:00.000Z",
  effectiveUntil: null,
  approvedBy: "00000000-0000-0000-0000-000000000001",
  approvedAt: "2026-01-01T00:00:00.000Z",
  revokedAt: null,
  revocationReason: null,
  createdBy: "00000000-0000-0000-0000-000000000000",
  createdAt: "2026-01-01T00:00:00.000Z",
});

// Governance Invariant Flags (MP06 Attempt 3)
export const PROMOTION_POLICY_REQUIRES_EXPLICIT_APPROVAL = true;
export const UNAPPROVED_POLICY_CAN_GOVERN_PROMOTION = false;
export const INVALID_APPROVER_CAN_GOVERN_PROMOTION = false;
export const FUTURE_POLICY_CAN_GOVERN_BEFORE_EFFECTIVE_FROM = false;
export const EXPIRED_POLICY_CAN_GOVERN_PROMOTION = false;
export const REVOKED_POLICY_CAN_GOVERN_PROMOTION = false;
export const CROSS_ENVIRONMENT_POLICY_MATCH_ALLOWED = false;
export const CROSS_ROUTING_KEY_POLICY_MATCH_ALLOWED = false;
export const PROMOTION_POLICY_APPROVER_IS_ADMIN_GOVERNED = true;
export const ACTIVE_POLICY_RESOLUTION_REQUIRES_APPROVED_POLICY = true;
export const MISSING_APPROVED_PROMOTION_POLICY_CAN_PROMOTE = false;
export const AMBIGUOUS_ACTIVE_PROMOTION_POLICIES_CAN_PROMOTE = false;

export const CURRENT_POLICY_DRIFT_STALES_RECOMMENDATION = true;
export const OLD_POLICY_RECOMMENDATION_CAN_BYPASS_CURRENT_POLICY = false;
export const POLICY_EXPIRY_STALES_RECOMMENDATION = true;
export const POLICY_REVOCATION_STALES_RECOMMENDATION = true;
export const POLICY_REPLACEMENT_STALES_RECOMMENDATION = true;
export const MISSING_CURRENT_POLICY_STALES_RECOMMENDATION = true;
export const HISTORICAL_RECOMMENDATION_REWRITTEN_ON_POLICY_CHANGE = false;

export const MANUAL_IMPORTED_VERIFIED_CAN_SATISFY_PRODUCTION_GATE = false;
export const ARBITRARY_MANUAL_CANARY_VALUES_CAN_AUTHORIZE_PRODUCTION = false;

export const CANARY_BINDS_EXPECTED_CHAMPION = true;
export const CANARY_BINDS_EXACT_CHALLENGER_VERSION = true;
export const CANARY_BINDS_ROUTING_DECISION_KEY = true;
export const CANARY_BINDS_TARGET_ENVIRONMENT = true;
export const CANARY_BINDS_PROMOTION_POLICY = true;
export const CANARY_BINDS_PRIVACY_AUTHORITY = true;

export const CROSS_CHAMPION_CANARY_REUSE_ALLOWED = false;
export const CROSS_CHALLENGER_VERSION_CANARY_REUSE_ALLOWED = false;
export const CROSS_ROUTING_KEY_CANARY_REUSE_ALLOWED = false;
export const CROSS_POLICY_CANARY_REUSE_ALLOWED = false;
export const CROSS_PRIVACY_PROFILE_CANARY_REUSE_ALLOWED = false;

export const CHAMPION_CHANGE_STALES_CANARY = true;
export const CHALLENGER_VERSION_CHANGE_STALES_CANARY = true;
export const POLICY_CHANGE_STALES_CANARY = true;
export const PRIVACY_AUTHORITY_CHANGE_STALES_CANARY = true;

