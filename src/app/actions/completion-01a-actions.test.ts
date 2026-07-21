import { describe, it, expect, vi, beforeEach } from "vitest";
import { createTeacherRubric, getTeacherRubric, updateTeacherRubric, archiveTeacherRubric, deleteTeacherRubricDraft } from "./rubrics-persistence";
import { createPedagogicalReport, approvePedagogicalReport } from "./reports-persistence";
import { createGradingRecord, approveGradingRecord } from "./grading-persistence";
import { createStudentMemoryDraft, approveStudentMemory } from "./memory-persistence";
import { mapDatabaseError } from "./persistence-types";
import { createClient } from "@/lib/supabase/server";
import { createPersistenceRepository } from "@/lib/supabase/repositories/persistence";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/repositories/persistence", () => ({
  createPersistenceRepository: vi.fn(),
}));

describe("Server Actions - Persistence Unit Tests", () => {
  const mockUser = { id: "user-123" };
  const mockSupabase = {
    auth: { getUser: vi.fn() }
  };
  const mockRepo = {
    rubrics: { create: vi.fn(), get: vi.fn(), update: vi.fn(), delete: vi.fn() },
    reports: { create: vi.fn(), get: vi.fn(), update: vi.fn() },
    grading: { create: vi.fn(), get: vi.fn(), approve: vi.fn() },
    memories: { create: vi.fn(), get: vi.fn(), approve: vi.fn() }
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createClient).mockResolvedValue(mockSupabase as never);
    vi.mocked(createPersistenceRepository).mockReturnValue(mockRepo as never);
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: mockUser }, error: null });
  });

  it("fails if unauthenticated", async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: "No user" } });
    const res = await createTeacherRubric({ title: "Test", criteria: [{}], totalScore: 10 });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("UNAUTHENTICATED");
  });

  it("fails on invalid UUID", async () => {
    const res = await getTeacherRubric("not-a-uuid");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("VALIDATION_ERROR");
  });

  it("fails on empty required text", async () => {
    const res = await createTeacherRubric({ title: "", criteria: [{}], totalScore: 10 });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("VALIDATION_ERROR");
  });

  it("creates rubric successfully", async () => {
    mockRepo.rubrics.create.mockResolvedValue({ id: "rubric-1", status: "draft" });
    const res = await createTeacherRubric({ title: "Test", criteria: [{}], totalScore: 10 });
    expect(res.ok).toBe(true);
    expect(mockRepo.rubrics.create).toHaveBeenCalledWith(expect.objectContaining({ user_id: "user-123", status: "draft" }));
  });

  it("updates rubric successfully", async () => {
    mockRepo.rubrics.get.mockResolvedValue({ id: "uuid-1234-1234-1234-123412341234", status: "draft" });
    mockRepo.rubrics.update.mockResolvedValue({ id: "uuid-1234-1234-1234-123412341234", title: "New Title" });
    const res = await updateTeacherRubric("c8c4e4b5-1d37-4d92-969c-29753de5a643", { title: "New Title" });
    expect(res.ok).toBe(true);
  });

  it("archives rubric", async () => {
    mockRepo.rubrics.update.mockResolvedValue({ id: "uuid", status: "archived" });
    const res = await archiveTeacherRubric("c8c4e4b5-1d37-4d92-969c-29753de5a643");
    expect(res.ok).toBe(true);
    expect(mockRepo.rubrics.update).toHaveBeenCalledWith("c8c4e4b5-1d37-4d92-969c-29753de5a643", expect.objectContaining({ status: "archived" }));
  });

  it("deletes draft rubric", async () => {
    mockRepo.rubrics.get.mockResolvedValue({ id: "uuid", status: "draft" });
    const res = await deleteTeacherRubricDraft("c8c4e4b5-1d37-4d92-969c-29753de5a643");
    expect(res.ok).toBe(true);
    expect(mockRepo.rubrics.delete).toHaveBeenCalled();
  });

  it("creates report successfully", async () => {
    mockRepo.reports.create.mockResolvedValue({ id: "rep-1", status: "draft" });
    const res = await createPedagogicalReport({ courseId: "c8c4e4b5-1d37-4d92-969c-29753de5a643", reportType: "T", title: "Tit" });
    expect(res.ok).toBe(true);
  });

  it("approves report with content", async () => {
    mockRepo.reports.get.mockResolvedValue({ id: "rep-1", status: "draft" });
    mockRepo.reports.update.mockResolvedValue({ id: "rep-1", status: "approved" });
    const res = await approvePedagogicalReport("c8c4e4b5-1d37-4d92-969c-29753de5a643", { teacherEditedContent: "Test content" });
    expect(res.ok).toBe(true);
  });

  it("fails approving report without content", async () => {
    const res = await approvePedagogicalReport("c8c4e4b5-1d37-4d92-969c-29753de5a643", { teacherEditedContent: " " });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("VALIDATION_ERROR");
  });

  it("creates grading successfully", async () => {
    mockRepo.grading.create.mockResolvedValue({ id: "g-1", status: "draft" });
    const res = await createGradingRecord({ courseId: "c8c4e4b5-1d37-4d92-969c-29753de5a643", studentId: "c8c4e4b5-1d37-4d92-969c-29753de5a643", evaluationId: "c8c4e4b5-1d37-4d92-969c-29753de5a643", inputType: "T" });
    expect(res.ok).toBe(true);
  });

  it("approves grading invokes RPC", async () => {
    mockRepo.grading.approve.mockResolvedValue(undefined);
    mockRepo.grading.get.mockResolvedValue({ id: "g-1", status: "approved" });
    const res = await approveGradingRecord("c8c4e4b5-1d37-4d92-969c-29753de5a643", { approvedScore: 10 });
    expect(res.ok).toBe(true);
    expect(mockRepo.grading.approve).toHaveBeenCalledWith("c8c4e4b5-1d37-4d92-969c-29753de5a643", 10);
  });

  it("creates memory successfully", async () => {
    mockRepo.memories.create.mockResolvedValue({ id: "m-1", status: "draft" });
    const res = await createStudentMemoryDraft({ studentId: "c8c4e4b5-1d37-4d92-969c-29753de5a643", contentJson: {} });
    expect(res.ok).toBe(true);
  });

  it("approves memory invokes RPC", async () => {
    mockRepo.memories.approve.mockResolvedValue(undefined);
    mockRepo.memories.get.mockResolvedValue({ id: "m-1", status: "approved" });
    const res = await approveStudentMemory("c8c4e4b5-1d37-4d92-969c-29753de5a643");
    expect(res.ok).toBe(true);
    expect(mockRepo.memories.approve).toHaveBeenCalledWith("c8c4e4b5-1d37-4d92-969c-29753de5a643");
  });

  describe("Error Mapping", () => {
    it("maps unique constraint conflict", () => {
      const res = mapDatabaseError(new Error("idx_grading_records_single_approved violated"));
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe("CONFLICT");
    });

    it("maps protected memory error", () => {
      const res = mapDatabaseError(new Error("Cannot modify archived record"));
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe("CONFLICT");
    });
    
    it("maps invalid transition error", () => {
      const res = mapDatabaseError(new Error("Invalid transition from active to draft"));
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe("CONFLICT");
    });
    
    it("maps immutable fields error", () => {
      const res = mapDatabaseError(new Error("Immutable fields cannot be changed after approval"));
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe("CONFLICT");
    });
    
    it("maps direct approval bypass error", () => {
      const res = mapDatabaseError(new Error("Cannot transition to approved directly"));
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe("CONFLICT");
    });
    
    it("maps reactivated archived record error", () => {
      const res = mapDatabaseError(new Error("Cannot approve archived record"));
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe("CONFLICT");
    });
    
    it("maps sanitized database error", () => {
      const res = mapDatabaseError(new Error("random db error details that should be hidden"));
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error.code).toBe("DATABASE_ERROR");
        expect(res.error.message).toBe("Error interno al procesar la solicitud.");
      }
    });
  });

  describe("Memory Creation Regressions", () => {
    it("maps contentJson and overrides ownership and status correctly", async () => {
      mockRepo.memories.create.mockResolvedValue({ id: "m-1", status: "draft" });
      const nonTrivialJson = {
        summary: "Persistencia pedagógica",
        strengths: ["lectura", "participación"],
        observations: { period: 2, reviewed: true },
      };
      
      const res = await createStudentMemoryDraft({
        studentId: "c8c4e4b5-1d37-4d92-969c-29753de5a643",
        contentJson: nonTrivialJson,
        user_id: "hacked-user-id",
        status: "approved"
      });
      
      expect(res.ok).toBe(true);
      expect(mockRepo.memories.create).toHaveBeenCalledWith({
        user_id: "user-123",
        student_id: "c8c4e4b5-1d37-4d92-969c-29753de5a643",
        source_window_start: null,
        source_window_end: null,
        safe_source_references: null,
        content_json: nonTrivialJson,
        teacher_edited_content: null,
        status: "draft"
      });
    });

    it("fails if contentJson is missing", async () => {
      const res = await createStudentMemoryDraft({
        studentId: "c8c4e4b5-1d37-4d92-969c-29753de5a643"
      });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe("VALIDATION_ERROR");
    });

    it("fails if contentJson contains nested undefined", async () => {
      const res = await createStudentMemoryDraft({
        studentId: "c8c4e4b5-1d37-4d92-969c-29753de5a643",
        contentJson: { foo: undefined }
      });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe("VALIDATION_ERROR");
    });

    it("fails if studentId is invalid", async () => {
      const res = await createStudentMemoryDraft({
        studentId: "invalid",
        contentJson: {}
      });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe("VALIDATION_ERROR");
    });

    it("fails if user is unauthenticated", async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: "No auth" } });
      const res = await createStudentMemoryDraft({
        studentId: "c8c4e4b5-1d37-4d92-969c-29753de5a643",
        contentJson: {}
      });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe("UNAUTHENTICATED");
    });
  });
});
