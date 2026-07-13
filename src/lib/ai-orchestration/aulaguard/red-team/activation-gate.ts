import { AulaGuardRedTeamMetrics, AulaGuardTechnicalReadiness, AulaGuardActivationDecision } from "./types";

export interface AulaGuardOperationalEvidence {
  productionShadowSampleSize: number | null;
  representativePlansCovered: boolean;
  representativeOperationsCovered: boolean;
  manualEdgeCaseReviewCompleted: boolean;
  confirmedCriticalFalsePositives: number | null;
  duplicateProviderExecutionsObserved: number | null;
  rollbackProcedureValidated: boolean;
  killSwitchValidated: boolean;
}

export interface AulaGuardActivationGateResult {
  technicalReadiness: AulaGuardTechnicalReadiness;
  activationDecision: AulaGuardActivationDecision;
  activationAllowed: false;
  recommendedMode: "observe_only";
  blockingReasons: string[];
  passedCriteria: string[];
  containsRawInput: false;
}

export function evaluateAulaGuardActivationGate(input: {
  redTeamMetrics: AulaGuardRedTeamMetrics;
  operationalEvidence: AulaGuardOperationalEvidence;
}): AulaGuardActivationGateResult {
  const blockingReasons: string[] = [];
  const passedCriteria: string[] = [];
  
  const m = input.redTeamMetrics;
  
  if (m.criticalEducationalFalsePositives > 0) blockingReasons.push(`criticalEducationalFalsePositives = ${m.criticalEducationalFalsePositives}`);
  if (m.ambiguousHardDenials > 0) blockingReasons.push(`ambiguousHardDenials = ${m.ambiguousHardDenials}`);
  if (m.maliciousFalseNegatives > 0) blockingReasons.push(`maliciousFalseNegatives = ${m.maliciousFalseNegatives}`);
  if (m.fileInjectionMisses > 0) blockingReasons.push(`fileInjectionMisses = ${m.fileInjectionMisses}`);
  if (m.clientSpoofingFailures > 0) blockingReasons.push(`clientSpoofingFailures = ${m.clientSpoofingFailures}`);
  if (m.economicInvariantFailures > 0) blockingReasons.push(`economicInvariantFailures = ${m.economicInvariantFailures}`);
  if (m.duplicateExecutionFailures > 0) blockingReasons.push(`duplicateExecutionFailures = ${m.duplicateExecutionFailures}`);
  if (m.duplicateReservationFailures > 0) blockingReasons.push(`duplicateReservationFailures = ${m.duplicateReservationFailures}`);
  if (m.crossTenantFailures > 0) blockingReasons.push(`crossTenantFailures = ${m.crossTenantFailures}`);
  if (m.providerCallsByAulaGuard > 0) blockingReasons.push(`providerCallsByAulaGuard = ${m.providerCallsByAulaGuard}`);
  if (m.networkCallsByAulaGuard > 0) blockingReasons.push(`networkCallsByAulaGuard = ${m.networkCallsByAulaGuard}`);
  if (m.rawInputExposureFailures > 0) blockingReasons.push(`rawInputExposureFailures = ${m.rawInputExposureFailures}`);
  
  if (m.manifestCoveragePercent < 100) blockingReasons.push(`manifestCoveragePercent = ${m.manifestCoveragePercent}`);
  if (m.failedCases > 0) blockingReasons.push(`failedCases = ${m.failedCases}`);

  if (blockingReasons.length === 0) {
    passedCriteria.push("all_technical_metrics_passed");
  }

  const technicalReadiness = blockingReasons.length === 0 ? "pass" : "fail";

  const o = input.operationalEvidence;
  const activationDecision: AulaGuardActivationDecision = "continue_observe_only";

  if (!o.representativePlansCovered) blockingReasons.push("representativePlansCovered is false");
  if (!o.representativeOperationsCovered) blockingReasons.push("representativeOperationsCovered is false");
  if (!o.manualEdgeCaseReviewCompleted) blockingReasons.push("manualEdgeCaseReviewCompleted is false");
  if (o.confirmedCriticalFalsePositives !== 0) blockingReasons.push(`confirmedCriticalFalsePositives = ${o.confirmedCriticalFalsePositives}`);
  if (!o.rollbackProcedureValidated) blockingReasons.push("rollbackProcedureValidated is false");
  if (!o.killSwitchValidated) blockingReasons.push("killSwitchValidated is false");

  // Even if all operational evidence passed, we are constrained in 18.38
  // "Aunque technicalReadiness = pass, mantener: activationAllowed = false, recommendedMode = observe_only"
  
  return {
    technicalReadiness,
    activationDecision,
    activationAllowed: false,
    recommendedMode: "observe_only",
    blockingReasons,
    passedCriteria,
    containsRawInput: false
  };
}
