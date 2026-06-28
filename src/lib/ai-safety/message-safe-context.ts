import { buildStudentAliasMap, StudentAliasRecord } from "../student-privacy/student-alias";
import { buildAiSafePayload, serializeAiSafePayloadForPrompt, assertAiSafePayloadHasNoTeacherOnlyFields } from "./ai-safe-payload";
import { prepareMessageFreeTextForAi, DataSafetyCheckResult } from "./data-safety-check";
import { compactSafeContext } from "./compact-safe-context";

export function buildMessageAiSafeContext(
  studentRaw: { id: string; name: string } | null,
  courseRaw: { id: string; name: string; level?: string } | null,
  context: string | null,
  messageType: string,
  tone: string,
  styleInstructions: string
): { safePromptContext: string; safetyResult?: DataSafetyCheckResult } {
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

  const { safeText, safetyResult } = prepareMessageFreeTextForAi(context);
  if (safetyResult.shouldBlock) {
    throw new Error(safetyResult.teacherMessage || "Contenido sensible detectado");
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
    ].filter(Boolean)
  });

  assertAiSafePayloadHasNoTeacherOnlyFields(safePayload);
  const compactedPayload = compactSafeContext(safePayload).compacted;
  const safePromptContext = serializeAiSafePayloadForPrompt(compactedPayload);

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
