import { describe, it, expect, vi } from "vitest";
import {
  parseChileanRunDv,
  splitChileanNames,
  formatSigeGrade,
  generateSigeCalificacionesCsv,
  generateSigeAsistenciaCsv,
  type SigeEvaluationExportInput,
  type SigeAttendanceExportInput,
} from "@/lib/export/sige-exporter";
import {
  exportEvaluationToSigeAction,
  exportCourseAttendanceToSigeAction,
} from "@/app/actions/sige-export";

vi.mock("@/lib/supabase/server", () => {
  return {
    createClient: vi.fn(),
  };
});

import { createClient } from "@/lib/supabase/server";

describe("P2-02 SIGE MINEDUC Exporter Unit Tests", () => {
  describe("parseChileanRunDv", () => {
    it("parses valid Chilean RUT with dots and dash", () => {
      // 11.111.111-1 is valid
      const result = parseChileanRunDv("11.111.111-1");
      expect(result.run).toBe("11111111");
      expect(result.dv).toBe("1");
      expect(result.isValid).toBe(true);
    });

    it("parses valid Chilean RUT with letter K dv", () => {
      // 10000013-K is mathematically valid modulo 11
      const result = parseChileanRunDv("10000013-K");
      expect(result.run).toBe("10000013");
      expect(result.dv).toBe("K");
      expect(result.isValid).toBe(true);
    });

    it("detects invalid checksum fail-safe", () => {
      const result = parseChileanRunDv("11.111.111-9");
      expect(result.run).toBe("11111111");
      expect(result.dv).toBe("9");
      expect(result.isValid).toBe(false);
    });

    it("handles null and empty values gracefully", () => {
      expect(parseChileanRunDv(null).isValid).toBe(false);
      expect(parseChileanRunDv("").isValid).toBe(false);
    });
  });

  describe("splitChileanNames", () => {
    it("splits compound Chilean names into Paterno, Materno and Nombres", () => {
      const res = splitChileanNames("Constanza Andrea", "Morales Soto");
      expect(res.nombres).toBe("Constanza Andrea");
      expect(res.apellidoPaterno).toBe("Morales");
      expect(res.apellidoMaterno).toBe("Soto");
    });

    it("handles single last name gracefully", () => {
      const res = splitChileanNames("Juan", "González");
      expect(res.nombres).toBe("Juan");
      expect(res.apellidoPaterno).toBe("González");
      expect(res.apellidoMaterno).toBe("");
    });
  });

  describe("formatSigeGrade", () => {
    it("formats grades within Chilean 1.0 to 7.0 scale using comma separator", () => {
      const res = formatSigeGrade(6.5, ",");
      expect(res.formatted).toBe("6,5");
      expect(res.status).toBe("APROBADO");
    });

    it("identifies failing grades below 4.0 as REPROBADO", () => {
      const res = formatSigeGrade(3.8, ",");
      expect(res.formatted).toBe("3,8");
      expect(res.status).toBe("REPROBADO");
    });

    it("handles missing grades with PENDIENTE status", () => {
      const res = formatSigeGrade(null, ",");
      expect(res.formatted).toBe("");
      expect(res.status).toBe("PENDIENTE");
    });

    it("clamps outliers exceeding MINEDUC bounds (1.0 to 7.0)", () => {
      expect(formatSigeGrade(8.5, ",").formatted).toBe("7,0");
      expect(formatSigeGrade(0.5, ",").formatted).toBe("1,0");
    });
  });

  describe("generateSigeCalificacionesCsv", () => {
    const mockInput: SigeEvaluationExportInput = {
      courseName: "1° Medio A",
      courseLevel: "Enseñanza Media",
      evaluationTitle: "Evaluación Sumativa 1",
      subjectName: "Matemática",
      academicYear: 2026,
      students: [
        {
          studentId: "s1",
          rut: "11.111.111-1",
          firstName: "Esteban",
          lastName: "Paredes Quintanilla",
          gradeNumeric: 6.8,
        },
        {
          studentId: "s2",
          rut: "22.222.222-2", // valid dv
          firstName: "Alexis",
          lastName: "Sánchez",
          gradeNumeric: 3.5,
        },
        {
          studentId: "s3",
          rut: null,
          firstName: "Arturo",
          lastName: "Vidal",
          gradeNumeric: null,
        },
      ],
    };

    it("generates valid semicolon-delimited CSV with UTF-8 BOM", () => {
      const result = generateSigeCalificacionesCsv(mockInput);
      expect(result.success).toBe(true);
      expect(result.content.charCodeAt(0)).toBe(0xfeff); // UTF-8 BOM

      const lines = result.content.replace(/^\uFEFF/, "").split("\r\n");
      expect(lines[0]).toBe(
        "RUN;DV;APELLIDO_PATERNO;APELLIDO_MATERNO;NOMBRES;CURSO;ASIGNATURA;CALIFICACION;ESTADO"
      );
      expect(result.rowCount).toBe(3);

      // Student 1 check
      expect(lines[1]).toContain("11111111;1;\"Paredes\";\"Quintanilla\";\"Esteban\"");
      expect(lines[1]).toContain("6,8;APROBADO");

      // Student 2 check
      expect(lines[2]).toContain("3,5;REPROBADO");

      // Student 3 check
      expect(lines[3]).toContain(";PENDIENTE");
    });

    it("reports warnings for missing or invalid RUTs", () => {
      const result = generateSigeCalificacionesCsv(mockInput);
      expect(result.issues.length).toBeGreaterThan(0);
      const rutIssues = result.issues.filter((i) => i.field === "rut");
      expect(rutIssues.length).toBeGreaterThan(0);
    });
  });

  describe("generateSigeAsistenciaCsv", () => {
    const mockAttendance: SigeAttendanceExportInput = {
      courseName: "8° Básico B",
      academicYear: 2026,
      month: 4,
      totalSchoolDays: 20,
      students: [
        {
          studentId: "s1",
          rut: "11.111.111-1",
          firstName: "Claudia",
          lastName: "Bravo Muñoz",
          attendanceDays: 19,
          totalDays: 20,
        },
      ],
    };

    it("generates attendance CSV with percentage calculations", () => {
      const result = generateSigeAsistenciaCsv(mockAttendance);
      expect(result.success).toBe(true);
      const lines = result.content.replace(/^\uFEFF/, "").split("\r\n");
      expect(lines[0]).toBe(
        "RUN;DV;APELLIDO_PATERNO;APELLIDO_MATERNO;NOMBRES;CURSO;MES;DIAS_HABILES;DIAS_ASISTIDOS;PORCENTAJE_ASISTENCIA"
      );
      expect(lines[1]).toContain("4;20;19;95%");
    });
  });

  describe("Server Action: exportEvaluationToSigeAction", () => {
    it("fails closed when unauthenticated", async () => {
      vi.mocked(createClient).mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: null } }),
        },
      } as unknown as Awaited<ReturnType<typeof createClient>>);

      const res = await exportEvaluationToSigeAction("eval-123");
      expect(res.success).toBe(false);
      expect(res.issues[0]?.message).toMatch(/no autenticado/i);
    });

    it("fails closed when evaluation not found", async () => {
      vi.mocked(createClient).mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: "teacher-123" } },
          }),
        },
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: null, error: new Error("Not found") }),
              }),
            }),
          }),
        }),
      } as unknown as Awaited<ReturnType<typeof createClient>>);

      const res = await exportEvaluationToSigeAction("eval-nonexistent");
      expect(res.success).toBe(false);
      expect(res.issues[0]?.message).toMatch(/no encontrada/i);
    });
  });
});
