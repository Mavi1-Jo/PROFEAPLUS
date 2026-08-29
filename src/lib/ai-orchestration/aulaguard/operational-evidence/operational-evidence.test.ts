import { describe, it } from "vitest";
import { buildAulaGuardOperationalEvent } from "./event-builder";
import { InMemoryEvidenceSink } from "./in-memory-sink";
import { noopEvidenceSink } from "./noop-sink";
import { aggregateAulaGuardEvidence } from "./aggregator";
import { evaluateAulaGuardPreflight } from "../integration/aulaguard-preflight";

async function runTests() {
  console.log("Running AulaGuard Operational Evidence Tests...");
  let failed = false;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("Network access is forbidden in AulaGuard operational evidence tests");
  };

  try {
    const serverContext: Parameters<typeof buildAulaGuardOperationalEvent>[0]["serverContext"] = {
      requestId: "test_req_123",
      idempotencyKey: "idem_123",
      tenantKey: "tenant_abc",
      userKey: "user_123",
      operationKey: "report_generate",
      moduleKey: "reports",
      planTier: "free",
      source: "structured_operation",
      userText: "This is a test prompt.",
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

    const rawEvent: unknown = event;
    const anyEvent = rawEvent as Record<string, unknown>;
    if (anyEvent.prompt || anyEvent.output || anyEvent.userText) {
      console.error("❌ Event contains prompt or output");
      failed = true;
    }

    if (anyEvent.userKey || anyEvent.tenantKey) {
      console.error("❌ Event contains raw userKey or tenantKey");
      failed = true;
    }

    if (event.containsRawInput || event.containsRawOutput || event.containsStudentData || event.exposedToClient) {
      console.error("❌ Event has exposure flags set to true");
      failed = true;
    }

    if (event.providerCallsByAulaGuard !== 0 || event.networkCallsByAulaGuard !== 0 || event.reservationCreatedByEvidenceLayer) {
      console.error("❌ Event indicates side effects");
      failed = true;
    }

    if (!event.eventId || !event.requestFingerprint || event.requestFingerprint.includes("test_req_123")) {
      console.error("❌ Fingerprint is not opaque");
      failed = true;
    }

    const noopResult = await noopEvidenceSink.record(event);
    if (noopResult !== "noop") {
      console.error("❌ Noop sink did not return noop");
      failed = true;
    }

    const memorySink = new InMemoryEvidenceSink();
    const memResult = await memorySink.record(event);
    if (memResult !== "recorded") {
      console.error("❌ InMemory sink did not return recorded");
      failed = true;
    }

    memorySink.setForceError(true);
    const memFailResult = await memorySink.record(event);
    if (memFailResult !== "failed_safe") {
      console.error("❌ InMemory sink did not fail safe");
      failed = true;
    }

    const events = memorySink.getEvents();
    if (events.length !== 1) {
      console.error("❌ InMemory sink did not record events correctly");
      failed = true;
    }

    const agg = aggregateAulaGuardEvidence(events);
    if (agg.totalEvents !== 1 || agg.uniqueRequestFingerprints !== 1) {
      console.error("❌ Aggregator failed to count properly");
      failed = true;
    }

    if (failed) {
      throw new Error("Test assertion failed via process.exit");
    } else {
      console.log("✅ All Operational Evidence tests passed.");
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
}

describe("operational-evidence", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
