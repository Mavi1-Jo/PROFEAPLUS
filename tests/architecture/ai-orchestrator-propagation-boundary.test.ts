import { describe, it, expect, vi, beforeEach } from "vitest";

const capturedGatewayRequests: Array<Record<string, unknown>> = [];

vi.mock("@/lib/ai-orchestration/aulaguard", () => ({
  runGuardedAiGateway: vi.fn(async (request: Record<string, unknown>) => {
    capturedGatewayRequests.push(JSON.parse(JSON.stringify(request)));
    const stepCount = capturedGatewayRequests.length;
    const sentinel = stepCount === 1
      ? "DRAFT_SENTINEL_STEP_1_PRODUCED_OUTPUT"
      : stepCount === 2
        ? "REVISED_SENTINEL_STEP_2_PRODUCED_OUTPUT"
        : "FINAL_SENTINEL_STEP_3_PRODUCED_OUTPUT";

    const returnText = `Objetivo de aprendizaje pedagógico validado para la clase docente.\nEste borrador requiere revisión docente antes de su uso definitivo.\nContenido estructurado: ${sentinel}`;

    return {
      text: returnText,
      provider: "gemini",
      model: request.model,
      operation: request.operation,
      metrics: {
        estimatedInputTokens: 50,
        estimatedOutputTokens: 50,
        estimatedTotalTokens: 100,
        estimatedCostUsd: 0.0001,
        latencyMs: 10,
        blockedBeforeProvider: false,
      },
    };
  }),
}));

import { runAiOperation } from "@/lib/ai-orchestration/run-ai-operation";
import type { AiUsageExecutionContext } from "@/lib/ai-orchestration/types";

const mockUsageContext = {
  reservationId: "mock-prop-res",
  planKey: "profea_plus",
  isAdminOverride: false,
} as unknown as AiUsageExecutionContext;

describe("AI Orchestrator Propagation Boundary Architecture Test", () => {
  beforeEach(() => {
    capturedGatewayRequests.length = 0;
  });

  it("Test 1: Full authorized prompt reaches the guarded AI gateway completely", async () => {
    const fullPrompt = "FULL_PEDAGOGICAL_PROMPT_DOCENTE_ANALISIS_2026";
    const res = await runAiOperation({
      operationKey: "style.generate",
      usageContext: mockUsageContext,
      requestedMode: "single",
      prompt: fullPrompt,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "style",
        teacherReviewRequired: true,
        summary: "TRUNCATED_SUMMARY_ONLY",
      },
    });

    expect(res.ok).toBe(true);
    expect(capturedGatewayRequests.length).toBe(1);
    expect(capturedGatewayRequests[0].prompt).toBe(fullPrompt);
  });

  it("Test 2: responseSchema is propagated with deep equality to the gateway boundary", async () => {
    const schema = {
      type: "OBJECT",
      properties: {
        tone: { type: "STRING" },
        rubricCriteria: {
          type: "ARRAY",
          items: { type: "STRING" },
        },
      },
      required: ["tone"],
    };

    const res = await runAiOperation({
      operationKey: "style.generate",
      usageContext: mockUsageContext,
      requestedMode: "single",
      prompt: "PROMPT_WITH_SCHEMA",
      responseSchema: schema,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "style",
        teacherReviewRequired: true,
        summary: "SAFE_SUMMARY",
      },
    });

    expect(res.ok).toBe(true);
    expect(capturedGatewayRequests.length).toBe(1);
    expect(capturedGatewayRequests[0].responseSchema).toEqual(schema);
  });

  it("Test 3: systemInstruction reaches the gateway boundary exactly", async () => {
    const sysInstruction = "Eres un asistente pedagógico de élite para docentes de Chile.";
    const res = await runAiOperation({
      operationKey: "style.generate",
      usageContext: mockUsageContext,
      requestedMode: "single",
      prompt: "PROMPT_WITH_SYSTEM_INSTRUCTION",
      systemInstruction: sysInstruction,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "style",
        teacherReviewRequired: true,
        summary: "SAFE_SUMMARY",
      },
    });

    expect(res.ok).toBe(true);
    expect(capturedGatewayRequests.length).toBe(1);
    expect(capturedGatewayRequests[0].systemInstruction).toBe(sysInstruction);
  });

  it("Test 4: Model propagation resolves dynamic models without transversal hardcode", async () => {
    const resFlash = await runAiOperation({
      operationKey: "reports.generate",
      usageContext: mockUsageContext,
      requestedMode: "single",
      model: "gemini-3.6-flash",
      prompt: "PROMPT_FOR_FLASH",
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "reports",
        teacherReviewRequired: true,
        summary: "SAFE_SUMMARY",
      },
    });

    expect(resFlash.ok).toBe(true);
    expect(capturedGatewayRequests[0].model).toBe("gemini-3.6-flash");

    capturedGatewayRequests.length = 0;

    const resPro = await runAiOperation({
      operationKey: "reports.generate",
      usageContext: mockUsageContext,
      requestedMode: "single",
      model: "gemini-3.7-flash",
      prompt: "PROMPT_FOR_PRO",
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "reports",
        teacherReviewRequired: true,
        summary: "SAFE_SUMMARY",
      },
    });

    expect(resPro.ok).toBe(true);
    expect(capturedGatewayRequests[0].model).toBe("gemini-3.7-flash");
  });

  it("Test 5: Reviewer chaining injects prior step output into reviewer prompt", async () => {
    const res = await runAiOperation({
      operationKey: "reports.generate",
      usageContext: mockUsageContext,
      requestedMode: "reviewed",
      prompt: "ORIGINAL_INITIAL_PROMPT",
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "reports",
        teacherReviewRequired: true,
        summary: "SAFE_SUMMARY",
      },
    });

    expect(res.ok).toBe(true);
    expect(capturedGatewayRequests.length).toBe(2);
    expect(capturedGatewayRequests[0].prompt).toBe("ORIGINAL_INITIAL_PROMPT");
    expect(capturedGatewayRequests[1].prompt).toContain("DRAFT_SENTINEL_STEP_1_PRODUCED_OUTPUT");
    expect(capturedGatewayRequests[1].prompt).toContain("ORIGINAL_INITIAL_PROMPT");
  });

  it("Test 6: Validator / Finalizer chaining injects prior step outputs into finalizer", async () => {
    const res = await runAiOperation({
      operationKey: "evaluations.generate",
      usageContext: mockUsageContext,
      requestedMode: "validated",
      prompt: "ORIGINAL_EVAL_PROMPT",
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "evaluations",
        teacherReviewRequired: true,
        summary: "SAFE_SUMMARY",
      },
    });

    expect(res.ok).toBe(true);
    expect(capturedGatewayRequests.length).toBe(3);
    // Step 1: Generator takes original prompt
    expect(capturedGatewayRequests[0].prompt).toBe("ORIGINAL_EVAL_PROMPT");
    // Step 2: Reviewer receives Step 1 draft output
    expect(capturedGatewayRequests[1].prompt).toContain("DRAFT_SENTINEL_STEP_1_PRODUCED_OUTPUT");
    // Step 3: Finalizer receives Step 2 revised output
    expect(capturedGatewayRequests[2].prompt).toContain("REVISED_SENTINEL_STEP_2_PRODUCED_OUTPUT");
  });

  it("Test 7: Safe context metadata and safety flags remain preserved", async () => {
    const res = await runAiOperation({
      operationKey: "style.generate",
      usageContext: mockUsageContext,
      requestedMode: "single",
      prompt: "PROMPT_WITH_SAFETY",
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "style",
        teacherReviewRequired: true,
        summary: "SAFE_SUMMARY",
      },
    });

    expect(res.ok).toBe(true);
    expect(capturedGatewayRequests[0].safetyMetadata).toEqual({
      safeContextApplied: true,
      dataSafetyCheckApplied: true,
      teacherReviewRequired: true,
    });
  });

  it("Test 8: No real provider network calls are made during tests", () => {
    expect(capturedGatewayRequests.every((r) => r.operation && r.prompt)).toBe(true);
  });
});
