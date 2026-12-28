import { describe, it, expect } from "vitest";
import { buildCourseEvaluationsBlock } from "@/lib/monthly-planning/course-evaluations-context";

// PROFEA-980: el mapa mensual considera las evaluaciones que el curso ya tiene.
const row = (over: Record<string, unknown>) => ({
  title: "Prueba de fracciones",
  subject: "Matemática",
  scheduled_date: "2027-03-15",
  status: "scheduled",
  oa_codes: ["MA04 OA 08"],
  objective_text: null,
  ...over,
});
const build = (rows: ReturnType<typeof row>[]) => buildCourseEvaluationsBlock(rows, "2027-03", "Matemática");

describe("PROFEA-980 evaluaciones del curso en el plan mensual", () => {
  it("incluye fecha, título y objetivos de las del mes", () => {
    const block = build([row({})]);
    expect(block).toContain("15-03-2027: Prueba de fracciones");
    expect(block).toContain("MA04 OA 08");
  });

  it("sin evaluaciones que correspondan no agrega nada", () => {
    expect(build([])).toBe("");
    expect(
      build([
        row({ scheduled_date: "2027-04-02" }),
        row({ scheduled_date: null }),
        row({ status: "archived" }),
        row({ subject: "Historia" }),
      ])
    ).toBe("");
  });

  it("acepta evaluaciones sin asignatura y compara sin tildes ni mayúsculas", () => {
    expect(build([row({ subject: null })])).toContain("Prueba de fracciones");
    expect(build([row({ subject: "matematica " })])).toContain("Prueba de fracciones");
  });

  it("no envía a la IA un título con datos sensibles", () => {
    const block = build([row({ title: "Prueba adaptada para estudiante con TDAH, RUT 12.345.678-5" })]);
    expect(block).not.toContain("12.345.678-5");
    expect(block).not.toContain("TDAH");
    expect(block).toContain("15-03-2027: Evaluación");
  });
});
