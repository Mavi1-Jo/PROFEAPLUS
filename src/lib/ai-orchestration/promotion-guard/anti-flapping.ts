/**
 * PROFE A+ — AI ORCHESTRATION (AIORCH-MP06)
 * Centralized Anti-Flapping Policy Evaluator
 *
 * Prevents A -> B -> A -> B churn from normal minor fluctuations.
 * Considers:
 * - Minimum dwell time of the current Champion
 * - Promotion cooldown
 * - Material improvement thresholds (quality delta, cost per success ratio, latency)
 * - Historical reversal count
 * - Evidence confidence
 *
 * Invariant: Anti-flapping governs permanent promotions ONLY.
 * It NEVER blocks temporary MP04 health failovers (ANTI_FLAP_BLOCKS_TEMPORARY_HEALTH_FAILOVER = False).
 */

import {
  AntiFlappingPolicy,
  ChampionIdentity,
  ChallengerIdentity,
  GateResultItem,
  PromotionGateState,
  ConfidenceLevel,
  PromotionReasonCode,
} from "./types";

export const ANTI_FLAP_BLOCKS_TEMPORARY_HEALTH_FAILOVER = false;

export interface AntiFlappingEvidenceInput {
  readonly champion: ChampionIdentity;
  readonly challenger: ChallengerIdentity;
  readonly policy: AntiFlappingPolicy;
  readonly championQualityScore?: number | null;
  readonly challengerQualityScore?: number | null;
  readonly championCostPerSuccessUsd?: number | null;
  readonly challengerCostPerSuccessUsd?: number | null;
  readonly championLatencyP95Ms?: number | null;
  readonly challengerLatencyP95Ms?: number | null;
  readonly confidence: ConfidenceLevel;
  readonly proposedReasonCode: PromotionReasonCode;
  readonly recentReversalCount?: number;
  readonly lastPromotionAt?: string | null;
  readonly currentTime?: string;
}

export interface AntiFlappingEvaluationResult {
  readonly gateItem: GateResultItem;
  readonly passed: boolean;
  readonly dwellSatisfied: boolean;
  readonly cooldownSatisfied: boolean;
  readonly materialImprovementSatisfied: boolean;
  readonly reversalsSatisfied: boolean;
  readonly confidenceSatisfied: boolean;
}

export function evaluateAntiFlappingPolicy(
  input: AntiFlappingEvidenceInput
): AntiFlappingEvaluationResult {
  const now = input.currentTime ? new Date(input.currentTime).getTime() : Date.now();
  const nowIso = new Date(now).toISOString();
  const { policy, champion, confidence, proposedReasonCode } = input;

  // Emergency reasons bypass normal dwell & material improvement checks
  const isEmergencyOrMandatory =
    proposedReasonCode === "DEPRECATION_MIGRATION" ||
    proposedReasonCode === "PRIVACY_BLOCK" ||
    proposedReasonCode === "QUALITY_ROLLBACK";

  // 1. Dwell Check
  let dwellSatisfied = true;
  let dwellReason: string | null = null;
  if (champion.activatedAt && !isEmergencyOrMandatory) {
    const activatedMs = new Date(champion.activatedAt).getTime();
    const elapsedDwellMs = now - activatedMs;
    if (elapsedDwellMs < policy.minimumDwellMs) {
      dwellSatisfied = false;
      dwellReason = `Champion dwell duration ${elapsedDwellMs}ms is below minimum required ${policy.minimumDwellMs}ms.`;
    }
  }

  // 2. Cooldown Check
  let cooldownSatisfied = true;
  let cooldownReason: string | null = null;
  if (input.lastPromotionAt && !isEmergencyOrMandatory) {
    const lastPromoMs = new Date(input.lastPromotionAt).getTime();
    const elapsedCooldownMs = now - lastPromoMs;
    if (elapsedCooldownMs < policy.promotionCooldownMs) {
      cooldownSatisfied = false;
      cooldownReason = `Promotion cooldown active: elapsed ${elapsedCooldownMs}ms < required ${policy.promotionCooldownMs}ms.`;
    }
  }

  // 3. Material Improvement Check
  let materialImprovementSatisfied = true;
  let materialReason: string | null = null;
  if (!isEmergencyOrMandatory) {
    const champQ = input.championQualityScore ?? 0;
    const chalQ = input.challengerQualityScore ?? 0;
    const qualityDelta = chalQ - champQ;

    if (proposedReasonCode === "PRICE_OPTIMIZATION") {
      const champC = input.championCostPerSuccessUsd ?? 0;
      const chalC = input.challengerCostPerSuccessUsd ?? 0;
      const costDeltaRatio = champC > 0 ? (champC - chalC) / champC : 0;

      if (costDeltaRatio < policy.materialCostDeltaRatio) {
        materialImprovementSatisfied = false;
        materialReason = `Cost improvement ${(costDeltaRatio * 100).toFixed(2)}% does not meet material threshold ${(policy.materialCostDeltaRatio * 100).toFixed(2)}%.`;
      }
    } else {
      // General NEW_WINNER / QUALITY
      if (qualityDelta < policy.materialQualityDelta) {
        materialImprovementSatisfied = false;
        materialReason = `Quality improvement ${(qualityDelta * 100).toFixed(2)}% does not meet material threshold ${(policy.materialQualityDelta * 100).toFixed(2)}%.`;
      }
    }
  }

  // 4. Reversal History Check
  const recentReversals = input.recentReversalCount ?? 0;
  const reversalsSatisfied = isEmergencyOrMandatory || recentReversals <= policy.maxRecentReversals;
  const reversalReason = !reversalsSatisfied
    ? `Recent model reversal count ${recentReversals} exceeds maximum allowed ${policy.maxRecentReversals}.`
    : null;

  // 5. Confidence Check
  const confidenceSatisfied =
    confidence === "HIGH" ||
    confidence === "MEDIUM" ||
    (confidence === "LOW" && isEmergencyOrMandatory);

  const passed =
    dwellSatisfied &&
    cooldownSatisfied &&
    materialImprovementSatisfied &&
    reversalsSatisfied &&
    confidenceSatisfied;

  const failureReasons = [
    dwellReason,
    cooldownReason,
    materialReason,
    reversalReason,
    !confidenceSatisfied ? `Confidence '${confidence}' insufficient for promotion.` : null,
  ].filter(Boolean);

  let state: PromotionGateState = "FAIL";
  if (passed) {
    state = "PASS";
  } else if (
    !confidenceSatisfied &&
    dwellSatisfied &&
    cooldownSatisfied &&
    reversalsSatisfied
  ) {
    state = "INSUFFICIENT_EVIDENCE";
  }

  const gateItem: GateResultItem = Object.freeze({
    gateName: "ANTI_FLAPPING_PASS",
    state,
    evaluatedAt: nowIso,
    policyVersion: policy.policyVersion,
    evidenceRefs: [
      champion.portfolioId ? `portfolio:${champion.portfolioId}` : "portfolio:unknown",
      champion.activatedAt ? `activated:${champion.activatedAt}` : "activated:unknown",
    ],
    evidenceTimestamps: [nowIso],
    reasonCode: passed
      ? "ANTI_FLAPPING_SATISFIED"
      : state === "INSUFFICIENT_EVIDENCE"
      ? "ANTI_FLAPPING_INSUFFICIENT_CONFIDENCE"
      : "ANTI_FLAPPING_BLOCKED",
    reasonDetail: passed
      ? "Anti-flapping policy satisfied: dwell, cooldown, material improvement, and reversal checks passed."
      : failureReasons.join(" "),
    evaluatorVersion: "MP06-V1.0",
  });

  return Object.freeze({
    gateItem,
    passed,
    dwellSatisfied,
    cooldownSatisfied,
    materialImprovementSatisfied,
    reversalsSatisfied,
    confidenceSatisfied,
  });
}
