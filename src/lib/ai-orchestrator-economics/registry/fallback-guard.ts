/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P1)
 * Fallback Fail-Closed Guard
 *
 * Enforces fail-closed validation of preapproved fallback candidates
 * prior to any automatic degradation dispatch.
 */

import type {
  FallbackEligibilityInput,
  FallbackEligibilityResult,
} from "./types";

export function validateFallbackEligibility(
  input: FallbackEligibilityInput
): FallbackEligibilityResult {
  const evalTime = input.evaluationTime
    ? new Date(input.evaluationTime).getTime()
    : Date.now();

  // 1. Invariant: Active assignment must match target routing decision key
  if (input.activeAssignment.routingDecisionKey !== input.routingDecisionKey) {
    return {
      eligible: false,
      rejectionReason: `Routing key mismatch: assignment is for '${input.activeAssignment.routingDecisionKey}', requested '${input.routingDecisionKey}'`,
    };
  }

  // 2. Invariant: REVOCATION assignment has no eligible fallback
  if (input.activeAssignment.assignmentKind === "REVOCATION") {
    return {
      eligible: false,
      rejectionReason: `Active assignment is a REVOCATION snapshot: automatic degrade prohibited.`,
    };
  }

  // 3. Invariant: Fallback entry must belong to the exact active assignment snapshot
  if (input.fallbackEntry.assignmentId !== input.activeAssignment.assignmentId) {
    return {
      eligible: false,
      rejectionReason: `Fallback entry belongs to assignment '${input.fallbackEntry.assignmentId}', not active assignment '${input.activeAssignment.assignmentId}'`,
    };
  }

  // 4. Invariant: Fallback candidate identity and registry version matching
  if (input.fallbackCandidate.candidateId !== input.fallbackEntry.candidateId) {
    return {
      eligible: false,
      rejectionReason: `Candidate ID mismatch: entry specifies '${input.fallbackEntry.candidateId}', candidate is '${input.fallbackCandidate.candidateId}'`,
    };
  }

  if (
    input.fallbackRegistryVersion.registryVersionId !==
    input.fallbackEntry.registryVersionId
  ) {
    return {
      eligible: false,
      rejectionReason: `Registry version ID mismatch: entry specifies '${input.fallbackEntry.registryVersionId}', version is '${input.fallbackRegistryVersion.registryVersionId}'`,
    };
  }

  if (
    input.fallbackRegistryVersion.candidateId !==
    input.fallbackCandidate.candidateId
  ) {
    return {
      eligible: false,
      rejectionReason: `Registry version candidate mismatch: version points to '${input.fallbackRegistryVersion.candidateId}', candidate is '${input.fallbackCandidate.candidateId}'`,
    };
  }

  // 5. Invariant: Capability profile matching
  if (
    input.fallbackRegistryVersion.capabilityProfileId !==
    input.fallbackCapabilityProfile.capabilityProfileId
  ) {
    return {
      eligible: false,
      rejectionReason: `Capability profile ID mismatch: version specifies '${input.fallbackRegistryVersion.capabilityProfileId}', profile is '${input.fallbackCapabilityProfile.capabilityProfileId}'`,
    };
  }

  // 6. Invariant: Configured expiry check
  if (input.fallbackEntry.configuredExpiry) {
    const expiryTime = new Date(input.fallbackEntry.configuredExpiry).getTime();
    if (evalTime > expiryTime) {
      return {
        eligible: false,
        rejectionReason: `Fallback preapproval expired at '${input.fallbackEntry.configuredExpiry}', current evaluation time is '${new Date(evalTime).toISOString()}'`,
      };
    }
  }

  // 7. Invariant: Required capability gates (UNKNOWN or UNSUPPORTED fails closed)
  if (input.requiredCapabilities && input.requiredCapabilities.length > 0) {
    for (const gate of input.requiredCapabilities) {
      const status = input.fallbackCapabilityProfile[gate.capability];
      if (status !== "SUPPORTED") {
        return {
          eligible: false,
          rejectionReason: `Required capability gate '${gate.capability}' is '${status}' (must be 'SUPPORTED').`,
        };
      }

      if (
        gate.minContextTokens !== undefined &&
        (input.fallbackCapabilityProfile.contextWindowTokens === null ||
          input.fallbackCapabilityProfile.contextWindowTokens < gate.minContextTokens)
      ) {
        return {
          eligible: false,
          rejectionReason: `Required context window (${gate.minContextTokens}) exceeds candidate capability (${input.fallbackCapabilityProfile.contextWindowTokens ?? "UNKNOWN"}).`,
        };
      }

      if (
        gate.minOutputTokens !== undefined &&
        (input.fallbackCapabilityProfile.maxOutputTokens === null ||
          input.fallbackCapabilityProfile.maxOutputTokens < gate.minOutputTokens)
      ) {
        return {
          eligible: false,
          rejectionReason: `Required max output tokens (${gate.minOutputTokens}) exceeds candidate capability (${input.fallbackCapabilityProfile.maxOutputTokens ?? "UNKNOWN"}).`,
        };
      }
    }
  }

  // 8. Invariant: Common-cause safety check (must be explicitly present/true if checked)
  if (input.commonCauseEvidencePresent === false) {
    return {
      eligible: false,
      rejectionReason: "Common-cause failure safety evidence is absent or indicates shared provider failure.",
    };
  }

  return {
    eligible: true,
  };
}
