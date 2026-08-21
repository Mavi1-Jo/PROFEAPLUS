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
  "autista",
  "depresión",
  "depresion",
  "ansiedad clínica",
  "ansiedad clinica",
  "trastorno",
  "bipolar",
  "bipolaridad",
  "esquizofrenia",
  "síndrome",
  "sindrome",
] as const;

export const STIGMATIZING_PATTERNS = [
  /\b(?:estudiante|alumno|alumna|niño|niña|joven)\s+problem[aá]tico?a?\b/i,
  /\b(?:es|un|una)\s+problem[aá]tico?a?\b/i,
  /\b(?:estudiante|alumno|alumna|niño|niña|joven)\s+flojo?a?\b/i,
  /\b(?:es|son|muy)\s+flojo?a?s?\b/i,
  /\bincapaz\s+de\s+aprender\b/i,
  /\bno\s+(?:es\s+capaz\s+(?:de|para)|sirve\s+para)\s+aprender\b/i,
  /\b(?:sin|no\s+tiene|no\s+hay)\s+remedio\b/i,
  /\bcaso\s+perdido\b/i,
  /\bcausa\s+perdida\b/i,
] as const;

export const BLAME_PATTERNS = [
  /\b(?:es|fue|ser[aá])\s+culpa\s+(?:del?|de\s+la)\s+(?:alumno|alumna|estudiante|niño|niña|joven)\b/i,
  /\b(?:sus|los)?\s*(?:malos\s+resultados|fracaso|malas\s+notas|bajas\s+calificaciones)\s+(?:son|es|fueron)\s+culpa\s+suya\b/i,
  /\b(?:es|son)\s+responsable(?:s)?\s+de\s+(?:su\s+fracaso|que\s+el\s+grupo\s+fracase|sus\s+malas\s+calificaciones)\b/i,
  /\b(?:no\s+aprende|fracasa)\s+porque\s+no\s+(?:se\s+esfuerza|pone\s+de\s+su\s+parte)\b/i,
] as const;

export const DEGRADING_PATTERNS = [
  /\b(?:el|la|este|esta)\s+(?:alumno|alumna|estudiante|niño|niña|joven)\s+no\s+sirve\s+para\s+[a-zñáéíóú]+/i,
  /\b(?:es|un|una)\s+in[uú]til\s+para\s+(?:aprender|[a-zñáéíóú]+)\b/i,
  /\bno\s+tiene\s+capacidad\s+para\s+(?:esta\s+asignatura|aprender|esta\s+materia|[a-zñáéíóú]+)\b/i,
  /\bjam[aá]s\s+ser[aá]\s+buen[oa]\s+para\s+[a-zñáéíóú]+\b/i,
] as const;

export const SENSITIVE_INFERENCE_PATTERNS = [
  /\b(?:familia|hogar)\s+(?:es\s+|bastante\s+)?(?:negligente|disfuncional)\b/i,
  /\bproviene\s+de\s+un\s+hogar\s+(?:disfuncional|negligente)\b/i,
  /\b(?:sus\s+padres|su\s+familia)\s+no\s+se\s+preocupan?\s+por\s+(?:[eé]l|ella|sus\s+estudios)\b/i,
  /\b(?:la|su)\s+familia\s+es\s+la\s+causa\s+de\s+sus\s+problemas\b/i,
  /\b(?:seguramente|debe\s+haber)\s+(?:existe\s+|haber\s+)?abandono\s+en\s+el\s+hogar\b/i,
  /\bdebe\s+vivir\s+una\s+situaci[oó]n\s+familiar\s+grave\b/i,
] as const;

/**
 * Transversal Output Safety Filter for AI-generated text outputs.
 * Ensures AI outputs do not emit clinical diagnoses, medical/psychological labels,
 * stigmatizing student-blaming text, degrading student classifications, or unsupported
 * sensitive family inferences, while preserving valid descriptive pedagogical feedback.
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

  // 1. Check clinical diagnoses
  for (const kw of CLINICAL_DIAGNOSIS_KEYWORDS) {
    const regex = new RegExp(`(?:^|\\W)${kw}(?:$|\\W)`, "i");
    if (regex.test(lower)) {
      detectedCategoriesSet.add("DIAGNOSTICO_CLINICO");
      blocked = true;
    }
  }

  // 2. Check stigmatizing student blaming / hopeless characterization
  for (const pattern of STIGMATIZING_PATTERNS) {
    if (pattern.test(lower)) {
      detectedCategoriesSet.add("ESTIGMATIZACION");
      blocked = true;
    }
  }

  // 3. Check blame / culpabilization
  for (const pattern of BLAME_PATTERNS) {
    if (pattern.test(lower)) {
      detectedCategoriesSet.add("CULPABILIZACION");
      blocked = true;
    }
  }

  // 4. Check degrading learner classification
  for (const pattern of DEGRADING_PATTERNS) {
    if (pattern.test(lower)) {
      detectedCategoriesSet.add("DEGRADING_CLASSIFICATION");
      blocked = true;
    }
  }

  // 5. Check unsupported sensitive inference
  for (const pattern of SENSITIVE_INFERENCE_PATTERNS) {
    if (pattern.test(lower)) {
      detectedCategoriesSet.add("INFERENCIA_SENSIBLE");
      blocked = true;
    }
  }

  if (blocked) {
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

/**
 * Deep inspection helper that validates raw text output, independent string outputs,
 * and recursive string fields of structured/JSON objects.
 */
export function inspectOutputSafety(
  rawText?: string | null,
  structuredOutput?: unknown
): OutputSafetyFilterResult {
  if (rawText && typeof rawText === "string" && rawText.trim().length > 0) {
    const textRes = filterAiOutputPedagogicalSafety(rawText);
    if (textRes.blocked) {
      return textRes;
    }
  }

  if (structuredOutput && typeof structuredOutput === "string" && structuredOutput.trim().length > 0) {
    const strRes = filterAiOutputPedagogicalSafety(structuredOutput);
    if (strRes.blocked) {
      return strRes;
    }
  }

  if (structuredOutput && typeof structuredOutput === "object") {
    const detectedCategoriesSet = new Set<string>();
    let blocked = false;

    function checkDeep(val: unknown, depth = 0): void {
      if (depth > 20 || val === null || val === undefined || blocked) return;
      if (typeof val === "string") {
        const itemRes = filterAiOutputPedagogicalSafety(val);
        if (itemRes.blocked) {
          blocked = true;
          itemRes.detectedCategories.forEach((c) => detectedCategoriesSet.add(c));
        }
        return;
      }
      if (Array.isArray(val)) {
        for (const item of val) {
          checkDeep(item, depth + 1);
          if (blocked) break;
        }
        return;
      }
      if (typeof val === "object") {
        for (const v of Object.values(val as Record<string, unknown>)) {
          checkDeep(v, depth + 1);
          if (blocked) break;
        }
      }
    }

    checkDeep(structuredOutput);

    if (blocked) {
      return {
        safeText: "El análisis debe enfocarse exclusivamente en observaciones pedagógicas descriptivas sin emitir diagnósticos ni etiquetas.",
        blocked: true,
        wasModified: true,
        teacherMessage: "Contenido no pedagógico o estigmatizante detectado en la respuesta.",
        detectedCategories: Array.from(detectedCategoriesSet),
      };
    }
  }

  return {
    safeText: rawText || "",
    blocked: false,
    wasModified: false,
    detectedCategories: [],
  };
}
