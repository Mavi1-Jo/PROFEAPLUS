import { buildStudentAliasMap } from "@/lib/student-privacy/student-alias";
import { checkFreeTextDataSafety } from "@/lib/ai-safety/data-safety-check";
import { compactSafeContext } from "@/lib/ai-safety/compact-safe-context";

export function buildMemoryAiSafeContext(params: {
  studentFirstName: string;
  studentLastName: string;
  studentId: string;
  courseName: string;
  studentNotes: string;
  history: Record<string, unknown>;
  styleTone: string;
}) {
  const map = buildStudentAliasMap([
    {
      studentId: params.studentId,
      displayName: `${params.studentFirstName} ${params.studentLastName}`,
      courseName: params.courseName
    }
  ]);
  const alias = map.getAliasByStudentId(params.studentId);
  if (!alias) {
    throw new Error("Failed to generate student alias for memory generation");
  }

  // 1. Check safety of raw history first
  const serializedHistory = JSON.stringify(params.history);
  const regexFirstName = new RegExp(params.studentFirstName, "gi");
  const regexLastName = new RegExp(params.studentLastName, "gi");
  let safeHistoryString = serializedHistory
    .replace(regexFirstName, alias)
    .replace(regexLastName, alias);

  const rawPayload = `NOTAS: ${params.studentNotes}\nHISTORIAL: ${safeHistoryString}`;
  const safetyCheck = checkFreeTextDataSafety(rawPayload, { mode: "general" });
  if (safetyCheck.shouldBlock) {
    throw new Error(safetyCheck.teacherMessage || "Contenido sensible detectado");
  }

  // 2. Compact history after safety check to remove empty fields and ui keys
  const safeHistory = JSON.parse(safeHistoryString);
  const compactedHistory = compactSafeContext(safeHistory).compacted;
  safeHistoryString = JSON.stringify(compactedHistory, null, 2);

  const safePromptContext = `Eres un asistente experto en seguimiento pedagógico. Tu tarea es generar una "Memoria Pedagógica" o resumen evolutivo de un alumno, basándote en su historial de interacciones, informes, rúbricas y comunicaciones.
Tono esperado: ${params.styleTone}

DATOS DEL ALUMNO (ANONIMIZADOS):
- Nombre: ${alias}
- Curso: ${params.courseName}
- Notas iniciales del profesor (filtradas): ${safetyCheck.sanitizedText}

INSTRUCCIONES DE SEGURIDAD (Obligatorias):
1. Este es un borrador para revisión docente ("teacher in the loop").
2. No diagnostiques clínicamente a estudiantes. No menciones condiciones de salud, familia, procesos judiciales o sanciones.
3. No infieras datos sensibles ni crees rankings de alumnos.
4. Concéntrate en lo pedagógico y mantén un lenguaje profesional y empático.

INSTRUCCIONES DE TAREA:
Analiza el historial del alumno y genera un resumen evolutivo. Identifica fortalezas reales (basadas en la evidencia), áreas que necesitan trabajo o mejora, cómo ha sido su evolución general, y recomienda un plan de acción para el profesor. Usa solo lo que aparece en el historial y en las notas del profesor. Si el historial está vacío o hay poca información, di expresamente que no hay evidencia suficiente, no deduzcas fortalezas, dificultades ni avances sin respaldo, y en el plan de acción indica qué registrar.

Debes responder usando el esquema JSON proporcionado.`;

  return { safePromptContext, alias, safetyCheck };
}
