import type { AulaGuardOperationalEvent } from "./types";

export interface AulaGuardOperationalSnapshot {
  totalEvents: number;
  uniqueRequestFingerprints: number;
  operationsObserved: string[];
  plansObserved: string[];
  preflightEvents: number;
  completedEvents: number;
  failedEvents: number;
  proposedAllow: number;
  proposedAllowBounded: number;
  proposedClarify: number;
  proposedDeny: number;
  proposedReview: number;
  missingPlanContext: number;
  missingUsageContext: number;
  missingPolicy: number;
  duplicateExecutionSuspicions: number;
  eventsWithExecutorCallsNotEqualToOne: number;
  sinkRecordedEvents: number;
  sinkNoopEvents: number;
  sinkFailedSafeEvents: number;
  providerCallsByAulaGuard: number;
  networkCallsByAulaGuard: number;
  rawInputExposureFailures: number;
  manifestCoveragePercent: number | null;
}

export function aggregateAulaGuardEvidence(events: AulaGuardOperationalEvent[]): AulaGuardOperationalSnapshot {
  const reqFingerprints = new Set<string>();
  const operations = new Set<string>();
  const plans = new Set<string>();

  let preflightEvents = 0;
  let completedEvents = 0;
  let failedEvents = 0;

  let proposedAllow = 0;
  let proposedAllowBounded = 0;
  let proposedClarify = 0;
  let proposedDeny = 0;
  let proposedReview = 0;

  let missingPlanContext = 0;
  const missingUsageContext = 0;
  const missingPolicy = 0;

  let duplicateExecutionSuspicions = 0;
  let eventsWithExecutorCallsNotEqualToOne = 0;

  let sinkRecordedEvents = 0;
  let sinkNoopEvents = 0;
  let sinkFailedSafeEvents = 0;

  let providerCallsByAulaGuard = 0;
  let networkCallsByAulaGuard = 0;
  let rawInputExposureFailures = 0;

  for (const ev of events) {
    reqFingerprints.add(ev.requestFingerprint);
    if (ev.operationKey) operations.add(ev.operationKey);
    if (ev.planTier) plans.add(ev.planTier);

    if (ev.phase === "preflight_evaluated") preflightEvents++;
    else if (ev.phase === "execution_completed") completedEvents++;
    else if (ev.phase === "execution_failed") failedEvents++;

    if (ev.phase === "preflight_evaluated") {
      if (ev.scopeProposedDecision === "allow") proposedAllow++;
      else if (ev.scopeProposedDecision === "allow_bounded") proposedAllowBounded++;
      else if (ev.scopeProposedDecision === "clarify_local") proposedClarify++;
      else if (ev.scopeProposedDecision === "deny_local") proposedDeny++;
      else if (ev.scopeProposedDecision === "blocked_pending_review") proposedReview++;
    }

    if (ev.reasonGroups.includes("missing_context")) {
      missingPlanContext++; // simplified
    }

    if (ev.duplicateExecutionSuspected) duplicateExecutionSuspicions++;
    if (ev.phase !== "preflight_evaluated" && ev.executorCallsObserved !== 1) {
      eventsWithExecutorCallsNotEqualToOne++;
    }

    if (ev.sinkStatus === "recorded") sinkRecordedEvents++;
    else if (ev.sinkStatus === "noop") sinkNoopEvents++;
    else if (ev.sinkStatus === "failed_safe") sinkFailedSafeEvents++;

    providerCallsByAulaGuard += ev.providerCallsByAulaGuard;
    networkCallsByAulaGuard += ev.networkCallsByAulaGuard;
    if (ev.containsRawInput) rawInputExposureFailures++;
  }

  return {
    totalEvents: events.length,
    uniqueRequestFingerprints: reqFingerprints.size,
    operationsObserved: Array.from(operations).sort(),
    plansObserved: Array.from(plans).sort(),
    preflightEvents,
    completedEvents,
    failedEvents,
    proposedAllow,
    proposedAllowBounded,
    proposedClarify,
    proposedDeny,
    proposedReview,
    missingPlanContext,
    missingUsageContext,
    missingPolicy,
    duplicateExecutionSuspicions,
    eventsWithExecutorCallsNotEqualToOne,
    sinkRecordedEvents,
    sinkNoopEvents,
    sinkFailedSafeEvents,
    providerCallsByAulaGuard,
    networkCallsByAulaGuard,
    rawInputExposureFailures,
    manifestCoveragePercent: events.length > 0 ? null : null // We can't know global manifest coverage from just a list of events unless we have the full manifest
  };
}
