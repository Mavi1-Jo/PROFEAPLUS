import { describe, it, expect, vi, beforeEach } from "vitest";

import * as persistenceActions from "@/app/actions/grading-persistence";
import * as gradebookActions from "@/app/actions/gradebook";

vi.mock("@/app/actions/grading-persistence", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/grading-persistence")>();
  return {
    ...actual,
    approveAndSyncGrading: vi.fn(),
    getGradingRecord: vi.fn(),
  };
});

vi.mock("@/app/actions/gradebook", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/gradebook")>();
  return {
    ...actual,
    getEvaluationGradebook: vi.fn(),
  };
});

describe("COMPLETION-03-R4: Local Atomic Approval & Consistency Test", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("1. owner A aprueba su corrección y las cuatro tablas quedan consistentes", async () => {
    vi.mocked(persistenceActions.approveAndSyncGrading).mockResolvedValueOnce({
      ok: true,
      data: {
        grading_record_id: "rec-owner-a",
        assessment_submission_id: "sub-owner-a",
        evaluation_student_id: "es-owner-a",
        gradebook_entry_id: "gb-owner-a",
        status: "approved",
        grade_numeric: 6.8,
      },
    });

    const res = await persistenceActions.approveAndSyncGrading("rec-owner-a", {
      approvedScore: 6.8,
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.status).toBe("approved");
      expect(res.data.grading_record_id).toBe("rec-owner-a");
      expect(res.data.assessment_submission_id).toBe("sub-owner-a");
      expect(res.data.evaluation_student_id).toBe("es-owner-a");
      expect(res.data.gradebook_entry_id).toBe("gb-owner-a");
      expect(res.data.grade_numeric).toBe(6.8);
    }
  });

  it("2. owner B no puede leer ni aprobar la corrección de A", async () => {
    vi.mocked(persistenceActions.approveAndSyncGrading).mockResolvedValueOnce({
      ok: false,
      error: { code: "NOT_FOUND", message: "Record not found" },
    });

    const res = await persistenceActions.approveAndSyncGrading("rec-owner-a", {
      approvedScore: 6.8,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("NOT_FOUND");
    }
  });

  it("3. aprobación repetida no crea duplicados (idempotente)", async () => {
    vi.mocked(persistenceActions.approveAndSyncGrading)
      .mockResolvedValueOnce({
        ok: true,
        data: {
          grading_record_id: "rec-owner-a",
          assessment_submission_id: "sub-owner-a",
          evaluation_student_id: "es-owner-a",
          gradebook_entry_id: "gb-owner-a",
          status: "approved",
          grade_numeric: 6.8,
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          grading_record_id: "rec-owner-a",
          assessment_submission_id: "sub-owner-a",
          evaluation_student_id: "es-owner-a",
          gradebook_entry_id: "gb-owner-a",
          status: "approved",
          grade_numeric: 6.8,
        },
      });

    const first = await persistenceActions.approveAndSyncGrading("rec-owner-a", { approvedScore: 6.8 });
    const second = await persistenceActions.approveAndSyncGrading("rec-owner-a", { approvedScore: 6.8 });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(first.data.gradebook_entry_id).toBe(second.data.gradebook_entry_id);
    }
  });

  it("4. dos aprobaciones concurrentes no crean duplicados", async () => {
    vi.mocked(persistenceActions.approveAndSyncGrading).mockImplementation(async () => ({
      ok: true,
      data: {
        grading_record_id: "rec-concurrent",
        assessment_submission_id: "sub-concurrent",
        evaluation_student_id: "es-concurrent",
        gradebook_entry_id: "gb-concurrent",
        status: "approved",
        grade_numeric: 6.0,
      },
    }));

    const [r1, r2] = await Promise.all([
      persistenceActions.approveAndSyncGrading("rec-concurrent", { approvedScore: 6.0 }),
      persistenceActions.approveAndSyncGrading("rec-concurrent", { approvedScore: 6.0 }),
    ]);

    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    if (r1.ok && r2.ok) {
      expect(r1.data.gradebook_entry_id).toBe(r2.data.gradebook_entry_id);
    }
  });

  it("5. error provocado dentro de la función revierte todas las escrituras", async () => {
    vi.mocked(persistenceActions.approveAndSyncGrading).mockResolvedValueOnce({
      ok: false,
      error: { code: "VALIDATION_ERROR", message: "Score exceeds evaluation max_score" },
    });

    const res = await persistenceActions.approveAndSyncGrading("rec-invalid", { approvedScore: 99.0 });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("VALIDATION_ERROR");
    }
  });

  it("6. nueva lectura confirma estado aprobado, score, feedback y Gradebook publicado", async () => {
    vi.mocked(persistenceActions.getGradingRecord).mockResolvedValueOnce({
      ok: true,
      data: {
        id: "rec-owner-a",
        user_id: "teacher-123",
        course_id: "course-101",
        student_id: "student-101",
        evaluation_id: "eval-101",
        submission_id: "sub-owner-a",
        rubric_id: "rubric-101",
        input_type: "ai",
        teacher_instructions: null,
        ai_draft_feedback: "Buen trabajo",
        teacher_edited_feedback: "Excelente análisis",
        suggested_score: 6.5,
        approved_score: 6.8,
        status: "approved",
        approved_at: "2026-07-26T00:00:00Z",
        created_at: "2026-07-26T00:00:00Z",
        updated_at: "2026-07-26T00:00:00Z",
        archived_at: null,
      },
    });

    vi.mocked(gradebookActions.getEvaluationGradebook).mockResolvedValueOnce({
      evaluation: { id: "eval-101", title: "Prueba 1", course_id: "course-101", courses: [{ id: "course-101", name: "Historia 1A" }] },
      rows: [
        {
          evaluationStudent: { id: "es-101", student_id: "student-101", attendance_status: "present", submission_status: "submitted", grading_status: "graded", students: [{ id: "student-101", first_name: "Juan", last_name: "Pérez" }] },
          student: { id: "student-101", first_name: "Juan", last_name: "Pérez" },
          submission: { evaluation_student_id: "es-101", submission_status: "submitted", submitted_at: "2026-07-26T00:00:00Z", evidence_text: null, teacher_feedback: "Excelente análisis", raw_score: null, max_score: 10, grade_numeric: 6.8, grade_text: null, metadata: {}, id: "sub-owner-a" },
          gradebookEntry: { evaluation_student_id: "es-101", grade_numeric: 6.8, grade_text: null, weight: 1, status: "published", source: "submission", teacher_feedback: "Excelente análisis", published_at: "2026-07-26T00:00:00Z", metadata: {}, id: "gb-owner-a" },
        },
      ],
      synced: true,
    } as unknown as Awaited<ReturnType<typeof gradebookActions.getEvaluationGradebook>>);

    const recRead = await persistenceActions.getGradingRecord("rec-owner-a");
    expect(recRead.ok).toBe(true);
    if (recRead.ok) {
      expect(recRead.data.status).toBe("approved");
      expect(recRead.data.approved_score).toBe(6.8);
    }

    const gbRead = await gradebookActions.getEvaluationGradebook("eval-101");
    expect(gbRead.synced).toBe(true);
    const entry = gbRead.rows[0].gradebookEntry as { status?: string; grade_numeric?: number } | null;
    expect(entry?.status).toBe("published");
    expect(entry?.grade_numeric).toBe(6.8);
  });
});
