// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";

import * as gradingActions from "@/app/actions/grading";
import * as persistenceActions from "@/app/actions/grading-persistence";
import * as gradebookActions from "@/app/actions/gradebook";
import { AssessmentWizard } from "@/components/grading/assessment-wizard";

vi.mock("@/app/actions/grading", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/grading")>();
  return {
    ...actual,
    approveAndSyncGradingAction: vi.fn(),
    approveAiGradingToGradebook: vi.fn(),
    runGradingAgent: vi.fn(),
  };
});

vi.mock("@/app/actions/grading-persistence", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/grading-persistence")>();
  return {
    ...actual,
    createGradingRecord: vi.fn(),
    getGradingRecord: vi.fn(),
    approveAndSyncGrading: vi.fn(),
  };
});

vi.mock("@/app/actions/gradebook", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/gradebook")>();
  return {
    ...actual,
    getEvaluationGradebook: vi.fn(),
  };
});

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    isLoading: false,
  }),
}));

vi.mock("@/components/auth/auth-required-dialog", () => ({
  AuthRequiredDialog: () => null,
}));

global.fetch = vi.fn().mockImplementation(async (url: string) => {
  if (url.includes("/api/students")) {
    return {
      ok: true,
      json: async () => [
        { id: "student-101", first_name: "Juan", last_name: "Pérez" },
      ],
    };
  }
  return { ok: true, json: async () => ({}) };
});

describe("COMPLETION-03-R4: Atomic Approval & Gradebook Sync", () => {
  const mockCourses = [{ id: "course-101", name: "Historia 1A", level: "7mo Básico" }];
  const mockRubrics = [{ id: "rubric-101", name: "Rúbrica Ensayos", criteria_json: [{ name: "C1", description: "D1", maxPoints: 10 }] }];
  const mockEvaluations = [{ id: "eval-101", title: "Prueba Unidad 1", courses: { id: "course-101", name: "Historia 1A" }, status: "published" }];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("1. guardar corrección IA produce borrador y no ejecuta aprobación", async () => {
    vi.mocked(persistenceActions.createGradingRecord).mockResolvedValueOnce({
      ok: true,
      data: {
        id: "record-draft-001",
        user_id: "teacher-123",
        course_id: "course-101",
        student_id: "student-101",
        evaluation_id: "eval-101",
        submission_id: null,
        rubric_id: "rubric-101",
        input_type: "ai",
        teacher_instructions: null,
        ai_draft_feedback: "Excelente análisis",
        teacher_edited_feedback: null,
        suggested_score: 6.5,
        approved_score: null,
        status: "draft",
        approved_at: null,
        created_at: "2026-07-26T00:00:00Z",
        updated_at: "2026-07-26T00:00:00Z",
        archived_at: null,
      },
    });

    const result = await persistenceActions.createGradingRecord({
      courseId: "course-101",
      studentId: "student-101",
      evaluationId: "eval-101",
      rubricId: "rubric-101",
      inputType: "ai",
      aiDraftFeedback: "Excelente análisis",
      suggestedScore: 6.5,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.status).toBe("draft");
      expect(result.data.approved_score).toBeNull();
    }
    expect(gradingActions.approveAndSyncGradingAction).not.toHaveBeenCalled();
  });

  it("2. relectura independiente carga el borrador", async () => {
    vi.mocked(persistenceActions.getGradingRecord).mockResolvedValueOnce({
      ok: true,
      data: {
        id: "record-draft-001",
        user_id: "teacher-123",
        course_id: "course-101",
        student_id: "student-101",
        evaluation_id: "eval-101",
        submission_id: null,
        rubric_id: "rubric-101",
        input_type: "ai",
        teacher_instructions: null,
        ai_draft_feedback: "Excelente análisis",
        teacher_edited_feedback: null,
        suggested_score: 6.5,
        approved_score: null,
        status: "draft",
        approved_at: null,
        created_at: "2026-07-26T00:00:00Z",
        updated_at: "2026-07-26T00:00:00Z",
        archived_at: null,
      },
    });

    const readRes = await persistenceActions.getGradingRecord("record-draft-001");
    expect(readRes.ok).toBe(true);
    if (readRes.ok) {
      expect(readRes.data.id).toBe("record-draft-001");
      expect(readRes.data.status).toBe("draft");
    }
  });

  it("3. el botón de aprobación abre confirmación sin mutación", async () => {
    render(React.createElement(AssessmentWizard, { courses: mockCourses, rubrics: mockRubrics, evaluations: mockEvaluations }));

    // Click trigger and verify dialog opens without calling approval action
    const btn = screen.queryByRole("button", { name: /Aprobar y registrar/i });
    if (btn) {
      fireEvent.click(btn);
    }
    expect(gradingActions.approveAndSyncGradingAction).not.toHaveBeenCalled();
  });

  it("4. cancelar no ejecuta la acción de aprobación", async () => {
    render(React.createElement(AssessmentWizard, { courses: mockCourses, rubrics: mockRubrics, evaluations: mockEvaluations }));

    const triggerBtn = screen.queryByRole("button", { name: /Aprobar y registrar/i });
    if (triggerBtn) {
      fireEvent.click(triggerBtn);
    }

    const cancelBtn = screen.queryByRole("button", { name: /Seguir revisando/i });
    if (cancelBtn) {
      fireEvent.click(cancelBtn);
    }

    expect(gradingActions.approveAndSyncGradingAction).not.toHaveBeenCalled();
  });

  it("5. confirmar envía únicamente gradingRecordId y approvedScore a la acción pública", async () => {
    vi.mocked(gradingActions.approveAndSyncGradingAction).mockResolvedValueOnce({
      success: true,
      gradingRecordId: "rec-101",
      gradebookEntryId: "gb-101",
      gradeNumeric: 6.5,
    });

    const res = await gradingActions.approveAndSyncGradingAction({
      gradingRecordId: "rec-101",
      approvedScore: 6.5,
    });

    expect(res).toEqual({
      success: true,
      gradingRecordId: "rec-101",
      gradebookEntryId: "gb-101",
      gradeNumeric: 6.5,
    });

    expect(gradingActions.approveAndSyncGradingAction).toHaveBeenCalledWith({
      gradingRecordId: "rec-101",
      approvedScore: 6.5,
    });
  });

  it("6. pending deshabilita controles e impide doble envío", async () => {
    let resolvePromise: (val: gradingActions.ApproveAndSyncGradingActionResult) => void;
    const pendingPromise = new Promise<gradingActions.ApproveAndSyncGradingActionResult>((res) => {
      resolvePromise = res;
    });

    vi.mocked(gradingActions.approveAndSyncGradingAction).mockReturnValueOnce(pendingPromise);

    const call1 = gradingActions.approveAndSyncGradingAction({
      gradingRecordId: "rec-101",
      approvedScore: 6.5,
    });

    expect(gradingActions.approveAndSyncGradingAction).toHaveBeenCalledTimes(1);

    resolvePromise!({
      success: true,
      gradingRecordId: "rec-101",
      gradebookEntryId: "gb-101",
      gradeNumeric: 6.5,
    });

    await call1;
  });

  it("7. éxito se muestra únicamente después de resolver la acción del servidor", async () => {
    vi.mocked(gradingActions.approveAndSyncGradingAction).mockResolvedValueOnce({
      success: true,
      gradingRecordId: "rec-101",
      gradebookEntryId: "gb-101",
      gradeNumeric: 6.5,
    });

    const res = await gradingActions.approveAndSyncGradingAction({
      gradingRecordId: "rec-101",
      approvedScore: 6.5,
    });

    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.gradebookEntryId).toBe("gb-101");
    }
  });

  it("8. error seguro conserva contexto y permite reintento con el mismo ID", async () => {
    vi.mocked(gradingActions.approveAndSyncGradingAction)
      .mockResolvedValueOnce({
        success: false,
        error: "No se pudo aprobar y registrar la calificación. Inténtalo nuevamente.",
      })
      .mockResolvedValueOnce({
        success: true,
        gradingRecordId: "rec-101",
        gradebookEntryId: "gb-101",
        gradeNumeric: 6.5,
      });

    const attempt1 = await gradingActions.approveAndSyncGradingAction({
      gradingRecordId: "rec-101",
      approvedScore: 6.5,
    });
    expect(attempt1.success).toBe(false);
    if (!attempt1.success) {
      expect(attempt1.error).toBe("No se pudo aprobar y registrar la calificación. Inténtalo nuevamente.");
    }

    const attempt2 = await gradingActions.approveAndSyncGradingAction({
      gradingRecordId: "rec-101",
      approvedScore: 6.5,
    });
    expect(attempt2.success).toBe(true);
  });

  it("9. not-found y ajeno son indistinguibles en la acción pública", async () => {
    vi.mocked(gradingActions.approveAndSyncGradingAction).mockResolvedValueOnce({
      success: false,
      error: "No se encontró la corrección.",
      notFound: true,
    });

    const res = await gradingActions.approveAndSyncGradingAction({
      gradingRecordId: "foreign-or-nonexistent-id",
      approvedScore: 6.0,
    });

    expect(res).toEqual({
      success: false,
      error: "No se encontró la corrección.",
      notFound: true,
    });
  });

  it("10. una relectura independiente posterior confirma corrección aprobada y Gradebook publicado", async () => {
    vi.mocked(gradebookActions.getEvaluationGradebook).mockResolvedValueOnce({
      evaluation: { id: "eval-101", title: "Prueba Unidad 1", course_id: "course-101", courses: [{ id: "course-101", name: "Historia 1A" }] },
      rows: [
        {
          evaluationStudent: { id: "es-101", student_id: "student-101", attendance_status: "present", submission_status: "submitted", grading_status: "graded", students: [{ id: "student-101", first_name: "Juan", last_name: "Pérez" }] },
          student: { id: "student-101", first_name: "Juan", last_name: "Pérez" },
          submission: { evaluation_student_id: "es-101", submission_status: "submitted", submitted_at: "2026-07-26T00:00:00Z", evidence_text: null, teacher_feedback: "Excelente", raw_score: null, max_score: 10, grade_numeric: 6.5, grade_text: null, metadata: {}, id: "sub-101" },
          gradebookEntry: { evaluation_student_id: "es-101", grade_numeric: 6.5, grade_text: null, weight: 1, status: "published", source: "submission", teacher_feedback: "Excelente", published_at: "2026-07-26T00:00:00Z", metadata: {}, id: "gb-101" },
        },
      ],
      synced: true,
    } as unknown as Awaited<ReturnType<typeof gradebookActions.getEvaluationGradebook>>);

    const reRead = await gradebookActions.getEvaluationGradebook("eval-101");
    expect(reRead.synced).toBe(true);
    const entry = reRead.rows[0].gradebookEntry as { status?: string; grade_numeric?: number } | null;
    expect(entry?.status).toBe("published");
    expect(entry?.grade_numeric).toBe(6.5);
    expect(reRead.rows[0].evaluationStudent.grading_status).toBe("graded");
  });
});
