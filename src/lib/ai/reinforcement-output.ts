/**
 * PROFEA-721: strict parsing of the reinforcement suggestion produced by the AI.
 * An invalid, truncated or incomplete response must never be persisted as a successful
 * `source_type: "ai"` suggestion (no fallback to `{}` + default title).
 */
export interface ReinforcementAiOutput {
  title: string;
  summary: string;
  ai_narrative: string;
  suggested_actions: Array<{ action: string; description: string }>;
}

export class ReinforcementAiOutputError extends Error {
  readonly code = "REINFORCEMENT_AI_OUTPUT_INVALID";
  constructor() {
    super("La IA devolvió una respuesta inválida o incompleta. No se guardó ninguna sugerencia; intenta de nuevo.");
    this.name = "ReinforcementAiOutputError";
  }
}

function extractJsonCandidate(raw: string): string {
  const trimmed = raw.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fence ? fence[1].trim() : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  return start !== -1 && end > start ? candidate.slice(start, end + 1) : candidate;
}

const isNonEmptyString = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

export function parseReinforcementAiOutput(text: string | null | undefined): ReinforcementAiOutput {
  let value: unknown;
  try {
    value = JSON.parse(extractJsonCandidate(text ?? ""));
  } catch {
    throw new ReinforcementAiOutputError();
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new ReinforcementAiOutputError();
  const o = value as Record<string, unknown>;
  if (!isNonEmptyString(o.title) || !isNonEmptyString(o.summary) || !isNonEmptyString(o.ai_narrative)) {
    throw new ReinforcementAiOutputError();
  }
  if (!Array.isArray(o.suggested_actions)) throw new ReinforcementAiOutputError();
  const actions: Array<{ action: string; description: string }> = [];
  for (const item of o.suggested_actions) {
    if (typeof item !== "object" || item === null) throw new ReinforcementAiOutputError();
    const a = item as Record<string, unknown>;
    if (!isNonEmptyString(a.action) || !isNonEmptyString(a.description)) throw new ReinforcementAiOutputError();
    actions.push({ action: a.action, description: a.description });
  }
  return { title: o.title.trim(), summary: o.summary, ai_narrative: o.ai_narrative, suggested_actions: actions };
}
