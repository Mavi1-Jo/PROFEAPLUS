import { describe, it, expect, vi, beforeEach } from "vitest";
import { runAiOperation } from "@/lib/ai-orchestration/run-ai-operation";
import { AiSafeContextContractError } from "@/lib/ai-orchestration/operation-contract";
import { evaluateDataAvailability } from "@/lib/data-availability";
import { AiGatewayRequest, AiGatewayResponse } from "@/lib/ai/provider-gateway";

// Top-level mock for AI provider gateway
const mockRunAiGateway = vi.fn();
vi.mock("@/lib/ai/provider-gateway", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/provider-gateway")>();
  return {
    ...actual,
    runAiGateway: (...args: [AiGatewayRequest]) => mockRunAiGateway(...args),
  };
});

// Universal chainable query builder for Supabase mocks
function createMockQuery(data: unknown = [], error: unknown = null) {
  const query: Record<string, unknown> = {
    select: vi.fn().mockImplementation(() => query),
    eq: vi.fn().mockImplementation(() => query),
    neq: vi.fn().mockImplementation(() => query),
    in: vi.fn().mockImplementation(() => query),
    is: vi.fn().mockImplementation(() => query),
    order: vi.fn().mockImplementation(() => query),
    limit: vi.fn().mockImplementation(() => query),
    single: vi.fn().mockImplementation(() => Promise.resolve({ data, error })),
    maybeSingle: vi.fn().mockImplementation(() => Promise.resolve({ data, error })),
    insert: vi.fn().mockImplementation(() => Promise.resolve({ data: null, error: null })),
    update: vi.fn().mockImplementation(() => query),
    then: (resolve: (val: { data: unknown; error: unknown }) => unknown, reject?: (err: unknown) => unknown) =>
      Promise.resolve({ data, error }).then(resolve, reject),
  };
  return query;
}

// Top-level Supabase mock
const mockFrom = vi.fn();
const mockSupabase = {
  auth: {
    getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-123", email: "teacher@test.cl" } }, error: null }),
  },
  from: mockFrom,
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => Promise.resolve(mockSupabase)),
}));

vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn().mockResolvedValue(undefined),
  isLegalAcceptanceRequiredError: vi.fn().mockReturnValue(false),
}));

vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: vi.fn(async (args) => {
    const res = await args.execute({
      planKey: "profea_plus",
      userId: "user-123",
      creditsRemaining: 100,
      creditsTotal: 100,
    });
    return { result: res };
  }),
}));

import { getInstitutionalDocumentContext, generateInstitutionalDocument } from "@/app/actions/institutional-documents";
import { getReinforcementEvidence } from "@/app/actions/reinforcement";
import { getEvaluationGradebook } from "@/app/actions/gradebook";
import { evaluateEarlyWarningSignalsForTeacher } from "@/lib/early-warning/early-warning-evaluator";

describe("R4 — AI Safety & Data Semantics", () => {
  const usageContext = {
    planKey: "profea_plus",
    userId: "test-user-r4",
    creditsRemaining: 100,
    creditsTotal: 100,
  } as unknown as import("@/lib/profea-usage").AiUsageExecutionContext;

  beforeEach(() => {
    mockRunAiGateway.mockReset();
    mockFrom.mockReset();

    // Default successful gateway mock response
    mockRunAiGateway.mockImplementation(async (req: AiGatewayRequest): Promise<AiGatewayResponse> => {
      return {
        text: "Pedagogical content generated safely.",
        provider: "google_gemini",
        operation: req.operation,
        metrics: {
          estimatedInputTokens: 50,
          estimatedOutputTokens: 50,
          estimatedTotalTokens: 100,
          estimatedCostUsd: 0.001,
          latencyMs: 50,
          blockedBeforeProvider: false,
        },
      };
    });
  });

  describe("Safe Context Provenance & Integrity (P2-06, R4 §2, §5, §6, §7, §9)", () => {
    it("A. Raw prompt divergence: rejects/omits raw prompt when SafeContext is present", async () => {
      const RAW_SECRET_SENTINEL = "RAW_SECRET_STUDENT_RUT_12345678-9";
      const SANITIZED_SAFE_VALUE = "[ESTUDIANTE_REDACTADO_1]";

      await runAiOperation({
        operation: "test_prep.generate_document",
        usageContext,
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "test_prep",
          teacherReviewRequired: true,
          summary: `Resumen seguro: ${SANITIZED_SAFE_VALUE}`,
        },
        prompt: `INSTRUCCION INICIAL CON FUGA: ${RAW_SECRET_SENTINEL}`,
        systemInstruction: "Eres un asistente pedagogico.",
      });

      expect(mockRunAiGateway).toHaveBeenCalled();
      const promptSent = mockRunAiGateway.mock.calls[0][0].prompt;

      expect(promptSent).toContain(SANITIZED_SAFE_VALUE);
      expect(promptSent).not.toContain(RAW_SECRET_SENTINEL);
    });

    it("B. SafeContext-only data: sanitized value is present and preserved in provider payload", async () => {
      const SAFE_CONTEXT_CONTENT = "Estudiante A muestra progreso en geometria elemental.";

      await runAiOperation({
        operation: "test_prep.generate_document",
        usageContext,
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "test_prep",
          teacherReviewRequired: true,
          summary: SAFE_CONTEXT_CONTENT,
        },
        prompt: "Cualquier texto",
        systemInstruction: "Redacta informe institucional.",
      });

      expect(mockRunAiGateway).toHaveBeenCalled();
      const promptSent = mockRunAiGateway.mock.calls[0][0].prompt;
      expect(promptSent).toContain(SAFE_CONTEXT_CONTENT);
    });

    it("C. Missing SafeContext: sensitive operation fails closed without falling back to raw prompt", async () => {
      const RAW_SENSITIVE_TEXT = "DATOS_PRIVADOS_ALUMNO_SIN_SANITIZAR";

      await expect(
        runAiOperation({
          operation: "reports.generate",
          usageContext,
          prompt: RAW_SENSITIVE_TEXT,
          systemInstruction: "Crear reporte.",
        })
      ).rejects.toThrow(AiSafeContextContractError);

      expect(mockRunAiGateway).not.toHaveBeenCalled();
    });

    it("D. Multi-step reviewed/validated pipeline preserves sanitized provenance across reviewer and finalizer", async () => {
      const RAW_SECRET_SENTINEL = "SENTINEL_LEAK_TARGET_SECRET";
      const SANITIZED_SAFE_VALUE = "CONTEXTO_SEGURO_VALIDADO";

      await runAiOperation({
        operation: "test_prep.generate_document",
        usageContext,
        requestedMode: "reviewed",
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "test_prep",
          teacherReviewRequired: true,
          summary: `Base segura: ${SANITIZED_SAFE_VALUE}`,
        },
        prompt: `Bypass raw: ${RAW_SECRET_SENTINEL}`,
        systemInstruction: "Genera evaluacion.",
      });

      expect(mockRunAiGateway.mock.calls.length).toBeGreaterThanOrEqual(2);
      for (const call of mockRunAiGateway.mock.calls) {
        const stepPrompt = call[0].prompt;
        expect(stepPrompt).not.toContain(RAW_SECRET_SENTINEL);
        expect(stepPrompt).toContain(SANITIZED_SAFE_VALUE);
      }
    });

    it("E. Explicit teacher instruction is appended cleanly without overriding sanitized context", async () => {
      const SANITIZED_SAFE_VALUE = "Resumen del curso 1 basico A";
      const TEACHER_INSTRUCTION = "Enfocarse en lenguaje y comprension lectora";

      await runAiOperation({
        operation: "test_prep.generate_document",
        usageContext,
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "test_prep",
          teacherReviewRequired: true,
          summary: SANITIZED_SAFE_VALUE,
        },
        teacherInstruction: TEACHER_INSTRUCTION,
        prompt: "Texto ignorado",
        systemInstruction: "Instruccion base",
      });

      expect(mockRunAiGateway).toHaveBeenCalled();
      const promptSent = mockRunAiGateway.mock.calls[0][0].prompt;
      expect(promptSent).toContain(SANITIZED_SAFE_VALUE);
      expect(promptSent).toContain(TEACHER_INSTRUCTION);
      expect(promptSent).toContain("[INSTRUCCIÓN DEL DOCENTE]:");
    });
  });

  describe("Truthful Data Availability Contract (P2-07, R4 §10, §12, §17)", () => {
    it("query success + empty result → COMPLETE with empty data", () => {
      const result = evaluateDataAvailability({
        sources: [
          { name: "course", querySucceeded: true, isCritical: true },
          { name: "evaluations", querySucceeded: true, isCritical: false },
        ],
        data: [],
      });

      expect(result.status).toBe("COMPLETE");
      expect(result.unavailableSources).toEqual([]);
      expect(result.data).toEqual([]);
      expect(result.partialWarning).toBeUndefined();
    });

    it("query success + records → COMPLETE with records", () => {
      const records = [{ id: 1, name: "Matematica" }];
      const result = evaluateDataAvailability({
        sources: [
          { name: "course", querySucceeded: true, isCritical: true },
        ],
        data: records,
      });

      expect(result.status).toBe("COMPLETE");
      expect(result.unavailableSources).toEqual([]);
      expect(result.data).toEqual(records);
    });

    it("one optional source fails → PARTIAL with unavailableSources and non-inferring warning", () => {
      const result = evaluateDataAvailability({
        sources: [
          { name: "course", querySucceeded: true, isCritical: true },
          { name: "attendance", querySucceeded: false, isCritical: false },
        ],
        data: [{ id: 1 }],
      });

      expect(result.status).toBe("PARTIAL");
      expect(result.unavailableSources).toEqual(["attendance"]);
      expect(result.partialWarning).toContain("No inferir ausencia");
    });

    it("required source fails → UNAVAILABLE", () => {
      const result = evaluateDataAvailability({
        sources: [
          { name: "course", querySucceeded: false, isCritical: true },
          { name: "attendance", querySucceeded: true, isCritical: false },
        ],
        data: null,
      });

      expect(result.status).toBe("UNAVAILABLE");
      expect(result.unavailableSources).toContain("course");
    });

    it("UNAVAILABLE does not become [] or 0", () => {
      const result = evaluateDataAvailability({
        sources: [{ name: "grades", querySucceeded: false, isCritical: true }],
        data: null,
      });

      expect(result.status).toBe("UNAVAILABLE");
      expect(result.data).not.toEqual([]);
      expect(result.data).not.toBe(0);
      expect(result.data).toBeNull();
    });
  });

  describe("Module Truthful Data Availability (R4 §11, §13, §14, §15, §16)", () => {
    it("Institutional Documents: distinguishes successful empty result from query failure", async () => {
      // 1. All empty but successful queries -> COMPLETE
      mockFrom.mockImplementation(() => createMockQuery([], null));

      const emptyResult = await getInstitutionalDocumentContext({ courseId: "c-1" });
      expect(emptyResult.status).toBe("COMPLETE");
      expect(emptyResult.unavailableSources).toEqual([]);
      expect(emptyResult.summary.studentsCount).toBe(0);

      // 2. Query fails on optional/non-critical source -> PARTIAL
      mockFrom.mockImplementation((table: string) => {
        if (table === "alerts") {
          return createMockQuery(null, new Error("Database timeout"));
        }
        return createMockQuery([], null);
      });

      const partialResult = await getInstitutionalDocumentContext({ courseId: "c-1" });
      expect(partialResult.status).toBe("PARTIAL");
      expect(partialResult.unavailableSources).toContain("alerts");

      // 3. Required course query fails -> UNAVAILABLE
      mockFrom.mockImplementation((table: string) => {
        if (table === "courses") {
          return createMockQuery(null, new Error("Database crash"));
        }
        return createMockQuery([], null);
      });

      const unavailableResult = await getInstitutionalDocumentContext({ courseId: "c-1" });
      expect(unavailableResult.status).toBe("UNAVAILABLE");
      expect(unavailableResult.unavailableSources).toContain("courses");
    });

    it("Institutional Documents: blocks generation if required course data is UNAVAILABLE", async () => {
      // When course query fails with DB error, generateInstitutionalDocument returns ok: false
      mockFrom.mockImplementation((table: string) => {
        if (table === "courses") {
          return createMockQuery(null, new Error("Database crash"));
        }
        return createMockQuery([], null);
      });

      const genResult = await generateInstitutionalDocument({
        courseId: "course-1",
        documentType: "course_report",
        objective: "Evaluar rendimiento",
        audience: "docente",
      });

      expect(genResult.ok).toBe(false);
      expect(genResult.error).toBeDefined();
    });

    it("Reinforcement: query failure marks PARTIAL and does not collapse to 0 alerts", async () => {
      // 1. Success with zero records -> COMPLETE
      mockFrom.mockImplementation(() => createMockQuery([], null));

      const completeEmpty = await getReinforcementEvidence({ studentId: "student-1", courseId: "course-1" });
      expect(completeEmpty.status).toBe("COMPLETE");
      expect(completeEmpty.unavailableSources).toEqual([]);
      expect(completeEmpty.summary.openAlerts).toBe(0);

      // 2. Failure in alerts query -> PARTIAL, unavailableSources contains 'alerts'
      mockFrom.mockImplementation((table: string) => {
        if (table === "alerts") {
          return createMockQuery(null, new Error("Failed to fetch alerts"));
        }
        return createMockQuery([], null);
      });

      const partialEvidence = await getReinforcementEvidence({ studentId: "student-1", courseId: "course-1" });
      expect(partialEvidence.status).toBe("PARTIAL");
      expect(partialEvidence.unavailableSources).toContain("alerts");
      // Must not collapse silently into COMPLETE
      expect(partialEvidence.status).not.toBe("COMPLETE");
    });

    it("Gradebook: query error in submissions or entries sets status and does not collapse to synced=false falsely", async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === "evaluations") {
          return createMockQuery({
            id: "eval-1",
            title: "Test",
            course_id: "course-1",
            courses: { id: "course-1", name: "Math" },
          }, null);
        }
        if (table === "evaluation_students") {
          return createMockQuery([{ id: "es-1", student_id: "s-1" }], null);
        }
        if (table === "gradebook_entries") {
          return createMockQuery(null, new Error("DB Error on entries"));
        }
        return createMockQuery([], null);
      });

      const gradebookResult = await getEvaluationGradebook("eval-1");
      expect(gradebookResult.status).toBe("PARTIAL");
      expect(gradebookResult.unavailableSources).toContain("gradebook_entries");
    });

    it("Early Warning: source failure marks PARTIAL/UNAVAILABLE and does NOT auto-resolve active alerts", async () => {
      // Setup mock where students exist and attendance query fails
      mockFrom.mockImplementation((table: string) => {
        if (table === "students") {
          return createMockQuery([{
            id: "s-1",
            course_id: "c-1",
            first_name: "Juan",
            last_name: "Pérez",
            courses: { id: "c-1", name: "1A" },
          }], null);
        }
        if (table === "evaluations") {
          return createMockQuery([{ id: "e-1", title: "Eval 1", course_id: "c-1", grading_scale: "chilean_standard", max_score: 7 }], null);
        }
        if (table === "evaluation_students") {
          // Failure on attendance query
          return createMockQuery(null, new Error("DB Error fetching attendance"));
        }
        if (table === "alerts") {
          return createMockQuery([{ id: "alert-1", status: "open" }], null);
        }
        return createMockQuery([], null);
      });

      const result = await evaluateEarlyWarningSignalsForTeacher(mockSupabase as unknown as import("@supabase/supabase-js").SupabaseClient, "user-123");

      // Verify that score carries PARTIAL status
      expect(result.scores.length).toBe(1);
      expect(result.scores[0].dataAvailability).toBe("PARTIAL");
      expect(result.scores[0].unavailableSources).toContain("ATTENDANCE");

      // Verify active alert was NOT auto-resolved due to partial data availability
      expect(result.alertsResolved).toBe(0);
    });
  });
});
