import "server-only";

export type OutputSafetyFilterResult = {
  safeText: string;
  blocked: boolean;
  wasModified: boolean;
  teacherMessage?: string;
  detectedCategories: string[];
};

export const CLINICAL_DIAGNOSIS_KEYWORDS = [
  "tdah",
  "déficit atencional",
  "deficit atencional",
  "tea",
  "espectro autista",
  "autismo",
  "depresión",
  "depresion",
  "ansiedad clínica",
  "ansiedad clinica",
  "trastorno",
  "bipolar",
  "esquizofrenia",
  "síndrome",
  "sindrome",
] as const;

export const STIGMATIZING_KEYWORDS = [
  "estudiante problemático",
  "estudiante problematico",
  "alumno problemático",
  "alumno problematico",
  "alumno flojo",
  "estudiante flojo",
  "incapaz de aprender",
  "sin remedio",
  "caso perdido",
] as const;

/**
 * Transversal Output Safety Filter for AI-generated text outputs.
 * Ensures AI outputs do not emit clinical diagnoses, medical/psychological labels,
 * or stigmatizing student-blaming text, while preserving valid descriptive pedagogical feedback.
 */
export function filterAiOutputPedagogicalSafety(text?: string | null): OutputSafetyFilterResult {
  if (!text || typeof text !== "string" || text.trim().length === 0) {
    return {
      safeText: "",
      blocked: false,
      wasModified: false,
      detectedCategories: [],
    };
  }

  const rawText = text;
  const safeText = rawText;
  const wasModified = false;
  let blocked = false;
  const detectedCategoriesSet = new Set<string>();

  const lower = safeText.toLowerCase();

  // Check clinical diagnoses
  for (const kw of CLINICAL_DIAGNOSIS_KEYWORDS) {
    const regex = new RegExp(`(?:^|\\W)${kw}(?:$|\\W)`, "gi");
    if (regex.test(lower)) {
      detectedCategoriesSet.add("DIAGNOSTICO_CLINICO");
      blocked = true;
    }
  }

  // Check stigmatizing student blaming
  for (const kw of STIGMATIZING_KEYWORDS) {
    const regex = new RegExp(`(?:^|\\W)${kw}(?:$|\\W)`, "gi");
    if (regex.test(lower)) {
      detectedCategoriesSet.add("ESTIGMATIZACION");
      blocked = true;
    }
  }

  if (blocked) {
    // Reformulate or block clinical/stigmatizing output
    return {
      safeText: "El análisis debe enfocarse exclusivamente en observaciones pedagógicas descriptivas sin emitir diagnósticos ni etiquetas.",
      blocked: true,
      wasModified: true,
      teacherMessage: "Contenido no pedagógico o estigmatizante detectado en la respuesta.",
      detectedCategories: Array.from(detectedCategoriesSet),
    };
  }

  return {
    safeText,
    blocked: false,
    wasModified,
    detectedCategories: Array.from(detectedCategoriesSet),
  };
}
