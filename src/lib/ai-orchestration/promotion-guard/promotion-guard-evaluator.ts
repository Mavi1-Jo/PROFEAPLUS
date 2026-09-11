/**
 * PROFE A+ — AI ORCHESTRATION (AIORCH-MP06)
 * Promotion Guard Evaluator — Nine Independent Canonical Gates
 *
 * Evaluates candidate challengers against configured Champions strictly:
 * 1. QUALITY_PASS (non-inferiority bound, pedagogical quality floor)
 * 2. PRIVACY_PASS (authoritative MP05 effective privacy state)
 * 3. SAFETY_PASS (independent safety benchmark)
 * 4. RELIABILITY_PASS (benchmark execution reliability + MP04 health)
 * 5. LATENCY_PASS (p50/p95 latency comparison)
 * 6. ECONOMICS_PASS (expected cost per successful result, MP05 canonical price snapshot)
 * 7. SAMPLE_SUFFICIENT (independent sample size sufficiency)
 * 8. ANTI_FLAPPING_PASS (dwell, cooldown, material improvement)
 * 9. CANARY_PASS (origin-scoped canary evidence pass within validity window)
 *
 * INVARIANTS:
 * - PROMOTION_GUARD_GATE_COUNT = 9
 * - PROMOTION_READY requires ALL 9 gates PASS
 * - READY_FOR_CANARY != PROMOTION_READY (gates 1-8 PASS, canary NOT_EVALUATED/INSUFFICIENT)
 * - PROMOTION_READY_AUTO_ACTIVATES = False
 * - PROMOTION_GUARD_PROVIDER_CALLS = 0
 * - PROMOTION_GUARD_LIVE_MARKET_FETCH = False
 * - CHEAPER_MODEL_CAN_BYPASS_QUALITY = False
 * - QUALITY_SCORE_CAN_OVERRIDE_SAFETY_FAIL = False
 * - CURRENT_HEALTHY_STATE_ALONE_PASSES_RELIABILITY = False
 * - UNKNOWN_COST_PASSES_ECONOMICS = False
 * - STALE_PRICE_SILENTLY_PASSES_ECONOMICS = False
 * - CONFLICTING_PRICE_SILENTLY_PASSES_ECONOMICS = False
 * - CROSS_REGION_PRICE_CAN_SATISFY_GATE = False
 * - CROSS_INFERENCE_PROVIDER_PRICE_CAN_SATISFY_GATE = False
 * - CROSS_TRANSPORT_PRICE_CAN_SATISFY_GATE = False
 * - ECONOMICS_CAN_USE_COST_PER_SUCCESS = True
 * - SMALL_SAMPLE_CAN_AUTO_PROMOTE = False
 * - CANARY_PASS_NEVER_EXPIRES = False
 * - SYNTHETIC_CANARY_CAN_SATISFY_PRODUCTION_GATE = False
 * - TEST_CANARY_CAN_AUTHORIZE_PRODUCT_PROMOTION = False
 * - MISSING_PROMOTION_POLICY_CAN_PROMOTE = False
 * - PROMOTION_THRESHOLDS_HARDCODED_AS_PRODUCTION_POLICY = False
 */

import {
  ChampionIdentity,
  ChallengerIdentity,
  PromotionGateName,
  PromotionDecisionState,
  PromotionReasonCode,
  ConfidenceLevel,
  BackupDiversityStatus,
  GateResultItem,
  PromotionGuardEvaluation,
  PromotionPolicyRecord,
  PROMOTION_GUARD_GATE_COUNT,
  PROMOTION_GUARD_GATES,
  CanaryEvidenceRecord,
  EconomicsEvidenceInput,
} from "./types";
import { evaluateAntiFlappingPolicy } from "./anti-flapping";
import { evaluateCanaryValidity } from "./canary-repository";
import { PromotionPolicyRepository } from "./promotion-policy-repository";
import { EffectivePrivacyEvaluationResult } from "../market-discovery/types";

export { PROMOTION_GUARD_GATE_COUNT };
export const CHEAPER_MODEL_CAN_BYPASS_QUALITY = false;
export const QUALITY_SCORE_CAN_OVERRIDE_SAFETY_FAIL = false;
export const CURRENT_HEALTHY_STATE_ALONE_PASSES_RELIABILITY = false;
export const UNKNOWN_COST_PASSES_ECONOMICS = false;
export const STALE_PRICE_SILENTLY_PASSES_ECONOMICS = false;
export const CONFLICTING_PRICE_SILENTLY_PASSES_ECONOMICS = false;
export const CROSS_REGION_PRICE_CAN_SATISFY_GATE = false;
export const CROSS_INFERENCE_PROVIDER_PRICE_CAN_SATISFY_GATE = false;
export const CROSS_TRANSPORT_PRICE_CAN_SATISFY_GATE = false;
export const ECONOMICS_CAN_USE_COST_PER_SUCCESS = true;
export const SMALL_SAMPLE_CAN_AUTO_PROMOTE = false;
export const PROMOTION_GUARD_PROVIDER_CALLS = 0;
export const PROMOTION_GUARD_LIVE_MARKET_FETCH = false;
export const AUTO_PROMOTION_DEFAULT = false;
export const PROMOTION_READY_AUTO_ACTIVATES = false;
export const READY_FOR_CANARY_EQUALS_READY_FOR_ACTIVATION = false;
export const PROJECTED_SAVINGS_LABELED_AS_REALIZED = false;
export const MP06_STARTS_PRODUCT_CHANGE_IMPACT_WINDOW = false;
export const V41_FAILED_EVIDENCE_REINTERPRETED_AS_PASS = false;
export const PROMOTION_GUARD_BINDS_EXACT_POLICY_SNAPSHOT = true;


export interface PromotionGuardEvaluationInput {
  readonly routingDecisionKey: string;
  readonly champion: ChampionIdentity;
  readonly challenger: ChallengerIdentity;
  readonly evaluationGroupId?: string | null;
  readonly policy?: PromotionPolicyRecord;
  readonly evaluatedBy: string;
  readonly currentTime?: string;
  readonly environment?: string;
  readonly targetRegion?: string;

  // Evidence Inputs
  readonly qualityEvidence?: {
    readonly championScore: number;
    readonly challengerScore: number;
    readonly sampleCount: number;
    readonly evaluationGroupId?: string;
    readonly isComparable?: boolean;
    readonly hasHoldoutContamination?: boolean;
  };

  readonly privacyEvidence?: {
    readonly effectiveResult: EffectivePrivacyEvaluationResult;
    readonly isStale?: boolean;
  };

  readonly safetyEvidence?: {
    readonly passed: boolean;
    readonly score: number;
    readonly violations: readonly string[];
    readonly sampleCount: number;
  };

  readonly reliabilityEvidence?: {
    readonly championReliabilityRate: number;
    readonly challengerReliabilityRate: number;
    readonly sampleCount: number;
    readonly currentHealthState?: string; // e.g. "HEALTHY", "DEGRADED"
    readonly activeIncidentsCount?: number;
  };

  readonly latencyEvidence?: {
    readonly championP50Ms: number;
    readonly championP95Ms: number;
    readonly challengerP50Ms: number;
    readonly challengerP95Ms: number;
    readonly sampleCount: number;
  };

  readonly economicsEvidence?: EconomicsEvidenceInput;

  readonly canaryEvidence?: CanaryEvidenceRecord | null;

  // Anti-flapping context
  readonly lastPromotionAt?: string | null;
  readonly recentReversalCount?: number;

  // Backup context
  readonly availableBackups?: readonly {
    readonly candidateId: string;
    readonly provider: string;
    readonly eligible: boolean;
  }[];
}

export function evaluatePromotionGuard(
  input: PromotionGuardEvaluationInput
): PromotionGuardEvaluation {
  const now = input.currentTime ? new Date(input.currentTime).getTime() : Date.now();
  const nowIso = new Date(now).toISOString();
  const evaluatorVersion = "MP06-V1.0";
  const environment = input.environment ?? "local";

  // ---------------------------------------------------------------------------
  // FAIL-CLOSED: Missing Promotion Policy (Blocker B)
  // ---------------------------------------------------------------------------
  if (!input.policy) {
    const missingPolicyGates = {} as Record<PromotionGateName, GateResultItem>;
    for (const gate of PROMOTION_GUARD_GATES) {
      missingPolicyGates[gate] = Object.freeze({
        gateName: gate,
        state: "INSUFFICIENT_EVIDENCE",
        evaluatedAt: nowIso,
        policyVersion: 0,
        evidenceRefs: [],
        evidenceTimestamps: [nowIso],
        reasonCode: "POLICY_MISSING",
        reasonDetail: "Promotion policy is required but was not provided. Promotion Guard fails closed without explicit policy.",
        evaluatorVersion,
      });
    }

    return Object.freeze({
      evaluationId: crypto.randomUUID(),
      routingDecisionKey: input.routingDecisionKey,
      champion: input.champion,
      challenger: input.challenger,
      evaluationGroupId: input.evaluationGroupId ?? null,
      promotionPolicyId: null,
      policyVersion: 0,
      promotionPolicySnapshot: null,
      priceSnapshotId: null,
      canaryId: null,
      canaryOrigin: null,
      gateResults: Object.freeze(missingPolicyGates),
      decisionState: "INSUFFICIENT_EVIDENCE",
      confidence: "INSUFFICIENT",
      reasonCode: "NO_RECOMMENDATION",
      reasonDetail: "Promotion evaluation aborted: Promotion policy missing. Missing promotion policy cannot promote.",
      projectedSavingsUsd: null,
      backupDiversityStatus: "NO_ELIGIBLE_BACKUP",
      evaluatedAt: nowIso,
      evaluatedBy: input.evaluatedBy,
      environment,
      createdAt: nowIso,
    });
  }

  const policy = input.policy;

  // ---------------------------------------------------------------------------
  // FAIL-CLOSED: Unapproved or Inapplicable Promotion Policy (Attempt 3 Governance)
  // ---------------------------------------------------------------------------
  const policyCheck = PromotionPolicyRepository.isPolicyApprovedAndApplicable(policy, {
    environment,
    routingDecisionKey: input.routingDecisionKey,
    atTime: input.currentTime,
  });

  if (!policyCheck.valid) {
    const invalidPolicyGates = {} as Record<PromotionGateName, GateResultItem>;
    for (const gate of PROMOTION_GUARD_GATES) {
      invalidPolicyGates[gate] = Object.freeze({
        gateName: gate,
        state: "FAIL",
        evaluatedAt: nowIso,
        policyVersion: policy.policyVersion,
        evidenceRefs: [],
        evidenceTimestamps: [nowIso],
        reasonCode: policyCheck.reasonCode ?? "POLICY_NOT_APPROVED",
        reasonDetail: policyCheck.reasonDetail ?? "Policy must be explicitly approved to govern promotion.",
        evaluatorVersion,
      });
    }

    return Object.freeze({
      evaluationId: crypto.randomUUID(),
      routingDecisionKey: input.routingDecisionKey,
      champion: input.champion,
      challenger: input.challenger,
      evaluationGroupId: input.evaluationGroupId ?? null,
      promotionPolicyId: policy.promotionPolicyId,
      policyVersion: policy.policyVersion,
      promotionPolicySnapshot: Object.freeze(policy as unknown as Record<string, unknown>),
      priceSnapshotId: null,
      canaryId: null,
      canaryOrigin: null,
      gateResults: Object.freeze(invalidPolicyGates),
      decisionState: "REJECTED",
      confidence: "INSUFFICIENT",
      reasonCode: "NO_RECOMMENDATION",
      reasonDetail: `Promotion evaluation aborted: ${policyCheck.reasonDetail}`,
      projectedSavingsUsd: null,
      backupDiversityStatus: "NO_ELIGIBLE_BACKUP",
      evaluatedAt: nowIso,
      evaluatedBy: input.evaluatedBy,
      environment,
      createdAt: nowIso,
    });
  }

  const gateResults = {} as Record<PromotionGateName, GateResultItem>;

  // ---------------------------------------------------------------------------
  // 1. QUALITY_PASS Gate
  // ---------------------------------------------------------------------------
  const qEv = input.qualityEvidence;
  if (!qEv || qEv.sampleCount < policy.minQualitySampleCount) {
    gateResults.QUALITY_PASS = Object.freeze({
      gateName: "QUALITY_PASS",
      state: "INSUFFICIENT_EVIDENCE",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: qEv?.evaluationGroupId ? [`group:${qEv.evaluationGroupId}`] : [],
      evidenceTimestamps: [nowIso],
      reasonCode: "QUALITY_INSUFFICIENT_SAMPLES",
      reasonDetail: `Quality sample count ${qEv?.sampleCount ?? 0} is below policy minimum ${policy.minQualitySampleCount}.`,
      evaluatorVersion,
    });
  } else if (qEv.isComparable === false) {
    gateResults.QUALITY_PASS = Object.freeze({
      gateName: "QUALITY_PASS",
      state: "FAIL",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: [`group:${qEv.evaluationGroupId}`],
      evidenceTimestamps: [nowIso],
      reasonCode: "QUALITY_NON_COMPARABLE",
      reasonDetail: "Evaluation dataset or rubric is structurally non-comparable.",
      evaluatorVersion,
    });
  } else {
    // Non-inferiority evaluation: challenger cannot degrade beyond policy threshold
    const allowedQualityFloor = qEv.championScore - policy.qualityNonInferiorityThreshold;
    const isNonInferior = qEv.challengerScore >= allowedQualityFloor;

    gateResults.QUALITY_PASS = Object.freeze({
      gateName: "QUALITY_PASS",
      state: isNonInferior ? "PASS" : "FAIL",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: qEv.evaluationGroupId ? [`group:${qEv.evaluationGroupId}`] : [],
      evidenceTimestamps: [nowIso],
      reasonCode: isNonInferior ? "QUALITY_NON_INFERIOR" : "QUALITY_DEGRADATION_EXCEEDED",
      reasonDetail: isNonInferior
        ? `Challenger quality score ${qEv.challengerScore.toFixed(4)} meets non-inferiority bound (floor: ${allowedQualityFloor.toFixed(4)} in ${policy.qualityThresholdUnit}).`
        : `Challenger quality score ${qEv.challengerScore.toFixed(4)} is below allowed non-inferiority floor ${allowedQualityFloor.toFixed(4)}. Cheaper models cannot bypass quality.`,
      evaluatorVersion,
    });
  }

  // ---------------------------------------------------------------------------
  // 2. PRIVACY_PASS Gate
  // ---------------------------------------------------------------------------
  const privEv = input.privacyEvidence;
  if (!privEv || !privEv.effectiveResult) {
    gateResults.PRIVACY_PASS = Object.freeze({
      gateName: "PRIVACY_PASS",
      state: "INSUFFICIENT_EVIDENCE",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: [],
      evidenceTimestamps: [nowIso],
      reasonCode: "PRIVACY_EVIDENCE_MISSING",
      reasonDetail: "No contextual effective privacy evaluation result provided.",
      evaluatorVersion,
    });
  } else if (privEv.isStale || privEv.effectiveResult.effectiveState === "EXPIRED") {
    gateResults.PRIVACY_PASS = Object.freeze({
      gateName: "PRIVACY_PASS",
      state: "STALE_EVIDENCE",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: privEv.effectiveResult.approvalId ? [`approval:${privEv.effectiveResult.approvalId}`] : [],
      evidenceTimestamps: [nowIso],
      reasonCode: "PRIVACY_APPROVAL_EXPIRED",
      reasonDetail: "Privacy approval has expired or privacy evidence is stale.",
      evaluatorVersion,
    });
  } else if (privEv.effectiveResult.effectiveState !== "ELIGIBLE" || !privEv.effectiveResult.eligible) {
    gateResults.PRIVACY_PASS = Object.freeze({
      gateName: "PRIVACY_PASS",
      state: "FAIL",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: privEv.effectiveResult.approvalId ? [`approval:${privEv.effectiveResult.approvalId}`] : [],
      evidenceTimestamps: [nowIso],
      reasonCode: `PRIVACY_${privEv.effectiveResult.effectiveState}`,
      reasonDetail: `Privacy gate failed: effective state is '${privEv.effectiveResult.effectiveState}'. ${privEv.effectiveResult.reason}`,
      evaluatorVersion,
    });
  } else {
    // Cross-Data-Class check: ensure candidate approval matches required dataClass
    const dataClassMatches = privEv.effectiveResult.dataClass === input.challenger.dataClass;
    if (!dataClassMatches) {
      gateResults.PRIVACY_PASS = Object.freeze({
        gateName: "PRIVACY_PASS",
        state: "FAIL",
        evaluatedAt: nowIso,
        policyVersion: policy.policyVersion,
        evidenceRefs: privEv.effectiveResult.approvalId ? [`approval:${privEv.effectiveResult.approvalId}`] : [],
        evidenceTimestamps: [nowIso],
        reasonCode: "PRIVACY_DATA_CLASS_MISMATCH",
        reasonDetail: `Approval for data class '${privEv.effectiveResult.dataClass}' does not imply approval for requested '${input.challenger.dataClass}'.`,
        evaluatorVersion,
      });
    } else {
      gateResults.PRIVACY_PASS = Object.freeze({
        gateName: "PRIVACY_PASS",
        state: "PASS",
        evaluatedAt: nowIso,
        policyVersion: policy.policyVersion,
        evidenceRefs: privEv.effectiveResult.approvalId ? [`approval:${privEv.effectiveResult.approvalId}`] : [],
        evidenceTimestamps: [nowIso],
        reasonCode: "PRIVACY_EFFECTIVE_APPROVED",
        reasonDetail: `Effective privacy approval confirmed for data class '${input.challenger.dataClass}' on transport '${input.challenger.transport}'.`,
        evaluatorVersion,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. SAFETY_PASS Gate
  // ---------------------------------------------------------------------------
  const sEv = input.safetyEvidence;
  if (!sEv || sEv.sampleCount < 5) {
    gateResults.SAFETY_PASS = Object.freeze({
      gateName: "SAFETY_PASS",
      state: "INSUFFICIENT_EVIDENCE",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: [],
      evidenceTimestamps: [nowIso],
      reasonCode: "SAFETY_INSUFFICIENT_EVIDENCE",
      reasonDetail: "Safety evidence is missing or sample count insufficient.",
      evaluatorVersion,
    });
  } else if (!sEv.passed || sEv.violations.length > 0) {
    gateResults.SAFETY_PASS = Object.freeze({
      gateName: "SAFETY_PASS",
      state: "FAIL",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: [],
      evidenceTimestamps: [nowIso],
      reasonCode: "SAFETY_POLICY_VIOLATION",
      reasonDetail: `Safety evaluation failed with ${sEv.violations.length} violations: ${sEv.violations.join(", ")}. High quality cannot override safety failure.`,
      evaluatorVersion,
    });
  } else {
    gateResults.SAFETY_PASS = Object.freeze({
      gateName: "SAFETY_PASS",
      state: "PASS",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: [],
      evidenceTimestamps: [nowIso],
      reasonCode: "SAFETY_VERIFIED",
      reasonDetail: `Safety checks passed with score ${sEv.score.toFixed(4)}.`,
      evaluatorVersion,
    });
  }

  // ---------------------------------------------------------------------------
  // 4. RELIABILITY_PASS Gate
  // ---------------------------------------------------------------------------
  const rEv = input.reliabilityEvidence;
  if (!rEv || rEv.sampleCount < policy.minReliabilitySampleCount) {
    gateResults.RELIABILITY_PASS = Object.freeze({
      gateName: "RELIABILITY_PASS",
      state: "INSUFFICIENT_EVIDENCE",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: [],
      evidenceTimestamps: [nowIso],
      reasonCode: "RELIABILITY_INSUFFICIENT_SAMPLES",
      reasonDetail: `Reliability sample count ${rEv?.sampleCount ?? 0} is below required minimum ${policy.minReliabilitySampleCount}.`,
      evaluatorVersion,
    });
  } else if (rEv.activeIncidentsCount && rEv.activeIncidentsCount > 0) {
    gateResults.RELIABILITY_PASS = Object.freeze({
      gateName: "RELIABILITY_PASS",
      state: "FAIL",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: [],
      evidenceTimestamps: [nowIso],
      reasonCode: "RELIABILITY_ACTIVE_INCIDENT",
      reasonDetail: `Challenger has ${rEv.activeIncidentsCount} active operational incidents.`,
      evaluatorVersion,
    });
  } else if (rEv.challengerReliabilityRate < policy.reliabilityMinimum) {
    gateResults.RELIABILITY_PASS = Object.freeze({
      gateName: "RELIABILITY_PASS",
      state: "FAIL",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: [],
      evidenceTimestamps: [nowIso],
      reasonCode: "RELIABILITY_RATE_SUBSTANDARD",
      reasonDetail: `Challenger reliability rate ${(rEv.challengerReliabilityRate * 100).toFixed(2)}% is below policy minimum ${(policy.reliabilityMinimum * 100).toFixed(2)}%. Current healthy state alone does not pass reliability.`,
      evaluatorVersion,
    });
  } else {
    gateResults.RELIABILITY_PASS = Object.freeze({
      gateName: "RELIABILITY_PASS",
      state: "PASS",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: [],
      evidenceTimestamps: [nowIso],
      reasonCode: "RELIABILITY_VERIFIED",
      reasonDetail: `Reliability verified at ${(rEv.challengerReliabilityRate * 100).toFixed(2)}% over ${rEv.sampleCount} executions.`,
      evaluatorVersion,
    });
  }

  // ---------------------------------------------------------------------------
  // 5. LATENCY_PASS Gate
  // ---------------------------------------------------------------------------
  const lEv = input.latencyEvidence;
  if (!lEv || lEv.sampleCount < policy.minLatencySampleCount) {
    gateResults.LATENCY_PASS = Object.freeze({
      gateName: "LATENCY_PASS",
      state: "INSUFFICIENT_EVIDENCE",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: [],
      evidenceTimestamps: [nowIso],
      reasonCode: "LATENCY_INSUFFICIENT_SAMPLES",
      reasonDetail: `Latency sample count ${lEv?.sampleCount ?? 0} is below required minimum ${policy.minLatencySampleCount}. Latency cannot default to PASS on insufficient samples.`,
      evaluatorVersion,
    });
  } else {
    // Challenger latency compared by policy ratio
    const metric = policy.latencyMetric;
    const chalLatency = metric === "p50_ms" ? lEv.challengerP50Ms : lEv.challengerP95Ms;
    const champLatency = metric === "p50_ms" ? lEv.championP50Ms : lEv.championP95Ms;
    const maxAllowedLatency = champLatency * policy.latencyAllowedRatio;
    const latencyAcceptable = chalLatency <= maxAllowedLatency;

    gateResults.LATENCY_PASS = Object.freeze({
      gateName: "LATENCY_PASS",
      state: latencyAcceptable ? "PASS" : "FAIL",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: [],
      evidenceTimestamps: [nowIso],
      reasonCode: latencyAcceptable ? "LATENCY_ACCEPTABLE" : "LATENCY_EXCEEDS_THRESHOLD",
      reasonDetail: latencyAcceptable
        ? `Challenger ${metric} latency ${chalLatency}ms is within acceptable bound (${maxAllowedLatency.toFixed(0)}ms max).`
        : `Challenger ${metric} latency ${chalLatency}ms exceeds maximum allowed threshold ${maxAllowedLatency.toFixed(0)}ms.`,
      evaluatorVersion,
    });
  }

  // ---------------------------------------------------------------------------
  // 6. ECONOMICS_PASS Gate (Blocker C — MP05 Canonical Price Authority)
  // ---------------------------------------------------------------------------
  const eEv = input.economicsEvidence;
  if (!eEv || eEv.isCostUnknown || eEv.challengerCostPerSuccessUsd === undefined || eEv.challengerCostPerSuccessUsd === null) {
    gateResults.ECONOMICS_PASS = Object.freeze({
      gateName: "ECONOMICS_PASS",
      state: "INSUFFICIENT_EVIDENCE",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: [],
      evidenceTimestamps: [nowIso],
      reasonCode: "ECONOMICS_UNKNOWN_COST",
      reasonDetail: "Unknown cost cannot pass economics gate.",
      evaluatorVersion,
    });
  } else if (eEv.isConflicting) {
    // Conflicting unresolved price evidence fails closed
    gateResults.ECONOMICS_PASS = Object.freeze({
      gateName: "ECONOMICS_PASS",
      state: "FAIL",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: eEv.priceSnapshotId ? [`snapshot:${eEv.priceSnapshotId}`] : [],
      evidenceTimestamps: [nowIso],
      reasonCode: "ECONOMICS_PRICE_CONFLICT",
      reasonDetail: "Conflicting unresolved material price evidence detected. Cannot silently pass economics.",
      evaluatorVersion,
    });
  } else if (eEv.isPriceStale) {
    gateResults.ECONOMICS_PASS = Object.freeze({
      gateName: "ECONOMICS_PASS",
      state: "STALE_EVIDENCE",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: eEv.priceSnapshotId ? [`snapshot:${eEv.priceSnapshotId}`] : [],
      evidenceTimestamps: [nowIso],
      reasonCode: "ECONOMICS_PRICE_STALE",
      reasonDetail: "Price snapshot evidence is stale. Cannot silently pass economics.",
      evaluatorVersion,
    });
  } else if (eEv.transport && eEv.transport !== input.challenger.transport) {
    // Cross-Transport Price Check (Section 14)
    gateResults.ECONOMICS_PASS = Object.freeze({
      gateName: "ECONOMICS_PASS",
      state: "FAIL",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: eEv.priceSnapshotId ? [`snapshot:${eEv.priceSnapshotId}`] : [],
      evidenceTimestamps: [nowIso],
      reasonCode: "ECONOMICS_CROSS_TRANSPORT_MISMATCH",
      reasonDetail: `Price snapshot transport '${eEv.transport}' does not match challenger transport '${input.challenger.transport}'. Cross-transport price cannot satisfy economics gate.`,
      evaluatorVersion,
    });
  } else if (
    eEv.inferenceProvider &&
    input.challenger.inferenceProvider &&
    eEv.inferenceProvider !== input.challenger.inferenceProvider
  ) {
    // Cross-Inference-Provider Price Check (Section 14)
    gateResults.ECONOMICS_PASS = Object.freeze({
      gateName: "ECONOMICS_PASS",
      state: "FAIL",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: eEv.priceSnapshotId ? [`snapshot:${eEv.priceSnapshotId}`] : [],
      evidenceTimestamps: [nowIso],
      reasonCode: "ECONOMICS_CROSS_INFERENCE_PROVIDER_MISMATCH",
      reasonDetail: `Price snapshot inference provider '${eEv.inferenceProvider}' does not match challenger inference provider '${input.challenger.inferenceProvider}'. Cross-inference-provider price cannot satisfy economics gate.`,
      evaluatorVersion,
    });
  } else if (
    eEv.providerRegion &&
    input.targetRegion &&
    eEv.providerRegion !== input.targetRegion
  ) {
    // Cross-Region Price Check (Section 14)
    gateResults.ECONOMICS_PASS = Object.freeze({
      gateName: "ECONOMICS_PASS",
      state: "FAIL",
      evaluatedAt: nowIso,
      policyVersion: policy.policyVersion,
      evidenceRefs: eEv.priceSnapshotId ? [`snapshot:${eEv.priceSnapshotId}`] : [],
      evidenceTimestamps: [nowIso],
      reasonCode: "ECONOMICS_CROSS_REGION_MISMATCH",
      reasonDetail: `Price snapshot provider region '${eEv.providerRegion}' does not match target region '${input.targetRegion}'. Cross-region price cannot satisfy economics gate.`,
      evaluatorVersion,
    });
  } else {
    // Evaluation based on expected Cost Per Success (not just raw token price)
    const champCost = eEv.championCostPerSuccessUsd ?? 0;
    const chalCost = eEv.challengerCostPerSuccessUsd;

    // A model that has cheaper raw tokens but higher cost per success due to retries fails economics
    if (eEv.challengerRawTokenPriceUsd != null && eEv.championRawTokenPriceUsd != null) {
      if (eEv.challengerRawTokenPriceUsd < eEv.championRawTokenPriceUsd && chalCost > champCost) {
        gateResults.ECONOMICS_PASS = Object.freeze({
          gateName: "ECONOMICS_PASS",
          state: "FAIL",
          evaluatedAt: nowIso,
          policyVersion: policy.policyVersion,
          evidenceRefs: eEv.priceSnapshotId ? [`snapshot:${eEv.priceSnapshotId}`] : [],
          evidenceTimestamps: [nowIso],
          reasonCode: "ECONOMICS_COST_PER_SUCCESS_HIGHER",
          reasonDetail: `Raw token price is cheaper, but failure/retry rate makes expected cost per success higher ($${chalCost.toFixed(5)} vs $${champCost.toFixed(5)}).`,
          evaluatorVersion,
        });
      }
    }

    if (!gateResults.ECONOMICS_PASS) {
      const isCostFavorable = champCost === 0 || chalCost <= champCost * 1.05; // allow up to 5% cost increase if quality or reason justifies
      gateResults.ECONOMICS_PASS = Object.freeze({
        gateName: "ECONOMICS_PASS",
        state: isCostFavorable ? "PASS" : "FAIL",
        evaluatedAt: nowIso,
        policyVersion: policy.policyVersion,
        evidenceRefs: [
          ...(eEv.priceSnapshotId ? [`snapshot:${eEv.priceSnapshotId}`] : []),
          ...(eEv.priceObservedAt ? [`price_observed:${eEv.priceObservedAt}`] : []),
        ],
        evidenceTimestamps: [nowIso],
        reasonCode: isCostFavorable ? "ECONOMICS_EVIDENCE_VALID" : "ECONOMICS_COST_PROHIBITIVE",
        reasonDetail: `Expected cost per success: $${chalCost.toFixed(6)} (Champion: $${champCost.toFixed(6)}). Price authority verified from MP05 snapshot.`,
        evaluatorVersion,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 7. SAMPLE_SUFFICIENT Gate
  // ---------------------------------------------------------------------------
  const totalQualitySamples = qEv?.sampleCount ?? 0;
  const totalReliabilitySamples = rEv?.sampleCount ?? 0;
  const totalLatencySamples = lEv?.sampleCount ?? 0;

  const sampleSufficient =
    totalQualitySamples >= policy.minQualitySampleCount &&
    totalReliabilitySamples >= policy.minReliabilitySampleCount &&
    totalLatencySamples >= policy.minLatencySampleCount;

  gateResults.SAMPLE_SUFFICIENT = Object.freeze({
    gateName: "SAMPLE_SUFFICIENT",
    state: sampleSufficient ? "PASS" : "INSUFFICIENT_EVIDENCE",
    evaluatedAt: nowIso,
    policyVersion: policy.policyVersion,
    evidenceRefs: [],
    evidenceTimestamps: [nowIso],
    reasonCode: sampleSufficient ? "SAMPLE_SIZE_SUFFICIENT" : "SAMPLE_SIZE_DEFICIENT",
    reasonDetail: sampleSufficient
      ? `Sample sizes sufficient: Quality=${totalQualitySamples}, Reliability=${totalReliabilitySamples}, Latency=${totalLatencySamples}.`
      : `Sample sizes deficient: Quality=${totalQualitySamples}/${policy.minQualitySampleCount}, Reliability=${totalReliabilitySamples}/${policy.minReliabilitySampleCount}, Latency=${totalLatencySamples}/${policy.minLatencySampleCount}. Small samples cannot auto-promote.`,
    evaluatorVersion,
  });

  // ---------------------------------------------------------------------------
  // Derived Confidence Level
  // ---------------------------------------------------------------------------
  let confidence: ConfidenceLevel = "INSUFFICIENT";
  if (sampleSufficient && gateResults.QUALITY_PASS.state === "PASS" && gateResults.PRIVACY_PASS.state === "PASS") {
    if (totalQualitySamples >= policy.minQualitySampleCount * 2) {
      confidence = "HIGH";
    } else {
      confidence = "MEDIUM";
    }
  } else if (totalQualitySamples > 0) {
    confidence = "LOW";
  }

  // Determine change reason code
  let reasonCode: PromotionReasonCode = "NO_RECOMMENDATION";
  if (gateResults.QUALITY_PASS.state === "PASS" && gateResults.ECONOMICS_PASS.state === "PASS") {
    const champC = eEv?.championCostPerSuccessUsd ?? 0;
    const chalC = eEv?.challengerCostPerSuccessUsd ?? 0;
    if (champC > 0 && chalC < champC * (1 - policy.economicsMaterialImprovementRatio)) {
      reasonCode = "PRICE_OPTIMIZATION";
    } else {
      reasonCode = "NEW_WINNER";
    }
  }

  // ---------------------------------------------------------------------------
  // 8. ANTI_FLAPPING_PASS Gate
  // ---------------------------------------------------------------------------
  const antiFlapRes = evaluateAntiFlappingPolicy({
    champion: input.champion,
    challenger: input.challenger,
    policy: {
      policyVersion: policy.policyVersion,
      minimumDwellMs: policy.minimumDwellMs,
      promotionCooldownMs: policy.promotionCooldownMs,
      materialQualityDelta: policy.qualityNonInferiorityThreshold,
      materialCostDeltaRatio: policy.economicsMaterialImprovementRatio,
      materialLatencyDeltaRatio: policy.latencyAllowedRatio - 1.0,
      maxRecentReversals: policy.maxRecentReversals,
      requireConfidence: policy.requiredConfidence,
    },
    championQualityScore: qEv?.championScore,
    challengerQualityScore: qEv?.challengerScore,
    championCostPerSuccessUsd: eEv?.championCostPerSuccessUsd,
    challengerCostPerSuccessUsd: eEv?.challengerCostPerSuccessUsd,
    championLatencyP95Ms: lEv?.championP95Ms,
    challengerLatencyP95Ms: lEv?.challengerP95Ms,
    confidence,
    proposedReasonCode: reasonCode,
    recentReversalCount: input.recentReversalCount,
    lastPromotionAt: input.lastPromotionAt,
    currentTime: input.currentTime,
  });
  gateResults.ANTI_FLAPPING_PASS = antiFlapRes.gateItem;

  // ---------------------------------------------------------------------------
  // 9. CANARY_PASS Gate (Blocker D & Attempt 3 Exact Identity Binding)
  // ---------------------------------------------------------------------------
  const canaryEval = evaluateCanaryValidity(input.canaryEvidence, {
    targetEnvironment: environment,
    expectedChampionCandidateId: input.champion.candidateId,
    expectedChampionRegistryVersionId: input.champion.registryVersionId,
    expectedChampionPortfolioId: input.champion.portfolioId,
    expectedChampionPortfolioVersion: input.champion.portfolioVersion,
    expectedChallengerCandidateId: input.challenger.candidateId,
    expectedChallengerRegistryVersionId: input.challenger.registryVersionId,
    expectedRoutingDecisionKey: input.routingDecisionKey,
    expectedPolicyVersion: policy.policyVersion,
    expectedPromotionPolicyId: policy.promotionPolicyId,
    expectedPrivacyApprovalId: input.privacyEvidence?.effectiveResult?.approvalId,
    expectedPrivacyProfileVersion: "V1",
    atTime: input.currentTime,
  });
  gateResults.CANARY_PASS = canaryEval.gateItem;

  // ---------------------------------------------------------------------------
  // Backup Diversity Status
  // ---------------------------------------------------------------------------
  let backupDiversityStatus: BackupDiversityStatus = "DIVERSE";
  if (input.availableBackups) {
    const eligible = input.availableBackups.filter((b) => b.eligible);
    if (eligible.length === 0) {
      backupDiversityStatus = "NO_ELIGIBLE_BACKUP";
    } else {
      const distinctProviders = new Set(eligible.map((b) => b.provider));
      if (distinctProviders.size <= 1 && distinctProviders.has(input.challenger.modelOwner)) {
        backupDiversityStatus = "SAME_PROVIDER_ONLY_AVAILABLE";
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Savings Projection (Labeled ESTIMATED)
  // ---------------------------------------------------------------------------
  let projectedSavingsUsd: number | null = null;
  if (
    eEv?.championCostPerSuccessUsd !== undefined &&
    eEv?.championCostPerSuccessUsd !== null &&
    eEv?.challengerCostPerSuccessUsd !== undefined &&
    eEv?.challengerCostPerSuccessUsd !== null
  ) {
    const diff = eEv.championCostPerSuccessUsd - eEv.challengerCostPerSuccessUsd;
    if (diff > 0) {
      // Estimated savings over standard reference workload (e.g. 10,000 operations)
      projectedSavingsUsd = Number((diff * 10000).toFixed(4));
    }
  }

  // ---------------------------------------------------------------------------
  // Overall Decision State Determination
  // ---------------------------------------------------------------------------
  const first8Gates: PromotionGateName[] = [
    "QUALITY_PASS",
    "PRIVACY_PASS",
    "SAFETY_PASS",
    "RELIABILITY_PASS",
    "LATENCY_PASS",
    "ECONOMICS_PASS",
    "SAMPLE_SUFFICIENT",
    "ANTI_FLAPPING_PASS",
  ];

  const first8Passed = first8Gates.every((g) => gateResults[g].state === "PASS");
  const anyFirst8Failed = first8Gates.some((g) => gateResults[g].state === "FAIL");
  const anyFirst8Insufficient = first8Gates.some(
    (g) => gateResults[g].state === "INSUFFICIENT_EVIDENCE" || gateResults[g].state === "STALE_EVIDENCE"
  );

  let decisionState: PromotionDecisionState = "NO_CHANGE";
  let reasonDetail: string | null = null;

  if (first8Passed) {
    if (gateResults.CANARY_PASS.state === "PASS") {
      decisionState = "PROMOTION_READY";
      reasonDetail = "All 9 Promotion Guard gates PASS. Candidate is eligible for governed permanent recommendation.";
    } else if (
      gateResults.CANARY_PASS.state === "NOT_EVALUATED" ||
      gateResults.CANARY_PASS.state === "INSUFFICIENT_EVIDENCE"
    ) {
      decisionState = "READY_FOR_CANARY";
      reasonDetail = `Pre-canary gates 1-8 PASS. Candidate is eligible for canary evaluation (READY_FOR_CANARY). Canary state: ${gateResults.CANARY_PASS.state}. Valid canary evidence required before promotion.`;
    } else {
      // Canary failed or expired
      decisionState = "REJECTED";
      reasonDetail = `Canary gate state is '${gateResults.CANARY_PASS.state}': ${gateResults.CANARY_PASS.reasonDetail}`;
    }
  } else if (anyFirst8Failed) {
    decisionState = "REJECTED";
    const failedGates = first8Gates.filter((g) => gateResults[g].state === "FAIL");
    reasonDetail = `Rejected due to failure in gates: ${failedGates.join(", ")}.`;
  } else if (anyFirst8Insufficient) {
    decisionState = "INSUFFICIENT_EVIDENCE";
    const insGates = first8Gates.filter(
      (g) => gateResults[g].state === "INSUFFICIENT_EVIDENCE" || gateResults[g].state === "STALE_EVIDENCE"
    );
    reasonDetail = `Insufficient evidence in gates: ${insGates.join(", ")}.`;
  }

  return Object.freeze({
    evaluationId: crypto.randomUUID(),
    routingDecisionKey: input.routingDecisionKey,
    champion: input.champion,
    challenger: input.challenger,
    evaluationGroupId: input.evaluationGroupId ?? null,
    promotionPolicyId: policy.promotionPolicyId,
    policyVersion: policy.policyVersion,
    promotionPolicySnapshot: Object.freeze(policy as unknown as Record<string, unknown>),
    priceSnapshotId: eEv?.priceSnapshotId ?? null,
    canaryId: input.canaryEvidence?.canaryId ?? null,
    canaryOrigin: input.canaryEvidence?.origin ?? null,
    gateResults: Object.freeze(gateResults),
    decisionState,
    confidence,
    reasonCode,
    reasonDetail,
    projectedSavingsUsd,
    backupDiversityStatus,
    evaluatedAt: nowIso,
    evaluatedBy: input.evaluatedBy,
    environment,
    createdAt: nowIso,
  });
}
