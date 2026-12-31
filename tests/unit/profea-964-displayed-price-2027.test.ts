import { describe, expect, it } from "vitest";
import { getAiModelDefinition } from "@/lib/ai-orchestration/model-registry";
import { CANONICAL_MODEL_CATALOG } from "@/lib/ai-orchestration/country-aware/admin-overview";

/**
 * PROFEA-964 -- lo que se muestra (catalogo de administracion y registro de modelos)
 * coincide con el precio de Gemini Flash vigente desde 2027.
 * Fuente: https://cloud.google.com/vertex-ai/generative-ai/pricing
 */
describe("PROFEA-964 precio mostrado desde 2027", () => {
  it("el catalogo de administracion muestra la tarifa nueva de gemini-3.6-flash", () => {
    const entry = CANONICAL_MODEL_CATALOG.find((m) => m.model_id === "gemini-3.6-flash");
    expect(entry?.cost_input_usd_per_1m).toBe(1.5);
    expect(entry?.cost_output_usd_per_1m).toBe(7.5);
  });

  it.each(["google_gemini.balanced_text", "google_gemini.premium_text"])(
    "el registro de modelos usa la tarifa nueva en %s",
    (key) => {
      const model = getAiModelDefinition(key);
      expect(model?.inputCostUsdPer1M).toBe(1.5);
      expect(model?.outputCostUsdPer1M).toBe(7.5);
    }
  );
});
