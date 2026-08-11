import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetTeacherRubric = vi.fn();

vi.mock("@/app/actions/rubrics-persistence", () => ({
  getTeacherRubric: (...args: unknown[]) => mockGetTeacherRubric(...args),
  listTeacherRubrics: vi.fn(),
  createTeacherRubric: vi.fn(),
  deleteTeacherRubricDraft: vi.fn(),
  updateTeacherRubric: vi.fn(),
  archiveTeacherRubric: vi.fn(),
}));

import { getRubricDeleteEligibility } from "@/app/actions/rubrics";

describe("COMPLETION-03 Rubric Delete Eligibility Boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Caso 1: borrador propio", () => {
    it("retorna canDelete=true para rúbrica propia en estado draft", async () => {
      mockGetTeacherRubric.mockResolvedValueOnce({
        ok: true,
        data: {
          id: "rubric-draft-uuid-001",
          user_id: "teacher-123",
          course_id: null,
          title: "Borrador de Rúbrica",
          criteria: [{ name: "C1", description: "Desc", maxPoints: 10 }],
          total_score: 10,
          status: "draft",
          archived_at: null,
          created_at: "2026-07-25T10:00:00Z",
          updated_at: "2026-07-25T10:00:00Z",
        },
      });

      const res = await getRubricDeleteEligibility("rubric-draft-uuid-001");

      expect(mockGetTeacherRubric).toHaveBeenCalledTimes(1);
      expect(mockGetTeacherRubric).toHaveBeenCalledWith("rubric-draft-uuid-001");
      expect(res).toEqual({
        success: true,
        canDelete: true,
      });
    });
  });

  describe("Caso 2: propia no draft (activa/archivada)", () => {
    it("retorna canDelete=false para rúbrica propia en estado active o archived", async () => {
      mockGetTeacherRubric.mockResolvedValueOnce({
        ok: true,
        data: {
          id: "rubric-active-uuid-002",
          user_id: "teacher-123",
          course_id: null,
          title: "Rúbrica Activa",
          criteria: [{ name: "C1", description: "Desc", maxPoints: 10 }],
          total_score: 10,
          status: "active",
          archived_at: null,
          created_at: "2026-07-25T10:00:00Z",
          updated_at: "2026-07-25T10:00:00Z",
        },
      });

      const activeRes = await getRubricDeleteEligibility("rubric-active-uuid-002");

      expect(activeRes).toEqual({
        success: true,
        canDelete: false,
      });

      mockGetTeacherRubric.mockResolvedValueOnce({
        ok: true,
        data: {
          id: "rubric-archived-uuid-003",
          user_id: "teacher-123",
          course_id: null,
          title: "Rúbrica Archivada",
          criteria: [{ name: "C1", description: "Desc", maxPoints: 10 }],
          total_score: 10,
          status: "archived",
          archived_at: "2026-07-25T12:00:00Z",
          created_at: "2026-07-25T10:00:00Z",
          updated_at: "2026-07-25T12:00:00Z",
        },
      });

      const archivedRes = await getRubricDeleteEligibility("rubric-archived-uuid-003");

      expect(archivedRes).toEqual({
        success: true,
        canDelete: false,
      });
    });
  });

  describe("Caso 3: ID nulo, vacío o espacios", () => {
    it("vacío y whitespace retornan el error de ID inválido sin invocar la persistencia", async () => {
      const emptyRes = await getRubricDeleteEligibility("");
      expect(emptyRes).toEqual({
        success: false,
        error: "ID de rúbrica inválido",
        notFound: true,
      });

      const whitespaceRes = await getRubricDeleteEligibility("   ");
      expect(whitespaceRes).toEqual({
        success: false,
        error: "ID de rúbrica inválido",
        notFound: true,
      });

      expect(mockGetTeacherRubric).not.toHaveBeenCalled();
    });
  });

  describe("Caso 4: inexistente o ajena", () => {
    it("retorna not-found seguro e indistinguible si la rúbrica no existe o pertenece a otro docente", async () => {
      mockGetTeacherRubric.mockResolvedValueOnce({
        ok: false,
        error: { code: "NOT_FOUND", message: "Rúbrica no encontrada" },
      });

      const res = await getRubricDeleteEligibility("foreign-or-missing-uuid");

      expect(mockGetTeacherRubric).toHaveBeenCalledTimes(1);
      expect(mockGetTeacherRubric).toHaveBeenCalledWith("foreign-or-missing-uuid");
      expect(res).toEqual({
        success: false,
        error: "Rúbrica no encontrada",
        notFound: true,
      });
    });
  });

  describe("Caso 5: error técnico sanitizado", () => {
    it("sanitiza errores técnicos retornando un mensaje seguro sin filtrar detalles internos", async () => {
      mockGetTeacherRubric.mockResolvedValueOnce({
        ok: false,
        error: { code: "DATABASE_ERROR", message: "connection timeout on server" },
      });

      const res = await getRubricDeleteEligibility("valid-rubric-uuid");

      expect(res).toEqual({
        success: false,
        error: "No se pudo verificar la rúbrica",
      });

      mockGetTeacherRubric.mockRejectedValueOnce(new Error("unexpected crash"));

      const thrownRes = await getRubricDeleteEligibility("valid-rubric-uuid-2");

      expect(thrownRes).toEqual({
        success: false,
        error: "No se pudo verificar la rúbrica",
      });
    });
  });

  describe("Caso 6: minimización de datos e id.trim()", () => {
    it("acepta solo ID con trim y minimiza la salida omitiendo status, user_id y otros campos internos", async () => {
      mockGetTeacherRubric.mockResolvedValueOnce({
        ok: true,
        data: {
          id: "padded-uuid-123",
          user_id: "teacher-999",
          course_id: "course-123",
          title: "Rúbrica Con Espacios",
          criteria: [],
          total_score: 0,
          status: "draft",
          archived_at: null,
          created_at: "2026-07-25T10:00:00Z",
          updated_at: "2026-07-25T10:00:00Z",
        },
      });

      const res = await getRubricDeleteEligibility("   padded-uuid-123   ");

      expect(mockGetTeacherRubric).toHaveBeenCalledWith("padded-uuid-123");
      expect(res).toEqual({
        success: true,
        canDelete: true,
      });

      const keys = Object.keys(res);
      expect(keys).toEqual(["success", "canDelete"]);
      expect(res).not.toHaveProperty("status");
      expect(res).not.toHaveProperty("user_id");
      expect(res).not.toHaveProperty("title");
      expect(res).not.toHaveProperty("criteria");
    });
  });
});
