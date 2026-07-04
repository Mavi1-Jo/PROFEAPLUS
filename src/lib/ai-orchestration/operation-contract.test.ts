import { runAiOperation } from "./run-ai-operation";
import { AiOperationRequest, AiSafeContextContract } from "./types";
import { isAiOperationKey, getAiOperationModule } from "./operation-keys";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

async function runTests() {
  console.log("Running operation-contract tests...");

  const validSafeContext: AiSafeContextContract = {
    kind: "ai_safe_context",
    safetyVersion: "1.0",
    sourceModule: "test",
    teacherReviewRequired: true,
    summary: "valid context",
    structuredContext: { data: "safe" }
  };

  const validRequest: AiOperationRequest = {
    operationKey: "monthly_planning.generate_materials",
    userTier: "paid", // changed from free_trial to paid since free_trial is blocked for generate_materials
    safeContext: validSafeContext,
    teacherReviewRequired: true,
    dryRun: true
  };

  // 1. acepta un AiOperationRequest válido con dryRun=true
  const result1 = await runAiOperation(validRequest);
  if (!result1.ok) console.log(JSON.stringify(result1, null, 2));
  assertEqual(result1.ok, true, "Should accept valid dryRun request");
  assertEqual(result1.dryRun, true, "Should be dryRun");

  // 2. rechaza operationKey inválido
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await runAiOperation({ ...validRequest, operationKey: "invalid_key" } as any);
    throw new Error("Should have thrown");
  } catch (e: unknown) {
    assertEqual((e as Error).message.includes("Invalid AI operation key"), true, "Should reject invalid key");
  }

  // 3. rechaza teacherReviewRequired=false
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await runAiOperation({ ...validRequest, teacherReviewRequired: false } as any);
    throw new Error("Should have thrown");
  } catch (e: unknown) {
    assertEqual((e as Error).message.includes("teacherReviewRequired must be true"), true, "Should reject teacherReviewRequired false");
  }

  // 4. rechaza safeContext sin kind ai_safe_context
  try {
    await runAiOperation({
      ...validRequest,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      safeContext: { ...validSafeContext, kind: "other" } as any
    });
    throw new Error("Should have thrown");
  } catch (e: unknown) {
    assertEqual((e as Error).message.includes("Invalid safe context contract"), true, "Should reject invalid kind");
  }

  // 5. rechaza safeContext sin summary
  try {
    await runAiOperation({
      ...validRequest,
      safeContext: { ...validSafeContext, summary: "" }
    });
    throw new Error("Should have thrown");
  } catch (e: unknown) {
    assertEqual((e as Error).message.includes("Invalid safe context contract"), true, "Should reject empty summary");
  }

  // 6. rechaza safeContext con studentId
  try {
    await runAiOperation({
      ...validRequest,
      safeContext: { ...validSafeContext, structuredContext: { studentId: "123" } }
    });
    throw new Error("Should have thrown");
  } catch (e: unknown) {
    assertEqual((e as Error).message.includes("Invalid safe context contract"), true, "Should reject structural PII");
  }

  // 7. rechaza safeContext con rut/email/phone en keys estructurales
  try {
    await runAiOperation({
      ...validRequest,
      safeContext: { ...validSafeContext, structuredContext: { nested: { email: "test@test.com" } } }
    });
    throw new Error("Should have thrown");
  } catch (e: unknown) {
    assertEqual((e as Error).message.includes("Invalid safe context contract"), true, "Should reject deep structural PII");
  }

  // 8. rechaza metadata con rawPrompt/documentText/email/phone
  try {
    await runAiOperation({
      ...validRequest,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      metadata: { rawPrompt: "test" } as any
    });
    throw new Error("Should have thrown");
  } catch (e: unknown) {
    assertEqual((e as Error).message.includes("Invalid metadata"), true, "Should reject invalid metadata");
  }

  // 9. dryRun no ejecuta modelos reales, usa mock steps y devuelve estimatedCostUsd 0
  assertEqual(result1.trace.estimatedCostUsd, 0, "Cost should be 0");
  assertEqual(result1.trace.executedSteps.length > 0, true, "Should have mock executed steps in Pipeline Runner");

  // 10. ejecución real sin dryRun lanza AiOperationNotImplementedError
  try {
    await runAiOperation({ ...validRequest, dryRun: false });
    throw new Error("Should have thrown");
  } catch (e: unknown) {
    assertEqual((e as Error).message.includes("not implemented yet"), true, "Should throw not implemented for dryRun=false");
  }

  // 11. getAiOperationModule funciona
  assertEqual(getAiOperationModule("reports.generate"), "reports", "Should extract module");

  // 12. isAiOperationKey funciona
  assertEqual(isAiOperationKey("messages.generate"), true, "Should identify valid key");
  assertEqual(isAiOperationKey("invalid"), false, "Should identify invalid key");

  // 13. pipeline default es el primero de la policy si no se solicita modo (para generate_materials es reviewed)
  assertEqual(result1.pipelineMode, "reviewed", "Default pipeline mode for this operation is reviewed");

  // 14. respeta requestedMode si se informa (adaptive resuelve a reviewed para risk medium)
  const result14 = await runAiOperation({ ...validRequest, requestedMode: "adaptive" });
  assertEqual(result14.pipelineMode, "reviewed", "Adaptive should resolve to reviewed for medium risk");

  // 15. no expone summary completo en mensajes de error
  try {
    await runAiOperation({
      ...validRequest,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      safeContext: { ...validSafeContext, summary: "VERY_SECRET_LONG_SUMMARY", kind: "invalid" as any }
    });
  } catch (e: unknown) {
    assertEqual((e as Error).message.includes("VERY_SECRET_LONG_SUMMARY"), false, "Should not leak summary in error message");
  }

  console.log("All operation-contract tests passed! ✅");
}

runTests().catch((e) => {
  console.error(e);
  process.exit(1);
});
