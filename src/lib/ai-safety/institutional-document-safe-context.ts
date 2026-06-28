import { prepareInstitutionalDocumentFreeTextForAi } from "./data-safety-check";
import type { DataSafetyCheckResult } from "./data-safety-check";
import { compactSafeContext } from "./compact-safe-context";

type InstitutionalDocumentAiInput = {
  documentType: string;
  objective?: string | null;
  audience?: string | null;
  additionalContext?: string | null;
  courseSummary?: unknown;
};

export function buildInstitutionalDocumentAiSafeContext(input: InstitutionalDocumentAiInput): {
  safePromptContext: string;
  safetyResult?: DataSafetyCheckResult;
  blocked?: boolean;
  teacherMessage?: string;
} {
  const objectiveCheck = prepareInstitutionalDocumentFreeTextForAi(input.objective);
  const audienceCheck = prepareInstitutionalDocumentFreeTextForAi(input.audience);
  const contextCheck = prepareInstitutionalDocumentFreeTextForAi(input.additionalContext);

  if (objectiveCheck.safetyResult.shouldBlock) {
    return {
      safePromptContext: "",
      blocked: true,
      teacherMessage: objectiveCheck.safetyResult.teacherMessage,
      safetyResult: objectiveCheck.safetyResult,
    };
  }

  if (audienceCheck.safetyResult.shouldBlock) {
    return {
      safePromptContext: "",
      blocked: true,
      teacherMessage: audienceCheck.safetyResult.teacherMessage,
      safetyResult: audienceCheck.safetyResult,
    };
  }

  if (contextCheck.safetyResult.shouldBlock) {
    return {
      safePromptContext: "",
      blocked: true,
      teacherMessage: contextCheck.safetyResult.teacherMessage,
      safetyResult: contextCheck.safetyResult,
    };
  }

  // Combinar los hallazgos en caso de ser amarillos
  const combinedFindings = [
    ...objectiveCheck.safetyResult.findings,
    ...audienceCheck.safetyResult.findings,
    ...contextCheck.safetyResult.findings,
  ];

  const combinedLevel = combinedFindings.some(f => f.level === "red") ? "red" : combinedFindings.length > 0 ? "yellow" : "green";

  const safetyResult: DataSafetyCheckResult = {
    level: combinedLevel,
    findings: combinedFindings,
    shouldBlock: false,
  };

  const safeObjective = objectiveCheck.safeText || "No especificado";
  const safeAudience = audienceCheck.safeText || "No especificada";
  const safeContext = contextCheck.safeText || "Ninguno";

  const compactInput = compactSafeContext(input).compacted;

  // Re-serialize strictly safe data for prompt injection
  const prompt = `Tipo de documento: ${compactInput.documentType}
Objetivo: ${safeObjective}
Audiencia: ${safeAudience}
Contexto Adicional: ${safeContext}

CONTEXTO INSTITUCIONAL Y REGLAS DE SEGURIDAD OBLIGATORIAS:
- Redactar como borrador para revisión humana.
- teacherReviewRequired: true
- No mencionar nombres reales de estudiantes, apoderados ni funcionarios salvo que el usuario haya pedido explícitamente un cargo genérico.
- Usar roles genéricos como “el/la estudiante”, “la familia”, “el equipo docente”, “el establecimiento”.
- No incluir RUT, correos, teléfonos ni direcciones personales.
- No diagnosticar.
- No atribuir causas familiares, clínicas o judiciales.
- No tomar decisiones disciplinarias finales.
- No comunicar sanciones individuales como definitivas.
- No crear rankings de riesgo, conducta o potencial.
- No usar lenguaje estigmatizante.
- Usar lenguaje institucional, claro, respetuoso y revisable.
- No inventar datos sensibles.
`;

  return {
    safePromptContext: prompt,
    safetyResult,
    blocked: false,
  };
}
