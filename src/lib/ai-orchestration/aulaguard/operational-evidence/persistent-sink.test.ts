/* eslint-disable @typescript-eslint/no-explicit-any */
import { ExistingMetricsAulaGuardEvidenceSink } from "./persistent-sink";
import { buildAulaGuardOperationalEvent } from "./event-builder";

async function runTests() {
  console.log("Running Persistent Sink Tests...");
  let failed = false;

  const sink = new ExistingMetricsAulaGuardEvidenceSink();
  
  const serverContext = {
    requestId: "req_123",
    tenantKey: "tenant_abc",
    userKey: "user_456",
    operationKey: "op_test",
    moduleKey: "test",
    planTier: "free",
    source: "server_action",
    userText: "This is a prompt",
    requestedOutputUnits: 100,
    fileMetadata: { fileCount: 0, imageCount: 0, totalCharacters: 0, totalPages: 0 },
    planStatus: "resolved",
    usageStatus: "complete"
  } as any;

  const preflight = {
    scopeResult: { proposedDecision: "allow", effectiveDecision: "allow", reasonCodes: [], warnings: [] },
    hardCostResult: { decision: "simulate_allow", reservationId: null, maximumEstimatedCostUnits: 10, reasonCodes: [] },
    allContextFound: true
  } as any;

  const event = buildAulaGuardOperationalEvent({
    phase: "execution_completed",
    serverContext,
    preflight,
    resultClass: "success",
    executorCallsObserved: 1,
    duplicateExecutionSuspected: false,
    sinkStatus: "recorded",
    latencyMs: 500,
    nowMs: 1000000
  });

  // Verify that the event builder strips tenant/user text
  if ((event as any).prompt || (event as any).userText) {
    console.error("❌ Event contains prompt");
    failed = true;
  }
  
  // En este punto, event.tenantFingerprint puede existir en el evento transitorio,
  // pero el sink de persistencia debe forzar failed_safe debido al caso C (helper incompatible).

  const startTime = Date.now();
  const result = await sink.record(event);
  const duration = Date.now() - startTime;
  
  if (result !== "failed_safe") {
    console.error("❌ Persistent sink did not return failed_safe (Caso C)");
    failed = true;
  }
  
  if (duration > 150) {
    console.error("❌ Persistent sink timeout exceeded maximum expected time");
    failed = true;
  }

  if (failed) {
    process.exit(1);
  } else {
    console.log("✅ All Persistent Sink tests passed.");
  }
}

runTests().catch(e => {
  console.error(e);
  process.exit(1);
});
