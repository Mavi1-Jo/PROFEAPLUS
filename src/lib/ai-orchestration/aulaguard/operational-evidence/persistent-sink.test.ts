import { describe, it } from "vitest";
import { ExistingMetricsAulaGuardEvidenceSink } from "./persistent-sink";
import { buildAulaGuardOperationalEvent } from "./event-builder";
import { evaluateAulaGuardPreflight } from "../integration/aulaguard-preflight";

async function runTests() {
  console.log("Running Persistent Sink Tests...");
  let failed = false;

  const sink = new ExistingMetricsAulaGuardEvidenceSink();
  
  const serverContext: Parameters<typeof buildAulaGuardOperationalEvent>[0]["serverContext"] = {
    requestId: "req_123",
    idempotencyKey: "idem_123",
    tenantKey: "tenant_abc",
    userKey: "user_456",
    operationKey: "report_generate",
    moduleKey: "reports",
    planTier: "free",
    source: "structured_operation",
    userText: "This is a prompt",
    requestedOutputUnits: 100,
    fileMetadata: { fileCount: 0, imageCount: 0, totalCharacters: 0, totalPages: 0 },
    planStatus: "resolved",
    usageStatus: "complete",
    retryCount: 0,
    nowMs: 1000000
  };

  const preflight = evaluateAulaGuardPreflight(serverContext);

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
  const rawEvent: unknown = event;
  const eventRecord = rawEvent as Record<string, unknown>;
  if (eventRecord.prompt || eventRecord.userText) {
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
    throw new Error("Test assertion failed via process.exit");
  } else {
    console.log("✅ All Persistent Sink tests passed.");
  }
}

describe("persistent-sink", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
