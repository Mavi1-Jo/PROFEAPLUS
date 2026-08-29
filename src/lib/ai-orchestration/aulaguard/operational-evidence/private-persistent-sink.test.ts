import { describe, it } from "vitest";
import { PrivateAulaGuardShadowEvidenceSink } from "./private-persistent-sink";

import type { AulaGuardShadowEvidenceStore } from "./shadow-evidence-store";
import type { AulaGuardShadowEvidenceRecord, AulaGuardPrivateAggregateSnapshot } from "./private-persistence-types";
import type { AulaGuardOperationalEvent } from "./types";

import { buildAulaGuardOperationalEvent } from "./event-builder";
import { evaluateAulaGuardPreflight } from "../integration/aulaguard-preflight";

async function runTests() {
  console.log("Running Private Persistent Sink Tests...");
  let failed = false;

  const fakeStore: AulaGuardShadowEvidenceStore = {
    insertIfAbsent: async () => ({ status: "inserted" }),
    readAggregate: async () => ({} as AulaGuardPrivateAggregateSnapshot)
  };

  const sink = new PrivateAulaGuardShadowEvidenceSink({ store: fakeStore, timeoutMs: 150 });
  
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

  // Test 1: Mapper privacy
  const rawSink: object = sink;
  const proto: object = Object.getPrototypeOf(rawSink);
  const descriptor = Object.getOwnPropertyDescriptor(proto, "mapToRecord");
  const rawFn: unknown = descriptor?.value;
  if (typeof rawFn !== "function") {
    throw new Error("mapToRecord is not a function on sink prototype");
  }
  const mapMethod = rawFn as (this: unknown, e: AulaGuardOperationalEvent) => unknown;
  const mappedRaw = mapMethod.call(sink, event);
  if (!mappedRaw || typeof mappedRaw !== "object") {
    throw new Error("Mapped record is not an object");
  }
  const mappedRecord = mappedRaw as Record<string, unknown> & AulaGuardShadowEvidenceRecord;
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
  if (mappedRecord.expiresAtMinuteBucket !== undefined) {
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
    readAggregate: async () => ({} as AulaGuardPrivateAggregateSnapshot)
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
    readAggregate: async () => ({} as AulaGuardPrivateAggregateSnapshot)
  };
  const duplicateSink = new PrivateAulaGuardShadowEvidenceSink({ store: duplicateStore });
  const duplicateResult = await duplicateSink.record(event);
  
  if (duplicateResult !== "recorded") {
    console.error("❌ Duplicate insert should return recorded");
    failed = true;
  }

  if (failed) {
    throw new Error("Test assertion failed via process.exit");
  } else {
    console.log("✅ All Private Persistent Sink tests passed.");
  }
}

describe("private-persistent-sink", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
