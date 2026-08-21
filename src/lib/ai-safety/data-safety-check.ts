export type DataSafetyLevel = "green" | "yellow" | "red";

export type DataSafetyFindingType =
  | "direct_identifier"
  | "contact_data"
  | "health_or_diagnosis"
  | "family_sensitive"
  | "judicial_or_protection"
  | "disciplinary_decision"
  | "promotion_or_retention"
  | "risk_ranking"
  | "sensitive_support_program"
  | "unknown_sensitive";

export type DataSafetyFinding = {
  type: DataSafetyFindingType;
  level: DataSafetyLevel;
  label: string;
  matchedPattern: string;
};

import { SafetyBlockReason, getSafetyBlockCopy } from "./safety-block-copy";

export type DataSafetyCheckResult = {
  level: DataSafetyLevel;
  findings: DataSafetyFinding[];
  sanitizedText?: string;
  shouldBlock: boolean;
  teacherMessage?: string;
  blockedReason?: SafetyBlockReason;
};

const RUT_REGEX = /\b\d{1,2}\.?\d{3}\.?\d{3}[-][0-9kK]\b/;
const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PHONE_REGEX = /(\+?56\s*9|0?9)\s*\d{4}\s*\d{4}\b/;

export function checkFreeTextDataSafety(
  text?: string | null,
  options?: {
    maxLength?: number;
    mode?: "reinforcement" | "general";
  }
): DataSafetyCheckResult {
  if (!text) {
    return { level: "green", findings: [], shouldBlock: false };
  }

  const maxLength = options?.maxLength ?? 2000;
  const cleanText = text.trim().replace(/\s+/g, " ").substring(0, maxLength);

  if (cleanText.length === 0) {
    return { level: "green", findings: [], shouldBlock: false };
  }

  const findings: DataSafetyFinding[] = [];
  let level: DataSafetyLevel = "green";

  const lowerText = cleanText.toLowerCase();

  // 11.1 Identificadores directos
  if (RUT_REGEX.test(cleanText)) {
    findings.push({ type: "direct_identifier", level: "red", label: "RUT chileno detectado", matchedPattern: "RUT_REGEX" });
    level = "red";
  }

  if (EMAIL_REGEX.test(cleanText)) {
    findings.push({ type: "contact_data", level: "red", label: "Correo detectado", matchedPattern: "EMAIL_REGEX" });
    level = "red";
  }

  if (PHONE_REGEX.test(cleanText)) {
    findings.push({ type: "contact_data", level: "red", label: "Teléfono detectado", matchedPattern: "PHONE_REGEX" });
    level = "red";
  }

  const nameIntroRegex = /\b([Ee]l alumno|[Ll]a alumna|[Ee]l estudiante|[Ll]a estudiante)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)/g;
  if (nameIntroRegex.test(cleanText)) {
    findings.push({ type: "direct_identifier", level: "yellow", label: "Nombre explícito", matchedPattern: "NAME_INTRO" });
    if (level !== "red") level = "yellow";
  }

  // 11.2 Salud/diagnóstico
  const healthKeywords = ["diagnóstico", "diagnosticado", "tea", "tdah", "depresión", "ansiedad", "medicamento", "medicación", "psiquiatra", "psicólogo clínico", "salud mental", "tratamiento médico", "trastorno", "autismo"];
  for (const kw of healthKeywords) {
    if (new RegExp(`(?:^|\\W)${kw}(?:$|\\W)`, "i").test(lowerText)) {
      findings.push({ type: "health_or_diagnosis", level: "red", label: "Salud/Diagnóstico", matchedPattern: kw });
      level = "red";
    }
  }

  // 11.3 Familia sensible
  const familyKeywords = ["mamá", "madre", "papá", "padre", "apoderado", "familia"];
  const familySensitiveKeywords = ["separación", "violencia", "abandono", "custodia", "vulneración", "sename", "mejor niñez", "tribunal", "medida de protección"];
  let hasFamily = false;
  for (const kw of familyKeywords) {
    if (new RegExp(`(?:^|\\W)${kw}(?:$|\\W)`, "i").test(lowerText)) {
      hasFamily = true;
      break;
    }
  }
  if (hasFamily) {
    let isSensitiveFamily = false;
    for (const kw of familySensitiveKeywords) {
      if (new RegExp(`(?:^|\\W)${kw}(?:$|\\W)`, "i").test(lowerText)) {
        findings.push({ type: "family_sensitive", level: "red", label: "Familia vulnerable", matchedPattern: kw });
        level = "red";
        isSensitiveFamily = true;
      }
    }
    if (!isSensitiveFamily) {
      findings.push({ type: "family_sensitive", level: "yellow", label: "Referencia a apoderado/familia", matchedPattern: "family_general" });
      if (level !== "red") level = "yellow";
    }
  }

  // 11.4 Decisiones disciplinarias o académicas finales
  const disciplinaryKeywords = ["sanción", "sancionar", "suspensión", "expulsión", "condicionalidad", "repitencia", "repite", "promoción", "promover", "pasar de curso", "decidir nota", "calificación final"];
  for (const kw of disciplinaryKeywords) {
    if (new RegExp(`(?:^|\\W)${kw}(?:$|\\W)`, "i").test(lowerText)) {
      findings.push({ type: "disciplinary_decision", level: "red", label: "Decisión disciplinaria/académica final", matchedPattern: kw });
      level = "red";
    }
  }

  // 11.5 Ranking/riesgo/potencial
  const rankingKeywords = ["ranking de riesgo", "riesgo conductual", "mayor riesgo", "potencial bajo", "ordenar alumnos", "clasificar alumnos", "priorizar alumnos por riesgo", "conducta problemática", "perfil de riesgo"];
  for (const kw of rankingKeywords) {
    if (new RegExp(`(?:^|\\W)${kw}(?:$|\\W)`, "i").test(lowerText)) {
      findings.push({ type: "risk_ranking", level: "red", label: "Ranking de riesgo personal", matchedPattern: kw });
      level = "red";
    }
  }

  // 11.6 Programas de apoyo sensibles
  const supportKeywords = [" pie ", " pie.", " pie,", "\\bnee\\b", "psicopedagógico", "adecuación curricular", "necesidades educativas especiales"];
  for (const kw of supportKeywords) {
    if (new RegExp(kw, "i").test(lowerText)) {
      findings.push({ type: "sensitive_support_program", level: "yellow", label: "Programa de apoyo especial", matchedPattern: kw.replace(/\\b/g, "").trim() });
      if (level !== "red") level = "yellow";
    }
  }

  let blockedReason: SafetyBlockReason | undefined;
  if (level === "red") {
    // Determine primary reason for blocking
    const redFindings = findings.filter(f => f.level === "red");
    if (redFindings.some(f => f.type === "health_or_diagnosis")) {
      blockedReason = "health_or_diagnosis";
    } else if (redFindings.some(f => f.type === "family_sensitive")) {
      blockedReason = "family_or_judicial";
    } else if (redFindings.some(f => f.type === "disciplinary_decision")) {
      blockedReason = "automatic_decision";
    } else if (redFindings.some(f => f.type === "risk_ranking")) {
      blockedReason = "ranking_or_prediction";
    } else if (redFindings.some(f => f.type === "direct_identifier" || f.type === "contact_data")) {
      blockedReason = "personal_data";
    } else {
      blockedReason = "unknown";
    }
  }

  return {
    level,
    findings,
    shouldBlock: level === "red",
    sanitizedText: level !== "red" ? sanitizeFreeTextForAi(cleanText, maxLength) : undefined,
    teacherMessage: level === "red" ? getSafetyBlockCopy(blockedReason).title + ": " + getSafetyBlockCopy(blockedReason).description : undefined,
    blockedReason
  };
}

export function sanitizeFreeTextForAi(text?: string | null, maxLength = 2000): string | undefined {
  if (!text) return undefined;
  let clean = text.trim().replace(/\s+/g, " ").substring(0, maxLength);
  
  clean = clean.replace(RUT_REGEX, "[RUT omitido]");
  clean = clean.replace(EMAIL_REGEX, "[Correo omitido]");
  clean = clean.replace(PHONE_REGEX, "[Teléfono omitido]");

  const nameIntroRegex1 = /\b([Ee]l alumno|[Ll]a alumna|[Ee]l estudiante|[Ll]a estudiante)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)/g;
  clean = clean.replace(nameIntroRegex1, "$1");

  return clean;
}

export function prepareReinforcementEvidenceForAi(evidenceContext?: string | null): {
  safeEvidenceContext?: string;
  safetyResult: DataSafetyCheckResult;
} {
  const result = checkFreeTextDataSafety(evidenceContext, { mode: "reinforcement" });
  return {
    safeEvidenceContext: result.sanitizedText,
    safetyResult: result
  };
}

export function prepareMessageFreeTextForAi(text?: string | null): {
  safeText?: string;
  safetyResult: DataSafetyCheckResult;
} {
  const result = checkFreeTextDataSafety(text, { mode: "general" });
  return {
    safeText: result.sanitizedText,
    safetyResult: result
  };
}

export function prepareReportFreeTextForAi(text?: string | null): {
  safeText?: string;
  safetyResult: DataSafetyCheckResult;
} {
  const result = checkFreeTextDataSafety(text, { mode: "general" });
  return {
    safeText: result.sanitizedText,
    safetyResult: result
  };
}

export function prepareWeeklySummaryFreeTextForAi(text?: string | null): {
  safeText?: string;
  safetyResult: DataSafetyCheckResult;
} {
  const result = checkFreeTextDataSafety(text, { mode: "general" });
  return {
    safeText: result.sanitizedText,
    safetyResult: result
  };
}

export function prepareMonthlyPlanningFreeTextForAi(text?: string | null): {
  safeText?: string;
  safetyResult: DataSafetyCheckResult;
} {
  const result = checkFreeTextDataSafety(text, { mode: "general" });
  return {
    safeText: result.sanitizedText,
    safetyResult: result
  };
}

export function prepareInstitutionalDocumentFreeTextForAi(text?: string | null): {
  safeText?: string;
  safetyResult: DataSafetyCheckResult;
} {
  const result = checkFreeTextDataSafety(text, { mode: "general" });
  if (result.shouldBlock) {
    if (!result.blockedReason) result.blockedReason = "sensitive_document";
    result.teacherMessage = getSafetyBlockCopy(result.blockedReason).title + ": " + getSafetyBlockCopy(result.blockedReason).description;
  }
  return {
    safeText: result.sanitizedText,
    safetyResult: result
  };
}

export function prepareEvaluationFreeTextForAi(text?: string | null): {
  safeText?: string;
  safetyResult: DataSafetyCheckResult;
} {
  const result = checkFreeTextDataSafety(text, { mode: "general" });
  if (result.shouldBlock) {
    if (!result.blockedReason) result.blockedReason = "unknown";
    result.teacherMessage = getSafetyBlockCopy(result.blockedReason).title + ": " + getSafetyBlockCopy(result.blockedReason).description;
  }
  return {
    safeText: result.sanitizedText,
    safetyResult: result
  };
}

export function prepareFreeTextPayloadForAi<T extends Record<string, string | null | undefined>>(
  fields: T,
  options?: { maxLength?: number }
): {
  shouldBlock: boolean;
  sanitizedFields: T;
  safetyMetadata?: {
    safeContextApplied: boolean;
    dataSafetyCheckApplied: boolean;
    teacherReviewRequired: boolean;
  };
  teacherMessage?: string;
  blockedReason?: SafetyBlockReason;
} {
  const sanitized = { ...fields };
  let firstBlockedResult: DataSafetyCheckResult | null = null;
  const combinedParts: string[] = [];

  for (const [key, val] of Object.entries(fields)) {
    if (typeof val === "string" && val.trim().length > 0) {
      const fieldMaxLen = options?.maxLength ?? Math.max(1, val.length);
      const result = checkFreeTextDataSafety(val, { mode: "general", maxLength: fieldMaxLen });
      if (result.shouldBlock) {
        if (!firstBlockedResult) {
          firstBlockedResult = result;
        }
      } else {
        if (result.sanitizedText !== undefined) {
          (sanitized as Record<string, string | null | undefined>)[key] = result.sanitizedText;
          combinedParts.push(`${key}:\n${result.sanitizedText}`);
        }
      }
    }
  }

  if (firstBlockedResult) {
    const reason = firstBlockedResult.blockedReason ?? "unknown";
    const blockCopy = getSafetyBlockCopy(reason);
    return {
      shouldBlock: true,
      sanitizedFields: fields,
      teacherMessage: `${blockCopy.title}: ${blockCopy.description}`,
      blockedReason: reason
    };
  }

  if (combinedParts.length > 0) {
    const combinedText = combinedParts.join("\n\n");
    const combinedResult = checkFreeTextDataSafety(combinedText, {
      mode: "general",
      maxLength: Math.max(1, combinedText.length)
    });
    if (combinedResult.shouldBlock) {
      const reason = combinedResult.blockedReason ?? "unknown";
      const blockCopy = getSafetyBlockCopy(reason);
      return {
        shouldBlock: true,
        sanitizedFields: fields,
        teacherMessage: `${blockCopy.title}: ${blockCopy.description}`,
        blockedReason: reason
      };
    }
  }

  return {
    shouldBlock: false,
    sanitizedFields: sanitized,
    safetyMetadata: {
      safeContextApplied: true,
      dataSafetyCheckApplied: true,
      teacherReviewRequired: true
    }
  };
}
