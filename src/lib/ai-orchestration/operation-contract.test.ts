import { describe, it, expect } from "vitest";
import { runAiOperation } from "./run-ai-operation";
import { assertAiOperationRequest } from "./operation-contract";
import { AiOperationRequest, AiSafeContextContract } from "./types";
import { isAiOperationKey, getAiOperationModule } from "./operation-keys";

describe("AI Orchestration Operation Contract", () => {
  const validSafeContext: AiSafeContextContract = {
    kind: "ai_safe_context",
    safetyVersion: "1.0",
    sourceModule: "monthly_planning",
    teacherReviewRequired: true,
    summary: "valid context",
    structuredContext: { data: "safe" }
  };

  const validRequest: AiOperationRequest = {
    operationKey: "monthly_planning.generate_materials",
    usageContext: {
      reservationId: "mock-contract-res",
      planKey: "profea_plus",
      isAdminOverride: false,
    } as import("./types").AiUsageExecutionContext,
    requestedMode: "reviewed",
    safeContext: validSafeContext,
    teacherReviewRequired: true,
    dryRun: true
  };

  // 1. acepta un AiOperationRequest válido con dryRun=true
  it("acepta un AiOperationRequest válido con dryRun=true", async () => {
    const result1 = await runAiOperation(validRequest);
    expect(result1.ok).toBe(true);
    expect(result1.dryRun).toBe(true);
  });

  // 2. rechaza operationKey inválido
  it("rechaza operationKey inválido", async () => {
    try {
      const untrusted: unknown = { ...validRequest, operationKey: "invalid_key" };
      await runAiOperation(untrusted as Parameters<typeof runAiOperation>[0]);
      throw new Error("Should have thrown");
    } catch (e: unknown) {
      expect((e as Error).message).toContain("Invalid AI operation key");
    }
  });

  // 3. rechaza teacherReviewRequired=false
  it("rechaza teacherReviewRequired=false", async () => {
    try {
      const untrusted: unknown = { ...validRequest, teacherReviewRequired: false };
      assertAiOperationRequest(untrusted as Parameters<typeof assertAiOperationRequest>[0]);
      throw new Error("Should have thrown");
    } catch (e: unknown) {
      expect((e as Error).message).toContain("teacherReviewRequired must be true");
    }
  });

  // 4. rechaza safeContext sin kind ai_safe_context
  it("rechaza safeContext sin kind ai_safe_context", async () => {
    try {
      await runAiOperation({
        ...validRequest,
        safeContext: (() => {
          const badContext: unknown = { ...validSafeContext, kind: "other" };
          return badContext as import("./types").AiSafeContextContract;
        })()
      });
      throw new Error("Should have thrown");
    } catch (e: unknown) {
      expect((e as Error).message).toContain("Invalid safe context contract");
    }
  });

  // 5. rechaza safeContext sin summary
  it("rechaza safeContext sin summary", async () => {
    try {
      await runAiOperation({
        ...validRequest,
        safeContext: { ...validSafeContext, summary: "" }
      });
      throw new Error("Should have thrown");
    } catch (e: unknown) {
      expect((e as Error).message).toContain("Invalid safe context contract");
    }
  });

  // 6. rechaza safeContext con studentId
  it("rechaza safeContext con studentId", async () => {
    try {
      await runAiOperation({
        ...validRequest,
        safeContext: { ...validSafeContext, structuredContext: { studentId: "123" } }
      });
      throw new Error("Should have thrown");
    } catch (e: unknown) {
      expect((e as Error).message).toContain("Invalid safe context contract");
    }
  });

  // 7. rechaza safeContext con rut/email/phone en keys estructurales
  it("rechaza safeContext con rut/email/phone en keys estructurales", async () => {
    try {
      await runAiOperation({
        ...validRequest,
        safeContext: { ...validSafeContext, structuredContext: { nested: { email: "test@test.com" } } }
      });
      throw new Error("Should have thrown");
    } catch (e: unknown) {
      expect((e as Error).message).toContain("Invalid safe context contract");
    }
  });

  // 8. rechaza metadata con rawPrompt/documentText/email/phone
  it("rechaza metadata con rawPrompt/documentText/email/phone", async () => {
    try {
      await runAiOperation({
        ...validRequest,
        metadata: { rawPrompt: "test" } as Record<string, unknown>
      });
      throw new Error("Should have thrown");
    } catch (e: unknown) {
      expect((e as Error).message).toContain("Invalid metadata");
    }
  });

  // 9. dryRun no ejecuta modelos reales, usa mock steps y devuelve estimatedCostUsd 0
  it("dryRun no ejecuta modelos reales, usa mock steps y devuelve estimatedCostUsd 0", async () => {
    const result1 = await runAiOperation(validRequest);
    expect(result1.trace.estimatedCostUsd).toBe(0);
    expect(result1.trace.executedSteps.length > 0).toBe(true);
  });

  // 10. ejecución real sin dryRun devuelve resultado con fallo de transporte
  it("ejecución real sin dryRun devuelve resultado controlado", async () => {
    const resultReal = await runAiOperation({ ...validRequest, dryRun: false });
    expect(resultReal.ok).toBe(false);
    expect(resultReal.dryRun).toBe(false);
  });

  // 11. getAiOperationModule funciona
  it("getAiOperationModule funciona", () => {
    expect(getAiOperationModule("reports.generate")).toBe("reports");
  });

  // 12. isAiOperationKey funciona
  it("isAiOperationKey funciona", () => {
    expect(isAiOperationKey("messages.generate")).toBe(true);
    expect(isAiOperationKey("invalid")).toBe(false);
  });

  // 13. pipeline default es el primero de la policy si no se solicita modo (para generate_materials es single)
  it("pipeline default es el primero de la policy si no se solicita modo (para generate_materials es single)", async () => {
    const { requestedMode, ...noModeRequest } = validRequest;
    const result1 = await runAiOperation(noModeRequest);
    expect(result1.pipelineMode).toBe("single");
  });

  // 14. respeta requestedMode si se informa (adaptive resuelve a reviewed para risk medium)
  it("respeta requestedMode si se informa (adaptive resuelve a reviewed para risk medium)", async () => {
    const result14 = await runAiOperation({ ...validRequest, requestedMode: "adaptive" });
    expect(result14.pipelineMode).toBe("reviewed");
  });

  // 15. no expone summary completo en mensajes de error
  it("no expone summary completo en mensajes de error", async () => {
    try {
      await runAiOperation({
        ...validRequest,
        safeContext: (() => {
          const badContext: unknown = { ...validSafeContext, summary: "VERY_SECRET_LONG_SUMMARY", kind: "invalid" };
          return badContext as import("./types").AiSafeContextContract;
        })()
      });
    } catch (e: unknown) {
      expect((e as Error).message.includes("VERY_SECRET_LONG_SUMMARY")).toBe(false);
    }
  });
});
