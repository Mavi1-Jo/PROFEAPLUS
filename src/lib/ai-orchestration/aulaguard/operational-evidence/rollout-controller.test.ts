import { describe, it, expect } from "vitest";
import { evaluateAulaGuardRollout } from "./rollout-controller";

import { AULAGUARD_FORCE_OBSERVE_ONLY } from "./constants";

async function runTests() {
  console.log("Running AulaGuard Rollout Controller Tests...");
  let failed = false;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("Network access is forbidden in AulaGuard operational evidence tests");
  };

  try {
    const dummyGate = {
      technicalReadiness: "pass" as const,
      operationalEvidenceStatus: "insufficient" as const,
      rolloutDecision: "continue_observe_only" as const,
      activationAllowed: false as const,
      recommendedMode: "observe_only" as const,
      blockingReasons: [],
      passedCriteria: [],
      containsRawInput: false as const
    };

    if (!AULAGUARD_FORCE_OBSERVE_ONLY) {
      console.error("❌ AULAGUARD_FORCE_OBSERVE_ONLY must be true for 18.39");
      failed = true;
    }

    const res1 = evaluateAulaGuardRollout({
      requestedStage: "enforce_all",
      evidenceGate: dummyGate,
      killSwitchActive: false,
      rollbackRequested: false,
      serverOwnedInternalAudience: false
    });

    if (res1.effectiveStage !== "shadow_all" || res1.enforcementActive) {
      console.error("❌ enforce_all did not downgrade to shadow_all");
      failed = true;
    }

    const res2 = evaluateAulaGuardRollout({
      requestedStage: "shadow_internal",
      evidenceGate: dummyGate,
      killSwitchActive: true,
      rollbackRequested: false,
      serverOwnedInternalAudience: true
    });

    if (res2.effectiveStage !== "off") {
      console.error("❌ kill switch did not override to off");
      failed = true;
    }

    const res3 = evaluateAulaGuardRollout({
      requestedStage: "shadow_internal",
      evidenceGate: dummyGate,
      killSwitchActive: false,
      rollbackRequested: true,
      serverOwnedInternalAudience: true
    });

    if (res3.effectiveStage !== "shadow_all") {
      console.error("❌ rollback did not override to shadow_all");
      failed = true;
    }

    const res4 = evaluateAulaGuardRollout({
      requestedStage: "shadow_internal",
      evidenceGate: dummyGate,
      killSwitchActive: false,
      rollbackRequested: false,
      serverOwnedInternalAudience: false
    });

    if (res4.effectiveStage !== "off") {
      console.error("❌ shadow_internal without internal audience did not fallback to off");
      failed = true;
    }

    if (failed) {
      throw new Error("Test assertion failed via process.exit");
    } else {
      console.log("✅ All Rollout Controller tests passed.");
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
}

describe("rollout-controller", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
