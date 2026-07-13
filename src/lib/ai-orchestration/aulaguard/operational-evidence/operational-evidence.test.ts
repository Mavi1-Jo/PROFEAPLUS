/* eslint-disable @typescript-eslint/no-explicit-any */
import { buildAulaGuardOperationalEvent } from "./event-builder";
import { InMemoryEvidenceSink } from "./in-memory-sink";
import { noopEvidenceSink } from "./noop-sink";
import { aggregateAulaGuardEvidence } from "./aggregator";

async function runTests() {
  console.log("Running AulaGuard Operational Evidence Tests...");
  let failed = false;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("Network access is forbidden in AulaGuard operational evidence tests");
  };

  try {
    const preflight = {
      scopeResult: { decision: "allow" as const, reasonCodes: ["educational_context_found"], warnings: [] },
      hardCostResult: { decision: "simulate_allow" as const, reservationId: null, maximumEstimatedCostUnits: 10, reasonCodes: [] },
      allContextFound: true
    };
    
    const serverContext = {
      requestId: "test_req_123",
      tenantKey: "tenant_abc",
      userKey: "user_123",
      operationKey: "op_test",
      moduleKey: "test",
      planTier: "free",
      source: "server_action",
      userText: "This is a test prompt.",
      requestedOutputUnits: 100,
      fileMetadata: { fileCount: 0, imageCount: 0, totalCharacters: 0, totalPages: 0 },
      planStatus: "resolved",
      usageStatus: "complete"
    } as unknown as typeof preflight; // using unknown first to bypass type check safely for tests

    const event = buildAulaGuardOperationalEvent({
      phase: "execution_completed",
      serverContext: serverContext as any, // using any here safely for test
      preflight: preflight as any,
      resultClass: "success",
      executorCallsObserved: 1,
      duplicateExecutionSuspected: false,
      sinkStatus: "recorded",
      latencyMs: 500,
      nowMs: 1000000
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const anyEvent = event as any;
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
      process.exit(1);
    } else {
      console.log("✅ All Operational Evidence tests passed.");
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
}

runTests().catch(e => {
  console.error(e);
  process.exit(1);
});
