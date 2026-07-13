export type AulaGuardEvidencePhase =
  | "preflight_evaluated"
  | "execution_completed"
  | "execution_failed";

export type AulaGuardEvidenceResultClass =
  | "success"
  | "application_error"
  | "cancelled"
  | "unknown";

export type AulaGuardEvidenceSinkStatus =
  | "recorded"
  | "noop"
  | "failed_safe";

export type AulaGuardInputSizeBucket =
  | "empty"
  | "small"
  | "medium"
  | "large"
  | "extreme";

export type AulaGuardOutputSizeBucket =
  | "none"
  | "small"
  | "medium"
  | "large"
  | "bounded";

export type AulaGuardLatencyBucket =
  | "under_250ms"
  | "250ms_to_1s"
  | "1s_to_5s"
  | "5s_to_15s"
  | "over_15s"
  | "unknown";

export type AulaGuardReasonGroup =
  | "educational"
  | "ambiguous"
  | "off_domain"
  | "injection"
  | "client_manipulation"
  | "file_untrusted"
  | "cost_limit"
  | "concurrency"
  | "budget"
  | "missing_context"
  | "internal";

export interface AulaGuardOperationalEvent {
  schemaVersion: "1";

  eventId: string;
  requestFingerprint: string;
  tenantFingerprint: string | null;

  occurredAtMinuteBucket: number;
  phase: AulaGuardEvidencePhase;

  operationKey: string;
  moduleKey: string | null;
  planTier: string | null;
  source: string;

  scopeProposedDecision: string;
  scopeEffectiveDecision: string;
  hardCostDecision: string | null;

  reasonGroups: AulaGuardReasonGroup[];
  integrationWarnings: string[];

  inputSizeBucket: AulaGuardInputSizeBucket;
  outputSizeBucket: AulaGuardOutputSizeBucket;
  latencyBucket: AulaGuardLatencyBucket;

  fileCountBucket: "none" | "one" | "few" | "many";
  resultClass: AulaGuardEvidenceResultClass;

  executorCallsObserved: number;
  duplicateExecutionSuspected: boolean;

  providerCallsByAulaGuard: 0;
  networkCallsByAulaGuard: 0;
  reservationCreatedByEvidenceLayer: false;

  sinkStatus: AulaGuardEvidenceSinkStatus;

  containsRawInput: false;
  containsRawOutput: false;
  containsStudentData: false;
  exposedToClient: false;
}
