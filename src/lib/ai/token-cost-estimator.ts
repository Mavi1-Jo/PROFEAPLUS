import type { AiProviderId, AiOperationName } from "./provider-gateway";

/**
 * Estimates tokens from text based on a simple heuristic (4 chars per token).
 * This is an approximation and should not be used for exact billing.
 */
export function estimateTokensFromText(text: string | null | undefined): number {
  if (!text || text.trim() === "") return 0;
  return Math.ceil(text.length / 4);
}

/**
 * Pricing rates per million tokens. (Estimates for Gemini 1.5/2.5 Flash range)
 */
const PRICING_RATES: Record<string, { inputPer1M: number; outputPer1M: number }> = {
  "gemini-2.5-flash": { inputPer1M: 0.075, outputPer1M: 0.3 }, // Current approx Gemini flash prices
  "gemini-1.5-flash": { inputPer1M: 0.075, outputPer1M: 0.3 },
  "default": { inputPer1M: 0.1, outputPer1M: 0.5 },
};

/**
 * Estimates the USD cost of an AI request based on token counts.
 */
export function estimateAiRequestCostUsd(
  inputTokens: number,
  outputTokens: number,
  options: { provider: AiProviderId; model?: string; operation?: AiOperationName }
): number {
  if (inputTokens < 0) inputTokens = 0;
  if (outputTokens < 0) outputTokens = 0;

  let rate = PRICING_RATES[options.model || "default"];
  if (!rate) {
    rate = PRICING_RATES["default"];
  }

  const inputCost = (inputTokens / 1_000_000) * rate.inputPer1M;
  const outputCost = (outputTokens / 1_000_000) * rate.outputPer1M;

  return inputCost + outputCost;
}
