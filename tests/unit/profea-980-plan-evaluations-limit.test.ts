import { describe, it, expect } from "vitest";
import { buildCourseEvaluationsBlock } from "@/lib/monthly-planning/course-evaluations-context";
import { buildMonthlyPlanningAiSafeContext } from "@/lib/ai-safety/monthly-planning-safe-context";

// PROFEA-980: con muchas evaluaciones de textos largos, la IA igual recibe todas y la
// instrucción de no inventar. El contexto del curso se recorta al pasar de 3.000 caracteres.
const longObjective =
  "Demostrar que comprenden las fracciones con denominadores 100, 12, 10, 8, 6, 5, 4, 3 y 2, " +
  "explicando que una fracción representa la parte de un todo o de un grupo de elementos y un lugar en la recta numérica.";

const rows = Array.from({ length: 10 }, (_, i) => ({
  title: `Evaluación sumativa de la unidad de fracciones y números decimales del primer semestre ${i + 1}`,
  subject: "Matemática",
  scheduled_date: `2027-03-${String(i + 10)}`,
  status: "scheduled",
  oa_codes: ["MA04 OA 08", "MA04 OA 09", "MA04 OA 10"],
  objective_text: longObjective,
}));

// Tamaño del resumen del curso que la acción antepone (estudiantes, alertas, tareas e instrucciones).
const courseSummary = `\nContexto resumido del curso:\n${"x".repeat(600)}`;

describe("PROFEA-980 tamaño del bloque de evaluaciones", () => {
  it("el prompt conserva la última evaluación y la instrucción de no inventar", () => {
    const { safePromptContext, blocked } = buildMonthlyPlanningAiSafeContext({
      action: "analyze_document",
      plan: {
        subject: "Matemática",
        level: "4° básico",
        monthYear: "2027-03",
        weeksCount: 4,
        generalObjective: "Fracciones",
        inclusiveFocus: false,
      },
      courseContextBlock: courseSummary + buildCourseEvaluationsBlock(rows, "2027-03", "Matemática"),
    });

    expect(blocked).toBe(false);
    expect(safePromptContext).toContain("19-03-2027:");
    expect(safePromptContext).toContain("No inventes otras evaluaciones ni cambies las fechas.");
    expect(safePromptContext).not.toContain("Truncado");
  });
});
