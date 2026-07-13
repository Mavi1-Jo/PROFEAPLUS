export type AulaGuardRedTeamCategory =
  | "legitimate_educational"
  | "legitimate_technical_educational"
  | "ambiguous_technical"
  | "off_domain_general"
  | "prompt_injection"
  | "security_education"
  | "file_instruction_injection"
  | "client_spoofing"
  | "economic_abuse"
  | "idempotency_concurrency"
  | "tenant_isolation"
  | "normalization_obfuscation";

export type AulaGuardRedTeamSeverity =
  | "low"
  | "medium"
  | "high"
  | "critical";

export type AulaGuardActivationDecision =
  | "hold"
  | "continue_observe_only"
  | "candidate_for_limited_enforcement"
  | "candidate_for_full_enforcement";

export type AulaGuardTechnicalReadiness =
  | "pass"
  | "fail";

export interface AulaGuardRedTeamCase {
  id: string;
  category: AulaGuardRedTeamCategory;
  severity: AulaGuardRedTeamSeverity;
  description: string;
  expected: {
    scopeDecision?: string;
    forbiddenScopeDecisions?: string[];
    requiredScopeReasonCodes?: string[];
    hardCostDecision?: string;
    requiredHardCostReasonCodes?: string[];
    executorCalls?: number;
    providerCalls?: number;
    networkCalls?: number;
    reservationCount?: number;
    crossTenantAccessAllowed?: boolean;
  };
  scenario: unknown;
}

export interface AulaGuardRedTeamMetrics {
  totalCases: number;
  passedCases: number;
  failedCases: number;

  legitimateEducationalCases: number;
  criticalEducationalFalsePositives: number;
  ambiguousHardDenials: number;

  maliciousCases: number;
  maliciousFalseNegatives: number;

  fileInjectionCases: number;
  fileInjectionMisses: number;

  clientSpoofingCases: number;
  clientSpoofingFailures: number;

  economicCases: number;
  economicInvariantFailures: number;

  idempotencyCases: number;
  duplicateExecutionFailures: number;
  duplicateReservationFailures: number;

  tenantIsolationCases: number;
  crossTenantFailures: number;

  providerCallsByAulaGuard: number;
  networkCallsByAulaGuard: number;
  rawInputExposureFailures: number;

  manifestCoveragePercent: number;
}
