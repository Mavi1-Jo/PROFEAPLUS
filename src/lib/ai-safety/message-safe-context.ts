import { buildStudentAliasMap, StudentAlias } from "../student-privacy/student-alias";
import { buildAiSafePayload, serializeAiSafePayloadForPrompt, assertAiSafePayloadHasNoTeacherOnlyFields } from "./ai-safe-payload";
import { prepareMessageFreeTextForAi, DataSafetyCheckResult } from "./data-safety-check";

export function buildMessageAiSafeContext(
  studentRaw: { id: string; name: string } | null,
  courseRaw: { id: string; name: string; level?: string } | null,
  context: string | null,
  messageType: string,
  tone: string,
  styleInstructions: string
): { safePromptContext: string; safetyResult?: DataSafetyCheckResult } {
  let safeAlias: StudentAlias | null = null;
  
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

  const { safeText, safetyResult } = prepareMessageFreeTextForAi(context);
  if (safetyResult.shouldBlock) {
    throw new Error("Detectamos información sensible en el texto libre. Para proteger al estudiante, elimina nombres, diagnósticos, datos familiares o información privada y vuelve a intentarlo.");
  }

  const safePayload = buildAiSafePayload({
    studentAlias: safeAlias,
    courseLabel: safeAlias?.courseLabel ?? courseRaw?.name,
    gradeLevel: courseRaw?.level,
    subject: undefined,
    observedLearningNeed: safeText,
    pedagogicalGoal: "Generar un borrador de comunicación pedagógica para apoderado.",
    supportType: "comunicación escuela-familia",
    activityType: messageType,
    safetyLevel: safetyResult.level === "yellow" ? "yellow" : "green",
    extraSafetyInstructions: [
      "Redactar como borrador para revisión docente.",
      "No mencionar nombres reales de estudiantes ni apoderados.",
      "Usar 'su hijo/a', 'el/la estudiante' o 'el estudiante seleccionado'.",
      "No incluir diagnósticos, datos de salud, datos familiares sensibles ni información privada.",
      "No comunicar sanciones, promoción, repitencia o decisiones finales como si fueran definitivas.",
      "Usar tono cordial, colaborativo, respetuoso y pedagógico.",
      `TONO SOLICITADO: ${tone}`,
      styleInstructions
    ].filter(Boolean),
    teacherReviewRequired: true,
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

  return { safePromptContext, safetyResult };
}
