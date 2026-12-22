import { describe, expect, it } from "vitest";
import { estimateAiRequestCostUsd, PRICING_RATES } from "@/lib/ai/token-cost-estimator";

/**
 * PROFEA-964 -- las tarifas de la tabla coinciden con lo que cobra el AI Gateway.
 * Referencia: catalogo publico del Gateway consultado el 2026-12-22
 * (USD por millon de tokens, tramo base).
 */
const GATEWAY_PRICES: Record<string, { inputPer1M: number; cachedInputPer1M: number; outputPer1M: number }> = {
  "gemini-2.5-flash": { inputPer1M: 0.3, cachedInputPer1M: 0.03, outputPer1M: 2.5 },
  "gemini-2.5-pro": { inputPer1M: 1.25, cachedInputPer1M: 0.125, outputPer1M: 10 },
  "gemini-3.5-flash-lite": { inputPer1M: 0.3, cachedInputPer1M: 0.03, outputPer1M: 2.5 },
  "gemini-3.6-flash": { inputPer1M: 0.75, cachedInputPer1M: 0.075, outputPer1M: 3.75 },
  "gemini-3.7-flash": { inputPer1M: 0.75, cachedInputPer1M: 0.075, outputPer1M: 3.75 },
  "gpt-4o": { inputPer1M: 2.5, cachedInputPer1M: 1.25, outputPer1M: 10 },
  "gpt-4o-mini": { inputPer1M: 0.15, cachedInputPer1M: 0.075, outputPer1M: 0.6 },
  // El catalogo no publica tarifa de cache para este modelo: se cobra como entrada normal.
  "deepseek-r1": { inputPer1M: 1.35, cachedInputPer1M: 1.35, outputPer1M: 5.4 },
};

describe("PROFEA-964 tarifas de modelos", () => {
  it.each(Object.entries(GATEWAY_PRICES))("%s tiene la tarifa del catalogo del Gateway", (model, price) => {
    expect(PRICING_RATES[model]).toEqual(price);
  });

  it("reproduce lo que cobro el Gateway por tres llamadas reales de Corregir", () => {
    const calls = [
      [650, 1395],
      [949, 1152],
      [701, 1770],
    ];
    const total = calls.reduce(
      (sum, [input, output]) =>
        sum + estimateAiRequestCostUsd(input, output, { provider: "gemini", model: "gemini-2.5-flash" }),
      0
    );
    expect(total).toBeCloseTo(0.0114825, 7);
  });
});
