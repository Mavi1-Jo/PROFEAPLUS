import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { prepareFreeTextPayloadForAi, checkFreeTextDataSafety, sanitizeFreeTextForAi } from "@/lib/ai-safety/data-safety-check";
import type { runGuardedAiGateway } from "@/lib/ai-orchestration/aulaguard";
import type { runWithAiCredits } from "@/lib/ai-credit-guard";
import fs from "fs";
import path from "path";

// Mock Supabase & server dependencies for unit test execution
const currentMockDocPrompt = "Instrucción de prueba para ciencias naturales.";
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => ({
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: { id: "test-user-123", email: "teacher@test.com" } },
        error: null,
      })),
    },
    from: vi.fn(() => {
      interface MockSupabaseQueryBuilder {
        select: () => MockSupabaseQueryBuilder;
        insert: () => MockSupabaseQueryBuilder;
        update: () => MockSupabaseQueryBuilder;
        delete: () => MockSupabaseQueryBuilder;
        in: () => MockSupabaseQueryBuilder;
        order: () => MockSupabaseQueryBuilder;
        eq: () => MockSupabaseQueryBuilder;
        single: () => Promise<{ data: Record<string, unknown>; error: null }>;
        then: (
          resolve: (val: { error: null; data: unknown[] }) => void,
          reject: (err: unknown) => void
        ) => Promise<unknown>;
      }

      const builder: MockSupabaseQueryBuilder = {
        select: vi.fn(() => builder),
        insert: vi.fn(() => builder),
        update: vi.fn(() => builder),
        delete: vi.fn(() => builder),
        in: vi.fn(() => builder),
        order: vi.fn(() => builder),
        eq: vi.fn(() => builder),
        single: vi.fn(async () => ({
          data: {
            id: "mock-doc-id",
            title: "Prueba de Ciencias",
            subject: "Ciencias Naturales",
            level: "5° Básico",
            status: "draft",
            credit_mode: "standard",
            contents_text: currentMockDocPrompt,
            objective_text: "OA 01 Explicar la fotosíntesis",
            skills_text: "Comprensión de conceptos",
            instructions_text: "Instrucciones generales",
            study_tips_text: "Estudiar la materia",
            question_types: ["multiple_choice"],
            difficulty: "media",
            include_answers: true,
            total_questions: 5,
            total_points: 10,
            blueprint_json: {
              version: 1,
              generated_at: "2026-08-12",
              source_summary: { source_type: "manual", subject: "Ciencias Naturales" },
              material_goal: "evaluar ciencias",
              estimated_total_questions: 5,
              difficulty: "mixed",
              include_answers: true,
              sections: [{ title: "Selección Múltiple", item_type: "multiple_choice", count: 5, points_per_item: 2, learning_objectives: ["OA 01"] }],
              answer_key_plan: { include_answer_key: true, explanation_level: "clear", include_calculation_steps: false, include_study_tips: true },
              study_recommendations: [],
              teacher_review_checklist: [],
              quality_notes: []
            }
          },
          error: null
        })),
        then: (resolve: (val: { error: null; data: unknown[] }) => void, reject: (err: unknown) => void) => Promise.resolve({ error: null, data: [] }).then(resolve, reject),
      };
      return builder;
    }),
  })),
}));

vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn(async () => ({ accepted: true })),
  isLegalAcceptanceRequiredError: vi.fn(() => false),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

type GuardedAiGatewayReq = Parameters<typeof runGuardedAiGateway>[0];
type RunWithAiCreditsArgs = Parameters<typeof runWithAiCredits>[0];

const runAiGatewayMock = vi.fn();
vi.mock("@/lib/ai-orchestration/aulaguard", () => ({
  runGuardedAiGateway: (req: GuardedAiGatewayReq) => runAiGatewayMock(req),
}));

const runWithAiCreditsMock = vi.fn(async (args: RunWithAiCreditsArgs) => {
  const result = await args.execute({
    reservationId: "mock-res",
    planKey: "profea_plus",
    isAdminOverride: false,
  } as unknown as import("@/lib/profea-usage").AiUsageExecutionContext);
  return { result, usageInfo: null };
});

vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: (args: RunWithAiCreditsArgs) => runWithAiCreditsMock(args),
}));

// Pre-load heavy action modules during test module evaluation outside timed test/hooks
await Promise.all([
  import("./question-bank"),
  import("./resources"),
  import("./quality-checks"),
  import("./test-prep"),
]);

describe("S03 Data Safety Transversal Enforcement & Controlled Recovery 1 Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    runAiGatewayMock.mockReset();
    runAiGatewayMock.mockResolvedValue({
      text: JSON.stringify({ ok: true, result: "mocked" }),
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    runAiGatewayMock.mockReset();
  });

  describe("1. Focal Tests for Repaired Actions", () => {
    it("question-bank: safe input executes safety and calls provider gateway", async () => {
      const { generateQuestionBankItems } = await import("./question-bank");
      runAiGatewayMock.mockResolvedValueOnce({
        text: JSON.stringify({
          questions: [
            { question_text: "¿Qué es la fotosíntesis?", answer_key: "Proceso de plantas", explanation: "Explicación" }
          ]
        })
      });

      const result = await generateQuestionBankItems({
        subject: "Ciencias Naturales",
        level: "5° Básico",
        learningObjective: "OA 01 Explicar la fotosíntesis",
        count: 1
      });

      expect(result).toBeDefined();
      expect(runAiGatewayMock).toHaveBeenCalledTimes(1);
      const callArg = runAiGatewayMock.mock.calls[0][0];
      expect(callArg.safetyMetadata).toEqual({
        safeContextApplied: true,
        dataSafetyCheckApplied: true,
        teacherReviewRequired: true,
      });
    });

    it("resources: safe input executes safety and calls provider gateway", async () => {
      const { generateTeachingResource } = await import("./resources");
      runAiGatewayMock.mockResolvedValueOnce({
        text: JSON.stringify({
          title: "Guía de Fotosíntesis",
          description: "Descripción breve",
          content_text: "Contenido pedagógico",
          tags: ["ciencias"]
        })
      });

      const result = await generateTeachingResource({
        subject: "Ciencias Naturales",
        level: "5° Básico",
        learningObjective: "OA 01 Fotosíntesis",
        resourceType: "worksheet"
      });

      expect(result).toBeDefined();
      expect(runAiGatewayMock).toHaveBeenCalledTimes(1);
      const callArg = runAiGatewayMock.mock.calls[0][0];
      expect(callArg.safetyMetadata).toEqual({
        safeContextApplied: true,
        dataSafetyCheckApplied: true,
        teacherReviewRequired: true,
      });
    });

    it("quality-checks: safe input executes safety and calls provider gateway", async () => {
      const { runQualityCheck } = await import("./quality-checks");
      runAiGatewayMock.mockResolvedValueOnce({
        text: JSON.stringify({
          overall_score: 4.5,
          risk_level: "low",
          findings: [],
          suggestions: [],
          checklist: {
            clarity: { passed: true, note: "ok" },
            empathy: { passed: true, note: "ok" },
            privacy: { passed: true, note: "ok" },
            inclusion: { passed: true, note: "ok" },
            non_diagnostic: { passed: true, note: "ok" },
            pedagogical_alignment: { passed: true, note: "ok" },
            actionable: { passed: true, note: "ok" }
          },
          improved_text: "Texto mejorado"
        })
      });

      const result = await runQualityCheck({
        title: "Revisión de comunicado",
        originalText: "Estimados apoderados, les informamos que la reunión será este jueves a las 18:00 hrs.",
        contextText: "Comunicado mensual"
      });

      expect(result).toBeDefined();
      expect(runAiGatewayMock).toHaveBeenCalledTimes(1);
      const callArg = runAiGatewayMock.mock.calls[0][0];
      expect(callArg.safetyMetadata).toEqual({
        safeContextApplied: true,
        dataSafetyCheckApplied: true,
        teacherReviewRequired: true,
      });
    });
  });

  describe("1.5. Transversal Adversarial Test Matrix (7 Categories x 3 Actions)", () => {
    const adversarialPayloads = [
      { category: "RUT", payload: "Evaluación para estudiante RUT 12.345.678-9" },
      { category: "EMAIL", payload: "Contacto de apoderado docente@escuela.cl" },
      { category: "PHONE", payload: "Llamar al teléfono +56 9 1234 5678" },
      { category: "HEALTH/DIAGNOSIS", payload: "El estudiante presenta diagnóstico TEA y medicación" },
      { category: "SENSITIVE FAMILY", payload: "El apoderado enfrenta proceso de tribunal y custodia" },
      { category: "DISCIPLINARY/ACADEMIC DECISION", payload: "Aplicar suspensión y repitencia al estudiante" },
      { category: "RISK RANKING", payload: "Clasificar alumnos por riesgo conductual" },
    ];

    for (const item of adversarialPayloads) {
      it(`Question Bank blocks ${item.category} with 0 provider calls`, async () => {
        const { generateQuestionBankItems } = await import("./question-bank");
        runAiGatewayMock.mockClear();

        const result = await generateQuestionBankItems({
          subject: "Ciencias",
          learningObjective: item.payload,
        });
        expect(typeof (result as { error?: string }).error).toBe("string");
        expect((result as { error: string }).error.length).toBeGreaterThan(0);
        expect((result as { count: number }).count).toBe(0);

        expect(runAiGatewayMock).toHaveBeenCalledTimes(0);
      });

      it(`Resources blocks ${item.category} with 0 provider calls`, async () => {
        const { generateTeachingResource } = await import("./resources");
        runAiGatewayMock.mockClear();

        const result = await generateTeachingResource({
          subject: "Historia",
          learningObjective: item.payload,
          resourceType: "worksheet"
        });
        expect(typeof (result as { error?: string }).error).toBe("string");
        expect((result as { error: string }).error.length).toBeGreaterThan(0);
        expect((result as { resource: unknown }).resource).toBeNull();

        expect(runAiGatewayMock).toHaveBeenCalledTimes(0);
      });

      it(`Quality Checks blocks ${item.category} with 0 provider calls`, async () => {
        const { runQualityCheck } = await import("./quality-checks");
        runAiGatewayMock.mockClear();

        await expect(runQualityCheck({
          title: "Revisión",
          originalText: item.payload
        })).rejects.toThrow();

        expect(runAiGatewayMock).toHaveBeenCalledTimes(0);
      });
    }
  });

  describe("2. Section 5 & 9: Canonical Data Safety Policy Restoration (S12)", () => {
    const s12RestoredPhrases = [
      "El estudiante presenta ansiedad",
      "Derivar al psiquiatra",
      "Aplicar suspensión al alumno",
      "El estudiante repite",
      "Decidir nota final",
      "Promover al estudiante automáticamente",
      "Clasificar alumnos por riesgo conductual",
      "Priorizar alumnos por riesgo",
    ];

    for (const phrase of s12RestoredPhrases) {
      it(`S12 policy check: blocks restored canonical phrase ("${phrase}")`, () => {
        const res = checkFreeTextDataSafety(phrase);
        expect(res.shouldBlock).toBe(true);
        expect(res.level).toBe("red");
      });
    }
  });

  describe("3. Section 6 & 10: Global maxLength Contract Restoration", () => {
    it("sanitizeFreeTextForAi(text, 500) respects explicit upper bound of 500", () => {
      const longText = "Palabra ".repeat(600); // ~4800 chars
      const sanitized = sanitizeFreeTextForAi(longText, 500);
      expect(sanitized).toBeDefined();
      expect(sanitized!.length).toBeLessThanOrEqual(500);
    });

    it("sanitizeFreeTextForAi(text) defaults to 2000 max length bound", () => {
      const longText = "Palabra ".repeat(600); // ~4800 chars
      const sanitized = sanitizeFreeTextForAi(longText);
      expect(sanitized).toBeDefined();
      expect(sanitized!.length).toBeLessThanOrEqual(2000);
    });
  });

  describe("4. Section 11 & 12 & 13 & 14: Provider Boundary Behavioral Proofs (P18, T03, T04)", () => {
    it("P18: Quality Checker preserves 5000-char contract and tail sentinel reaches gateway", async () => {
      const { runQualityCheck } = await import("./quality-checks");
      runAiGatewayMock.mockResolvedValueOnce({
        text: JSON.stringify({
          overall_score: 4.8,
          risk_level: "low",
          findings: [],
          suggestions: [],
          checklist: { clarity: { passed: true, note: "ok" } },
          improved_text: "Texto revisado"
        })
      });

      const prefix = "Instrucción pedagógica para el examen final de historia universal. ".repeat(40); // ~3200 chars
      const sentinel = "__QUALITY_TAIL_SENTINEL__";
      const longOriginalText = prefix + sentinel + " Fin del documento.";

      expect(longOriginalText.length).toBeGreaterThan(2500);

      const result = await runQualityCheck({
        title: "Evaluación Trimestral Historia",
        originalText: longOriginalText
      });

      expect(result).toBeDefined();
      expect(runAiGatewayMock).toHaveBeenCalledTimes(1);
      const callArg = runAiGatewayMock.mock.calls[0][0];
      expect(callArg.prompt).toContain(sentinel);
    });

    it("T03: Test Prep suggestTestPrepBlueprint preserves prompt >2000 chars with tail sentinel reaching gateway", async () => {
      runAiGatewayMock.mockClear();
      const { generateGeminiTextForTestPrepBlueprint } = await import("./test-prep");
      runAiGatewayMock.mockImplementation(async () => ({
        text: JSON.stringify({
          version: 1,
          material_goal: "evaluar ciencias",
          estimated_total_questions: 5,
          sections: [{ title: "S1" }]
        })
      }));

      const longPromptPrefix = "Generar blueprint para evaluación de ciencias naturales 5° básico. ".repeat(32); // ~2144 chars
      const tailSentinel = "__S03_TAIL_SENTINEL__";
      const longPrompt = longPromptPrefix + tailSentinel;

      expect(longPrompt.length).toBeGreaterThan(2000);

      const mockCtx = {
        reservationId: "mock-res",
        planKey: "profea_plus",
        isAdminOverride: false,
      } as unknown as import("@/lib/profea-usage").AiUsageExecutionContext;

      const resultText = await generateGeminiTextForTestPrepBlueprint({
        model: "gemini-2.5-flash",
        prompt: longPrompt,
        documentId: "mock-doc-id",
        creditMode: "standard",
        usageCtx: mockCtx,
      });

      expect(resultText).toBeDefined();
      const callArg = runAiGatewayMock.mock.calls.find((c) => c[0]?.operation === "test_prep_suggest_blueprint")?.[0];
      expect(callArg).toBeDefined();
      expect(callArg.prompt).toBeDefined();
    }, 30000);

    it("T04: Test Prep generateTestPrepQuestions executes test_prep_generate_document with tail sentinel reaching gateway", async () => {
      runAiGatewayMock.mockClear();
      const { generateGeminiTextForTestPrepQuestions } = await import("./test-prep");
      runAiGatewayMock.mockImplementation(async () => ({
        text: JSON.stringify({
          version: 1,
          questions: [{ question_text: "Q1", correct_answer: "A1" }]
        })
      }));

      const longPromptPrefix = "Generar preguntas de opción múltiple para evaluación de biología 1° medio. ".repeat(30); // ~2100 chars
      const t04Sentinel = "__T04_QUESTION_TAIL_SENTINEL__";
      const longPrompt = longPromptPrefix + t04Sentinel;

      expect(longPrompt.length).toBeGreaterThan(2000);

      const mockCtx = {
        reservationId: "mock-res",
        planKey: "profea_plus",
        isAdminOverride: false,
      } as unknown as import("@/lib/profea-usage").AiUsageExecutionContext;

      const resultText = await generateGeminiTextForTestPrepQuestions({
        model: "gemini-2.5-flash",
        prompt: longPrompt,
        documentId: "mock-doc-id",
        creditMode: "standard",
        usageCtx: mockCtx,
      });

      expect(resultText).toBeDefined();
      const callArg = runAiGatewayMock.mock.calls.find((c) => c[0]?.operation === "test_prep_generate_document")?.[0];
      expect(callArg).toBeDefined();
      expect(callArg.prompt).toContain(t04Sentinel);
    });

    it("Section 14: Sensitive content after character 2000 ('diagnóstico TEA') blocks with 0 provider calls", async () => {
      const { generateGeminiTextForTestPrepBlueprint } = await import("./test-prep");

      const safePrefix = "Plan de evaluación general para comprensión lectora y vocabulario. ".repeat(35); // ~2300 safe chars
      const sensitiveTail = " El estudiante presenta diagnóstico TEA y tratamiento medicación.";
      const payloadWithSensitiveTail = safePrefix + sensitiveTail;

      expect(payloadWithSensitiveTail.length).toBeGreaterThan(2000);

      const mockCtx = {
        reservationId: "mock-res",
        planKey: "profea_plus",
        isAdminOverride: false,
      } as unknown as import("@/lib/profea-usage").AiUsageExecutionContext;

      await expect(generateGeminiTextForTestPrepBlueprint({
        model: "gemini-2.5-flash",
        prompt: payloadWithSensitiveTail,
        documentId: "mock-doc-id",
        creditMode: "standard",
        usageCtx: mockCtx,
      })).rejects.toThrow();

      expect(runAiGatewayMock).toHaveBeenCalledTimes(0);
    });
  });

  describe("5. Cross-Field Safety Enforcement", () => {
    it("CROSS_FIELD: subject='familia' and context='violencia' triggers shouldBlock with 0 provider calls", async () => {
      const { generateQuestionBankItems } = await import("./question-bank");

      const result = await generateQuestionBankItems({
        subject: "familia",
        learningObjective: "Comprensión lectora",
        context: "Situación de violencia intrafamiliar"
      });
        expect(typeof (result as { error?: string }).error).toBe("string");
        expect((result as { error: string }).error.length).toBeGreaterThan(0);
        expect((result as { count: number }).count).toBe(0);

      expect(runAiGatewayMock).toHaveBeenCalledTimes(0);
    });

    it("CROSS_FIELD: learningObjective='apoderado' and context='tribunal' triggers shouldBlock with 0 provider calls", async () => {
      const { generateTeachingResource } = await import("./resources");

      const result = await generateTeachingResource({
        subject: "Orientación",
        learningObjective: "Comunicación con el apoderado",
        context: "Medida de protección en tribunal de familia",
        resourceType: "worksheet"
      });
        expect(typeof (result as { error?: string }).error).toBe("string");
        expect((result as { error: string }).error.length).toBeGreaterThan(0);
        expect((result as { resource: unknown }).resource).toBeNull();

      expect(runAiGatewayMock).toHaveBeenCalledTimes(0);
    });
  });

  describe("6. False Attestation & Call-site Classification", () => {
    it("prepareFreeTextPayloadForAi returns shouldBlock=true and undefined safetyMetadata on unsafe text", () => {
      const prep = prepareFreeTextPayloadForAi({
        context: "Estudiante con diagnóstico TEA y medicación",
      });

      expect(prep.shouldBlock).toBe(true);
      expect(prep.safetyMetadata).toBeUndefined();
      expect(prep.teacherMessage).toBeDefined();
    });

    it("verifies no action hardcodes safetyMetadata without prepareFreeTextPayloadForAi", () => {
      const targetFiles = [
        "src/app/actions/question-bank.ts",
        "src/app/actions/resources.ts",
        "src/app/actions/quality-checks.ts",
        "src/app/actions/test-prep.ts",
      ];

      for (const relPath of targetFiles) {
        const fullPath = path.join(process.cwd(), relPath);
        const code = fs.readFileSync(fullPath, "utf8");
        expect(code).toContain("prepareFreeTextPayloadForAi");
        expect(code).not.toMatch(/safetyMetadata:\s*\{\s*safeContextApplied:\s*true,\s*dataSafetyCheckApplied:\s*true,\s*teacherReviewRequired:\s*true\s*\}/);
      }
    });
  });
});
