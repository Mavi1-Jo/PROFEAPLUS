export type AulaGuardPrivatePersistenceStatus =
  | "not_deployed"
  | "available"
  | "unavailable"
  | "failed_safe";

export interface AulaGuardShadowEvidenceRecord {
  schemaVersion: "1";

  eventId: string;
  requestFingerprint: string;

  occurredAtMinuteBucket: number;
  expiresAtMinuteBucket: number;

  phase:
    | "preflight_evaluated"
    | "execution_completed"
    | "execution_failed";

  operationKey: string;
  moduleKey: string | null;
  planTier: string | null;
  source: string;

  scopeProposedDecision: string;
  scopeEffectiveDecision: string;
  hardCostDecision: string | null;

  reasonGroups: string[];
  integrationWarnings: string[];

  inputSizeBucket: string;
  outputSizeBucket: string;
  latencyBucket: string;
  fileCountBucket: string;
  resultClass: string;

  executorCallsObserved: number;
  duplicateExecutionSuspected: boolean;

  containsRawInput: false;
  containsRawOutput: false;
  containsStudentData: false;
}

export interface AulaGuardPrivateAggregateSnapshot {
  totalEvents: number;
  uniqueRequests: number;

  operationsObserved: string[];
  planTiersObserved: string[];

  preflightEvents: number;
  completedEvents: number;
  failedEvents: number;

  proposedAllow: number;
  proposedAllowBounded: number;
  proposedClarify: number;
  proposedDeny: number;
  proposedReview: number;

  duplicateExecutionSuspicions: number;
  executorInvariantFailures: number;

  rawInputExposureFailures: number;
  rawOutputExposureFailures: number;
  studentDataExposureFailures: number;

  expiredRowsPendingPurge: number;

  containsRawRows: false;
  containsFingerprints: false;
}

export interface AulaGuardPrivatePersistenceResolution {
  implementationReady: boolean;
  schemaDeployed: boolean;
  storeAvailable: boolean;
  sinkEnabled: boolean;

  effectiveSinkKind: "noop" | "private_shadow_store";

  status:
    | "persistence_ready_not_deployed"
    | "persistence_unavailable"
    | "collection_active_preview";

  reasonCodes: string[];
  exposedToClient: false;
}
