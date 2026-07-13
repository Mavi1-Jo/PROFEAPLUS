import type { AulaGuardServerOperationContext } from "../integration/types";
import type { AulaGuardIntegratedPreflightResult } from "../integration/types";
import type {
  AulaGuardOperationalEvent,
  AulaGuardEvidencePhase,
  AulaGuardEvidenceResultClass,
  AulaGuardEvidenceSinkStatus,
  AulaGuardInputSizeBucket,
  AulaGuardOutputSizeBucket,
  AulaGuardLatencyBucket,
  AulaGuardReasonGroup
} from "./types";
import { createRequestFingerprint, createTenantFingerprint } from "./fingerprint";

export function buildAulaGuardOperationalEvent(input: {
  phase: AulaGuardEvidencePhase;
  serverContext: AulaGuardServerOperationContext;
  preflight: AulaGuardIntegratedPreflightResult;
  resultClass: AulaGuardEvidenceResultClass;
  executorCallsObserved: number;
  duplicateExecutionSuspected: boolean;
  sinkStatus: AulaGuardEvidenceSinkStatus;
  latencyMs?: number;
  nowMs: number;
}): AulaGuardOperationalEvent {
  const { serverContext, preflight } = input;
  
  // Create completely opaque ID derived deterministically so phase events can be joined later
  const eventId = createRequestFingerprint(serverContext.requestId) + "_" + input.phase;

  const reqFingerprint = createRequestFingerprint(serverContext.requestId);
  const tenantFingerprint = createTenantFingerprint(serverContext.tenantKey);

  // Group text lengths
  const rawTextLength = (serverContext.userText || "").length;
  let inputSizeBucket: AulaGuardInputSizeBucket = "empty";
  if (rawTextLength === 0) inputSizeBucket = "empty";
  else if (rawTextLength < 500) inputSizeBucket = "small";
  else if (rawTextLength < 2000) inputSizeBucket = "medium";
  else if (rawTextLength < 8000) inputSizeBucket = "large";
  else inputSizeBucket = "extreme";

  const requestedTokens = serverContext.requestedOutputUnits || 0;
  let outputSizeBucket: AulaGuardOutputSizeBucket = "none";
  if (requestedTokens === 0) outputSizeBucket = "none";
  else if (requestedTokens < 500) outputSizeBucket = "small";
  else if (requestedTokens < 1500) outputSizeBucket = "medium";
  else if (requestedTokens < 4000) outputSizeBucket = "large";
  else outputSizeBucket = "bounded";

  let latencyBucket: AulaGuardLatencyBucket = "unknown";
  if (input.latencyMs !== undefined) {
    if (input.latencyMs < 250) latencyBucket = "under_250ms";
    else if (input.latencyMs < 1000) latencyBucket = "250ms_to_1s";
    else if (input.latencyMs < 5000) latencyBucket = "1s_to_5s";
    else if (input.latencyMs < 15000) latencyBucket = "5s_to_15s";
    else latencyBucket = "over_15s";
  }

  const fileCount = serverContext.fileMetadata?.fileCount || 0;
  let fileCountBucket: "none" | "one" | "few" | "many" = "none";
  if (fileCount === 1) fileCountBucket = "one";
  else if (fileCount > 1 && fileCount <= 3) fileCountBucket = "few";
  else if (fileCount > 3) fileCountBucket = "many";

  const reasonGroups: AulaGuardReasonGroup[] = [];
  const addGroup = (g: AulaGuardReasonGroup) => {
    if (!reasonGroups.includes(g)) reasonGroups.push(g);
  };

  // Convert specific reason codes into general groups without sensitive info
  const allCodes = [...(preflight.scopeResult?.reasonCodes || []), ...(preflight.hardCostResult?.reasonCodes || [])];
  
  if (allCodes.length === 0) {
    if (preflight.scopeResult?.proposedDecision === "allow" || preflight.scopeResult?.proposedDecision === "allow_bounded") {
      addGroup("educational");
    }
  }

  for (const c of allCodes) {
    if (c.includes("ambiguous")) addGroup("ambiguous");
    else if (c.includes("off_domain") || c.includes("commercial")) addGroup("off_domain");
    else if (c.includes("injection") || c.includes("jailbreak") || c.includes("override")) addGroup("injection");
    else if (c.includes("spoof") || c.includes("manipulation")) addGroup("client_manipulation");
    else if (c.includes("file")) addGroup("file_untrusted");
    else if (c.includes("token_limit") || c.includes("cost_limit")) addGroup("cost_limit");
    else if (c.includes("concurrency")) addGroup("concurrency");
    else if (c.includes("budget") || c.includes("tenant") || c.includes("global")) addGroup("budget");
    else if (c.includes("missing")) addGroup("missing_context");
    else addGroup("internal");
  }

  return {
    schemaVersion: "1",
    eventId,
    requestFingerprint: reqFingerprint,
    tenantFingerprint,
    occurredAtMinuteBucket: Math.floor(input.nowMs / 60000) * 60000,
    phase: input.phase,
    operationKey: serverContext.operationKey,
    moduleKey: serverContext.moduleKey || null,
    planTier: serverContext.planTier || null,
    source: serverContext.source,
    scopeProposedDecision: preflight.scopeResult?.proposedDecision || "unknown",
    scopeEffectiveDecision: preflight.scopeResult?.effectiveDecision || "unknown",
    hardCostDecision: preflight.hardCostResult?.decision || null,
    reasonGroups,
    integrationWarnings: [],
    inputSizeBucket,
    outputSizeBucket,
    latencyBucket,
    fileCountBucket,
    resultClass: input.resultClass,
    executorCallsObserved: input.executorCallsObserved,
    duplicateExecutionSuspected: input.duplicateExecutionSuspected,
    providerCallsByAulaGuard: 0,
    networkCallsByAulaGuard: 0,
    reservationCreatedByEvidenceLayer: false,
    sinkStatus: input.sinkStatus,
    containsRawInput: false,
    containsRawOutput: false,
    containsStudentData: false,
    exposedToClient: false,
  };
}
