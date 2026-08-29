import { describe, it, expect, vi } from "vitest";
import { createRubric, deleteRubric } from "./rubrics";
import { saveAssessment } from "./assessments";
import { saveDocument } from "./documents";
import { saveStudentMemory, approveMemory } from "./memory";

// Mocks de los contratos canónicos de 1A
vi.mock("./rubrics-persistence", () => ({
  createTeacherRubric: vi
    .fn()
    .mockResolvedValue({ ok: true, data: { id: "rubric-123" } }),
  listTeacherRubrics: vi.fn().mockResolvedValue({ ok: true, data: [] }),
  deleteTeacherRubricDraft: vi.fn().mockResolvedValue({ ok: true }),
}));

vi.mock("./grading-persistence", () => ({
  createGradingRecord: vi
    .fn()
    .mockResolvedValue({ ok: true, data: { id: "grading-123" } }),
  listGradingRecords: vi.fn().mockResolvedValue({ ok: true, data: [] }),
}));

vi.mock("./reports-persistence", () => ({
  createPedagogicalReport: vi
    .fn()
    .mockResolvedValue({ ok: true, data: { id: "report-123" } }),
  approvePedagogicalReport: vi
    .fn()
    .mockResolvedValue({ ok: true, data: { id: "report-123" } }),
  listPedagogicalReports: vi.fn().mockResolvedValue({ ok: true, data: [] }),
  deletePedagogicalReportDraft: vi.fn().mockResolvedValue({ ok: true }),
}));

vi.mock("./memory-persistence", () => ({
  createStudentMemoryDraft: vi
    .fn()
    .mockResolvedValue({ ok: true, data: { id: "memory-123" } }),
  approveStudentMemory: vi
    .fn()
    .mockResolvedValue({ ok: true, data: { id: "memory-123" } }),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("../../lib/ai-orchestration/aulaguard", () => ({
  runGuardedAiGateway: vi.fn(),
}));
vi.mock("../../lib/usage", () => ({
  assertWithinPlanLimit: vi.fn(),
  recordUsageEvent: vi.fn(),
}));
vi.mock("../../lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn(),
}));
vi.mock("../../lib/ai-safety/memory-safe-context", () => ({
  buildMemoryAiSafeContext: vi.fn(),
}));

import * as rubricsPersistence from "./rubrics-persistence";
import * as gradingPersistence from "./grading-persistence";
import * as reportsPersistence from "./reports-persistence";
import * as memoryPersistence from "./memory-persistence";

describe("Legacy actions delegation to 1A persistence core", () => {
  it("Rubrics delegate to createTeacherRubric and deleteTeacherRubricDraft", async () => {
    const result = await createRubric("Test Rubric", [
      { name: "C1", description: "D1", maxPoints: 10 },
    ]);
    expect(rubricsPersistence.createTeacherRubric).toHaveBeenCalledWith({
      title: "Test Rubric",
      criteria: [{ name: "C1", description: "D1", maxPoints: 10 }],
      totalScore: 10,
    });
    expect(result.success).toBe(true);

    await deleteRubric("rubric-id-123");
    expect(rubricsPersistence.deleteTeacherRubricDraft).toHaveBeenCalledWith(
      "rubric-id-123",
    );
  });

  it("Assessments delegate to createGradingRecord", async () => {
    const result = await saveAssessment({
      courseId: "course-123",
      studentId: "student-123",
      evaluationId: "eval-123",
      rubricId: null,
      title: "Title",
      inputText: "Text",
      aiSuggestionJson: {},
      finalGrade: "5",
    });

    expect(gradingPersistence.createGradingRecord).toHaveBeenCalledWith({
      courseId: "course-123",
      studentId: "student-123",
      evaluationId: "eval-123",
      rubricId: null,
      inputType: "Title",
      teacherInstructions: "Text",
      aiDraftFeedback: "{}",
      suggestedScore: 5,
    });
    expect(result.success).toBe(true);
  });

  it("Documents delegate to createPedagogicalReport and approvePedagogicalReport", async () => {
    const result = await saveDocument({
      courseId: "course-123",
      studentId: "student-123",
      docType: "informe_semestral",
      outputText: "Report content",
    });

    expect(reportsPersistence.createPedagogicalReport).toHaveBeenCalledWith({
      courseId: "course-123",
      studentId: "student-123",
      reportType: "informe_semestral",
      title: "Informe informe_semestral",
      aiDraftContent: "Report content",
    });
    expect(reportsPersistence.approvePedagogicalReport).toHaveBeenCalledWith(
      "report-123",
      {
        teacherEditedContent: "Report content",
      },
    );
    expect(result.success).toBe(true);
  });

  it("Memories delegate to createStudentMemoryDraft and approveStudentMemory", async () => {
    const draftResult = await saveStudentMemory("student-123", {
      strengths: ["a"],
    });
    expect(memoryPersistence.createStudentMemoryDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        studentId: "student-123",
        contentJson: { strengths: ["a"] },
      })
    );
    expect(draftResult.id).toBe("memory-123");

    const approveResult = await approveMemory("memory-123");
    expect(memoryPersistence.approveStudentMemory).toHaveBeenCalledWith(
      "memory-123",
    );
    expect(approveResult.success).toBe(true);
  });

  it("Errors in persistence propagate properly and are not hidden", async () => {
    vi.mocked(rubricsPersistence.createTeacherRubric).mockResolvedValueOnce({
      ok: false,
      error: { message: "Real DB error", code: "DATABASE_ERROR" },
    });
    const res = await createRubric("Test", []);
    expect(res.error).toBe("Real DB error");

    vi.mocked(gradingPersistence.createGradingRecord).mockResolvedValueOnce({
      ok: false,
      error: { message: "Real DB error", code: "DATABASE_ERROR" },
    });
    await expect(
      saveAssessment({
        courseId: "1",
        studentId: "2",
        evaluationId: "3",
        rubricId: null,
        title: "T",
        inputText: "I",
        aiSuggestionJson: {},
        finalGrade: "1",
      }),
    ).rejects.toThrow("Real DB error");
  });
});
