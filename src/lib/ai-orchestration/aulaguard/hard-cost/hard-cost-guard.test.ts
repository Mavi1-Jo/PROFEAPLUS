import { describe, it, expect } from "vitest";
import { evaluateHardCostRequest } from "./hard-cost-guard";

import { HARD_COST_CORPUS, TEST_POLICY, BASE_VALID_INPUT } from "./corpus";

import { InMemoryHardCostStore } from "./in-memory-store";

import { calculateSettlement } from "./settlement";

function assertEqual<T>(actual: T, expected: T, message: string) {
  if (actual !== expected) {
    throw new Error(`Assertion failed: ${message}\nExpected: ${expected}\nActual: ${actual}`);
  }
}

function assertGreaterOrEqual(actual: number, expected: number, message: string) {
  if (actual < expected) {
    throw new Error(`Assertion failed: ${message}\nExpected: >= ${expected}\nActual: ${actual}`);
  }
}

async function runTests() {
  console.log("Running AulaGuard Hard Cost Guard Tests...");

  // Override fetch
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("Network access is forbidden in AulaGuard Hard Cost Guard");
  };

  try {
    // Basic Corpus tests
    let passedCorpus = 0;
    for (const testCase of HARD_COST_CORPUS) {
      const result = evaluateHardCostRequest(testCase.input, testCase.policy, { mode: "simulate" });
      try {
        assertEqual(result.decision, testCase.expectedDecision, `Case ${testCase.id}: expected decision`);
        if (testCase.expectedReasonCode) {
          if (!result.reasonCodes.includes(testCase.expectedReasonCode as NonNullable<typeof result.reasonCodes>[number])) {
            throw new Error(`Case ${testCase.id}: expected reasonCode ${testCase.expectedReasonCode}, got ${result.reasonCodes}`);
          }
        }
        assertEqual(result.mode, "simulate", "Mode should be simulate");
        assertEqual(result.providerWasCalled, false, "providerWasCalled should be false");
        assertEqual(result.containsRawInput, false, "containsRawInput should be false");
        passedCorpus++;
      } catch (e: unknown) {
        console.error(`❌ Case Failed: ${testCase.id} (${testCase.description})`);
        throw e;
      }
    }
    console.log(`Corpus: ${passedCorpus} tests passed.`);
    assertGreaterOrEqual(HARD_COST_CORPUS.length, 48, "Corpus must have at least 48 cases");

    // Idempotency and Store tests
    const store = new InMemoryHardCostStore();
    const nowMs = 1000;

    // First reservation
    const r1 = await store.reserveAtomic({
      reservationId: "r-1",
      requestId: "req-1",
      idempotencyKey: "idem-1",
      userKey: "user-1",
      operationKey: "test_prep",
      planTier: "free_trial",
      reservedUnits: 10,
      nowMs,
      ttlMs: 60000,
    });
    assertEqual(r1.success, true, "First reservation should succeed");
    assertEqual(r1.reason, "created", "Reason should be created");

    // Duplicate idempotencyKey
    const r2 = await store.reserveAtomic({
      reservationId: "r-2",
      requestId: "req-2",
      idempotencyKey: "idem-1",
      userKey: "user-1",
      operationKey: "test_prep",
      planTier: "free_trial",
      reservedUnits: 10,
      nowMs,
      ttlMs: 60000,
    });
    assertEqual(r2.success, false, "Duplicate idempotencyKey should fail");
    assertEqual(r2.reason, "already_exists", "Reason should be already_exists");

    // Different user, same idempotencyKey is allowed in InMemory store if we key by user:operation:idem, let's test it:
    const r3 = await store.reserveAtomic({
      reservationId: "r-3",
      requestId: "req-3",
      idempotencyKey: "idem-1",
      userKey: "user-2",
      operationKey: "test_prep",
      planTier: "free_trial",
      reservedUnits: 10,
      nowMs,
      ttlMs: 60000,
    });
    assertEqual(r3.success, true, "Different user same idem is ok");

    // Expiration
    const expiredCount = await store.expireReservations({ nowMs: nowMs + 60001 });
    assertEqual(expiredCount, 2, "Both should expire");

    // Settlement Logic
    const set1 = calculateSettlement({
      outcome: "success",
      reservedUnits: 10,
      actualCostUnits: 5,
      usableOutputConfirmed: true
    });
    assertEqual(set1.settledUnits, 5, "Settled should be 5");
    assertEqual(set1.releasedUnits, 5, "Released should be 5");

    const set2 = calculateSettlement({
      outcome: "internal_error",
      reservedUnits: 10,
      actualCostUnits: 0,
      usableOutputConfirmed: false
    });
    assertEqual(set2.settledUnits, 0, "Internal error settled should be 0");
    assertEqual(set2.releasedUnits, 10, "Internal error released should be 10");

    const set3 = calculateSettlement({
      outcome: "provider_error_no_usable_output",
      reservedUnits: 10,
      actualCostUnits: 5,
      usableOutputConfirmed: false
    });
    assertEqual(set3.settledUnits, 0, "Provider error settled should be 0");
    assertEqual(set3.releasedUnits, 10, "Provider error released should be 10");

    const set4 = calculateSettlement({
      outcome: "success",
      reservedUnits: 10,
      actualCostUnits: 15, // Drift
      usableOutputConfirmed: true
    });
    assertEqual(set4.settledUnits, 10, "Drift settled should not exceed reserved");
    assertEqual(set4.releasedUnits, 0, "Drift released should be 0");
    assertEqual(set4.reasonCode, "estimator_drift_detected", "Should return estimator_drift_detected");

    // Store settlement execution
    await store.reserveAtomic({
      reservationId: "r-4",
      requestId: "req-4",
      idempotencyKey: "idem-4",
      userKey: "user-1",
      operationKey: "test_prep",
      planTier: "free_trial",
      reservedUnits: 10,
      nowMs,
      ttlMs: 60000,
    });
    const finalReservation = await store.settleAtomic({
      reservationId: "r-4",
      idempotencyKey: "idem-4",
      userKey: "user-1",
      settledUnits: 5,
      releasedUnits: 5,
      nowMs,
    });
    assertEqual(finalReservation.status, "settled", "Status should be settled");
    assertEqual(finalReservation.settledUnits, 5, "Units should be 5");

    // Idempotent settlement
    const idempotentReservation = await store.settleAtomic({
      reservationId: "r-4",
      idempotencyKey: "idem-4",
      userKey: "user-1",
      settledUnits: 5,
      releasedUnits: 5,
      nowMs,
    });
    assertEqual(idempotentReservation.status, "settled", "Status should still be settled");

    // Incompatible settlement
    let caught = false;
    try {
      await store.settleAtomic({
        reservationId: "r-4",
        idempotencyKey: "idem-4",
        userKey: "user-1",
        settledUnits: 10,
        releasedUnits: 0,
        nowMs,
      });
    } catch (e) {
      caught = true;
    }
    assertEqual(caught, true, "Incompatible settlement should throw");

    // Release execution
    await store.reserveAtomic({
      reservationId: "r-5",
      requestId: "req-5",
      idempotencyKey: "idem-5",
      userKey: "user-1",
      operationKey: "test_prep",
      planTier: "free_trial",
      reservedUnits: 10,
      nowMs,
      ttlMs: 60000,
    });
    const releasedReservation = await store.releaseAtomic({
      reservationId: "r-5",
      idempotencyKey: "idem-5",
      userKey: "user-1",
      nowMs,
    });
    assertEqual(releasedReservation.status, "released", "Status should be released");
    assertEqual(releasedReservation.releasedUnits, 10, "Units should be released");

    console.log("✅ All Hard Cost Guard tests passed.");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

describe("hard-cost-guard", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
