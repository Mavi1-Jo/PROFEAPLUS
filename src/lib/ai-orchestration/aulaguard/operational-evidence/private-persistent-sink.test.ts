/* eslint-disable @typescript-eslint/no-explicit-any */
import { PrivateAulaGuardShadowEvidenceSink } from "./private-persistent-sink";
import type { AulaGuardShadowEvidenceStore } from "./shadow-evidence-store";
import { buildAulaGuardOperationalEvent } from "./event-builder";

async function runTests() {
  console.log("Running Private Persistent Sink Tests...");
  let failed = false;

  const fakeStore: AulaGuardShadowEvidenceStore = {
    insertIfAbsent: async () => ({ status: "inserted" }),
    readAggregate: async () => ({} as any)
  };

  const sink = new PrivateAulaGuardShadowEvidenceSink({ store: fakeStore, timeoutMs: 150 });
  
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
    scopeResult: { proposedDecision: "allow", effectiveDecision: "allow", reasonCodes: ["test_reason"], warnings: ["test_warning"] },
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

  // Test 1: Mapper privacy
  const mappedRecord = (sink as any).mapToRecord(event);
  if (mappedRecord.userKey || mappedRecord.tenantKey || mappedRecord.prompt || mappedRecord.userText) {
    console.error("❌ Mapped record contains forbidden data");
    failed = true;
  }
  if (mappedRecord.containsRawInput !== false || mappedRecord.containsRawOutput !== false || mappedRecord.containsStudentData !== false) {
    console.error("❌ Mapped record exposure flags are not false");
    failed = true;
  }
  if (mappedRecord.schemaVersion !== "1") {
    console.error("❌ Mapped record missing or incorrect schemaVersion");
    failed = true;
  }
  if ((mappedRecord as any).expiresAtMinuteBucket !== undefined) {
    console.error("❌ Mapped record still contains expiresAtMinuteBucket");
    failed = true;
  }
  if (!mappedRecord.expiresAt || new Date(mappedRecord.expiresAt).getTime() <= mappedRecord.occurredAtMinuteBucket) {
    console.error("❌ Mapped record expiration is invalid");
    failed = true;
  }
  if (mappedRecord.eventId === undefined || mappedRecord.requestFingerprint === undefined || mappedRecord.occurredAtMinuteBucket === undefined || mappedRecord.phase === undefined) {
    console.error("❌ Mapped record is missing mandatory fields");
    failed = true;
  }

  // Test 2: Timeout (Store hangs)
  const hangingStore: AulaGuardShadowEvidenceStore = {
    insertIfAbsent: () => new Promise(() => {}), // Never resolves
    readAggregate: async () => ({} as any)
  };
  const hangingSink = new PrivateAulaGuardShadowEvidenceSink({ store: hangingStore, timeoutMs: 100 });
  
  const startTime = Date.now();
  const hangingResult = await hangingSink.record(event);
  const duration = Date.now() - startTime;

  if (hangingResult !== "failed_safe") {
    console.error("❌ Hanging store did not return failed_safe");
    failed = true;
  }
  if (duration > 150) {
    console.error("❌ Timeout exceeded maximum expected time");
    failed = true;
  }

  // Test 3: Duplicates
  const duplicateStore: AulaGuardShadowEvidenceStore = {
    insertIfAbsent: async () => ({ status: "duplicate" }),
    readAggregate: async () => ({} as any)
  };
  const duplicateSink = new PrivateAulaGuardShadowEvidenceSink({ store: duplicateStore });
  const duplicateResult = await duplicateSink.record(event);
  
  if (duplicateResult !== "recorded") {
    console.error("❌ Duplicate insert should return recorded");
    failed = true;
  }

  if (failed) {
    process.exit(1);
  } else {
    console.log("✅ All Private Persistent Sink tests passed.");
  }
}

runTests().catch(e => {
  console.error(e);
  process.exit(1);
});
