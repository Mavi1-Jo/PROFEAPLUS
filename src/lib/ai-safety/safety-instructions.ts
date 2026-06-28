/**
 * Core AI Safety instructions that MUST be included in any prompt dealing with educational data.
 */
export const CORE_AI_SAFETY_INSTRUCTIONS = `Reglas Críticas de Seguridad IA (PROFEA): No incluyas nombres reales, RUT, ni datos sensibles de estudiantes o familiares. Usa sólo la información provista. Si te falta contexto, indícalo o generaliza.`;

/**
 * Instructions to ensure the AI output is explicitly positioned as a draft.
 */
export const EDUCATIONAL_DRAFT_INSTRUCTIONS = `El texto generado es un borrador pedagógico. Debe ser validado y aprobado por el docente antes de su uso final con estudiantes o apoderados.`;

/**
 * Instructions to strongly prevent any PII leakage.
 */
export const NO_PII_INSTRUCTIONS = `PROTECCIÓN PII: No expongas identificadores personales. Si el texto original contenía seudónimos, consérvalos o reemplázalos por "[Estudiante]".`;

/**
 * Instructions to prevent the AI from making clinical or definitive pedagogical decisions.
 */
export const NO_FINAL_DECISION_INSTRUCTIONS = `LÍMITES EDUCATIVOS: No realices diagnósticos clínicos, psicológicos, ni tomes decisiones definitivas sobre promociones, repitencias o sanciones. Todo juicio evaluativo debe ser una sugerencia.`;

export function buildCompactSafetyInstructions(options: {
  includeNoPii?: boolean;
  includeNoDiagnosis?: boolean;
  includeNoFinalDecisions?: boolean;
  includeTeacherReview?: boolean;
  includeNoRanking?: boolean;
}): string {
  const parts: string[] = [CORE_AI_SAFETY_INSTRUCTIONS];

  if (options.includeNoPii) {
    parts.push(NO_PII_INSTRUCTIONS);
  }

  if (options.includeNoDiagnosis || options.includeNoFinalDecisions) {
    parts.push(NO_FINAL_DECISION_INSTRUCTIONS);
  }

  if (options.includeNoRanking) {
    parts.push(`No incluyas rankings ni comparaciones explícitas de rendimiento entre estudiantes.`);
  }

  // Enforce teacherReviewRequired true behavior by default if omitted, or if explicitly true
  if (options.includeTeacherReview !== false) {
    parts.push(EDUCATIONAL_DRAFT_INSTRUCTIONS);
  }

  return parts.join("\n");
}
