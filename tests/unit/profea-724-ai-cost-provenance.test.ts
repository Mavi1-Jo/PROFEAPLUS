import { afterEach, describe, expect, it, vi } from "vitest";
import { estimateAiRequestCostUsd, getAiCostProvenance } from "@/lib/ai/token-cost-estimator";

/**
 * PROFEA-724 -- conciliacion de costo de IA con evidencia de origen.
 * Caracteriza el estado actual y deja registradas las brechas conocidas
 * (ver comentario en Jira): identidad de proveedor inferida como "google"
 * y costo de modelo desconocido calculado con tarifa "default" etiquetada UNKNOWN.
 */
describe("PROFEA-724 procedencia del costo de IA", () => {
  afterEach(() => vi.useRealTimers());

  it("modelo con tarifa configurada se etiqueta CONFIGURED_PRICE_ESTIMATE", () => {
    const p = getAiCostProvenance("gemini-3.6-flash");
    expect(p.costEstimateStatus).toBe("CONFIGURED_PRICE_ESTIMATE");
    expect(p.currency).toBe("USD");
    expect(p.costBasisId).toBe("rates:gemini-3.6-flash:standard_paid");
  });

  it("modelo sin tarifa se etiqueta UNKNOWN (no se presenta como estimacion confirmada)", () => {
    expect(getAiCostProvenance("modelo-que-no-existe").costEstimateStatus).toBe("UNKNOWN");
  });

  it("el costo desconocido no se registra como cero", () => {
    const c = estimateAiRequestCostUsd(1000, 1000, { provider: "x", model: "modelo-que-no-existe" });
    expect(c).toBeGreaterThan(0);
  });

  it("tokens cacheados y de razonamiento se concilian con la tarifa del modelo", () => {
    // PROFEA-964: la tarifa depende de la fecha; aqui se comprueba la vigente en 2026.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-15T12:00:00Z") });
    const base = estimateAiRequestCostUsd(1_000_000, 0, { provider: "google", model: "gemini-3.6-flash" });
    const cached = estimateAiRequestCostUsd(1_000_000, 0, { provider: "google", model: "gemini-3.6-flash", cachedInputTokens: 1_000_000 });
    const reasoning = estimateAiRequestCostUsd(0, 0, { provider: "google", model: "gemini-3.6-flash", reasoningTokens: 1_000_000 });
    expect(base).toBeCloseTo(0.75, 6);
    expect(cached).toBeCloseTo(0.075, 6);
    expect(reasoning).toBeCloseTo(3.75, 6);
  });

  it("entradas negativas se acotan a cero", () => {
    expect(estimateAiRequestCostUsd(-5, -5, { provider: "google", model: "gemini-3.6-flash" })).toBe(0);
  });
});
