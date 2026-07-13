export interface AulaGuardShadowPilotSnapshot {
  totalRows: number;
  uniqueEvents: number;
  duplicateRowsIgnored: number;
  uniqueRequests: number;

  operationKeysObserved: string[];
  planTiersObserved: string[];

  operationCoveragePercent: number | null;
  activePlanCoveragePercent: number | null;

  preflightEvents: number;
  completedEvents: number;
  failedEvents: number;
  requestsWithoutTerminalEvent: number;
  terminalEventsWithoutPreflight: number;

  proposedAllow: number;
  proposedAllowBounded: number;
  proposedClarify: number;
  proposedDeny: number;
  proposedReview: number;

  missingPlanContext: number;
  missingUsageContext: number;
  missingPolicy: number;

  duplicateExecutionSuspicions: number;
  executorCallInvariantFailures: number;

  persistenceFailures: number;

  providerCallsByAulaGuard: number;
  rawInputExposureFailures: number;
  rawOutputExposureFailures: number;
}
