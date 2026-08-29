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
 * Pricing rates per million tokens in USD.
 * Preserves historical lookup entries and defines current 3.x models.
 */
const PRICING_RATES: Record<string, { inputPer1M: number; outputPer1M: number }> = {
  // Current 3.x family (Standard / Introductory pricing through 2026-12-31)
  "gemini-3.5-flash-lite": { inputPer1M: 0.30, outputPer1M: 2.50 },
  "gemini-3.6-flash": { inputPer1M: 0.75, outputPer1M: 3.75 }, // Introductory through 2026-12-31
  "gemini-3.7-flash": { inputPer1M: 0.75, outputPer1M: 3.75 }, // Introductory through 2026-12-31
  // Historical lookup entries for past usage metrics
  "gemini-2.5-flash": { inputPer1M: 0.075, outputPer1M: 0.3 },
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
