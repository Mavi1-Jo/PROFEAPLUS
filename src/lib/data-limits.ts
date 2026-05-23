export const DATA_LIMITS = {
  institutionalDocumentContent: 10_000,
  institutionalDocumentTeacherNotes: 1_500,
  qualityCheckOriginalText: 5_000,
  qualityCheckImprovedText: 5_000,
  qualityCheckContextText: 2_000,
  qualityCheckFindingsCount: 5,
  qualityCheckSuggestionsCount: 5,
  reinforcementSummary: 1_000,
  reinforcementNarrative: 1_500,
  reinforcementActionsCount: 8,
  gradebookEvidenceText: 3_000,
  gradebookTeacherFeedback: 1_000,
  messageOutputText: 2_000,
  resourceContentText: 2_000,
  weeklySummaryNarrative: 2_000,
  questionText: 1_000,
  questionExplanation: 1_000,
  studentMemoryJson: 2_000,
  // Planificación mensual (PROMPT 14.1)
  monthlyPlanningDocumentText: 8_000,
  monthlyPlanningGeneralObjective: 1_500,
  monthlyPlanningWeekField: 2_000,
  monthlyPlanningTeacherNotes: 2_000,
  monthlyPlanningMaterialText: 10_000,
} as const;

export const USER_TEXT_TOO_LONG =
  "El texto es demasiado extenso para guardarlo de forma segura. Resume el contenido y vuelve a intentarlo.";

const AI_TRUNCATION_SUFFIX =
  "\n\n[Contenido acortado automáticamente. Revisa el texto antes de aprobarlo o usarlo.]";

export const AI_TRUNCATION_MARKER = "[Contenido acortado automáticamente.";

/** Truncate AI-generated text to max length (silent, no suffix). */
export function limitText(text: string, max: number): string {
  return text.length <= max ? text : text.slice(0, max);
}

export type TextLimitInfo = {
  value: string;
  wasLimited: boolean;
  originalLength: number;
  finalLength: number;
  maxLength: number;
};

/**
 * Truncate AI-generated text with visible suffix so the teacher knows the content was shortened.
 * Returns metadata about whether truncation happened.
 */
export function limitTextWithInfo(text: string | null | undefined, max: number): TextLimitInfo {
  const raw = typeof text === "string" ? text.trim() : "";
  const originalLength = raw.length;

  if (originalLength <= max) {
    return { value: raw, wasLimited: false, originalLength, finalLength: originalLength, maxLength: max };
  }

  const safeMax = Math.max(0, max - AI_TRUNCATION_SUFFIX.length);
  const value = `${raw.slice(0, safeMax).trim()}${AI_TRUNCATION_SUFFIX}`;

  return { value, wasLimited: true, originalLength, finalLength: value.length, maxLength: max };
}

/** Validate user-entered text. Throws if over limit. Accepts null/undefined safely. */
export function assertTextWithinLimit(text: string | null | undefined, max: number): void {
  if (text && text.length > max) throw new Error(USER_TEXT_TOO_LONG);
}

/** Truncate an array of objects to maxItems (for AI-generated arrays). */
export function compactArray<T>(items: T[], maxItems: number): T[] {
  return items.length <= maxItems ? items : items.slice(0, maxItems);
}

/** Build a metadata notice for a single limited field. Returns null if no truncation occurred. */
export function buildLimitNoticeMetadata(info: TextLimitInfo, field: string) {
  if (!info.wasLimited) return null;
  return {
    field,
    wasLimited: true,
    originalLength: info.originalLength,
    finalLength: info.finalLength,
    maxLength: info.maxLength,
    message: "Contenido IA acortado automáticamente para mantener buen rendimiento.",
  };
}

/** Merge storage limit notices into an existing metadata object. */
export function mergeLimitNotices(
  metadata: Record<string, unknown> | null | undefined,
  notices: Array<ReturnType<typeof buildLimitNoticeMetadata>>
): Record<string, unknown> {
  const cleanNotices = notices.filter(Boolean);
  if (cleanNotices.length === 0) return metadata ?? {};
  return {
    ...(metadata ?? {}),
    storageLimits: { applied: true, notices: cleanNotices },
  };
}

/** Check if a metadata object contains storage limit notices (used in UI components). */
export function hasStorageLimitNotice(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== "object") return false;
  const maybe = metadata as { storageLimits?: { applied?: boolean } };
  return maybe.storageLimits?.applied === true;
}
