import { describe, it, expect } from "vitest";
import {
  createAiProviderExecutionLogEvent,
  sanitizeProviderExecutionOutputPreview,
  validateProviderExecutionLogEvent
} from "./provider-execution-log";

import { evaluateAiProviderExecutionDecision } from "./provider-decision-gate";

import { AiProviderExecutionLogEvent } from "./types";

function assertEqual<T>(actual: T, expected: T, message: string) {
  if (actual !== expected) {
    throw new Error(`Assertion failed: ${message}. Expected ${expected}, got ${actual}`);
  }
}

function assertContains(actual: string, expected: string, message: string) {
  if (!actual.includes(expected)) {
    throw new Error(`Assertion failed: ${message}. Expected to contain "${expected}", got "${actual}"`);
  }
}

async function runTests() {
  console.log("Running provider-execution-log tests...");

  // 1. crea evento dry_run_smoke seguro.
  const dryRunEvent = createAiProviderExecutionLogEvent({
    eventType: "dry_run_smoke",
    provider: "google_gemini",
    ok: true,
    usedRealProvider: false,
    usedDummyKey: false,
    apiKeyWasProvided: false,
    outputPreview: "dry run output"
  });
  assertEqual(dryRunEvent.eventType, "dry_run_smoke", "event type should be dry_run_smoke");

  // 2. crea evento fake_smoke seguro.
  const fakeEvent = createAiProviderExecutionLogEvent({
    eventType: "fake_smoke",
    provider: "google_gemini",
    ok: true,
    usedRealProvider: false,
    usedDummyKey: false,
    apiKeyWasProvided: false
  });
  assertEqual(fakeEvent.eventType, "fake_smoke", "event type should be fake_smoke");

  // 3. crea evento dummy_key_fail_safe_validated.
  const dummyEvent = createAiProviderExecutionLogEvent({
    eventType: "dummy_key_fail_safe_validated",
    provider: "google_gemini",
    ok: false,
    usedRealProvider: true,
    usedDummyKey: true,
    apiKeyWasProvided: true,
    errorCode: "adapter_not_configured"
  });
  assertEqual(dummyEvent.eventType, "dummy_key_fail_safe_validated", "event type dummy_key");

  // 4. outputPreview se trunca a 160.
  const longOutput = "a".repeat(200);
  const truncated = sanitizeProviderExecutionOutputPreview(longOutput);
  assertEqual(truncated.length, 163, "outputPreview should be truncated to 160 + '...'");

  // 5. outputPreview elimina o bloquea AIza.
  const aizaOutput = sanitizeProviderExecutionOutputPreview("key is AIzaSyFakeKey");
  assertContains(aizaOutput, "[REDACTED_API_KEY]", "AIza should be redacted");

  // 6. outputPreview elimina o bloquea sk-.
  const skOutput = sanitizeProviderExecutionOutputPreview("key is sk-FakeKey123");
  assertContains(skOutput, "[REDACTED_API_KEY]", "sk- should be redacted");

  // 7. outputPreview elimina o bloquea Bearer.
  const bearerOutput = sanitizeProviderExecutionOutputPreview("auth Bearer token123");
  assertContains(bearerOutput, "[REDACTED_BEARER]", "Bearer should be redacted");

  // 8. outputPreview no permite email.
  const emailOutput = sanitizeProviderExecutionOutputPreview("contact admin@example.com");
  assertContains(emailOutput, "[REDACTED_EMAIL]", "Email should be redacted");

  // 9. outputPreview no permite teléfono.
  const phoneOutput = sanitizeProviderExecutionOutputPreview("call +56 9 1234 5678");
  assertContains(phoneOutput, "[REDACTED_PHONE]", "Phone should be redacted");

  // 10. outputPreview no permite RUT.
  const rutOutput = sanitizeProviderExecutionOutputPreview("rut 12.345.678-9");
  assertContains(rutOutput, "[REDACTED_RUT]", "RUT should be redacted");

  // 11-14. flags booleanos falsos.
  assertEqual(dryRunEvent.apiKeyWasPersisted, false, "apiKeyWasPersisted must be false");
  assertEqual(dryRunEvent.touchedProduction, false, "touchedProduction must be false");
  assertEqual(dryRunEvent.touchedDatabase, false, "touchedDatabase must be false");
  assertEqual(dryRunEvent.touchedSupabase, false, "touchedSupabase must be false");

  // 15. validateProviderExecutionLogEvent detecta preview inseguro.
  const badEvent: AiProviderExecutionLogEvent = {
    ...dryRunEvent,
    outputPreview: "AIza key leaked"
  };
  const errors = validateProviderExecutionLogEvent(badEvent);
  assertEqual(errors.length, 1, "Should detect AIza in output preview");

  // 16. decision gate queda hold si no hay real smoke.
  const decisionNoSmoke = evaluateAiProviderExecutionDecision({
    events: [dryRunEvent],
    humanApproved: true,
    testsPassed: true,
    productionUntouched: true,
    secretsSafe: true
  });
  assertEqual(decisionNoSmoke.decision, "hold", "decision should be hold without real smoke");

  // 17. decision gate queda hold si solo hay dummy key.
  const decisionDummy = evaluateAiProviderExecutionDecision({
    events: [dummyEvent],
    humanApproved: true,
    testsPassed: true,
    productionUntouched: true,
    secretsSafe: true
  });
  assertEqual(decisionDummy.decision, "hold", "decision should be hold with dummy key only");
  assertEqual(decisionDummy.reason, "dummy_key_only", "reason should be dummy_key_only");

  // 18. decision gate queda blocked si secretsSafe false.
  const decisionUnsafe = evaluateAiProviderExecutionDecision({
    events: [],
    humanApproved: true,
    testsPassed: true,
    productionUntouched: true,
    secretsSafe: false
  });
  assertEqual(decisionUnsafe.decision, "blocked", "decision should be blocked if secrets unsafe");

  // 19. decision gate queda hold si testsPassed false.
  const decisionNoTests = evaluateAiProviderExecutionDecision({
    events: [dummyEvent], // real smoke not succeeded, dummy key
    humanApproved: true,
    testsPassed: false,
    productionUntouched: true,
    secretsSafe: true
  });
  assertEqual(decisionNoTests.decision, "hold", "decision should be hold if tests fail");

  // 20. decision gate queda blocked si productionUntouched false.
  const decisionProdTouched = evaluateAiProviderExecutionDecision({
    events: [],
    humanApproved: true,
    testsPassed: true,
    productionUntouched: false,
    secretsSafe: true
  });
  assertEqual(decisionProdTouched.decision, "blocked", "decision should be blocked if prod touched");

  // 21. decision gate queda requires_human_review si falta humanApproved.
  const realSuccessEvent = createAiProviderExecutionLogEvent({
    eventType: "real_smoke_succeeded",
    provider: "google_gemini",
    ok: true,
    usedRealProvider: true,
    usedDummyKey: false,
    apiKeyWasProvided: true
  });
  const decisionNoHuman = evaluateAiProviderExecutionDecision({
    events: [realSuccessEvent],
    humanApproved: false,
    testsPassed: true,
    productionUntouched: true,
    secretsSafe: true
  });
  assertEqual(decisionNoHuman.decision, "requires_human_review", "should require human review");

  // 22. allowedForProductIntegration siempre false.
  assertEqual(decisionNoHuman.allowedForProductIntegration, false, "allowedForProductIntegration must be false");

  console.log("All provider-execution-log tests passed! ✅");
}

describe("provider-execution-log", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
