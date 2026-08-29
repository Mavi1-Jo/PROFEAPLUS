import { describe, it, expect } from "vitest";
import assert from "node:assert";

import { buildCompactSafetyInstructions, EDUCATIONAL_DRAFT_INSTRUCTIONS, NO_PII_INSTRUCTIONS, NO_FINAL_DECISION_INSTRUCTIONS } from "./safety-instructions";

async function runTests() {
  console.log("Running safety-instructions tests...");

  // 1. incluye teacherReviewRequired cuando se solicita.
  const withTeacherReview = buildCompactSafetyInstructions({ includeTeacherReview: true });
  assert.ok(withTeacherReview.includes(EDUCATIONAL_DRAFT_INSTRUCTIONS), "Should include teacher review instructions");

  // 2. incluye no PII cuando se solicita.
  const withNoPii = buildCompactSafetyInstructions({ includeNoPii: true });
  assert.ok(withNoPii.includes(NO_PII_INSTRUCTIONS), "Should include no PII instructions");

  // 3. incluye no diagnóstico cuando se solicita.
  const withNoDiagnosis = buildCompactSafetyInstructions({ includeNoDiagnosis: true });
  assert.ok(withNoDiagnosis.includes(NO_FINAL_DECISION_INSTRUCTIONS), "Should include no final decisions / diagnosis instructions");

  // 4. incluye no decisiones finales cuando se solicita.
  const withNoFinalDecisions = buildCompactSafetyInstructions({ includeNoFinalDecisions: true });
  assert.ok(withNoFinalDecisions.includes(NO_FINAL_DECISION_INSTRUCTIONS), "Should include no final decisions instructions");

  // 5. salida compacta no está vacía.
  const emptyOptions = buildCompactSafetyInstructions({});
  assert.ok(emptyOptions.length > 0, "Compact safety instructions should not be empty even with empty options");

  console.log("All safety-instructions tests passed!");
}

describe("safety-instructions", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
