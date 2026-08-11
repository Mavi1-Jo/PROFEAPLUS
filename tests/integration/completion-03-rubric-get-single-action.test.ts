import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetTeacherRubric = vi.fn();
const mockListTeacherRubrics = vi.fn();

vi.mock("@/app/actions/rubrics-persistence", () => ({
  getTeacherRubric: (...args: unknown[]) => mockGetTeacherRubric(...args),
  listTeacherRubrics: (...args: unknown[]) => mockListTeacherRubrics(...args),
  createTeacherRubric: vi.fn(),
  deleteTeacherRubricDraft: vi.fn(),
  updateTeacherRubric: vi.fn(),
  archiveTeacherRubric: vi.fn(),
}));

import { getRubric } from "@/app/actions/rubrics";

describe("COMPLETION-03 Rubric Get Single Action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Caso 1: éxito owner-scoped", () => {
    it("llama a getTeacherRubric exactamente una vez con el ID real, preserva campos públicos y omite internos", async () => {
      mockGetTeacherRubric.mockResolvedValueOnce({
        ok: true,
        data: {
          id: "rubric-uuid-101",
          user_id: "teacher-user-55",
          course_id: null,
          title: "Rúbrica de Exposición Oral",
          criteria: [
            { name: "Claridad", description: "Voz clara y volumen adecuado", maxPoints: 10 },
            { name: "Contenido", description: "Dominio del tema expuesto", maxPoints: 10 },
          ],
          total_score: 20,
          status: "draft",
          archived_at: null,
          created_at: "2026-07-25T10:00:00Z",
          updated_at: "2026-07-25T10:00:00Z",
        },
      });

      const res = await getRubric("rubric-uuid-101");

      expect(mockGetTeacherRubric).toHaveBeenCalledTimes(1);
      expect(mockGetTeacherRubric).toHaveBeenCalledWith("rubric-uuid-101");
      expect(res.success).toBe(true);

      if (res.success) {
        expect(res.rubric.id).toBe("rubric-uuid-101");
        expect(res.rubric.name).toBe("Rúbrica de Exposición Oral");
        expect(res.rubric.criteria_json).toHaveLength(2);
        expect(res.rubric.criteria_json[0].name).toBe("Claridad");
        expect(res.rubric.criteria_json[0].maxPoints).toBe(10);

        const keys = Object.keys(res.rubric);
        expect(keys).toEqual(["id", "name", "criteria_json"]);
        expect(res.rubric).not.toHaveProperty("user_id");
        expect(res.rubric).not.toHaveProperty("status");
        expect(res.rubric).not.toHaveProperty("archived_at");
        expect(res.rubric).not.toHaveProperty("total_score");
      }
    });
  });

  describe("Caso 2: ID inválido local", () => {
    it("bloquea strings vacíos y sólo espacios sin invocar la persistencia", async () => {
      const emptyRes = await getRubric("");
      expect(emptyRes.success).toBe(false);
      if (!emptyRes.success) {
        expect(emptyRes.notFound).toBe(true);
        expect(emptyRes.error).toBe("ID de rúbrica inválido");
      }

      const whitespaceRes = await getRubric("   ");
      expect(whitespaceRes.success).toBe(false);
      if (!whitespaceRes.success) {
        expect(whitespaceRes.notFound).toBe(true);
        expect(whitespaceRes.error).toBe("ID de rúbrica inválido");
      }

      expect(mockGetTeacherRubric).not.toHaveBeenCalled();
    });
  });

  describe("Caso 3: ausencia o acceso inválido", () => {
    it("devuelve resultado de no encontrado discriminable sin revelar información de rúbricas de otros docentes", async () => {
      mockGetTeacherRubric.mockResolvedValueOnce({
        ok: false,
        error: { code: "NOT_FOUND", message: "Rúbrica no encontrada" },
      });

      const res = await getRubric("foreign-rubric-uuid-999");

      expect(mockGetTeacherRubric).toHaveBeenCalledTimes(1);
      expect(mockGetTeacherRubric).toHaveBeenCalledWith("foreign-rubric-uuid-999");
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.notFound).toBe(true);
        expect(res.error).toBe("Rúbrica no encontrada");
        expect(res).not.toHaveProperty("rubric");
      }
    });
  });

  describe("Caso 4: error técnico seguro", () => {
    it("enmascara detalles técnicos sobre SQL, RLS y Postgres respondiendo con error público seguro", async () => {
      mockGetTeacherRubric.mockResolvedValueOnce({
        ok: false,
        error: { code: "DATABASE_ERROR", message: "fatal: RLS policy violation on table teacher_rubrics at postgresql:5432" },
      });

      const res = await getRubric("valid-id-with-db-error");

      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error).toBe("No se pudo cargar la rúbrica");
        expect(res.error).not.toContain("RLS");
        expect(res.error).not.toContain("teacher_rubrics");
        expect(res.error).not.toContain("postgresql");
        expect(res).not.toHaveProperty("rubric");
      }

      mockGetTeacherRubric.mockRejectedValueOnce(
        new Error("Connection terminated unexpectedly SELECT * FROM teacher_rubrics WHERE user_id = 'x'")
      );

      const resThrow = await getRubric("valid-id-with-exception");
      expect(resThrow.success).toBe(false);
      if (!resThrow.success) {
        expect(resThrow.error).toBe("No se pudo cargar la rúbrica");
        expect(resThrow.error).not.toContain("SELECT");
        expect(resThrow.error).not.toContain("teacher_rubrics");
      }
    });
  });

  describe("Caso 5: frontera estricta", () => {
    it("delega únicamente a getTeacherRubric con el ID recibido, no acepta owner ni llama al listado general", async () => {
      mockGetTeacherRubric.mockResolvedValueOnce({
        ok: true,
        data: {
          id: "rubric-first-call",
          title: "Primera Rúbrica",
          criteria: [{ name: "Crit 1", description: "Desc 1", maxPoints: 5 }],
        },
      });

      const res1 = await getRubric("rubric-first-call");
      expect(mockGetTeacherRubric).toHaveBeenCalledWith("rubric-first-call");
      expect(mockListTeacherRubrics).not.toHaveBeenCalled();
      expect(res1.success).toBe(true);

      mockGetTeacherRubric.mockResolvedValueOnce({
        ok: true,
        data: {
          id: "rubric-second-call",
          title: "Segunda Rúbrica",
          criteria: [{ name: "Crit 2", description: "Desc 2", maxPoints: 10 }],
        },
      });

      const res2 = await getRubric("rubric-second-call");
      expect(mockGetTeacherRubric).toHaveBeenCalledWith("rubric-second-call");
      expect(mockGetTeacherRubric).toHaveBeenCalledTimes(2);
      expect(mockListTeacherRubrics).not.toHaveBeenCalled();
      expect(res2.success).toBe(true);
      if (res2.success) {
        expect(res2.rubric.id).toBe("rubric-second-call");
      }
    });
  });
});
