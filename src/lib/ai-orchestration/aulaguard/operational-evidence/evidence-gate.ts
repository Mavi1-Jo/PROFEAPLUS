import type { AulaGuardOperationalSnapshot } from "./aggregator";

export type AulaGuardManualReviewOutcome =
  | "confirmed_correct"
  | "false_positive"
  | "false_negative"
  | "uncertain"
  | "not_reviewable";

export interface AulaGuardManualReviewSummary {
  reviewedCases: number;
  confirmedCorrect: number;
  falsePositives: number;
  falseNegatives: number;
  uncertain: number;
  notReviewable: number;
}

export interface AulaGuardOperationalEvidenceCriteria {
  minimumUniqueRequests: number;
  minimumObservationDays: number;
  minimumReviewedCases: number;
  requireAllActivePlansCovered: boolean;
  requireAllProductOperationsCovered: boolean;
  requireZeroCriticalFalsePositives: boolean;
  requireZeroDuplicateExecutions: boolean;
  requireRollbackValidated: boolean;
  requireKillSwitchValidated: boolean;
  requireAtomicPersistenceReady: boolean;
}

export interface AulaGuardOperationalEvidenceInput {
  snapshot: AulaGuardOperationalSnapshot;
  observationDays: number;
  activePlansCovered: boolean;
  productOperationsCovered: boolean;
  manualReview: AulaGuardManualReviewSummary;
  rollbackValidated: boolean;
  killSwitchValidated: boolean;
  atomicPersistenceReady: boolean;
}

export interface AulaGuardOperationalEvidenceGateResult {
  technicalReadiness: "pass" | "fail";
  operationalEvidenceStatus:
    | "insufficient"
    | "collection_ready"
    | "collection_active_preview"
    | "representative";
  rolloutDecision:
    | "hold"
    | "continue_observe_only"
    | "candidate_for_internal_pilot";
  activationAllowed: false;
  recommendedMode: "observe_only";
  blockingReasons: string[];
  passedCriteria: string[];
  containsRawInput: false;
}

export function evaluateOperationalEvidenceGate(
  input: AulaGuardOperationalEvidenceInput,
  criteria: AulaGuardOperationalEvidenceCriteria
): AulaGuardOperationalEvidenceGateResult {
  const blockingReasons: string[] = [];
  const passedCriteria: string[] = [];

  let isRepresentative = true;

  if (input.snapshot.uniqueRequestFingerprints < criteria.minimumUniqueRequests) {
    blockingReasons.push(`Insufficient requests: ${input.snapshot.uniqueRequestFingerprints} < ${criteria.minimumUniqueRequests}`);
    isRepresentative = false;
  } else {
    passedCriteria.push("minimumUniqueRequests");
  }

  if (input.observationDays < criteria.minimumObservationDays) {
    blockingReasons.push(`Insufficient observation days: ${input.observationDays} < ${criteria.minimumObservationDays}`);
    isRepresentative = false;
  } else {
    passedCriteria.push("minimumObservationDays");
  }

  if (input.manualReview.reviewedCases < criteria.minimumReviewedCases) {
    blockingReasons.push(`Insufficient reviewed cases: ${input.manualReview.reviewedCases} < ${criteria.minimumReviewedCases}`);
    isRepresentative = false;
  } else {
    passedCriteria.push("minimumReviewedCases");
  }

  if (criteria.requireAllActivePlansCovered && !input.activePlansCovered) {
    blockingReasons.push("Active plans not fully covered");
    isRepresentative = false;
  } else {
    passedCriteria.push("activePlansCovered");
  }

  if (criteria.requireAllProductOperationsCovered && !input.productOperationsCovered) {
    blockingReasons.push("Product operations not fully covered");
    isRepresentative = false;
  } else {
    passedCriteria.push("productOperationsCovered");
  }

  if (criteria.requireZeroCriticalFalsePositives && input.manualReview.falsePositives > 0) {
    blockingReasons.push("Critical false positives detected in manual review");
    isRepresentative = false;
  } else {
    passedCriteria.push("zeroCriticalFalsePositives");
  }

  if (criteria.requireZeroDuplicateExecutions && input.snapshot.eventsWithExecutorCallsNotEqualToOne > 0) {
    blockingReasons.push("Duplicate executions detected");
    isRepresentative = false;
  } else {
    passedCriteria.push("zeroDuplicateExecutions");
  }

  if (criteria.requireRollbackValidated && !input.rollbackValidated) {
    blockingReasons.push("Rollback not validated");
    isRepresentative = false;
  } else {
    passedCriteria.push("rollbackValidated");
  }

  if (criteria.requireKillSwitchValidated && !input.killSwitchValidated) {
    blockingReasons.push("Kill switch not validated");
    isRepresentative = false;
  } else {
    passedCriteria.push("killSwitchValidated");
  }

  if (criteria.requireAtomicPersistenceReady && !input.atomicPersistenceReady) {
    blockingReasons.push("Atomic persistence not ready");
    isRepresentative = false;
  } else {
    passedCriteria.push("atomicPersistenceReady");
  }

  let operationalEvidenceStatus: "insufficient" | "collection_ready" | "collection_active_preview" | "representative" = "insufficient";
  if (isRepresentative) {
    operationalEvidenceStatus = "representative";
  } else if (input.atomicPersistenceReady) {
    operationalEvidenceStatus = "collection_active_preview";
  } else {
    operationalEvidenceStatus = "collection_ready";
  }

  return {
    technicalReadiness: input.snapshot.rawInputExposureFailures === 0 && input.snapshot.networkCallsByAulaGuard === 0 ? "pass" : "fail",
    operationalEvidenceStatus,
    rolloutDecision: isRepresentative ? "candidate_for_internal_pilot" : "continue_observe_only",
    activationAllowed: false, // 18.39 Rule
    recommendedMode: "observe_only",
    blockingReasons,
    passedCriteria,
    containsRawInput: false
  };
}
