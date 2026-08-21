import { checkFreeTextDataSafety, DataSafetyCheckResult } from "./data-safety-check";
import { compactSafeContext } from "./compact-safe-context";

export type EvaluationAiSafetyPurpose =
  | "suggest_blueprint"
  | "generate_questions"
  | "adjust_document"
  | "regenerate_section"
  | "rebuild_answers"
  | "grade_response"
  | "general";

export interface EvaluationAiSafeContextInput {
  purpose: EvaluationAiSafetyPurpose;
  subject?: string | null;
  level?: string | null;
  courseName?: string | null;
  contentsText?: string | null;
  objectiveText?: string | null;
  skillsText?: string | null;
  instructionsText?: string | null;
  studentResponse?: string | null;
  rubricText?: string | null;
}

export function buildEvaluationAiSafeContext(input: EvaluationAiSafeContextInput): {
  safePromptContext: string;
  safetyResult?: DataSafetyCheckResult;
  blocked?: boolean;
  teacherMessage?: string;
  sanitizedContents?: string | null;
  sanitizedObjectives?: string | null;
  sanitizedSkills?: string | null;
  sanitizedInstructions?: string | null;
  sanitizedStudentResponse?: string | null;
  sanitizedRubric?: string | null;
} {
  let hasRedFlag = false;
  let hasYellowFlag = false;

  let firstRedMessage: string | undefined;

  const sanitizeField = (text?: string | null) => {
    if (!text) return { sanitizedText: text, result: null };
    const result = checkFreeTextDataSafety(text, { mode: "general", maxLength: Math.max(2000, text.length) });
    if (result.shouldBlock) {
      hasRedFlag = true;
      if (!firstRedMessage) firstRedMessage = result.teacherMessage;
    }
    if (result.level === "yellow") hasYellowFlag = true;
    return { sanitizedText: result.sanitizedText, result };
  };

  const cResult = sanitizeField(input.contentsText);
  const oResult = sanitizeField(input.objectiveText);
  const sResult = sanitizeField(input.skillsText);
  const iResult = sanitizeField(input.instructionsText);
  const rResult = sanitizeField(input.studentResponse);
  const rubResult = sanitizeField(input.rubricText);

  // If any input has a "red" flag, block the entire context creation
  if (hasRedFlag) {
    return {
      safePromptContext: "",
      blocked: true,
      teacherMessage: firstRedMessage || "Detectamos información sensible en la evaluación. Para proteger a los estudiantes, elimina datos personales y vuelve a intentarlo.",
    };
  }

  const compactInput = compactSafeContext(input).compacted;

  // Enforce security instructions inside the prompt context
  let context = ``;

  if (compactInput.purpose === "grade_response") {
    context += `INSTRUCCIONES DE SEGURIDAD Y PRIVACIDAD (CORRECCIÓN):
- Eres un asistente pedagógico. La retroalimentación es un borrador para revisión docente.
- El docente decide la calificación final, no tú.
- NO diagnostiques al estudiante, NO uses etiquetas clínicas.
- NO incluyas nombres reales, RUT, ni correos.
- NO emitas juicios sobre la familia, conducta o contexto judicial del estudiante.
- Enfócate estrictamente en el contenido académico y pedagógico.\n`;
  } else {
    context += `INSTRUCCIONES DE SEGURIDAD Y PRIVACIDAD (EVALUACIONES):
- Redacta como borrador para revisión docente.
- No menciones nombres reales de estudiantes, apoderados ni funcionarios.
- No incluyas RUT, correos, teléfonos ni direcciones personales.
- No diagnostiques estudiantes ni incluyas perfiles psicológicos o de riesgo.
- No tomes decisiones finales de promoción, repitencia o sanción.
- Usa lenguaje pedagógico, observable y claro. No inventes datos personales.\n`;
  }

  context += `\n[teacherReviewRequired: true]\n`;

  return {
    safePromptContext: context,
    blocked: false,
    teacherMessage: hasYellowFlag
      ? "Nota: Se detectó información que fue sanitizada preventivamente. Revisa el resultado generado."
      : undefined,
    sanitizedContents: cResult.sanitizedText,
    sanitizedObjectives: oResult.sanitizedText,
    sanitizedSkills: sResult.sanitizedText,
    sanitizedInstructions: iResult.sanitizedText,
    sanitizedStudentResponse: rResult.sanitizedText,
    sanitizedRubric: rubResult.sanitizedText,
  };
}
