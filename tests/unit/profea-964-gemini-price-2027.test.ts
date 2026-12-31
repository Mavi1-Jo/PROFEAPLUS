import { afterEach, describe, expect, it, vi } from "vitest";
import { estimateAiRequestCostUsd } from "@/lib/ai/token-cost-estimator";

/**
 * PROFEA-964: el precio introductorio de Gemini 3.6/3.7 Flash termina el 2026-12-31
 * (página de precios de Google Cloud). Desde el 2027-01-01 rige 1,50 / 7,50 / 0,15 por millón.
 */

const MILLION = 1_000_000;
const cost = (model: string, cached = 0) =>
  estimateAiRequestCostUsd(MILLION, MILLION, { provider: "google", model, cachedInputTokens: cached });

describe("PROFEA-964: precio desde 2027", () => {
  afterEach(() => vi.useRealTimers());

  it.each(["gemini-3.6-flash", "gemini-3.7-flash"])("%s: hasta el 2026-12-31 UTC rige el introductorio", (model) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-31T23:59:59Z"));
    expect(cost(model)).toBeCloseTo(0.75 + 3.75, 6);
    expect(cost(model, MILLION)).toBeCloseTo(0.075 + 3.75, 6);
  });

  it.each(["gemini-3.6-flash", "gemini-3.7-flash"])("%s: desde el 2027-01-01 UTC rige el nuevo", (model) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-01T00:00:00Z"));
    expect(cost(model)).toBeCloseTo(1.5 + 7.5, 6);
    expect(cost(model, MILLION)).toBeCloseTo(0.15 + 7.5, 6);
  });

  it("el modelo económico no cambia de precio", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-02T00:00:00Z"));
    expect(cost("gemini-2.5-flash")).toBeCloseTo(0.3 + 2.5, 6);
  });
});
