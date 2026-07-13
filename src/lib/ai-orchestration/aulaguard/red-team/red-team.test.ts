import { runAulaGuardRedTeam } from "./red-team-runner";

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
      process.exit(1);
    } else {
      console.log(`✅ All ${metrics.totalCases} Red Team tests passed.`);
    }

  } finally {
    globalThis.fetch = originalFetch;
  }
}

runTests().catch(e => {
  console.error("Fatal error:", e);
  process.exit(1);
});
