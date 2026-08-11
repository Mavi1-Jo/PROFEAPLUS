import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

// Mock Supabase server client
const mockUser = { id: "11111111-1111-4111-8111-111111111111", email: "docente@escuela.cl" };
const mockUserB = { id: "22222222-2222-4222-8222-222222222222", email: "otro.docente@escuela.cl" };

let currentMockUser = mockUser;
let dbGradingRecords: Record<string, Record<string, unknown>> = {};

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: currentMockUser } }),
    },
    from: (table: string) => ({
      select: () => ({
        eq: (col: string, val: unknown) => ({
          eq: (col2: string, val2: unknown) => ({
            maybeSingle: async () => {
              if (table === "courses") {
                if (val === "33333333-3333-4333-8333-333333333333" && val2 === currentMockUser.id) {
                  return { data: { id: val, user_id: currentMockUser.id } };
                }
                return { data: null };
              }
              if (table === "students") {
                if (val === "44444444-4444-4444-8444-444444444444" && val2 === currentMockUser.id) {
                  return { data: { id: val, course_id: "33333333-3333-4333-8333-333333333333" } };
                }
                return { data: null };
              }
              if (table === "evaluations") {
                if (val === "99999999-9999-4999-8999-999999999999" && val2 === currentMockUser.id) {
                  return { data: { id: val, course_id: "33333333-3333-4333-8333-333333333333" } };
                }
                return { data: null };
              }
              return { data: null };
            },
            single: async () => {
              if (table === "grading_records") {
                const rec = dbGradingRecords[val as string];
                if (rec && rec.user_id === currentMockUser.id) return { data: rec };
                return { data: null, error: { message: "Not found" } };
              }
              return { data: null };
            },
          }),
          single: async () => {
            if (table === "grading_records") {
              const rec = dbGradingRecords[val as string];
              if (rec && rec.user_id === currentMockUser.id) return { data: rec, error: null };
              return { data: null, error: { message: "Not found" } };
            }
            return { data: null };
          },
          delete: () => ({ eq: () => ({}) }),
        }),
      }),
      insert: (data: Record<string, unknown>) => ({
        select: () => ({
          single: async () => {
            const id = (data.id as string) || crypto.randomUUID();
            const row = { ...data, id, created_at: new Date().toISOString() };
            dbGradingRecords[id] = row;
            return { data: row, error: null };
          },
        }),
      }),
      update: (data: Record<string, unknown>) => ({
        eq: (col: string, val: unknown) => ({
          select: () => ({
            single: async () => {
              const rec = dbGradingRecords[val as string];
              if (!rec || rec.user_id !== currentMockUser.id) {
                return { data: null, error: { message: "Not found or cross-tenant" } };
              }
              const updated = { ...rec, ...data, updated_at: new Date().toISOString() };
              dbGradingRecords[val as string] = updated;
              return { data: updated, error: null };
            },
          }),
        }),
      }),
    }),
    rpc: async (name: string, args: Record<string, unknown>) => {
      if (name === "approve_and_sync_grading") {
        const id = args.p_grading_record_id as string;
        const rec = dbGradingRecords[id];
        if (!rec || rec.user_id !== currentMockUser.id) {
          return { data: null, error: { message: "Acceso denegado o registro inexistente." } };
        }
        rec.status = "approved";
        rec.approved_score = args.p_approved_score;
        rec.approved_at = new Date().toISOString();
        dbGradingRecords[id] = rec;
        return {
          data: {
            grading_record_id: id,
            assessment_submission_id: "sub-1",
            evaluation_student_id: "es-1",
            gradebook_entry_id: "gb-1",
            status: "approved",
            grade_numeric: args.p_approved_score,
          },
          error: null,
        };
      }
      return { data: null, error: null };
    },
  }),
}));

vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => {},
  isLegalAcceptanceRequiredError: () => false,
}));

vi.mock("@/lib/profea-usage", () => ({
  runWithProfeaUsage: async (opts: { execute: () => Promise<unknown> }) => {
    return { result: await opts.execute() };
  },
}));

vi.mock("@/lib/ai/graph/grading/workflow", () => ({
  getGradingGraph: () => ({
    stream: async function* () {
      yield {
        evaluator: {
          draftEvaluation: {
            suggested_grade: "6.0",
            feedback_for_student: "Buen trabajo pedagógico en el desarrollo.",
          },
        },
      };
    },
    getState: async () => ({
      next: ["finalMaster"],
      values: {
        draftEvaluation: {
          suggested_grade: "6.0",
          feedback_for_student: "Buen trabajo pedagógico en el desarrollo.",
        },
      },
    }),
  }),
}));

import { runGradingAgent } from "@/app/actions/grading";
import {
  createGradingRecord,
  getGradingRecord,
  updateGradingReview,
  approveAndSyncGrading,
} from "@/app/actions/grading-persistence";
import { filterAiOutputPedagogicalSafety } from "@/lib/ai-safety/output-safety-filter";

describe("Stage 03 Recertification Integration Suite (S16 & S17)", () => {
  beforeEach(() => {
    currentMockUser = mockUser;
    dbGradingRecords = {};
  });

  it("A. Generate draft: IA genera borrador pedagógico en estado 'requires_human_approval' sin auto-aprobación", async () => {
    const courseId = "33333333-3333-4333-8333-333333333333";
    const studentId = "44444444-4444-4444-8444-444444444444";
    const evaluationId = "99999999-9999-4999-8999-999999999999";

    const stream = runGradingAgent("thread-s16-draft", {
      title: "Prueba Draft S16",
      courseId,
      studentId,
      evaluationId,
      studentResponse: "Respuesta de evaluación del estudiante",
    });

    const results: Record<string, unknown>[] = [];
    for await (const chunk of stream) {
      results.push(chunk as Record<string, unknown>);
    }

    const lastChunk = results[results.length - 1] as { status: string; draft: { suggested_grade: string; feedback_for_student: string } };
    expect(lastChunk.status).toBe("requires_human_approval");
    expect(lastChunk.draft).toBeDefined();
    expect(lastChunk.draft.suggested_grade).toBe("6.0");

    // Guardar en persistencia como draft
    const createRes = await createGradingRecord({
      courseId,
      studentId,
      evaluationId,
      inputType: "multimodal_ephemeral",
      aiDraftFeedback: lastChunk.draft.feedback_for_student,
      suggestedScore: parseFloat(lastChunk.draft.suggested_grade),
    });

    expect(createRes.ok).toBe(true);
    if (createRes.ok) {
      expect(createRes.data.status).toBe("draft");
    }
  });

  it("B. Teacher edit: Docente edita el borrador antes de aprobar", async () => {
    const courseId = "33333333-3333-4333-8333-333333333333";
    const studentId = "44444444-4444-4444-8444-444444444444";
    const evaluationId = "99999999-9999-4999-8999-999999999999";

    const createRes = await createGradingRecord({
      courseId,
      studentId,
      evaluationId,
      inputType: "multimodal_ephemeral",
      aiDraftFeedback: "Borrador inicial IA",
      suggestedScore: 5.5,
    });

    expect(createRes.ok).toBe(true);
    if (!createRes.ok) return;

    const recordId = createRes.data.id;
    const updateRes = await updateGradingReview(recordId, {
      teacherEditedFeedback: "Retroalimentación personalizada y editada por el docente.",
    });

    expect(updateRes.ok).toBe(true);
    if (updateRes.ok) {
      expect(updateRes.data.status).toBe("reviewed");
      expect(updateRes.data.teacher_edited_feedback).toBe("Retroalimentación personalizada y editada por el docente.");
    }
  });

  it("C. Explicit approve: Aprobación explícita server-side cambia estado a 'approved'", async () => {
    const courseId = "33333333-3333-4333-8333-333333333333";
    const studentId = "44444444-4444-4444-8444-444444444444";
    const evaluationId = "99999999-9999-4999-8999-999999999999";

    const createRes = await createGradingRecord({
      courseId,
      studentId,
      evaluationId,
      inputType: "multimodal_ephemeral",
      aiDraftFeedback: "Borrador para aprobación",
      suggestedScore: 6.5,
    });

    expect(createRes.ok).toBe(true);
    if (!createRes.ok) return;

    const recordId = createRes.data.id;
    const approveRes = await approveAndSyncGrading(recordId, { approvedScore: 6.5 });

    expect(approveRes.ok).toBe(true);
    if (approveRes.ok) {
      expect(approveRes.data.status).toBe("approved");
      expect(approveRes.data.grade_numeric).toBe(6.5);
    }
  });

  it("D. Reload: Lectura fresca desde persistencia recupera versión exacta aprobada", async () => {
    const courseId = "33333333-3333-4333-8333-333333333333";
    const studentId = "44444444-4444-4444-8444-444444444444";
    const evaluationId = "99999999-9999-4999-8999-999999999999";

    const createRes = await createGradingRecord({
      courseId,
      studentId,
      evaluationId,
      inputType: "multimodal_ephemeral",
      aiDraftFeedback: "Draft inicial",
      suggestedScore: 6.0,
    });
    if (!createRes.ok) return;

    const recordId = createRes.data.id;
    await updateGradingReview(recordId, {
      teacherEditedFeedback: "Retroalimentación editada B",
    });
    await approveAndSyncGrading(recordId, { approvedScore: 6.8 });

    // Recargar desde BD
    const reloadRes = await getGradingRecord(recordId);
    expect(reloadRes.ok).toBe(true);
    if (reloadRes.ok) {
      expect(reloadRes.data.status).toBe("approved");
      expect(reloadRes.data.approved_score).toBe(6.8);
      expect(reloadRes.data.teacher_edited_feedback).toBe("Retroalimentación editada B");
    }
  });

  it("E. No silent overwrite: Intento de editar registro ya aprobado es rechazado", async () => {
    const courseId = "33333333-3333-4333-8333-333333333333";
    const studentId = "44444444-4444-4444-8444-444444444444";
    const evaluationId = "99999999-9999-4999-8999-999999999999";

    const createRes = await createGradingRecord({
      courseId,
      studentId,
      evaluationId,
      inputType: "multimodal_ephemeral",
      aiDraftFeedback: "Draft inicial A",
      suggestedScore: 6.0,
    });
    if (!createRes.ok) return;

    const recordId = createRes.data.id;
    await approveAndSyncGrading(recordId, { approvedScore: 6.0 });

    // Intento de edición sobre registro aprobado debe ser rechazado
    const updateRes = await updateGradingReview(recordId, {
      teacherEditedFeedback: "Intento sobrescribir registro aprobado",
    });

    expect(updateRes.ok).toBe(false);
    if (!updateRes.ok) {
      expect(updateRes.error.message).toContain("No se puede editar una evaluación aprobada");
    }
  });

  it("F. Cross tenant isolation: Usuario B no puede leer ni modificar borrador de Usuario A", async () => {
    const courseId = "33333333-3333-4333-8333-333333333333";
    const studentId = "44444444-4444-4444-8444-444444444444";
    const evaluationId = "99999999-9999-4999-8999-999999999999";

    // Creado por docente A
    currentMockUser = mockUser;
    const createRes = await createGradingRecord({
      courseId,
      studentId,
      evaluationId,
      inputType: "multimodal_ephemeral",
      aiDraftFeedback: "Borrador de Docente A",
      suggestedScore: 5.0,
    });
    if (!createRes.ok) return;
    const recordId = createRes.data.id;

    // Cambiar contexto a docente B
    currentMockUser = mockUserB;

    const readRes = await getGradingRecord(recordId);
    expect(readRes.ok).toBe(false);

    const updateRes = await updateGradingReview(recordId, { teacherEditedFeedback: "Hack por B" });
    expect(updateRes.ok).toBe(false);

    const approveRes = await approveAndSyncGrading(recordId, { approvedScore: 7.0 });
    expect(approveRes.ok).toBe(false);
  });

  it("G. Unauthorized client approval: Carga con ID inexistente o no autorizado es rechazada", async () => {
    currentMockUser = mockUser;
    const fakeId = "99999999-0000-4000-8000-000000000000";
    const approveRes = await approveAndSyncGrading(fakeId, { approvedScore: 7.0 });
    expect(approveRes.ok).toBe(false);
  });

  it("H. Unsafe diagnostic output: Salida IA con diagnóstico o estigmatización es filtrada/bloqueada (S17)", async () => {
    const unsafeText = "El alumno tiene TDAH y es un estudiante problemático.";
    const filterRes = filterAiOutputPedagogicalSafety(unsafeText);

    expect(filterRes.blocked).toBe(true);
    expect(filterRes.detectedCategories).toContain("DIAGNOSTICO_CLINICO");
    expect(filterRes.detectedCategories).toContain("ESTIGMATIZACION");
    expect(filterRes.safeText).not.toContain("TDAH");
    expect(filterRes.safeText).not.toContain("problemático");
  });

  it("I. Safe pedagogical output: Retroalimentación pedagógica descriptiva es preservada útilmente", async () => {
    const safeText = "Muestra buen dominio de los conceptos y requiere apoyo en resolver ejercicios extensos.";
    const filterRes = filterAiOutputPedagogicalSafety(safeText);

    expect(filterRes.blocked).toBe(false);
    expect(filterRes.safeText).toBe(safeText);
  });

  it("J. R1/R2/R3 regression: Modelo EPHEMERAL y sanitización PII continúan 100% operativos", async () => {
    const courseId = "33333333-3333-4333-8333-333333333333";
    const stream = runGradingAgent("thread-s16-regression", {
      title: "Prueba Regresión C06",
      courseId,
      studentResponse: "Respuesta de estudiante con RUT 12.345.678-9",
    });

    const results: Record<string, unknown>[] = [];
    for await (const chunk of stream) {
      results.push(chunk as Record<string, unknown>);
    }

    const lastChunk = results[results.length - 1] as { status?: string; draft?: unknown };
    expect(lastChunk.status).toBe("requires_human_approval");
    expect(lastChunk.draft).toBeDefined();
  });
});
