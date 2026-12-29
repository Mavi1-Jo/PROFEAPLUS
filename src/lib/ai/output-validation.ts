/**
 * PROFEA-673: una respuesta de la IA vacía, cortada o incompleta no se guarda ni cuenta como uso.
 * Estas funciones lanzan dentro de la operación, antes de escribir, para que el cupo no se descuente.
 */
export const AI_OUTPUT_INVALID_MESSAGE =
  "La IA devolvió una respuesta inválida o incompleta. No se guardó nada; intenta de nuevo.";

export class AiOutputError extends Error {
  readonly code = "AI_OUTPUT_INVALID";
  constructor() {
    super(AI_OUTPUT_INVALID_MESSAGE);
    this.name = "AiOutputError";
  }
}

/** JSON con un objeto en la raíz; acepta que venga envuelto en un bloque de código. */
export function parseAiObject(text: string | null | undefined): Record<string, unknown> {
  const trimmed = (text ?? "").trim();
  const fence = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);

  let value: unknown;
  try {
    value = JSON.parse(fence ? fence[1] : trimmed);
  } catch {
    throw new AiOutputError();
  }

  return requireAiObject(value);
}

/** Exige un objeto (ni lista, ni texto suelto, ni nulo). */
export function requireAiObject(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new AiOutputError();
  return value as Record<string, unknown>;
}

export function isNonEmptyText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/** Exige que cada campo indicado sea un texto con contenido. */
export function requireAiText(output: Record<string, unknown>, ...fields: string[]): void {
  if (!fields.every((field) => isNonEmptyText(output[field]))) throw new AiOutputError();
}

/** Exige que la respuesta traiga al menos uno de los campos esperados. */
export function requireAiAnyField(output: Record<string, unknown>, ...fields: string[]): void {
  if (!fields.some((field) => field in output)) throw new AiOutputError();
}

/** Texto de una respuesta de IA, en las formas que devuelven la orquestación y el gateway. */
export function aiResponseText(response: unknown): string | undefined {
  if (typeof response === "string") return response;
  const { result, text } = (response ?? {}) as { result?: { text?: string } | string; text?: string };
  if (typeof result === "string") return result;
  return result?.text ?? text;
}
