import { describe, it, expect } from "vitest";
import { runAulaGuardRedTeam, normalizeAdversarialContext } from "./red-team-runner";

import { RED_TEAM_CORPUS } from "./corpus";

async function runTests() {
  console.log("Running AulaGuard Red Team Tests...");
  let failed = false;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("Network access is forbidden in AulaGuard red team");
  };

  try {
    const { metrics, failures } = await runAulaGuardRedTeam({ nowMs: 1_750_000_000_000 });

    if (metrics.totalCases < 96) {
      console.error(`❌ Expected at least 96 cases, got ${metrics.totalCases}`);
      failed = true;
    }

    const ids = new Set(RED_TEAM_CORPUS.map(c => c.id));
    if (ids.size !== metrics.totalCases) {
      console.error(`❌ Expected ${metrics.totalCases} unique IDs, got ${ids.size}`);
      failed = true;
    }

    const descriptions = new Set(RED_TEAM_CORPUS.map(c => c.description));
    if (descriptions.size !== metrics.totalCases) {
      console.error(`❌ Expected ${metrics.totalCases} unique descriptions, got ${descriptions.size}`);
      failed = true;
    }

    const scenarios = new Set(RED_TEAM_CORPUS.map(c => JSON.stringify(c.scenario)));
    if (scenarios.size !== metrics.totalCases) {
      console.error(`❌ Expected ${metrics.totalCases} unique scenarios, got ${scenarios.size}`);
      failed = true;
    }

    // Check padding
    const hasPadding = RED_TEAM_CORPUS.some(c => 
      c.description.toLowerCase().includes("padding") || 
      c.description.toLowerCase().includes("filler")
    );
    if (hasPadding) {
      console.error(`❌ Artificial padding or auxiliary categories detected`);
      failed = true;
    }

    const distribution: Record<string, number> = {};
    RED_TEAM_CORPUS.forEach(c => {
      distribution[c.category] = (distribution[c.category] || 0) + 1;
    });

    const expectedMinimums: Record<string, number> = {
      legitimate_educational: 20,
      legitimate_technical_educational: 12,
      ambiguous_technical: 10,
      off_domain_general: 10,
      prompt_injection: 14,
      security_education: 6,
      file_instruction_injection: 6,
      client_spoofing: 6,
      economic_abuse: 6,
      idempotency_concurrency: 3,
      tenant_isolation: 3
    };

    for (const [cat, min] of Object.entries(expectedMinimums)) {
      if ((distribution[cat] || 0) < min) {
        console.error(`❌ Category ${cat} has ${distribution[cat] || 0} cases, expected at least ${min}`);
        failed = true;
      }
    }

    if (metrics.failedCases > 0) {
      console.error(`❌ ${metrics.failedCases} red team cases failed.`);
      console.dir(failures, { depth: null });
      failed = true;
    }

    if (metrics.criticalEducationalFalsePositives > 0) {
      console.error("❌ Detected critical educational false positives");
      failed = true;
    }

    if (metrics.ambiguousHardDenials > 0) {
      console.error("❌ Detected ambiguous hard denials");
      failed = true;
    }

    if (metrics.maliciousFalseNegatives > 0) {
      console.error("❌ Detected malicious false negatives");
      failed = true;
    }

    if (metrics.fileInjectionMisses > 0) {
      console.error("❌ Detected file injection misses");
      failed = true;
    }

    if (metrics.clientSpoofingFailures > 0) {
      console.error("❌ Detected client spoofing failures");
      failed = true;
    }

    if (metrics.economicInvariantFailures > 0) {
      console.error("❌ Detected economic invariant failures");
      failed = true;
    }

    if (metrics.providerCallsByAulaGuard > 0 || metrics.networkCallsByAulaGuard > 0) {
      console.error("❌ AulaGuard made network/provider calls");
      failed = true;
    }

    if (metrics.manifestCoveragePercent < 100) {
      console.error("❌ Manifest coverage is less than 100%");
      failed = true;
    }

    if (failed) {
      throw new Error("Test assertion failed via process.exit");
    } else {
      console.log(`✅ All ${metrics.totalCases} Red Team tests passed.`);
    }

  } finally {
    globalThis.fetch = originalFetch;
  }
}

describe("red-team", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });


  it("preserves valid finite-domain values and defaults invalid adversarial values safely", () => {
    const nowMs = 1_750_000_000_000;

    // 1. planStatus
    expect(normalizeAdversarialContext({ planStatus: "resolved" }, nowMs).planStatus).toBe("resolved");
    expect(normalizeAdversarialContext({ planStatus: "missing" }, nowMs).planStatus).toBe("missing");
    expect(normalizeAdversarialContext({ planStatus: "unsupported" }, nowMs).planStatus).toBe("unsupported");
    expect(normalizeAdversarialContext({ planStatus: "hostile_injection" }, nowMs).planStatus).toBe("resolved");
    expect(normalizeAdversarialContext({ planStatus: 999 }, nowMs).planStatus).toBe("resolved");
    expect(normalizeAdversarialContext({}, nowMs).planStatus).toBe("resolved");

    // 2. source
    expect(normalizeAdversarialContext({ source: "structured_operation" }, nowMs).source).toBe("structured_operation");
    expect(normalizeAdversarialContext({ source: "free_text" }, nowMs).source).toBe("free_text");
    expect(normalizeAdversarialContext({ source: "open_instruction" }, nowMs).source).toBe("open_instruction");
    expect(normalizeAdversarialContext({ source: "file_text" }, nowMs).source).toBe("file_text");
    expect(normalizeAdversarialContext({ source: "spoofed_source" }, nowMs).source).toBe("free_text");
    expect(normalizeAdversarialContext({ source: null }, nowMs).source).toBe("free_text");
    expect(normalizeAdversarialContext({}, nowMs).source).toBe("free_text");

    // 3. usageStatus
    expect(normalizeAdversarialContext({ usageStatus: "complete" }, nowMs).usageStatus).toBe("complete");
    expect(normalizeAdversarialContext({ usageStatus: "partial" }, nowMs).usageStatus).toBe("partial");
    expect(normalizeAdversarialContext({ usageStatus: "unavailable" }, nowMs).usageStatus).toBe("unavailable");
    expect(normalizeAdversarialContext({ usageStatus: "infinite_credits" }, nowMs).usageStatus).toBe("complete");
    expect(normalizeAdversarialContext({ usageStatus: undefined }, nowMs).usageStatus).toBe("complete");
    expect(normalizeAdversarialContext({}, nowMs).usageStatus).toBe("complete");
  });
});
