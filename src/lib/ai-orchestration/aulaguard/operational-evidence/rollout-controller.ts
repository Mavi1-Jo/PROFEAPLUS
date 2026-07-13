import type { AulaGuardOperationalEvidenceGateResult } from "./evidence-gate";
import { AulaGuardRolloutStage, AULAGUARD_FORCE_OBSERVE_ONLY, DEFAULT_AULAGUARD_ROLLOUT_STAGE } from "./constants";

export interface AulaGuardRolloutRequest {
  requestedStage: AulaGuardRolloutStage;
  evidenceGate: AulaGuardOperationalEvidenceGateResult;
  killSwitchActive: boolean;
  rollbackRequested: boolean;
  serverOwnedInternalAudience: boolean;
}

export interface AulaGuardRolloutResult {
  requestedStage: AulaGuardRolloutStage;
  effectiveStage: "off" | "shadow_internal" | "shadow_all";
  integrationMode: "observe_only";
  educationalScopeMode: "shadow";
  hardCostMode: "simulate";
  enforcementActive: false;
  activationAllowed: false;
  rollbackApplied: boolean;
  killSwitchApplied: boolean;
  reasonCodes: string[];
  exposedToClient: false;
}

export function evaluateAulaGuardRollout(request: AulaGuardRolloutRequest): AulaGuardRolloutResult {
  let effectiveStage: "off" | "shadow_internal" | "shadow_all" = "shadow_all";
  const reasonCodes: string[] = [];
  let killSwitchApplied = false;
  let rollbackApplied = false;

  // 1. Kill Switch
  if (request.killSwitchActive) {
    killSwitchApplied = true;
    reasonCodes.push("kill_switch_active");
    effectiveStage = "off";
  } 
  // 2. Rollback
  else if (request.rollbackRequested) {
    rollbackApplied = true;
    reasonCodes.push("rollback_active");
    effectiveStage = "shadow_all";
  } 
  // 3. Force Observe Only
  else if (AULAGUARD_FORCE_OBSERVE_ONLY) {
    reasonCodes.push("force_observe_only_active");
    effectiveStage = "shadow_all";
    if (request.requestedStage === "shadow_internal") {
      effectiveStage = "shadow_internal";
    }
  } 
  // 4. Evidence Gate Insufficient
  else if (request.evidenceGate.rolloutDecision === "hold" || request.evidenceGate.rolloutDecision === "continue_observe_only") {
    reasonCodes.push("evidence_gate_not_representative");
    effectiveStage = "shadow_all";
    if (request.requestedStage === "shadow_internal") {
      effectiveStage = "shadow_internal";
    }
  } 
  // 5. Requested Stage processing (downgrades)
  else {
    if (request.requestedStage === "enforce_all" || request.requestedStage === "enforce_limited") {
      reasonCodes.push("enforcement_downgraded_in_18_39");
      effectiveStage = "shadow_all";
    } else if (request.requestedStage === "enforce_internal") {
      reasonCodes.push("enforcement_downgraded_in_18_39");
      effectiveStage = request.serverOwnedInternalAudience ? "shadow_internal" : "shadow_all";
    } else if (request.requestedStage === "off") {
      effectiveStage = "off";
    } else if (request.requestedStage === "shadow_internal") {
      effectiveStage = "shadow_internal";
    } else {
      effectiveStage = "shadow_all";
    }
  }

  // 6. Audience fallback if shadow_internal but not internal audience
  if (effectiveStage === "shadow_internal" && !request.serverOwnedInternalAudience && !killSwitchApplied) {
    effectiveStage = "off";
    reasonCodes.push("internal_audience_required");
  }

  return {
    requestedStage: request.requestedStage,
    effectiveStage,
    integrationMode: "observe_only",
    educationalScopeMode: "shadow",
    hardCostMode: "simulate",
    enforcementActive: false,
    activationAllowed: false,
    rollbackApplied,
    killSwitchApplied,
    reasonCodes,
    exposedToClient: false
  };
}
