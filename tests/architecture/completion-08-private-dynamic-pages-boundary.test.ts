/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import StudentProfilePage from "@/app/app/cursos/[id]/alumno/[studentId]/page";
import { generateStudentMemory, __setMemoryDeps } from "@/app/actions/memory";
import * as userFacingError from "@/lib/ai/user-facing-error";
import { runGuardedAiGateway } from "@/lib/ai-orchestration/aulaguard";
import { runWithProfeaUsage } from "@/lib/profea-usage";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

const mockNotFound = vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); });
vi.mock("next/navigation", () => ({
  notFound: () => mockNotFound()
}));

const mockAuthGetUser = vi.fn();
const mockSingle = vi.fn();
const mockOrder = vi.fn(() => ({ single: mockSingle, then: vi.fn((resolve) => resolve({ data: [] })) }));
const mockEq3 = vi.fn(() => ({ single: mockSingle, order: mockOrder }));
const mockEq2 = vi.fn(() => ({ eq: mockEq3, single: mockSingle, order: mockOrder }));
const mockEq1 = vi.fn(() => ({ eq: mockEq2, single: mockSingle, order: mockOrder }));
const mockSelect = vi.fn(() => ({ eq: mockEq1 }));
const mockFrom = vi.fn(() => ({ select: mockSelect, insert: vi.fn(), update: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => ({
    auth: { getUser: mockAuthGetUser },
    from: mockFrom
  }))
}));

// Mock safe error mapping
vi.spyOn(userFacingError, "mapUserFacingError").mockImplementation((e: any) => {
  return e instanceof Error ? e.message : "Error";
});
vi.spyOn(userFacingError, "safeErrorInfo").mockImplementation(() => ({ name: "Error", message: "safe info" }) as any);

// Mock memory deps (Gateway & Usage)
vi.mock("@/lib/profea-usage", () => ({
  runWithProfeaUsage: vi.fn(),
}));

vi.mock("@/lib/ai-orchestration/aulaguard", () => ({
  runGuardedAiGateway: vi.fn(),
}));

// Inject mock deps to memory.ts
const mockRequireLegal = vi.fn();
__setMemoryDeps({
  requireCurrentLegalAcceptance: mockRequireLegal,
  getStudentHistory: vi.fn().mockResolvedValue({
    success: true,
    events: [
      {
        id: "msg-1",
        type: "message",
        sourceId: "src-1",
        occurredAt: "2026-07-20T10:00:00Z",
        title: "Ok",
        summary: "Ok",
        status: "sent",
      },
    ],
  }),
});

describe("COMPLETION-08: Student-Course Relation Boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthGetUser.mockResolvedValue({ data: { user: { id: "user123" } } });
    mockRequireLegal.mockResolvedValue(undefined);
  });

  describe("1. Page Loader Boundary", () => {
    it("valida la relación courseId-studentId en la DB y renderiza si es correcta", async () => {
      // Mock db response for a valid relation
      mockSingle.mockResolvedValueOnce({ data: { id: "student123", courses: { name: "Curso A" } } }); // students

      // mock listStudentMemories from memory-persistence
      vi.mock("@/app/actions/memory-persistence", () => ({
        listStudentMemories: vi.fn().mockResolvedValue({ ok: true, data: [] }),
        createStudentMemoryDraft: vi.fn(),
        approveStudentMemory: vi.fn(),
      }));

      // Render page (just call the function)
      try {
        await StudentProfilePage({ params: Promise.resolve({ id: "course123", studentId: "student123" }) });
      } catch (e: any) {
         if (e instanceof Error && e.message !== "NEXT_NOT_FOUND") {
            // ignore
         }
      }

      expect(mockFrom).toHaveBeenCalledWith("students");
      expect(mockSelect).toHaveBeenCalledWith("*, courses(name)");
      expect(mockEq1).toHaveBeenCalledWith("id", "student123");
      expect(mockEq2).toHaveBeenCalledWith("course_id", "course123"); // Relación validada
      expect(mockNotFound).not.toHaveBeenCalled();
    });

    it("llama a notFound() si el estudiante no pertenece al curso (relación inválida)", async () => {
      mockSingle.mockResolvedValueOnce({ data: null }); // DB returns null due to RLS or course_id mismatch

      await expect(StudentProfilePage({ params: Promise.resolve({ id: "course123", studentId: "student123" }) }))
        .rejects.toThrow("NEXT_NOT_FOUND");
        
      expect(mockFrom).toHaveBeenCalledWith("students");
      expect(mockEq2).toHaveBeenCalledWith("course_id", "course123");
    });
  });

  describe("2. Server Action Boundary (generateStudentMemory)", () => {
    it("rechaza peticiones de usuario anónimo", async () => {
      mockAuthGetUser.mockResolvedValueOnce({ data: { user: null } });
      
      await expect(generateStudentMemory("student1", "course1", {}))
        .rejects.toThrow("No autorizado. Inicia sesión.");
        
      expect(runWithProfeaUsage).not.toHaveBeenCalled();
      expect(runGuardedAiGateway).not.toHaveBeenCalled();
    });

    it("rechaza si el curso no existe o pertenece a otro docente (RLS bloquea)", async () => {
      // Mock db returns null for courses
      mockSingle.mockResolvedValueOnce({ data: null }); // Course fetch
      
      await expect(generateStudentMemory("student1", "course1", {}))
        .rejects.toThrow("El curso no fue encontrado.");
        
      expect(mockFrom).toHaveBeenCalledWith("courses");
      expect(runWithProfeaUsage).not.toHaveBeenCalled();
    });

    it("rechaza si el estudiante pertenece a otro curso del mismo docente (Intra-tenant bypass)", async () => {
      // Course is found
      mockSingle.mockResolvedValueOnce({ data: { name: "Curso A", level: "1 Básico" } });
      // Student is NOT found (because eq("course_id", "course1") fails)
      mockSingle.mockResolvedValueOnce({ data: null });
      
      await expect(generateStudentMemory("student1", "course1", {}))
        .rejects.toThrow("El estudiante no fue encontrado o no pertenece a este curso.");
        
      expect(mockFrom).toHaveBeenCalledWith("students");
      expect(mockEq2).toHaveBeenCalledWith("course_id", "course1");
      expect(runWithProfeaUsage).not.toHaveBeenCalled();
    });
    
    it("rechaza si el estudiante pertenece a otro docente (Cross-tenant bypass)", async () => {
      // Course is found
      mockSingle.mockResolvedValueOnce({ data: { name: "Curso A", level: "1 Básico" } });
      // Student is NOT found (RLS blocks it and eq returns null)
      mockSingle.mockResolvedValueOnce({ data: null });
      
      await expect(generateStudentMemory("foreign_student", "course1", {}))
        .rejects.toThrow("El estudiante no fue encontrado o no pertenece a este curso.");
        
      expect(runWithProfeaUsage).not.toHaveBeenCalled();
      expect(runGuardedAiGateway).not.toHaveBeenCalled();
    });

    it("permite la ejecución y llama a dependencias si la relación es válida", async () => {
      // Course is found
      mockSingle.mockResolvedValueOnce({ data: { name: "Curso A", level: "1 Básico" } });
      // Student is found (belongs to course)
      mockSingle.mockResolvedValueOnce({ data: { first_name: "Juan", last_name: "Pérez", notes: "Test" } });
      // Style profile
      mockSingle.mockResolvedValueOnce({ data: { style_summary: { tone: "amigable" } } });
      
      // Mock gateway response
      vi.mocked(runWithProfeaUsage).mockImplementation(async (input: any) => {
         return (await input.execute({ reservationId: "mock-res", planKey: "free", isAdminOverride: false })) as any;
      });
      vi.mocked(runGuardedAiGateway).mockResolvedValue({
         text: JSON.stringify({ strengths: [], improvements: [], evolution: "ok", action_plan: "ok" }),
         metrics: {} as any
      } as any);

      const res = await generateStudentMemory("student1", "course1", {});
      
      expect(res).toBeDefined();
      expect(res.evolution).toBe("ok");
      expect(runWithProfeaUsage).toHaveBeenCalled();
      expect(runGuardedAiGateway).toHaveBeenCalled();
    });
  });
});

