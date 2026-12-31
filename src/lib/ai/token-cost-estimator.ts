export type TokenMeasurementSource = "PROVIDER_MEASURED" | "LOCALLY_ESTIMATED" | "UNKNOWN";
export type CostEstimateStatus = "CONFIGURED_PRICE_ESTIMATE" | "PROVIDER_REPORTED" | "UNKNOWN";

export interface AiCostProvenance {
  readonly costBasisId: string;
  readonly costBasisSource: string;
  readonly costBasisVersion: string;
  readonly costBasisRateClass: string;
  readonly costEstimateStatus: CostEstimateStatus;
  readonly effectiveUntil?: string;
  readonly retrievedAt?: string;
  readonly currency?: string;
}

export function hasKnownPricingRate(model?: string): boolean {
  if (!model) return false;
  return Object.prototype.hasOwnProperty.call(PRICING_RATES, model) && model !== "default";
}

export function getAiCostProvenance(model?: string): AiCostProvenance {
  const modelKey = model || "gemini-3.6-flash";
  const known = hasKnownPricingRate(modelKey);
  return {
    costBasisId: `rates:${modelKey}:standard_paid`,
    costBasisSource: "https://ai.google.dev/gemini-api/docs/pricing",
    costBasisVersion: "2026-08-20",
    costBasisRateClass: "standard_paid",
    costEstimateStatus: known ? "CONFIGURED_PRICE_ESTIMATE" : "UNKNOWN",
    effectiveUntil: "2026-12-31",
    retrievedAt: "2026-09-05",
    currency: "USD",
  };
}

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
 * Standard introductory paid-tier pricing through 2026-12-31.
 */
export const PRICING_RATES: Record<string, { inputPer1M: number; cachedInputPer1M?: number; outputPer1M: number }> = {
  // Current 3.x family (Standard / Introductory pricing through 2026-12-31)
  "gemini-3.5-flash-lite": { inputPer1M: 0.30, cachedInputPer1M: 0.03, outputPer1M: 2.50 },
  "gemini-3.6-flash": { inputPer1M: 0.75, cachedInputPer1M: 0.075, outputPer1M: 3.75 }, // Introductory through 2026-12-31
  "gemini-3.7-flash": { inputPer1M: 0.75, cachedInputPer1M: 0.075, outputPer1M: 3.75 }, // Introductory through 2026-12-31
  // Historical & Multi-model canonical catalog lookup entries
  // PROFEA-964: gemini-2.5-* y deepseek-r1 segun el catalogo del AI Gateway (2026-12-22, tramo base).
  "gemini-2.5-flash": { inputPer1M: 0.30, cachedInputPer1M: 0.03, outputPer1M: 2.50 },
  "gemini-2.5-pro": { inputPer1M: 1.25, cachedInputPer1M: 0.125, outputPer1M: 10.00 },
  "gemini-1.5-flash": { inputPer1M: 0.075, cachedInputPer1M: 0.01875, outputPer1M: 0.3 },
  "gpt-4o": { inputPer1M: 2.50, cachedInputPer1M: 1.25, outputPer1M: 10.00 },
  "gpt-4o-mini": { inputPer1M: 0.15, cachedInputPer1M: 0.075, outputPer1M: 0.60 },
  "claude-3-5-sonnet": { inputPer1M: 3.00, cachedInputPer1M: 0.30, outputPer1M: 15.00 },
  "claude-3-5-haiku": { inputPer1M: 0.80, cachedInputPer1M: 0.08, outputPer1M: 4.00 },
  "deepseek-chat": { inputPer1M: 0.14, cachedInputPer1M: 0.014, outputPer1M: 0.28 },
  "deepseek-r1": { inputPer1M: 1.35, cachedInputPer1M: 1.35, outputPer1M: 5.40 },
  "default": { inputPer1M: 0.1, cachedInputPer1M: 0.025, outputPer1M: 0.5 },
};

/**
 * PROFEA-964: el precio introductorio termina el 2026-12-31. Desde el 2027-01-01 (UTC) rigen estos
 * (pagina de precios de Google Cloud, consultada el 2026-12-30).
 */
const RATES_FROM_2027: Partial<typeof PRICING_RATES> = {
  "gemini-3.6-flash": { inputPer1M: 1.50, cachedInputPer1M: 0.15, outputPer1M: 7.50 },
  "gemini-3.7-flash": { inputPer1M: 1.50, cachedInputPer1M: 0.15, outputPer1M: 7.50 },
};
const RATE_CHANGE_2027_MS = Date.UTC(2027, 0, 1);

/**
 * Estimates the USD cost of an AI request based on token counts.
 * Correctly accounts for cached input tokens (promptTokenCount includes cachedContentTokenCount)
 * and billable output tokens (candidatesTokenCount + thoughtsTokenCount).
 */
export function estimateAiRequestCostUsd(
  inputTokens: number,
  outputTokens: number,
  options: { provider: string; model?: string; operation?: string; cachedInputTokens?: number; reasoningTokens?: number }
): number {
  if (inputTokens < 0) inputTokens = 0;
  if (outputTokens < 0) outputTokens = 0;
  const reasoningTokens = Math.max(0, options.reasoningTokens || 0);

  const cachedTokens = Math.max(0, Math.min(options.cachedInputTokens || 0, inputTokens));
  const uncachedInputTokens = Math.max(0, inputTokens - cachedTokens);

  const modelKey = options.model || "default";
  let rate = (Date.now() >= RATE_CHANGE_2027_MS ? RATES_FROM_2027[modelKey] : undefined) ?? PRICING_RATES[modelKey];
  if (!rate) {
    rate = PRICING_RATES["default"];
  }

  const cachedRate = rate.cachedInputPer1M ?? (rate.inputPer1M * 0.1);

  const uncachedInputCost = (uncachedInputTokens / 1_000_000) * rate.inputPer1M;
  const cachedInputCost = (cachedTokens / 1_000_000) * cachedRate;
  const billableOutputTokens = outputTokens + reasoningTokens;
  const outputCost = (billableOutputTokens / 1_000_000) * rate.outputPer1M;

  return uncachedInputCost + cachedInputCost + outputCost;
}
