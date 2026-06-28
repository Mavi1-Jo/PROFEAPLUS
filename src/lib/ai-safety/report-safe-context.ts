import { buildStudentAliasMap, StudentAliasRecord } from "../student-privacy/student-alias";
import { buildAiSafePayload, serializeAiSafePayloadForPrompt, assertAiSafePayloadHasNoTeacherOnlyFields } from "./ai-safe-payload";
import { prepareReportFreeTextForAi, DataSafetyCheckResult } from "./data-safety-check";

export function buildReportAiSafeContext(
  studentRaw: { id: string; name: string; notes?: string | null } | null,
  courseRaw: { id: string; name: string; level?: string } | null,
  context: string | null,
  docTypeLabel: string
): { safePromptContext: string; safetyResult?: DataSafetyCheckResult; safeStudentContext: string } {
  let safeAlias: StudentAliasRecord | null = null;
  
  if (studentRaw) {
    const aliasMap = buildStudentAliasMap([
      {
        studentId: studentRaw.id,
        displayName: studentRaw.name,
        courseId: courseRaw?.id,
        courseName: courseRaw?.name,
        gradeLevel: courseRaw?.level,
      },
    ]);
    safeAlias = aliasMap.records[0] || null;
  }

  const { safeText: safeContextText, safetyResult: contextSafety } = prepareReportFreeTextForAi(context);
  if (contextSafety.shouldBlock) {
    throw new Error("Detectamos información sensible en el texto libre del reporte. Para proteger al estudiante, elimina nombres, diagnósticos, datos familiares, información privada o decisiones finales y vuelve a intentarlo.");
  }

  // We should also sanitize student.notes if we intend to include them, or omit them entirely.
  // We'll omit raw notes and only pass them if they pass the check, but wait, the prompt instructions say:
  // "No enviar student.notes crudo". 
  // Let's pass them through the safety check if they exist, but if they are red, we just drop them instead of blocking, or we block.
  // Actually, to avoid breaking, if notes are red, let's just drop them and not throw.
  let safeNotes = "";
  if (studentRaw?.notes) {
    const notesCheck = prepareReportFreeTextForAi(studentRaw.notes);
    if (!notesCheck.safetyResult.shouldBlock) {
      safeNotes = notesCheck.safeText ?? "";
    }
  }

  const combinedContext = [
    safeContextText,
    safeNotes ? `Observaciones históricas (sanitizadas): ${safeNotes}` : ""
  ].filter(Boolean).join("\n\n");

  const safePayload = buildAiSafePayload({
    studentAlias: safeAlias,
    courseLabel: safeAlias?.courseLabel ?? courseRaw?.name,
    gradeLevel: courseRaw?.level,
    subject: undefined,
    observedLearningNeed: combinedContext,
    pedagogicalGoal: "Generar un borrador de reporte pedagógico para revisión docente.",
    supportType: "reporte pedagógico",
    activityType: docTypeLabel,
    safetyLevel: contextSafety.level === "yellow" ? "yellow" : "green",
    extraSafetyInstructions: [
      "Redactar como borrador para revisión docente.",
      "No mencionar nombres reales de estudiantes ni apoderados.",
      "Usar 'el/la estudiante' o 'el estudiante seleccionado'.",
      "No incluir diagnósticos, datos de salud, datos familiares sensibles ni información privada.",
      "No comunicar sanciones, promoción, repitencia o decisiones finales como definitivas.",
      "No crear rankings de riesgo, conducta o potencial.",
      "Usar lenguaje observable, pedagógico, respetuoso y no estigmatizante.",
      "No inventar datos que no estén en el contexto seguro."
    ].filter(Boolean)
  });

  assertAiSafePayloadHasNoTeacherOnlyFields(safePayload);
  const safePromptContext = serializeAiSafePayloadForPrompt(safePayload);

  // Anti-leak validation
  const leakedValues = [
    studentRaw?.name,
    studentRaw?.id,
  ].filter(Boolean) as string[];

  if (leakedValues.some((value) => safePromptContext.includes(value))) {
    throw new Error("No se pudo construir un contexto seguro para IA.");
  }

  return { safePromptContext, safetyResult: contextSafety, safeStudentContext: combinedContext };
}
