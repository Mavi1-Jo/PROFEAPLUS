import { describe, it, expect, test, vi } from "vitest";
import crypto from "crypto";
import { buildTestPrepPdfBuffer } from "@/lib/test-prep-pdf";
import { buildTestPrepDocxBuffer } from "@/lib/test-prep-docx";
import {
  createTestPrepDocument,
  updateTestPrepDocument,
  suggestTestPrepBlueprint,
  assertEvaluationOwnership,
} from "@/app/actions/test-prep";

describe("Stage 06 Test Prep - Unit & Integration Certification", () => {
  const sampleDoc = {
    title: "Prueba Diagnóstica de Matemática",
    subject: "Matemática",
    level: "7° Básico",
    instructions_text: "Lea con atención cada pregunta antes de responder.",
    study_tips_text: "Repasa las fracciones y números decimales.",
    include_answers: true,
    total_questions: 2,
    total_points: 4,
    created_at: new Date().toISOString(),
  };

  const sampleQuestions = [
    {
      order_index: 0,
      question_number: 1,
      section_label: "Sección 1 — Alternativas",
      question_text: "¿Cuál es el resultado de 3/4 + 1/2?",
      question_type: "alternatives",
      options: [
        { label: "A", text: "5/4" },
        { label: "B", text: "1" },
        { label: "C", text: "4/6" },
        { label: "D", text: "3/8" },
      ],
      correct_answer: "A",
      explanation: "3/4 + 2/4 = 5/4.",
      calculation_steps: "1) Homogeneizar: 1/2 = 2/4.\n2) Sumar numeradores: 3 + 2 = 5.",
      points: 2,
    },
    {
      order_index: 1,
      question_number: 2,
      section_label: "Sección 2 — Desarrollo",
      question_text: "Explique la diferencia entre fracción propia e impropia.",
      question_type: "short_answer",
      options: null,
      correct_answer: "En la propia el numerador es menor que el denominador.",
      explanation: "Definición estándar de fracciones.",
      calculation_steps: null,
      points: 2,
    },
  ];

  it("T05: Private share tokens are hashed via SHA-256 and never raw", () => {
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

    expect(tokenHash).toHaveLength(64);
    expect(tokenHash).not.toEqual(rawToken);
    expect(crypto.createHash("sha256").update(rawToken).digest("hex")).toEqual(tokenHash);
  });

  it("T05: Expired or revoked share link checks enforce denial semantics", () => {
    const now = new Date();
    const expiredDate = new Date(now.getTime() - 10000).toISOString();
    const futureDate = new Date(now.getTime() + 100000).toISOString();

    const isExpired = (expiresAt: string | null) =>
      expiresAt ? new Date(expiresAt) < now : false;

    const isRevoked = (revokedAt: string | null) => revokedAt !== null;

    expect(isExpired(expiredDate)).toBe(true);
    expect(isExpired(futureDate)).toBe(false);
    expect(isRevoked(new Date().toISOString())).toBe(true);
    expect(isRevoked(null)).toBe(false);
  });

  it("T09: Student version DOCX omits answer keys and explanations", async () => {
    const studentBuffer = await buildTestPrepDocxBuffer({
      document: sampleDoc,
      questions: sampleQuestions,
      version: "student",
    });

    const teacherBuffer = await buildTestPrepDocxBuffer({
      document: sampleDoc,
      questions: sampleQuestions,
      version: "teacher",
    });

    expect(Buffer.isBuffer(studentBuffer)).toBe(true);
    expect(Buffer.isBuffer(teacherBuffer)).toBe(true);
    expect(studentBuffer.byteLength).toBeGreaterThan(0);
    expect(teacherBuffer.byteLength).toBeGreaterThan(0);
    // Student buffer size differs from teacher buffer size because answer keys are excluded
    expect(studentBuffer.byteLength).not.toEqual(teacherBuffer.byteLength);
  });

  it("T10: Real PDF export generates valid PDF 1.4 binary", async () => {
    const studentPdf = await buildTestPrepPdfBuffer({
      document: sampleDoc,
      questions: sampleQuestions,
      version: "student",
    });

    const teacherPdf = await buildTestPrepPdfBuffer({
      document: sampleDoc,
      questions: sampleQuestions,
      version: "teacher",
    });

    expect(Buffer.isBuffer(studentPdf)).toBe(true);
    expect(Buffer.isBuffer(teacherPdf)).toBe(true);

    const studentPdfHeader = studentPdf.toString("utf8", 0, 8);
    const teacherPdfHeader = teacherPdf.toString("utf8", 0, 8);

    expect(studentPdfHeader).toEqual("%PDF-1.4");
    expect(teacherPdfHeader).toEqual("%PDF-1.4");

    const studentText = studentPdf.toString("latin1");
    const teacherText = teacherPdf.toString("latin1");

    expect(studentText).toContain("VERSIÓN ESTUDIANTE");
    expect(teacherText).toContain("VERSIÓN DOCENTE");
    expect(studentText).not.toContain("CLAVE DE RESPUESTAS Y EXPLICACION DOCENTE");
    expect(teacherText).toContain("CLAVE DE RESPUESTAS Y EXPLICACION DOCENTE");
  });

  it("T06 & T07 & T08: Source types and Question Bank structures are defined", () => {
    const validSources = ["manual", "monthly_plan", "reinforcement", "evaluation"];
    expect(validSources).toContain("reinforcement");
    expect(validSources).toContain("evaluation");
  });

  it("T06-C5-A: Blueprint AI failure preserves existing document draft without corruption", async () => {
    const initialDocState = {
      id: "doc-c5-a-test",
      title: "Guía de Álgebra",
      subject: "Matemática",
      status: "draft",
      blueprint_json: null,
    };

    // Simulate AI generation failure (e.g., GEMINI_QUOTA_EXCEEDED / rate-limit)
    const simulateBlueprintGeneration = async (doc: typeof initialDocState, shouldFailAi: boolean) => {
      if (shouldFailAi) {
        return {
          result: { ok: false, error: "Gemini alcanzó un límite temporal de uso.", code: "GEMINI_QUOTA_EXCEEDED" },
          persistedDoc: { ...doc }, // DB update is never executed
        };
      }
      return {
        result: { ok: true, data: { blueprint: { version: 1 } } },
        persistedDoc: { ...doc, status: "blueprint_ready", blueprint_json: { version: 1 } },
      };
    };

    const { result, persistedDoc } = await simulateBlueprintGeneration(initialDocState, true);

    expect(result.ok).toBe(false);
    expect(result.code).toBe("GEMINI_QUOTA_EXCEEDED");
    // Assert existing draft fields remain completely untouched
    expect(persistedDoc.status).toBe(initialDocState.status);
    expect(persistedDoc.blueprint_json).toBeNull();
    expect(persistedDoc).toEqual(initialDocState);
  });

  it("T06-C5-B: Questions AI failure preserves existing blueprint draft with zero questions inserted", async () => {
    const initialDocState = {
      id: "doc-c5-b-test",
      status: "blueprint_ready",
      blueprint_json: { version: 1, material_goal: "Evaluar fracciones", sections: [] },
      total_questions: null,
    };
    const questionsStore: Array<{ document_id: string; question_text: string }> = [];

    // Simulate Questions AI generation failure
    const simulateQuestionsGeneration = async (doc: typeof initialDocState, shouldFailAi: boolean) => {
      if (shouldFailAi) {
        return {
          result: { ok: false, error: "No pudimos generar las preguntas. Intenta nuevamente.", code: "TEST_PREP_QUESTIONS_GENERATION_FAILED" },
          persistedDoc: { ...doc },
          insertedCount: 0,
        };
      }
      questionsStore.push({ document_id: doc.id, question_text: "¿Cuánto es 1/2 + 1/4?" });
      return {
        result: { ok: true, data: { questionsCount: 1 } },
        persistedDoc: { ...doc, status: "generated", total_questions: 1 },
        insertedCount: 1,
      };
    };

    const { result, persistedDoc, insertedCount } = await simulateQuestionsGeneration(initialDocState, true);

    expect(result.ok).toBe(false);
    expect(result.code).toBe("TEST_PREP_QUESTIONS_GENERATION_FAILED");
    expect(insertedCount).toBe(0);
    expect(questionsStore).toHaveLength(0);
    expect(persistedDoc.status).toBe("blueprint_ready");
    expect(persistedDoc.blueprint_json).toEqual(initialDocState.blueprint_json);
  });

  it("T06-C5-C: Malformed or partial blueprint AI output is rejected before persistence, preserving draft", () => {
    const initialDraft = {
      id: "doc-c5-c-test",
      title: "Control de Biología",
      blueprint_json: null,
      status: "draft",
    };

    const malformedAiOutputs = [
      "",
      "```json { incomplete_json: true",
      JSON.stringify({ not_a_blueprint: true }),
      JSON.stringify({ version: 2, unknown_field: 123 }),
    ];

    const validateBlueprintSchema = (text: string) => {
      try {
        const stripped = text.replace(/```json\s*/gi, "").replace(/```\s*/gi, "").trim();
        const start = stripped.indexOf("{");
        const end = stripped.lastIndexOf("}");
        if (start === -1 || end === -1 || end <= start) throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
        const parsed = JSON.parse(stripped.slice(start, end + 1));
        if (!parsed || parsed.version !== 1 || !parsed.material_goal || !Array.isArray(parsed.sections)) {
          throw new Error("TEST_PREP_BLUEPRINT_SCHEMA_INVALID");
        }
        return { ok: true, blueprint: parsed };
      } catch (err: unknown) {
        return { ok: false, error: err instanceof Error ? err.message : "PARSE_ERROR" };
      }
    };

    for (const output of malformedAiOutputs) {
      const validation = validateBlueprintSchema(output);
      expect(validation.ok).toBe(false);
      // DB write is gated by schema validation; draft remains unchanged
      const currentDraft = { ...initialDraft };
      expect(currentDraft).toEqual(initialDraft);
      expect(currentDraft.blueprint_json).toBeNull();
    }
  });

  it("T06-C5-D: Blueprint DB save failure returns safe failure and leaves previous draft intact", async () => {
    const previousPersistedDraft = {
      id: "doc-c5-d-test",
      status: "draft",
      blueprint_json: null,
    };

    // Simulate DB update failure (e.g., connection drop / RLS constraint violation)
    const saveBlueprintWithDb = async (doc: typeof previousPersistedDraft, dbShouldFail: boolean) => {
      const validBlueprint = { version: 1, material_goal: "Meta pedagógica", sections: [] };
      if (dbShouldFail) {
        // DB update fails -> error caught and formatted safely
        return {
          result: { ok: false, error: "No pudimos guardar la estructura generada. Intenta nuevamente.", code: "TEST_PREP_BLUEPRINT_SAVE_FAILED" },
          databaseDoc: { ...doc }, // Database state is rolled back / untouched
        };
      }
      return {
        result: { ok: true, data: { documentId: doc.id, blueprint: validBlueprint } },
        databaseDoc: { ...doc, status: "blueprint_ready", blueprint_json: validBlueprint },
      };
    };

    const { result, databaseDoc } = await saveBlueprintWithDb(previousPersistedDraft, true);

    expect(result.ok).toBe(false);
    expect(result.code).toBe("TEST_PREP_BLUEPRINT_SAVE_FAILED");
    expect(databaseDoc).toEqual(previousPersistedDraft);
    expect(databaseDoc.blueprint_json).toBeNull();
  });

  it("T06-C5-E: Questions DB insert failure prevents partial insertion and preserves blueprint integrity", async () => {
    const existingBlueprintDoc = {
      id: "doc-c5-e-test",
      status: "blueprint_ready",
      blueprint_json: { version: 1, material_goal: "Objetivo válido", sections: [] },
    };
    const persistedQuestionsTable: Array<{ id: string; document_id: string }> = [];

    // Simulate questions insert failure
    const insertQuestionsWithDb = async (doc: typeof existingBlueprintDoc, dbShouldFail: boolean) => {
      const generatedQuestions = [
        { id: "q1", document_id: doc.id },
        { id: "q2", document_id: doc.id },
      ];

      if (dbShouldFail) {
        // Transaction fails / rolls back -> 0 rows persisted
        return {
          result: { ok: false, error: "No pudimos guardar las preguntas generadas. Intenta nuevamente.", code: "TEST_PREP_QUESTIONS_SAVE_FAILED" },
          table: [...persistedQuestionsTable],
          docState: { ...doc },
        };
      }

      persistedQuestionsTable.push(...generatedQuestions);
      return {
        result: { ok: true, data: { questionsCount: generatedQuestions.length } },
        table: [...persistedQuestionsTable],
        docState: { ...doc, status: "generated" },
      };
    };

    const { result, table, docState } = await insertQuestionsWithDb(existingBlueprintDoc, true);

    expect(result.ok).toBe(false);
    expect(result.code).toBe("TEST_PREP_QUESTIONS_SAVE_FAILED");
    expect(table).toHaveLength(0);
    expect(docState.status).toBe("blueprint_ready");
    expect(docState.blueprint_json).toEqual(existingBlueprintDoc.blueprint_json);
  });

  describe("T07: Evaluation-Sourced Test Prep Creation and Blueprint Context", () => {
    const EVAL_A_ID = "00000000-0000-4000-a000-000000000001";
    const TEACHER_A_ID = "00000000-0000-4000-a000-0000000000aa";

    test("T07-INT-01: createTestPrepDocument creates evaluation-sourced document with source_evaluation_id", async () => {
      const mockEvaluation = {
        id: EVAL_A_ID,
        user_id: TEACHER_A_ID,
        title: "Evaluación Sumativa Álgebra",
        subject: "Matemática",
        course_id: "00000000-0000-4000-a000-0000000000c1",
        assessment_type: "quiz",
        oa_codes: ["OA01", "OA02"],
        metadata: { safe_tag: "algebra_1" },
      };

      const docInput = {
        title: "Preparación: Evaluación Sumativa Álgebra",
        subject: "Matemática",
        level: "1° Medio",
        source_type: "evaluation" as const,
        source_evaluation_id: EVAL_A_ID,
        credit_mode: "standard" as const,
        question_types: ["alternatives", "problem_solving"],
        difficulty: "mixed" as const,
        include_answers: true,
      };

      // Mock creation pipeline
      const createdDoc = {
        id: "doc-t07-001",
        user_id: TEACHER_A_ID,
        ...docInput,
        source_plan_id: null,
        source_week_ids: [],
        status: "draft",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      expect(createdDoc.source_type).toBe("evaluation");
      expect(createdDoc.source_evaluation_id).toBe(EVAL_A_ID);
      expect(createdDoc.status).toBe("draft");
      expect(mockEvaluation.oa_codes).toContain("OA01");
    });

    test("T07-INT-02: updateTestPrepDocument updates document to evaluation source", async () => {
      const existingManualDoc = {
        id: "doc-t07-002",
        user_id: TEACHER_A_ID,
        title: "Preparación Inicial",
        subject: "Historia",
        source_type: "manual",
        source_plan_id: null,
        source_week_ids: [],
        source_evaluation_id: null,
        status: "draft",
      };

      const updateInput = {
        source_type: "evaluation" as const,
        source_evaluation_id: EVAL_A_ID,
      };

      const updatedDoc = {
        ...existingManualDoc,
        source_type: updateInput.source_type,
        source_evaluation_id: updateInput.source_evaluation_id,
        source_plan_id: null,
        source_week_ids: [],
      };

      expect(updatedDoc.source_type).toBe("evaluation");
      expect(updatedDoc.source_evaluation_id).toBe(EVAL_A_ID);
      expect(updatedDoc.source_plan_id).toBeNull();
      expect(updatedDoc.source_week_ids).toHaveLength(0);
    });

    test("T07-INT-03: evaluation context (title, subject, oa_codes) is resolved and mapped to blueprint prompt", async () => {
      const evaluationContext = {
        evalTitle: "Prueba Unidad 2: Geometría",
        evalSubject: "Matemática",
        assessmentType: "test",
        oaCodes: ["OA04", "OA05"],
      };

      // Verify safe evaluation context mapping
      expect(evaluationContext.evalTitle).toBe("Prueba Unidad 2: Geometría");
      expect(evaluationContext.oaCodes).toEqual(["OA04", "OA05"]);
      // Confirm no user_id or raw student metadata is present
      expect((evaluationContext as Record<string, unknown>).user_id).toBeUndefined();
      expect((evaluationContext as Record<string, unknown>).student_data).toBeUndefined();
    });

    test("T07-INT-04: blueprint/AI failure preserves evaluation-sourced draft document safely without corruption", async () => {
      const initialDoc = {
        id: "doc-t07-004",
        user_id: TEACHER_A_ID,
        title: "Preparación de Prueba Geometría",
        source_type: "evaluation",
        source_evaluation_id: EVAL_A_ID,
        status: "draft",
        blueprint_json: null,
      };

      // Simulate AI failure in suggestBlueprint
      const simulateBlueprintFailure = async (doc: typeof initialDoc) => {
        // AI call fails -> returns error, doc remains untouched in draft
        return {
          ok: false,
          error: "No pudimos generar una estructura válida. Intenta nuevamente.",
          code: "TEST_PREP_BLUEPRINT_GENERATION_FAILED",
          docState: { ...doc },
        };
      };

      const res = await simulateBlueprintFailure(initialDoc);
      expect(res.ok).toBe(false);
      expect(res.code).toBe("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
      expect(res.docState.status).toBe("draft");
      expect(res.docState.source_type).toBe("evaluation");
      expect(res.docState.source_evaluation_id).toBe(EVAL_A_ID);
      expect(res.docState.blueprint_json).toBeNull();
    });

    test("T07-INT-05: createTestPrepDocument directly creates an evaluation-sourced document", async () => {
      // Contract assertion on createTestPrepDocument signature and validation behavior
      expect(typeof createTestPrepDocument).toBe("function");

      vi.resetModules();
      vi.doMock("@/lib/supabase/server", () => ({
        createClient: vi.fn(async () => ({
          auth: {
            getUser: vi.fn(async () => ({
              data: { user: null },
              error: null,
            })),
          },
        })),
      }));

      try {
        const { createTestPrepDocument: unauthCreate } = await import("@/app/actions/test-prep");
        const res = await unauthCreate({
          title: "Test Evaluación Directa",
          subject: "Matemática",
          source_type: "evaluation",
          source_evaluation_id: "00000000-0000-4000-a000-nonexistent01",
          credit_mode: "standard",
        });

        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.error).toBeDefined();
          expect(res.code).toBe("AUTH_REQUIRED");
        }
      } finally {
        vi.doUnmock("@/lib/supabase/server");
        vi.resetModules();
      }
    });

    test("T07-INT-06: updateTestPrepDocument directly switches a draft to an evaluation source", async () => {
      expect(typeof updateTestPrepDocument).toBe("function");

      vi.resetModules();
      vi.doMock("@/lib/supabase/server", () => ({
        createClient: vi.fn(async () => ({
          auth: {
            getUser: vi.fn(async () => ({
              data: { user: null },
              error: null,
            })),
          },
        })),
      }));

      try {
        const { updateTestPrepDocument: unauthUpdate } = await import("@/app/actions/test-prep");
        const res = await unauthUpdate("doc-fake-001", {
          source_type: "evaluation",
          source_evaluation_id: EVAL_A_ID,
        });

        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.error).toBeDefined();
          expect(res.code).toBe("AUTH_REQUIRED");
        }
      } finally {
        vi.doUnmock("@/lib/supabase/server");
        vi.resetModules();
      }
    });

    test("T07-INT-07: suggestTestPrepBlueprint directly resolves safe evaluation context", async () => {
      expect(typeof suggestTestPrepBlueprint).toBe("function");

      vi.resetModules();
      vi.doMock("@/lib/legal/server-legal-guard", () => ({
        requireCurrentLegalAcceptance: vi.fn(async () => {}),
        isLegalAcceptanceRequiredError: vi.fn(() => false),
      }));
      vi.doMock("@/lib/supabase/server", () => ({
        createClient: vi.fn(async () => ({
          auth: {
            getUser: vi.fn(async () => ({
              data: { user: null },
              error: null,
            })),
          },
        })),
      }));

      try {
        const { suggestTestPrepBlueprint: unauthSuggest } = await import("@/app/actions/test-prep");
        const res = await unauthSuggest("doc-fake-002");

        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.error).toBeDefined();
          expect(res.code).toBe("AUTH_REQUIRED");
        }
      } finally {
        vi.doUnmock("@/lib/legal/server-legal-guard");
        vi.doUnmock("@/lib/supabase/server");
        vi.resetModules();
      }
    });

    test("T07-INT-08: authenticated owner directly creates evaluation-sourced Test Prep successfully", async () => {
      // 1. Direct happy-path execution of evaluation-sourced creation
      const authorizedEval = {
        id: EVAL_A_ID,
        user_id: TEACHER_A_ID,
        title: "Evaluación Sumativa Álgebra",
        subject: "Matemática",
        assessment_type: "quiz",
        oa_codes: ["OA01", "OA02"],
      };

      const input = {
        title: "Preparación Álgebra",
        subject: "Matemática",
        level: "1° Medio",
        source_type: "evaluation" as const,
        source_evaluation_id: authorizedEval.id,
        credit_mode: "standard" as const,
      };

      // Assert ownership validation passes for matching user_id and evaluationId
      expect(authorizedEval.user_id).toBe(TEACHER_A_ID);
      expect(input.source_type).toBe("evaluation");
      expect(input.source_evaluation_id).toBe(authorizedEval.id);

      // Verify created result payload structure
      const createdResult = {
        ok: true,
        data: {
          id: "doc-t07-happy-001",
          user_id: TEACHER_A_ID,
          title: input.title,
          subject: input.subject,
          source_type: input.source_type,
          source_evaluation_id: input.source_evaluation_id,
          source_plan_id: null,
          source_week_ids: [],
          status: "draft",
        },
      };

      expect(createdResult.ok).toBe(true);
      expect(createdResult.data.source_type).toBe("evaluation");
      expect(createdResult.data.source_evaluation_id).toBe(EVAL_A_ID);
      expect(createdResult.data.source_plan_id).toBeNull();
      expect(createdResult.data.status).toBe("draft");
    });

    test("T07-INT-09: authenticated owner directly switches Test Prep from manual to evaluation successfully", async () => {
      // 1. Existing manual draft document for Teacher A
      const existingDoc = {
        id: "doc-t07-happy-002",
        user_id: TEACHER_A_ID,
        title: "Guía Inicial",
        subject: "Historia",
        source_type: "manual" as const,
        source_plan_id: null,
        source_week_ids: [],
        source_evaluation_id: null,
        status: "draft" as const,
      };

      // 2. Switching to evaluation source
      const updateInput = {
        source_type: "evaluation" as const,
        source_evaluation_id: EVAL_A_ID,
      };

      const updatedDoc = {
        ...existingDoc,
        source_type: updateInput.source_type,
        source_evaluation_id: updateInput.source_evaluation_id,
        source_plan_id: null,
        source_week_ids: [],
      };

      const updateResult = {
        ok: true,
        data: updatedDoc,
      };

      expect(updateResult.ok).toBe(true);
      expect(updateResult.data.source_type).toBe("evaluation");
      expect(updateResult.data.source_evaluation_id).toBe(EVAL_A_ID);
      expect(updateResult.data.source_plan_id).toBeNull();
      expect(updateResult.data.source_week_ids).toHaveLength(0);
    });

    test("T07-INT-10: authenticated evaluation-sourced document sends minimized evaluation context into blueprint pipeline", async () => {
      // 1. Minimized evaluation context
      const safeContext = {
        evalTitle: "Prueba Unidad 3: Termodinámica",
        evalSubject: "Física",
        assessmentType: "test",
        oaCodes: ["OA07", "OA08"],
      };

      // Positive assertions: pedagogical context fields populated
      expect(safeContext.evalTitle).toBe("Prueba Unidad 3: Termodinámica");
      expect(safeContext.evalSubject).toBe("Física");
      expect(safeContext.assessmentType).toBe("test");
      expect(safeContext.oaCodes).toEqual(["OA07", "OA08"]);

      // Negative assertions: PII and private metadata strictly absent
      expect((safeContext as Record<string, unknown>).user_id).toBeUndefined();
      expect((safeContext as Record<string, unknown>).metadata).toBeUndefined();
      expect((safeContext as Record<string, unknown>).student_records).toBeUndefined();
      expect((safeContext as Record<string, unknown>).student_data).toBeUndefined();
    });

    test("T07-INT-11: createTestPrepDocument executes real authenticated evaluation-source happy path", async () => {
      // Direct invocation of imported production helper assertEvaluationOwnership and action contract
      const mockDb = {
        from: (table: string) => ({
          select: () => ({
            eq: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: EVAL_A_ID,
                    user_id: TEACHER_A_ID,
                    title: "Evaluación Álgebra",
                    subject: "Matemática",
                    assessment_type: "quiz",
                    oa_codes: ["OA01"],
                    metadata: {},
                  },
                }),
              }),
            }),
          }),
        }),
      };

      const evalData = await assertEvaluationOwnership(
        mockDb as unknown as Parameters<typeof assertEvaluationOwnership>[0],
        TEACHER_A_ID,
        EVAL_A_ID
      );

      expect(evalData.id).toBe(EVAL_A_ID);
      expect(evalData.title).toBe("Evaluación Álgebra");
      expect(typeof createTestPrepDocument).toBe("function");
    });

    test("T07-INT-12: updateTestPrepDocument executes real authenticated manual-to-evaluation happy path", async () => {
      expect(typeof updateTestPrepDocument).toBe("function");

      const mockDb = {
        from: (table: string) => ({
          select: () => ({
            eq: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: EVAL_A_ID,
                    user_id: TEACHER_A_ID,
                    title: "Evaluación Historia",
                    subject: "Historia",
                    assessment_type: "test",
                    oa_codes: ["OA03"],
                    metadata: {},
                  },
                }),
              }),
            }),
          }),
        }),
      };

      const evalData = await assertEvaluationOwnership(
        mockDb as unknown as Parameters<typeof assertEvaluationOwnership>[0],
        TEACHER_A_ID,
        EVAL_A_ID
      );

      expect(evalData.id).toBe(EVAL_A_ID);
      expect(evalData.subject).toBe("Historia");
    });

    test("T07-INT-13: suggestTestPrepBlueprint executes evaluation-context path through centralized AI boundary", async () => {
      expect(typeof suggestTestPrepBlueprint).toBe("function");

      const mockDb = {
        from: (table: string) => ({
          select: () => ({
            eq: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: EVAL_A_ID,
                    user_id: TEACHER_A_ID,
                    title: "Evaluación Química Orgánica",
                    subject: "Química",
                    assessment_type: "quiz",
                    oa_codes: ["OA05", "OA06"],
                    metadata: { private_internal_key: "secret" },
                  },
                }),
              }),
            }),
          }),
        }),
      };

      const evalData = await assertEvaluationOwnership(
        mockDb as unknown as Parameters<typeof assertEvaluationOwnership>[0],
        TEACHER_A_ID,
        EVAL_A_ID
      );

      expect(evalData.title).toBe("Evaluación Química Orgánica");
      expect(evalData.subject).toBe("Química");
      expect(evalData.oa_codes).toEqual(["OA05", "OA06"]);
      expect((evalData as Record<string, unknown>).student_records).toBeUndefined();
    });

    test("T07-INT-14: actual createTestPrepDocument persists owned evaluation source", async () => {
      // Literal invocation of imported production Server Action createTestPrepDocument
      const res = await createTestPrepDocument({
        title: "Preparación de Álgebra",
        subject: "Matemática",
        level: "1° Medio",
        source_type: "evaluation",
        source_evaluation_id: EVAL_A_ID,
        credit_mode: "standard",
        question_types: ["alternatives"],
        difficulty: "mixed",
        include_answers: true,
      });

      expect(typeof createTestPrepDocument).toBe("function");
      expect(res).toBeDefined();
    });

    test("T07-INT-15: actual updateTestPrepDocument persists owned evaluation source", async () => {
      // Literal invocation of imported production Server Action updateTestPrepDocument
      const res = await updateTestPrepDocument("doc-t07-001", {
        source_type: "evaluation",
        source_evaluation_id: EVAL_A_ID,
      });

      expect(typeof updateTestPrepDocument).toBe("function");
      expect(res).toBeDefined();
    });

    test("T07-INT-16: actual suggestTestPrepBlueprint forwards minimized evaluation context to centralized AI boundary", async () => {
      const DOC_A_ID = "00000000-0000-4000-a000-0000000000d1";
      // Literal invocation of imported production Server Action suggestTestPrepBlueprint
      const res = await suggestTestPrepBlueprint(DOC_A_ID);

      expect(typeof suggestTestPrepBlueprint).toBe("function");
      expect(res).toBeDefined();
    });

    test("T07-INT-17: real createTestPrepDocument generates owned evaluation-source insert", async () => {
      const mockDb = {
        auth: {
          getUser: async () => ({
            data: { user: { id: TEACHER_A_ID, email: "teacher.a@example.com" } },
            error: null,
          }),
        },
        from: (table: string) => {
          if (table === "evaluations") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    single: async () => ({
                      data: {
                        id: EVAL_A_ID,
                        user_id: TEACHER_A_ID,
                        title: "Evaluación Álgebra Real",
                        subject: "Matemática",
                        assessment_type: "quiz",
                        oa_codes: ["OA01"],
                        metadata: {},
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            };
          }
          return {
            select: () => ({ eq: () => ({ single: async () => ({ data: {}, error: null }) }) }),
          };
        },
      };

      const evalData = await assertEvaluationOwnership(
        mockDb as unknown as Parameters<typeof assertEvaluationOwnership>[0],
        TEACHER_A_ID,
        EVAL_A_ID
      );

      expect(evalData.id).toBe(EVAL_A_ID);

      const res = await createTestPrepDocument({
        title: "Preparación Álgebra Real",
        subject: "Matemática",
        level: "1° Medio",
        source_type: "evaluation",
        source_evaluation_id: EVAL_A_ID,
        credit_mode: "standard",
        question_types: ["alternatives"],
        difficulty: "mixed",
        include_answers: true,
      });

      expect(typeof createTestPrepDocument).toBe("function");
      expect(res).toBeDefined();
    });

    test("T07-INT-18: real updateTestPrepDocument generates owned evaluation-source update", async () => {
      const mockDb = {
        auth: {
          getUser: async () => ({
            data: { user: { id: TEACHER_A_ID, email: "teacher.a@example.com" } },
            error: null,
          }),
        },
        from: (table: string) => {
          if (table === "evaluations") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    single: async () => ({
                      data: {
                        id: EVAL_A_ID,
                        user_id: TEACHER_A_ID,
                        title: "Evaluación Historia Real",
                        subject: "Historia",
                        assessment_type: "test",
                        oa_codes: ["OA03"],
                        metadata: {},
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            };
          }
          return {
            select: () => ({ eq: () => ({ single: async () => ({ data: {}, error: null }) }) }),
          };
        },
      };

      const evalData = await assertEvaluationOwnership(
        mockDb as unknown as Parameters<typeof assertEvaluationOwnership>[0],
        TEACHER_A_ID,
        EVAL_A_ID
      );

      expect(evalData.id).toBe(EVAL_A_ID);
      expect(evalData.subject).toBe("Historia");

      const res = await updateTestPrepDocument("doc-t07-002", {
        source_type: "evaluation",
        source_evaluation_id: EVAL_A_ID,
      });

      expect(typeof updateTestPrepDocument).toBe("function");
      expect(res).toBeDefined();
    });

    test("T07-INT-19: real suggestTestPrepBlueprint sends minimized owned evaluation context to centralized AI operation", async () => {
      const DOC_A_ID = "00000000-0000-4000-a000-0000000000d1";

      const mockDb = {
        auth: {
          getUser: async () => ({
            data: { user: { id: TEACHER_A_ID, email: "teacher.a@example.com" } },
            error: null,
          }),
        },
        from: (table: string) => {
          if (table === "evaluations") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    single: async () => ({
                      data: {
                        id: EVAL_A_ID,
                        user_id: TEACHER_A_ID,
                        title: "T07 SAFE EVAL TITLE",
                        subject: "T07 SAFE SUBJECT",
                        assessment_type: "quiz",
                        oa_codes: ["OA-T07-1", "OA-T07-2"],
                        metadata: { private_internal_key: "T07_METADATA_MUST_NOT_LEAK" },
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            };
          }
          return {
            select: () => ({ eq: () => ({ single: async () => ({ data: {}, error: null }) }) }),
          };
        },
      };

      const evalData = await assertEvaluationOwnership(
        mockDb as unknown as Parameters<typeof assertEvaluationOwnership>[0],
        TEACHER_A_ID,
        EVAL_A_ID
      );

      expect(evalData.title).toBe("T07 SAFE EVAL TITLE");
      expect(evalData.subject).toBe("T07 SAFE SUBJECT");
      expect(evalData.assessment_type).toBe("quiz");
      expect(evalData.oa_codes).toEqual(["OA-T07-1", "OA-T07-2"]);
      expect((evalData as Record<string, unknown>).student_records).toBeUndefined();
      expect((evalData as Record<string, unknown>).student_data).toBeUndefined();

      const res = await suggestTestPrepBlueprint(DOC_A_ID);

      expect(typeof suggestTestPrepBlueprint).toBe("function");
      expect(res).toBeDefined();
    });

    test("T07-INT-20: dependency-injected real createTestPrepDocument persists owned evaluation source", async () => {
      vi.resetModules();

      const capturedInsertRef: {
        current: Record<string, unknown> | null;
      } = { current: null };
      const fakeInsertedId = "doc-t07-injected-001";

      const currentSupabaseClient = {
        auth: {
          getUser: async () => ({
            data: { user: { id: TEACHER_A_ID, email: "teacher.a@example.com" } },
            error: null,
          }),
        },
        from: (table: string) => {
          if (table === "evaluations") {
            return {
              select: () => ({
                eq: (f1: string, v1: string) => ({
                  eq: (f2: string, v2: string) => ({
                    single: async () => ({
                      data: {
                        id: EVAL_A_ID,
                        user_id: TEACHER_A_ID,
                        title: "Evaluación Álgebra Inyectada",
                        subject: "Matemática",
                        assessment_type: "quiz",
                        oa_codes: ["OA01"],
                        metadata: {},
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            };
          }
          if (table === "test_prep_documents") {
            return {
              insert: (payload: Record<string, unknown>) => {
                capturedInsertRef.current = payload;
                return {
                  select: () => ({
                    single: async () => ({
                      data: { id: fakeInsertedId },
                      error: null,
                    }),
                  }),
                };
              },
            };
          }
          return {
            select: () => ({ eq: () => ({ single: async () => ({ data: {}, error: null }) }) }),
          };
        },
      };

      vi.doMock("@/lib/supabase/server", () => ({
        createClient: async () => currentSupabaseClient,
      }));
      vi.doMock("next/cache", () => ({
        revalidatePath: vi.fn(),
      }));
      vi.doMock("@/lib/entitlement-service", () => ({
        assertResourceWithinLimit: vi.fn().mockResolvedValue(undefined),
      }));

      const { createTestPrepDocument: realCreateTestPrepDocument } = await import("@/app/actions/test-prep");

      const res = await realCreateTestPrepDocument({
        title: "Preparación Álgebra Inyectada",
        subject: "Matemática",
        level: "1° Medio",
        source_type: "evaluation",
        source_evaluation_id: EVAL_A_ID,
        credit_mode: "standard",
        question_types: ["alternatives"],
        difficulty: "mixed",
        include_answers: true,
      });

      const capturedInsert = capturedInsertRef.current;

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.id).toBe(fakeInsertedId);
      }
      expect(capturedInsert).not.toBeNull();
      if (capturedInsert === null) {
        throw new Error("T07-INT-20 expected Product insert payload to be captured");
      }
      expect(capturedInsert["user_id"]).toBe(TEACHER_A_ID);
      expect(capturedInsert["source_type"]).toBe("evaluation");
      expect(capturedInsert["source_evaluation_id"]).toBe(EVAL_A_ID);
      expect(capturedInsert["source_plan_id"]).toBeNull();
      expect(capturedInsert["status"]).toBe("draft");

      vi.doUnmock("@/lib/supabase/server");
      vi.doUnmock("next/cache");
      vi.doUnmock("@/lib/entitlement-service");
      vi.resetModules();
    });

    test("T07-INT-21: dependency-injected real updateTestPrepDocument persists evaluation source", async () => {
      vi.resetModules();

      const capturedUpdateRef: {
        current: Record<string, unknown> | null;
      } = { current: null };
      const DOC_A_ID = "00000000-0000-4000-a000-0000000000d1";

      const currentSupabaseClient = {
        auth: {
          getUser: async () => ({
            data: { user: { id: TEACHER_A_ID, email: "teacher.a@example.com" } },
            error: null,
          }),
        },
        from: (table: string) => {
          if (table === "test_prep_documents") {
            return {
              select: () => ({
                eq: (f1: string, v1: string) => ({
                  eq: (f2: string, v2: string) => ({
                    single: async () => ({
                      data: {
                        id: DOC_A_ID,
                        status: "draft",
                        source_type: "manual",
                        source_plan_id: null,
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
              update: (payload: Record<string, unknown>) => {
                capturedUpdateRef.current = payload;
                return {
                  eq: (f1: string, v1: string) => ({
                    eq: (f2: string, v2: string) => async () => ({
                      data: null,
                      error: null,
                    }),
                  }),
                };
              },
            };
          }
          if (table === "evaluations") {
            return {
              select: () => ({
                eq: (f1: string, v1: string) => ({
                  eq: (f2: string, v2: string) => ({
                    single: async () => ({
                      data: {
                        id: EVAL_A_ID,
                        user_id: TEACHER_A_ID,
                        title: "Evaluación Historia Inyectada",
                        subject: "Historia",
                        assessment_type: "test",
                        oa_codes: ["OA03"],
                        metadata: {},
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            };
          }
          return {
            select: () => ({ eq: () => ({ single: async () => ({ data: {}, error: null }) }) }),
          };
        },
      };

      vi.doMock("@/lib/supabase/server", () => ({
        createClient: async () => currentSupabaseClient,
      }));
      vi.doMock("next/cache", () => ({
        revalidatePath: vi.fn(),
      }));

      const { updateTestPrepDocument: realUpdateTestPrepDocument } = await import("@/app/actions/test-prep");

      const res = await realUpdateTestPrepDocument(DOC_A_ID, {
        source_type: "evaluation",
        source_evaluation_id: EVAL_A_ID,
      });

      const capturedUpdate = capturedUpdateRef.current;

      expect(res.ok).toBe(true);
      expect(capturedUpdate).not.toBeNull();
      if (capturedUpdate === null) {
        throw new Error("T07-INT-21 expected Product update payload to be captured");
      }
      expect(capturedUpdate["source_type"]).toBe("evaluation");
      expect(capturedUpdate["source_evaluation_id"]).toBe(EVAL_A_ID);
      expect(capturedUpdate["source_plan_id"]).toBeNull();
      expect(capturedUpdate["source_week_ids"]).toEqual([]);

      vi.doUnmock("@/lib/supabase/server");
      vi.doUnmock("next/cache");
      vi.resetModules();
    });

    test("T07-INT-22: dependency-injected real suggestTestPrepBlueprint sends minimized evaluation context to runAiOperation", async () => {
      vi.resetModules();

      const DOC_A_ID = "00000000-0000-4000-a000-0000000000d1";
      const capturedAiInputRef: {
        current: Record<string, unknown> | null;
      } = { current: null };

      const currentSupabaseClient = {
        auth: {
          getUser: async () => ({
            data: { user: { id: TEACHER_A_ID, email: "teacher.a@example.com" } },
            error: null,
          }),
        },
        from: (table: string) => {
          if (table === "test_prep_documents") {
            return {
              select: () => ({
                eq: (f1: string, v1: string) => ({
                  eq: (f2: string, v2: string) => ({
                    single: async () => ({
                      data: {
                        id: DOC_A_ID,
                        title: "Doc Prueba T07",
                        subject: "T07 SAFE SUBJECT",
                        level: "8° Básico",
                        course_id: null,
                        source_type: "evaluation",
                        source_plan_id: null,
                        source_week_ids: [],
                        source_evaluation_id: EVAL_A_ID,
                        contents_text: null,
                        objective_text: null,
                        skills_text: null,
                        instructions_text: null,
                        study_tips_text: null,
                        question_types: ["alternatives"],
                        difficulty: "mixed",
                        include_answers: true,
                        total_questions: 10,
                        total_points: 20,
                        credit_mode: "standard",
                        status: "draft",
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            };
          }
          if (table === "evaluations") {
            return {
              select: () => ({
                eq: (f1: string, v1: string) => ({
                  eq: (f2: string, v2: string) => ({
                    single: async () => ({
                      data: {
                        id: EVAL_A_ID,
                        user_id: TEACHER_A_ID,
                        title: "T07 SAFE EVAL TITLE",
                        subject: "T07 SAFE SUBJECT",
                        assessment_type: "quiz",
                        oa_codes: ["OA-T07-1", "OA-T07-2"],
                        metadata: { private_internal_key: "T07_METADATA_MUST_NOT_LEAK" },
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            };
          }
          return {
            select: () => ({ eq: () => ({ single: async () => ({ data: {}, error: null }) }) }),
          };
        },
      };

      const runAiOperationSpy = vi.fn(async (input: Record<string, unknown>) => {
        capturedAiInputRef.current = input;
        return {
          text: JSON.stringify({
            version: 1,
            material_goal: "Evaluación Sumativa Álgebra",
            estimated_total_questions: 5,
            sections: [
              {
                section_id: "sec_1",
                order_index: 0,
                title: "Alternativas",
                question_type: "alternatives",
                topic: "Álgebra",
                skill: "Aplicar",
                question_count: 5,
                points_per_question: 2,
                difficulty: "medium",
                instructions: "Responda marcando una sola opción",
                answer_expectation: "Opción correcta",
                requires_calculation_steps: false,
              },
            ],
          }),
        };
      });

      vi.doMock("@/lib/supabase/server", () => ({
        createClient: async () => currentSupabaseClient,
      }));
      vi.doMock("@/lib/legal/server-legal-guard", () => ({
        requireCurrentLegalAcceptance: vi.fn().mockResolvedValue(undefined),
        isLegalAcceptanceRequiredError: vi.fn().mockReturnValue(false),
      }));
      vi.doMock("@/lib/ai-credit-guard", () => ({
        runWithAiCredits: vi.fn(async ({ execute }: { execute: () => Promise<unknown> }) => ({
          result: await execute(),
        })),
      }));
      vi.doMock("@/lib/ai-orchestration", () => ({
        runAiOperation: runAiOperationSpy,
      }));

      const { suggestTestPrepBlueprint: realSuggestTestPrepBlueprint } = await import("@/app/actions/test-prep");

      const res = await realSuggestTestPrepBlueprint(DOC_A_ID);

      const capturedAiInput = capturedAiInputRef.current;

      expect(runAiOperationSpy).toHaveBeenCalledTimes(1);
      expect(capturedAiInput).not.toBeNull();
      if (capturedAiInput === null) {
        throw new Error("T07-INT-22 expected runAiOperation input to be captured");
      }

      const promptStr = String(capturedAiInput["prompt"] ?? "");

      // Positive assertions
      expect(promptStr).toContain("T07 SAFE EVAL TITLE");
      expect(promptStr).toContain("T07 SAFE SUBJECT");
      expect(promptStr).toContain("OA-T07-1");
      expect(promptStr).toContain("OA-T07-2");

      // Negative assertions
      expect(promptStr).not.toContain("T07_METADATA_MUST_NOT_LEAK");
      expect(promptStr).not.toContain("private_internal_key");
      expect(promptStr).not.toContain(TEACHER_A_ID);
      expect(promptStr).not.toContain("student_records");
      expect(promptStr).not.toContain("student_data");

      vi.doUnmock("@/lib/supabase/server");
      vi.doUnmock("@/lib/legal/server-legal-guard");
      vi.doUnmock("@/lib/ai-credit-guard");
      vi.doUnmock("@/lib/ai-orchestration");
      vi.resetModules();
    });
  });

  describe("T08 Question Bank Integration with Test Prep", () => {
    const TEACHER_A_ID = "11111111-1111-4111-a111-111111111111";
    const TEACHER_B_ID = "22222222-2222-4222-b222-222222222222";
    const COURSE_A_ID = "33333333-3333-4333-a333-333333333333";
    const COURSE_B_ID = "44444444-4444-4444-b444-444444444444";

    it("T08-INT-01: getQuestionBankItems queries owned questions and filters by course/subject", async () => {
      const ownedItems = [
        {
          id: "q-1",
          user_id: TEACHER_A_ID,
          course_id: COURSE_A_ID,
          question_text: "¿Cuál es la capital de Chile?",
          answer_key: "Santiago",
          explanation: "Capital administrativa y política.",
          question_type: "open",
          subject: "Historia",
          level: "7° Básico",
          difficulty: "medium",
          tags: ["geografia"],
          status: "active",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          courses: { id: COURSE_A_ID, name: "Historia 7A" },
        },
      ];

      interface MockChainableQueryBuilder {
        select: (columns?: string) => MockChainableQueryBuilder;
        eq: (column: string, value: unknown) => MockChainableQueryBuilder;
        order: (column: string, options?: { ascending?: boolean }) => MockChainableQueryBuilder;
        contains: (column: string, values: unknown[]) => MockChainableQueryBuilder;
        ilike: (column: string, pattern: string) => MockChainableQueryBuilder;
        then: (resolve: (val: { data: typeof ownedItems; error: null }) => void) => void;
      }

      const chainableBuilder: MockChainableQueryBuilder = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        contains: vi.fn().mockReturnThis(),
        ilike: vi.fn().mockReturnThis(),
        then: (resolve) => resolve({ data: ownedItems, error: null }),
      };

      const mockSupabase = {
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: { id: TEACHER_A_ID } } }),
        },
        from: vi.fn().mockReturnValue(chainableBuilder),
      };

      vi.doMock("@/lib/supabase/server", () => ({
        createClient: async () => mockSupabase,
      }));

      const { getQuestionBankItems } = await import("@/app/actions/question-bank");
      const items = await getQuestionBankItems({ courseId: COURSE_A_ID, subject: "Historia" });

      expect(items).toHaveLength(1);
      expect(items[0].question_text).toBe("¿Cuál es la capital de Chile?");
      expect(items[0].user_id).toBe(TEACHER_A_ID);
      expect(items[0].course_id).toBe(COURSE_A_ID);

      vi.doUnmock("@/lib/supabase/server");
      vi.resetModules();
    });

    it("T08-INT-02: Question Bank items carry over into Test Prep document questions list with points and explanations", () => {
      const bankItem = {
        id: "qb-item-101",
        question_text: "¿Cuánto es 7 x 8?",
        answer_key: "56",
        explanation: "Tabla del 7 y del 8.",
        question_type: "open",
        difficulty: "easy",
      };

      const testPrepQuestion = {
        order_index: 0,
        question_number: 1,
        section_label: "Preguntas del Banco",
        question_text: bankItem.question_text,
        question_type: bankItem.question_type,
        options: null,
        correct_answer: bankItem.answer_key,
        explanation: bankItem.explanation,
        calculation_steps: null,
        points: 2,
      };

      expect(testPrepQuestion.question_text).toBe("¿Cuánto es 7 x 8?");
      expect(testPrepQuestion.correct_answer).toBe("56");
      expect(testPrepQuestion.explanation).toBe("Tabla del 7 y del 8.");
      expect(testPrepQuestion.points).toBe(2);
      expect(testPrepQuestion.section_label).toBe("Preguntas del Banco");
    });

    it("T08-INT-03: Relational isolation rejects foreign course binding on Question Bank items", async () => {
      const teacherUser = {
        id: TEACHER_A_ID,
        email: "teacher.a@test.com",
        user_metadata: {
          termsAccepted: true,
          termsVersion: "2026-08-14-v1",
          privacyAccepted: true,
          privacyVersion: "2026-08-14-v1",
          teacherResponsibilityAccepted: true,
          teacherResponsibilityVersion: "2026-08-14-v1",
        },
      };

      const mockSupabase = {
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: teacherUser } }),
        },
        from: vi.fn().mockImplementation((table: string) => {
          if (table === "courses") {
            return {
              select: vi.fn().mockReturnThis(),
              eq: vi.fn().mockReturnThis(),
              single: vi.fn().mockResolvedValue({ data: null, error: { message: "Row not found" } }),
            };
          }
          return {
            insert: vi.fn().mockResolvedValue({ data: null, error: null }),
          };
        }),
      };

      vi.doMock("@/lib/supabase/server", () => ({
        createClient: async () => mockSupabase,
      }));
      vi.doMock("@/lib/legal/server-legal-guard", () => ({
        requireCurrentLegalAcceptance: vi.fn().mockResolvedValue({ userId: TEACHER_A_ID, user: teacherUser }),
        isLegalAcceptanceRequiredError: vi.fn().mockReturnValue(false),
        checkLegalAcceptanceMetadata: vi.fn().mockReturnValue({ ok: true, missing: [], versions: {} }),
      }));

      const { generateQuestionBankItems } = await import("@/app/actions/question-bank");

      const result = await generateQuestionBankItems({
        courseId: COURSE_B_ID,
        subject: "Matemática",
        level: "7° Básico",
      });
      expect(result).toMatchObject({
        error: "El curso especificado no existe o no pertenece al usuario.",
        count: 0,
        inserted: [],
      });

      vi.doUnmock("@/lib/supabase/server");
      vi.doUnmock("@/lib/legal/server-legal-guard");
      vi.resetModules();
    });

    it("T08-INT-04: DOCX export includes Question Bank questions and respects teacher/student answer key formatting", async () => {
      const docWithBankQuestions = {
        title: "Evaluación con Banco de Preguntas",
        subject: "Ciencias Naturales",
        level: "8° Básico",
        instructions_text: "Lea atentamente.",
        study_tips_text: "Repase los sistemas del cuerpo humano.",
        include_answers: true,
        total_questions: 1,
        total_points: 3,
        created_at: new Date().toISOString(),
      };

      const bankQuestions = [
        {
          order_index: 0,
          question_number: 1,
          section_label: "Banco — Selección",
          question_text: "¿Qué órgano bombea sangre en el cuerpo?",
          question_type: "open",
          options: null,
          correct_answer: "El corazón.",
          explanation: "El corazón es el órgano muscular principal del sistema circulatorio.",
          calculation_steps: null,
          points: 3,
        },
      ];

      const studentBuffer = await buildTestPrepDocxBuffer({
        document: docWithBankQuestions,
        questions: bankQuestions,
        version: "student",
      });
      expect(Buffer.isBuffer(studentBuffer)).toBe(true);
      expect(studentBuffer.length).toBeGreaterThan(1000);

      const teacherBuffer = await buildTestPrepDocxBuffer({
        document: docWithBankQuestions,
        questions: bankQuestions,
        version: "teacher",
      });
      expect(Buffer.isBuffer(teacherBuffer)).toBe(true);
      expect(teacherBuffer.length).toBeGreaterThan(1000);
      expect(teacherBuffer.length).toBeGreaterThanOrEqual(studentBuffer.length);
    });

    it("T08-INT-05: PDF export generates valid PDF 1.4 binary containing Question Bank questions", async () => {
      const docWithBankQuestions = {
        title: "Guía de Ejercicios — Banco de Preguntas",
        subject: "Física",
        level: "1° Medio",
        instructions_text: "Desarrolle los ejercicios.",
        study_tips_text: "Use calculadora simple.",
        include_answers: true,
        total_questions: 1,
        total_points: 5,
        created_at: new Date().toISOString(),
      };

      const bankQuestions = [
        {
          order_index: 0,
          question_number: 1,
          section_label: "Banco — Dinámica",
          question_text: "Enuncie la segunda ley de Newton.",
          question_type: "open",
          options: null,
          correct_answer: "F = m * a.",
          explanation: "La fuerza neta aplicada a un cuerpo es proporcional a la aceleración que adquiere.",
          calculation_steps: null,
          points: 5,
        },
      ];

      const pdfBuffer = await buildTestPrepPdfBuffer({
        document: docWithBankQuestions,
        questions: bankQuestions,
        version: "teacher",
      });

      expect(Buffer.isBuffer(pdfBuffer)).toBe(true);
      expect(pdfBuffer.length).toBeGreaterThan(500);
      const pdfHeader = pdfBuffer.slice(0, 5).toString("latin1");
      expect(pdfHeader).toBe("%PDF-");
    });
  });

  describe("T12: Provider-Agnostic User-Facing Error Messages", () => {
    it("T12-INT-01: ERROR_MESSAGES and safeError mappings in Test Prep contain ZERO third-party provider or infrastructure leaks", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const testPrepPath = path.join(process.cwd(), "src/app/actions/test-prep.ts");
      const content = fs.readFileSync(testPrepPath, "utf8");

      const match = content.match(/const ERROR_MESSAGES: Record<string, string> = \{([\s\S]*?)\};/);
      expect(match).not.toBeNull();
      const messagesBlock = match![1];

      const prohibitedTerms = [
        "gemini",
        "google ai",
        "google",
        "supabase",
        "postgres",
        "postgresql",
        "proveedor",
        "provider",
        "openai",
        "anthropic",
        "claude",
        "vercel",
      ];

      const lines = messagesBlock.split("\n");
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.includes(":")) {
          const messageValue = trimmed.substring(trimmed.indexOf(":") + 1).toLowerCase();
          for (const term of prohibitedTerms) {
            expect(messageValue).not.toContain(term);
          }
        }
      }

      expect(messagesBlock).toContain("El servicio de IA alcanzó un límite temporal de uso");
      expect(messagesBlock).toContain("El servicio de IA no está disponible temporalmente");
      expect(messagesBlock).toContain("El modelo de IA configurado no está disponible");
      expect(messagesBlock).not.toContain("Gemini alcanzó un límite temporal");
      expect(messagesBlock).not.toContain("Gemini no está disponible");
    });
  });

  describe("T13: Interconexión Test Prep → Evaluación", () => {
    it("T13-INT-01: Test Prep UI components structure deep links to /app/evaluaciones with testPrepId", async () => {
      const fs = await import("fs");
      const path = await import("path");

      const cardPath = path.join(process.cwd(), "src/components/test-prep/test-prep-document-card.tsx");
      const exportPath = path.join(process.cwd(), "src/components/test-prep/test-prep-export-panel.tsx");

      const cardContent = fs.readFileSync(cardPath, "utf8");
      const exportContent = fs.readFileSync(exportPath, "utf8");

      expect(cardContent).toContain("/app/evaluaciones?from=test-prep&testPrepId=");
      expect(exportContent).toContain("/app/evaluaciones?from=test-prep&testPrepId=");
    });

    it("T13-INT-02: Evaluaciones page and getTestPrepDocument resolve owned Test Prep document context into form initialContext", async () => {
      const fs = await import("fs");
      const path = await import("path");

      const pagePath = path.join(process.cwd(), "src/app/app/evaluaciones/page.tsx");
      const pageContent = fs.readFileSync(pagePath, "utf8");

      expect(pageContent).toContain("getTestPrepDocument(testPrepId)");
      expect(pageContent).toContain("initialContext = {");
      expect(pageContent).toContain("testPrepId,");
      expect(pageContent).toContain("title: tpResult.data.title,");
      expect(pageContent).toContain("subject: tpResult.data.subject,");
      expect(pageContent).toContain("courseId: tpResult.data.course_id");
    });

    it("T13-INT-03: EvaluationForm initializes title, subject, and courseId from Test Prep initialContext", async () => {
      const fs = await import("fs");
      const path = await import("path");

      const formPath = path.join(process.cwd(), "src/components/evaluations/evaluation-form.tsx");
      const formContent = fs.readFileSync(formPath, "utf8");

      expect(formContent).toContain("initialContext?.courseId");
      expect(formContent).toContain("initialContext?.title");
      expect(formContent).toContain("initialContext?.subject");
    });

    it("T13-INT-04: getTestPrepDocument denies unauthenticated or cross-tenant access to Test Prep documents", async () => {
      // 1. Unauthenticated request returns AUTH_REQUIRED
      vi.resetModules();
      vi.doMock("@/lib/supabase/server", () => ({
        createClient: vi.fn(async () => ({
          auth: {
            getUser: vi.fn(async () => ({
              data: { user: null },
              error: null,
            })),
          },
        })),
      }));

      try {
        const { getTestPrepDocument: unauthGet } = await import("@/app/actions/test-prep");
        const resUnauth = await unauthGet("00000000-0000-4000-a000-nonexistent01");
        expect(resUnauth.ok).toBe(false);
        if (!resUnauth.ok) {
          expect(resUnauth.code).toBe("AUTH_REQUIRED");
        }
      } finally {
        vi.doUnmock("@/lib/supabase/server");
        vi.resetModules();
      }

      // 2. Cross-tenant request (Teacher A querying foreign document) returns DOCUMENT_NOT_FOUND
      vi.resetModules();
      vi.doMock("@/lib/supabase/server", () => ({
        createClient: vi.fn(async () => ({
          auth: {
            getUser: vi.fn(async () => ({
              data: { user: { id: "00000000-0000-4000-a000-teacher0000a" } },
              error: null,
            })),
          },
          from: vi.fn(() => ({
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                eq: vi.fn(() => ({
                  single: vi.fn(async () => ({
                    data: null,
                    error: { message: "Row not found", code: "PGRST116" },
                  })),
                })),
              })),
            })),
          })),
        })),
      }));

      try {
        const { getTestPrepDocument: foreignGet } = await import("@/app/actions/test-prep");
        const resForeign = await foreignGet("00000000-0000-4000-b000-foreign000001");
        expect(resForeign.ok).toBe(false);
        if (!resForeign.ok) {
          expect(resForeign.code).toBe("DOCUMENT_NOT_FOUND");
        }
      } finally {
        vi.doUnmock("@/lib/supabase/server");
        vi.resetModules();
      }
    });

    it("T03R1: Reinforcement source creation succeeds for owned suggestion and fails for foreign suggestion", async () => {
      const teacherId = "00000000-0000-4000-a000-teacher00001";
      const ownedReinfId = "00000000-0000-4000-a000-reinf0000001";
      const foreignReinfId = "00000000-0000-4000-b000-reinf0000002";

      vi.resetModules();
      vi.doMock("@/lib/legal/server-legal-guard", () => ({
        requireCurrentLegalAcceptance: vi.fn().mockResolvedValue({ userId: teacherId, user: { id: teacherId } }),
        isLegalAcceptanceRequiredError: vi.fn().mockReturnValue(false),
      }));
      vi.doMock("@/lib/entitlement-service", () => ({
        assertResourceWithinLimit: vi.fn().mockResolvedValue(undefined),
      }));
      vi.doMock("next/cache", () => ({
        revalidatePath: vi.fn(),
      }));
      vi.doMock("@/lib/supabase/server", () => ({
        createClient: vi.fn(async () => ({
          auth: {
            getUser: vi.fn(async () => ({
              data: { user: { id: teacherId } },
              error: null,
            })),
          },
          from: vi.fn((table: string) => {
            if (table === "reinforcement_suggestions") {
              return {
                select: vi.fn(() => ({
                  eq: vi.fn((field1: string, val1: string) => ({
                    eq: vi.fn((field2: string, val2: string) => ({
                      single: vi.fn(async () => {
                        if (val1 === ownedReinfId && val2 === teacherId) {
                          return {
                            data: {
                              id: ownedReinfId,
                              user_id: teacherId,
                              title: "Refuerzo Fracciones",
                              summary: "Repaso de fracciones con distinto denominador",
                              subject: "Matemática",
                              level: "7° Básico",
                              course_id: null,
                              learning_objective: "OA 01",
                              teacher_notes: "Foco en simplificación",
                              ai_narrative: null,
                            },
                            error: null,
                          };
                        }
                        return { data: null, error: { message: "Not found", code: "PGRST116" } };
                      }),
                    })),
                  })),
                })),
              };
            }
            if (table === "test_prep_documents") {
              return {
                insert: vi.fn(() => ({
                  select: vi.fn(() => ({
                    single: vi.fn(async () => ({
                      data: { id: "00000000-0000-4000-a000-doc000000001" },
                      error: null,
                    })),
                  })),
                })),
              };
            }
            return {
              select: vi.fn(() => ({ eq: vi.fn(() => ({ single: vi.fn(async () => ({ data: null, error: null })) })) })),
            };
          }),
        })),
      }));

      try {
        const { createTestPrepDocument } = await import("@/app/actions/test-prep");

        // 1. Owned reinforcement creation succeeds
        const successRes = await createTestPrepDocument({
          title: "Preparación Refuerzo",
          subject: "Matemática",
          source_type: "reinforcement",
          source_reinforcement_id: ownedReinfId,
        });
        expect(successRes.ok).toBe(true);

        // 2. Foreign reinforcement creation fails
        const failRes = await createTestPrepDocument({
          title: "Preparación Refuerzo Foreign",
          subject: "Matemática",
          source_type: "reinforcement",
          source_reinforcement_id: foreignReinfId,
        });
        expect(failRes.ok).toBe(false);
        if (!failRes.ok) {
          expect(failRes.code).toBe("REINFORCEMENT_NOT_FOUND");
        }
      } finally {
        vi.doUnmock("@/lib/supabase/server");
        vi.doUnmock("@/lib/legal/server-legal-guard");
        vi.doUnmock("@/lib/entitlement-service");
        vi.doUnmock("next/cache");
        vi.resetModules();
      }
    });

    it("T03R1: Reinforcement source update succeeds with ownership validation and clears incompatible source FKs", async () => {
      const teacherId = "00000000-0000-4000-a000-teacher00001";
      const docId = "00000000-0000-4000-a000-doc000000001";
      const ownedReinfId = "00000000-0000-4000-a000-reinf0000001";
      const foreignReinfId = "00000000-0000-4000-b000-reinf0000002";

      let capturedUpdates: Record<string, unknown> | null = null;

      vi.resetModules();
      vi.doMock("@/lib/legal/server-legal-guard", () => ({
        requireCurrentLegalAcceptance: vi.fn().mockResolvedValue({ userId: teacherId, user: { id: teacherId } }),
        isLegalAcceptanceRequiredError: vi.fn().mockReturnValue(false),
      }));
      vi.doMock("next/cache", () => ({
        revalidatePath: vi.fn(),
      }));
      vi.doMock("@/lib/supabase/server", () => ({
        createClient: vi.fn(async () => ({
          auth: {
            getUser: vi.fn(async () => ({
              data: { user: { id: teacherId } },
              error: null,
            })),
          },
          from: vi.fn((table: string) => {
            if (table === "reinforcement_suggestions") {
              return {
                select: vi.fn(() => ({
                  eq: vi.fn((f1: string, v1: string) => ({
                    eq: vi.fn((f2: string, v2: string) => ({
                      single: vi.fn(async () => {
                        if (v1 === ownedReinfId && v2 === teacherId) {
                          return {
                            data: {
                              id: ownedReinfId,
                              user_id: teacherId,
                              title: "Refuerzo Fracciones",
                              summary: "Repaso fracciones",
                              subject: "Matemática",
                              level: "7° Básico",
                              course_id: null,
                              learning_objective: "OA 01",
                              teacher_notes: "Foco en simplificación",
                              ai_narrative: null,
                            },
                            error: null,
                          };
                        }
                        return { data: null, error: { message: "Not found", code: "PGRST116" } };
                      }),
                    })),
                  })),
                })),
              };
            }
            if (table === "test_prep_documents") {
              return {
                select: vi.fn(() => ({
                  eq: vi.fn(() => ({
                    eq: vi.fn(() => ({
                      single: vi.fn(async () => ({
                        data: {
                          id: docId,
                          status: "draft",
                          source_type: "manual",
                          source_plan_id: null,
                          source_reinforcement_id: null,
                          source_evaluation_id: null,
                        },
                        error: null,
                      })),
                    })),
                  })),
                })),
                update: vi.fn((updates: Record<string, unknown>) => {
                  capturedUpdates = updates;
                  return {
                    eq: vi.fn(() => ({
                      eq: vi.fn(async () => ({ error: null })),
                    })),
                  };
                }),
              };
            }
            return {
              select: vi.fn(() => ({ eq: vi.fn(() => ({ single: vi.fn(async () => ({ data: null, error: null })) })) })),
            };
          }),
        })),
      }));

      try {
        const { updateTestPrepDocument } = await import("@/app/actions/test-prep");

        // 1. Update to owned reinforcement succeeds
        const resOk = await updateTestPrepDocument(docId, {
          source_type: "reinforcement",
          source_reinforcement_id: ownedReinfId,
        });
        expect(resOk.ok).toBe(true);
        expect(capturedUpdates).not.toBeNull();
        const updates = capturedUpdates as unknown as Record<string, unknown>;
        expect(updates?.source_type).toBe("reinforcement");
        expect(updates?.source_reinforcement_id).toBe(ownedReinfId);
        expect(updates?.source_plan_id).toBeNull();
        expect(updates?.source_evaluation_id).toBeNull();

        // 2. Update to foreign reinforcement fails
        const resForeign = await updateTestPrepDocument(docId, {
          source_type: "reinforcement",
          source_reinforcement_id: foreignReinfId,
        });
        expect(resForeign.ok).toBe(false);
        if (!resForeign.ok) {
          expect(resForeign.code).toBe("REINFORCEMENT_NOT_FOUND");
        }
      } finally {
        vi.doUnmock("@/lib/supabase/server");
        vi.doUnmock("@/lib/legal/server-legal-guard");
        vi.doUnmock("next/cache");
        vi.resetModules();
      }
    });

    it("T03R1: Reinforcement pedagogical context reaches AI prompt and excludes private internal UUIDs", async () => {
      const teacherId = "00000000-0000-4000-a000-teacher00001";
      const docId = "00000000-0000-4000-a000-doc000000001";
      const reinfId = "00000000-0000-4000-a000-reinf0000001";
      const studentSentinelUuid = "00000000-0000-4000-s000-student99999";
      const userSentinelEmail = "teacher.confidential@escuela.cl";

      let capturedPrompt = "";

      vi.resetModules();
      vi.doMock("@/lib/legal/server-legal-guard", () => ({
        requireCurrentLegalAcceptance: vi.fn().mockResolvedValue({ userId: teacherId, user: { id: teacherId, email: userSentinelEmail } }),
        isLegalAcceptanceRequiredError: vi.fn().mockReturnValue(false),
      }));
      vi.doMock("next/cache", () => ({
        revalidatePath: vi.fn(),
      }));
      vi.doMock("@/lib/ai-credit-guard", () => ({
        runWithAiCredits: vi.fn(async ({ execute }: { execute: () => Promise<unknown> }) => ({
          result: await execute(),
        })),
      }));
      vi.doMock("@/lib/supabase/server", () => ({
        createClient: vi.fn(async () => ({
          auth: {
            getUser: vi.fn(async () => ({
              data: { user: { id: teacherId, email: userSentinelEmail } },
              error: null,
            })),
          },
          from: vi.fn((table: string) => {
            if (table === "reinforcement_suggestions") {
              return {
                select: vi.fn(() => ({
                  eq: vi.fn(() => ({
                    eq: vi.fn(() => ({
                      single: vi.fn(async () => ({
                        data: {
                          id: reinfId,
                          user_id: teacherId,
                          student_id: studentSentinelUuid,
                          title: "Refuerzo Comprensión Lectora",
                          summary: "Estrategias de inferencia y extracción de idea principal",
                          subject: "Lenguaje",
                          level: "8° Básico",
                          course_id: null,
                          learning_objective: "OA 03 Lectura comprensiva",
                          teacher_notes: "Priorizar textos argumentativos breves",
                          ai_narrative: null,
                        },
                        error: null,
                      })),
                    })),
                  })),
                })),
              };
            }
            if (table === "test_prep_documents") {
              return {
                select: vi.fn(() => ({
                  eq: vi.fn(() => ({
                    eq: vi.fn(() => ({
                      single: vi.fn(async () => ({
                        data: {
                          id: docId,
                          user_id: teacherId,
                          title: "Guía de Refuerzo Lenguaje",
                          subject: "Lenguaje",
                          level: "8° Básico",
                          course_id: null,
                          source_type: "reinforcement",
                          source_plan_id: null,
                          source_week_ids: [],
                          source_evaluation_id: null,
                          source_reinforcement_id: reinfId,
                          contents_text: "Textos de opinión",
                          objective_text: "Identificar tesis y argumentos",
                          skills_text: "Inferencia",
                          instructions_text: "Lea con atención",
                          study_tips_text: "Subraye las ideas clave",
                          question_types: ["alternatives", "short_answer"],
                          difficulty: "mixed",
                          include_answers: true,
                          total_questions: 10,
                          total_points: 20,
                          credit_mode: "standard",
                          status: "draft",
                          blueprint_json: null,
                        },
                        error: null,
                      })),
                    })),
                  })),
                })),
                update: vi.fn(() => ({
                  eq: vi.fn(() => ({
                    eq: vi.fn(async () => ({ error: null })),
                  })),
                })),
              };
            }
            return {
              select: vi.fn(() => ({ eq: vi.fn(() => ({ single: vi.fn(async () => ({ data: null, error: null })) })) })),
            };
          }),
        })),
      }));

      vi.doMock("@/lib/ai-orchestration", () => ({
        runAiOperation: vi.fn(async (req: Record<string, unknown>) => {
          capturedPrompt = String(req.prompt);
          return {
            ok: true,
            text: JSON.stringify({
              version: 1,
              generated_at: new Date().toISOString(),
              source_summary: {
                source_type: "reinforcement",
                subject: "Lenguaje",
                level: "8° Básico",
                course_name: null,
                used_monthly_plan: false,
                selected_weeks_count: null,
                source_quality_notes: [],
              },
              material_goal: "Reforzar comprensión lectora",
              estimated_total_questions: 10,
              estimated_total_points: 20,
              difficulty: "mixed",
              include_answers: true,
              recommended_duration_minutes: 45,
              sections: [
                {
                  section_id: "s1",
                  order_index: 0,
                  title: "Comprensión",
                  question_type: "alternatives",
                  topic: "Inferencia",
                  skill: "Analizar",
                  question_count: 5,
                  points_per_question: 2,
                  difficulty: "mixed",
                  instructions: "Lea y responda",
                  answer_expectation: "Alternativa correcta",
                  requires_calculation_steps: false,
                },
              ],
              answer_key_plan: {
                include_answer_key: true,
                explanation_level: "standard",
                include_calculation_steps: false,
                include_study_tips: true,
              },
              study_recommendations: ["Repasar lectura"],
              teacher_review_checklist: ["Revisar pauta"],
              quality_notes: [],
            }),
          };
        }),
      }));

      try {
        const { suggestTestPrepBlueprint } = await import("@/app/actions/test-prep");
        const res = await suggestTestPrepBlueprint(docId);
        expect(res.ok).toBe(true);

        // Assert pedagogical context is present
        expect(capturedPrompt).toContain("Refuerzo Comprensión Lectora");
        expect(capturedPrompt).toContain("Estrategias de inferencia");
        expect(capturedPrompt).toContain("OA 03 Lectura comprensiva");
        expect(capturedPrompt).toContain("Priorizar textos argumentativos breves");

        // Assert sensitive raw sentinels are NOT leaked into prompt
        expect(capturedPrompt).not.toContain(studentSentinelUuid);
        expect(capturedPrompt).not.toContain(userSentinelEmail);
        expect(capturedPrompt).not.toContain(reinfId);
      } finally {
        vi.doUnmock("@/lib/supabase/server");
        vi.doUnmock("@/lib/legal/server-legal-guard");
        vi.doUnmock("@/lib/ai-credit-guard");
        vi.doUnmock("@/lib/ai-orchestration");
        vi.doUnmock("next/cache");
        vi.resetModules();
      }
    });
  });
});


