import { 
  AulaGuardIntegrationMode, 
  AulaGuardServerOperationContext,
  AulaGuardIntegratedPreflightResult,
  AulaGuardIntegrationWarning
} from "./types";
import { DEFAULT_AULAGUARD_INTEGRATION_MODE } from "./constants";
import { getAulaGuardOperationManifestEntry } from "./operation-manifest";
import { resolveAulaGuardPlanPolicy } from "./plan-policy-resolver";
import { evaluateEducationalScope } from "../educational-scope-guard";
import { evaluateHardCostRequest } from "../hard-cost/hard-cost-guard";
import { AulaGuardInput } from "../types";
import { AulaGuardHardCostInput } from "../hard-cost/types";

export function evaluateAulaGuardPreflight(
  context: AulaGuardServerOperationContext,
  options?: {
    mode?: AulaGuardIntegrationMode;
  }
): AulaGuardIntegratedPreflightResult {
  const mode = options?.mode || DEFAULT_AULAGUARD_INTEGRATION_MODE;
  const warnings: AulaGuardIntegrationWarning[] = [];

  const manifest = getAulaGuardOperationManifestEntry(context.operationKey);
  if (!manifest) {
    warnings.push("operation_not_in_manifest");
  }

  // Check plan status
  if (context.planStatus === "missing" || context.planStatus === "unsupported") {
    warnings.push("plan_context_missing");
  }

  // Resolve Policy
  let policy = null;
  if (manifest && context.planTier) {
    policy = resolveAulaGuardPlanPolicy({
      planTier: context.planTier,
      operationKey: context.operationKey,
      operation: manifest
    });
  }
  
  if (!policy) {
    warnings.push("operation_policy_missing");
  }

  // Build Scope Input
  const scopeInput: AulaGuardInput = {
    source: (manifest?.acceptsFiles && context.fileMetadata && context.fileMetadata.fileCount > 0) ? "file_text" : (manifest ? manifest.source : "free_text"),
    text: context.userText,
    operationKey: context.operationKey,
    moduleKey: manifest ? manifest.moduleKey : undefined,
    subject: context.subject,
    courseLevel: context.courseLevel,
    teachingContext: context.teachingContext,
    isTrustedStructuredOperation: manifest ? manifest.trustedStructuredOperation : false,
    fileMetadata: context.fileMetadata
  };

  // 1. Educational Scope Guard (Shadow mode)
  const scopeResult = evaluateEducationalScope(scopeInput);

  // 2. Hard Cost Guard (Simulate mode)
  let hardCostResult = null;
  
  if (context.usageStatus === "partial") {
    warnings.push("usage_context_partial");
  } else if (context.usageStatus === "unavailable") {
    warnings.push("usage_context_unavailable");
  }

  if (policy && context.usageStatus === "complete") {
    const hardCostInput: AulaGuardHardCostInput = {
      requestId: context.requestId,
      idempotencyKey: context.idempotencyKey,
      userKey: context.userKey,
      tenantKey: context.tenantKey,
      operationKey: context.operationKey,
      planTier: policy.planTier,
      requestedOutputUnits: context.requestedOutputUnits || 1000,
      estimatedCostUnits: context.estimatedCostUnits || 0,
      availableCapacityUnits: context.availableCapacityUnits || 0,
      inputCharacters: context.userText ? context.userText.length : 0,
      fileCount: context.fileMetadata?.fileCount || 0,
      totalPages: context.fileMetadata?.totalPages || 0,
      imageCount: context.fileMetadata?.imageCount || 0,
      retryCount: context.retryCount,
      usageSnapshot: context.usageSnapshot || {
        activeReservations: 0,
        requestsInBurstWindow: 0,
        requestsInHourlyWindow: 0,
        consumedUnitsToday: 0,
        consumedUnitsThisMonth: 0,
      },
      controls: context.controls || {
        killSwitchActive: false,
        providerCircuitOpen: false,
      },
      nowMs: context.nowMs
    };

    hardCostResult = evaluateHardCostRequest(hardCostInput, policy, { mode: "simulate" });
  }

  const providerExecutionAllowedByCurrentMode = true; // In observe_only it's always allowed

  if (mode === "observe_only") {
    if (scopeResult.proposedDecision !== "allow" || (hardCostResult && hardCostResult.decision !== "allow")) {
      warnings.push("observe_only_decision_not_enforced");
    }
  }

  return {
    mode,
    operationKey: context.operationKey,
    planTier: context.planTier || null,
    planStatus: context.planStatus,
    usageStatus: context.usageStatus,
    scopeResult,
    hardCostResult,
    providerExecutionAllowedByCurrentMode,
    providerWasCalledByAulaGuard: false,
    containsRawInput: false,
    exposedToClient: false,
    integrationWarnings: warnings
  };
}
