import { prepareMonthlyPlanningFreeTextForAi } from "@/lib/ai-safety/data-safety-check";

export type CourseEvaluationRow = {
  title: string | null;
  subject: string | null;
  scheduled_date: string | null;
  status: string | null;
  oa_codes: unknown;
  objective_text: string | null;
};

const normalize = (value: string) =>
  value.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();

/** Texto libre del docente: se omite si contiene datos sensibles. */
function safe(value: string | null | undefined): string {
  if (!value) return "";
  const { safetyResult, safeText } = prepareMonthlyPlanningFreeTextForAi(value);
  return safetyResult.level === "red" ? "" : (safeText ?? "").slice(0, 160);
}

/**
 * PROFEA-980: evaluaciones del curso con fecha en el mes del plan y de su asignatura
 * (o sin asignatura). Sin ninguna, devuelve "" para que la IA no invente fechas.
 */
export function buildCourseEvaluationsBlock(
  rows: CourseEvaluationRow[],
  monthYear: string,
  planSubject: string
): string {
  const lines = rows
    .filter(
      (e) =>
        e.status !== "archived" &&
        e.scheduled_date?.startsWith(`${monthYear}-`) &&
        (!e.subject || normalize(e.subject) === normalize(planSubject))
    )
    .sort((a, b) => a.scheduled_date!.localeCompare(b.scheduled_date!))
    .slice(0, 10)
    .map((e) => {
      const [year, month, day] = e.scheduled_date!.split("-");
      const codes = Array.isArray(e.oa_codes) ? e.oa_codes.filter((c) => typeof c === "string") : [];
      const goals = [safe(codes.join(", ")), safe(e.objective_text)].filter(Boolean).join("; ");
      return `- ${day}-${month}-${year}: ${safe(e.title) || "Evaluación"}${goals ? ` (objetivos: ${goals})` : ""}`;
    });

  if (lines.length === 0) return "";
  return `\nEvaluaciones ya registradas del curso en este mes:
${lines.join("\n")}
Organiza las semanas para preparar sus objetivos antes de cada fecha. No inventes otras evaluaciones ni cambies las fechas.`;
}
