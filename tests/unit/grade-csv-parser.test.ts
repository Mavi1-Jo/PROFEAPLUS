import { describe, test, expect } from "vitest";
import {
  parseGradeValue,
  parseGradeCsv,
  generateGradeCsvTemplate,
  EvaluationRosterStudent,
} from "@/lib/csv/grade-csv-parser";

describe("P1-01B — Grade CSV Parser & Validator Unit Tests", () => {
  const mockRoster: EvaluationRosterStudent[] = [
    {
      id: "es-1",
      studentId: "11111111-1111-4111-8111-111111111111",
      firstName: "Matías",
      lastName: "González",
      existingGradeNumeric: 5.5,
      existingGradeText: null,
      existingStatus: "published",
    },
    {
      id: "es-2",
      studentId: "22222222-2222-4222-8222-222222222222",
      firstName: "Constanza",
      lastName: "Valenzuela",
      existingGradeNumeric: null,
      existingGradeText: null,
      existingStatus: null,
    },
    {
      id: "es-3",
      studentId: "33333333-3333-4333-8333-333333333333",
      firstName: "Sofía",
      lastName: "Morales",
      existingGradeNumeric: null,
      existingGradeText: null,
      existingStatus: null,
    },
    {
      id: "es-4",
      studentId: "44444444-4444-4444-8444-444444444444",
      firstName: "Sofía",
      lastName: "Morales", // Homonym in same roster to test AMBIGUOUS fail-closed
      existingGradeNumeric: null,
      existingGradeText: null,
      existingStatus: null,
    },
    {
      id: "es-5",
      studentId: "55555555-5555-4555-8555-555555555555",
      firstName: "Diego",
      lastName: "Reyes",
      existingGradeNumeric: null,
      existingGradeText: null,
      existingStatus: "absent",
    },
  ];

  describe("parseGradeValue — Canonical Scale & Concept Normalization", () => {
    test("accepts minimum valid grade 1.0", () => {
      const res = parseGradeValue("1.0");
      expect(res.valid).toBe(true);
      expect(res.gradeNumeric).toBe(1.0);
      expect(res.isAbsent).toBe(false);
    });

    test("accepts maximum valid grade 7.0", () => {
      const res = parseGradeValue("7.0");
      expect(res.valid).toBe(true);
      expect(res.gradeNumeric).toBe(7.0);
      expect(res.isAbsent).toBe(false);
    });

    test("accepts standard period decimal 6.5", () => {
      const res = parseGradeValue("6.5");
      expect(res.valid).toBe(true);
      expect(res.gradeNumeric).toBe(6.5);
    });

    test("normalizes comma decimal 6,5 to 6.50", () => {
      const res = parseGradeValue("6,5");
      expect(res.valid).toBe(true);
      expect(res.gradeNumeric).toBe(6.5);
    });

    test("rejects grades below 1.0", () => {
      const res = parseGradeValue("0.9");
      expect(res.valid).toBe(false);
      expect(res.issue).toContain("fuera de rango");
    });

    test("rejects grades above 7.0", () => {
      const res = parseGradeValue("7.1");
      expect(res.valid).toBe(false);
      expect(res.issue).toContain("fuera de rango");
    });

    test("rejects raw score 85 without scale conversion", () => {
      const res = parseGradeValue("85");
      expect(res.valid).toBe(false);
      expect(res.issue).toContain("fuera de rango");
    });

    test("rejects percentage 85% with clear error", () => {
      const res = parseGradeValue("85%");
      expect(res.valid).toBe(false);
      expect(res.issue).toContain("Porcentajes no soportados");
    });

    test("accepts conceptual grade MB (Muy Bueno)", () => {
      const res = parseGradeValue("MB");
      expect(res.valid).toBe(true);
      expect(res.gradeNumeric).toBeNull();
      expect(res.gradeText).toBe("MB");
    });

    test("accepts conceptual grade B (Bueno)", () => {
      const res = parseGradeValue("B");
      expect(res.valid).toBe(true);
      expect(res.gradeNumeric).toBeNull();
      expect(res.gradeText).toBe("B");
    });

    test("accepts conceptual grade S (Suficiente)", () => {
      const res = parseGradeValue("S");
      expect(res.valid).toBe(true);
      expect(res.gradeNumeric).toBeNull();
      expect(res.gradeText).toBe("S");
    });

    test("accepts conceptual grade I (Insuficiente)", () => {
      const res = parseGradeValue("I");
      expect(res.valid).toBe(true);
      expect(res.gradeNumeric).toBeNull();
      expect(res.gradeText).toBe("I");
    });

    test("accepts Aprobado and Reprobado", () => {
      const apr = parseGradeValue("Aprobado");
      expect(apr.valid).toBe(true);
      expect(apr.gradeText).toBe("Aprobado");

      const rep = parseGradeValue("Reprobado");
      expect(rep.valid).toBe(true);
      expect(rep.gradeText).toBe("Reprobado");
    });

    test("accepts Ausente and marks isAbsent", () => {
      const res = parseGradeValue("Ausente");
      expect(res.valid).toBe(true);
      expect(res.gradeNumeric).toBeNull();
      expect(res.gradeText).toBeNull();
      expect(res.isAbsent).toBe(true);
    });

    test("rejects deferred concept Justificado", () => {
      const res = parseGradeValue("Justificado");
      expect(res.valid).toBe(false);
      expect(res.issue).toContain("Justificado");
    });

    test("rejects deferred concept Eximido", () => {
      const res = parseGradeValue("Eximido");
      expect(res.valid).toBe(false);
      expect(res.issue).toContain("Eximido");
    });

    test("rejects deferred concept Pendiente", () => {
      const res = parseGradeValue("Pendiente");
      expect(res.valid).toBe(false);
      expect(res.issue).toContain("Pendiente");
    });

    test("rejects deferred concept No entregado", () => {
      const res = parseGradeValue("No entregado");
      expect(res.valid).toBe(false);
      expect(res.issue).toContain("No entregado");
    });
  });

  describe("parseGradeCsv — Matching, Delimiters & Collision Handling", () => {
    test("matches deterministically by student_id", () => {
      const csv = `ID Alumno,Nombre,Apellido,Nota\n22222222-2222-4222-8222-222222222222,Constanza,Valenzuela,6.8`;
      const result = parseGradeCsv(csv, mockRoster);

      expect(result.summary.total).toBe(1);
      expect(result.summary.valid).toBe(1);
      expect(result.rows[0].matchMethod).toBe("STUDENT_ID");
      expect(result.rows[0].matchedStudentId).toBe("22222222-2222-4222-8222-222222222222");
      expect(result.rows[0].gradeNumeric).toBe(6.8);
      expect(result.rows[0].status).toBe("VALID");
    });

    test("matches by exact name fallback with accent folding", () => {
      const csv = `Nombre,Apellido,Nota\nConstanza,Valenzuela,6.0`;
      const result = parseGradeCsv(csv, mockRoster);

      expect(result.summary.total).toBe(1);
      expect(result.summary.valid).toBe(1);
      expect(result.rows[0].matchMethod).toBe("EXACT_NAME");
      expect(result.rows[0].matchedStudentId).toBe("22222222-2222-4222-8222-222222222222");
    });

    test("fails closed with AMBIGUOUS when multiple roster candidates share the same name", () => {
      const csv = `Nombre,Apellido,Nota\nSofía,Morales,6.2`;
      const result = parseGradeCsv(csv, mockRoster);

      expect(result.summary.ambiguous).toBe(1);
      expect(result.rows[0].status).toBe("AMBIGUOUS");
      expect(result.rows[0].issues.join(" ")).toContain("Múltiples alumnos coinciden");
    });

    test("flags NOT_FOUND when student is absent from roster", () => {
      const csv = `Nombre,Apellido,Nota\nRodrigo,Fuentes,5.0`;
      const result = parseGradeCsv(csv, mockRoster);

      expect(result.summary.notFound).toBe(1);
      expect(result.rows[0].status).toBe("NOT_FOUND");
    });

    test("flags FOREIGN_STUDENT_ID error when UUID does not belong to roster", () => {
      const csv = `ID Alumno,Nombre,Apellido,Nota\n99999999-9999-4999-8999-999999999999,Otro,Alumno,6.0`;
      const result = parseGradeCsv(csv, mockRoster);

      expect(result.summary.errors).toBe(1);
      expect(result.rows[0].status).toBe("ERROR");
      expect(result.rows[0].issues.join(" ")).toContain("no pertenece a la nómina");
    });

    test("detects duplicate student within file (ID+ID) and fails closed", () => {
      const csv = `ID Alumno,Nota\n22222222-2222-4222-8222-222222222222,6.0\n22222222-2222-4222-8222-222222222222,6.5`;
      const result = parseGradeCsv(csv, mockRoster);

      expect(result.summary.duplicates).toBe(2);
      expect(result.rows[0].status).toBe("DUPLICATE");
      expect(result.rows[1].status).toBe("DUPLICATE");
      expect(result.rows[0].selected).toBe(false);
      expect(result.rows[1].selected).toBe(false);
    });

    test("detects duplicate student within file (ID + name resolving to same student)", () => {
      const csv = `ID Alumno,Nombre,Apellido,Nota\n22222222-2222-4222-8222-222222222222,,,6.0\n,Constanza,Valenzuela,6.5`;
      const result = parseGradeCsv(csv, mockRoster);

      expect(result.summary.duplicates).toBe(2);
      expect(result.rows[0].status).toBe("DUPLICATE");
      expect(result.rows[1].status).toBe("DUPLICATE");
    });

    test("detects reimport and raises WARNING with existing grade replacement diff", () => {
      // Matías González already has 5.5 in mockRoster
      const csv = `ID Alumno,Nota\n11111111-1111-4111-8111-111111111111,6.8`;
      const result = parseGradeCsv(csv, mockRoster);

      expect(result.summary.warnings).toBe(1);
      expect(result.summary.reimportCount).toBe(1);
      expect(result.rows[0].status).toBe("WARNING");
      expect(result.rows[0].isReimport).toBe(true);
      expect(result.rows[0].issues.join(" ")).toContain("Reemplazará la nota existente (5.5) por (6.8)");
    });

    test("handles semicolon delimiter with unquoted decimal comma", () => {
      const csv = `ID Alumno;Nombre;Apellido;Nota\n22222222-2222-4222-8222-222222222222;Constanza;Valenzuela;6,5`;
      const result = parseGradeCsv(csv, mockRoster);

      expect(result.delimiter).toBe(";");
      expect(result.summary.valid).toBe(1);
      expect(result.rows[0].gradeNumeric).toBe(6.5);
    });

    test("handles comma delimiter with quoted decimal comma RFC 4180", () => {
      const csv = `ID Alumno,Nombre,Apellido,Nota\n22222222-2222-4222-8222-222222222222,Constanza,Valenzuela,"6,5"`;
      const result = parseGradeCsv(csv, mockRoster);

      expect(result.delimiter).toBe(",");
      expect(result.summary.valid).toBe(1);
      expect(result.rows[0].gradeNumeric).toBe(6.5);
    });

    test("strips UTF-8 BOM and ignores blank lines", () => {
      const csv = `\uFEFFID Alumno,Nota\n\n22222222-2222-4222-8222-222222222222,7.0\n\n`;
      const result = parseGradeCsv(csv, mockRoster);

      expect(result.summary.total).toBe(1);
      expect(result.summary.valid).toBe(1);
      expect(result.rows[0].gradeNumeric).toBe(7.0);
    });
  });

  describe("generateGradeCsvTemplate", () => {
    test("generates template with UTF-8 BOM and roster columns", () => {
      const template = generateGradeCsvTemplate("Prueba 1", [
        { studentId: "id-1", firstName: "Ana", lastName: "Pérez" },
      ]);

      expect(template.charCodeAt(0)).toBe(0xfeff);
      expect(template).toContain("ID Alumno (No modificar),Nombre,Apellido,Nota");
      expect(template).toContain("id-1,Ana,Pérez,");
    });
  });
});
