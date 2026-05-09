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
} as const;

export const USER_TEXT_TOO_LONG =
  "El texto es demasiado extenso para guardarlo de forma segura. Resume el contenido y vuelve a intentarlo.";

/** Truncate AI-generated text to max length (silent). */
export function limitText(text: string, max: number): string {
  return text.length <= max ? text : text.slice(0, max);
}

/** Validate user-entered text. Throws if over limit. Accepts null/undefined safely. */
export function assertTextWithinLimit(text: string | null | undefined, max: number): void {
  if (text && text.length > max) throw new Error(USER_TEXT_TOO_LONG);
}

/** Truncate an array of objects to maxItems (for AI-generated arrays). */
export function compactArray<T>(items: T[], maxItems: number): T[] {
  return items.length <= maxItems ? items : items.slice(0, maxItems);
}
