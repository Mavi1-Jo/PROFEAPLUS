import { afterEach, describe, expect, it } from "vitest";
import {
  CHEAPEST_GEMINI_MODEL,
  isDegradedQuotaTierActive,
  runWithQuotaTier,
} from "@/lib/ai/degraded-tier-context";
import { PRICING_RATES } from "@/lib/ai/token-cost-estimator";
import { CANONICAL_GATEWAY_MODEL_CATALOG } from "@/lib/ai-orchestration/vercel-ai-gateway-transport";
import { registerGatewayTestHandler, clearGatewayTestHandlers } from "@/lib/ai-orchestration/vercel-ai-gateway-transport";
import { runAiGateway } from "@/lib/ai/provider-gateway";

describe("PROFEA-726 nivel degradado usa el modelo mas barato", () => {
  afterEach(() => {
    clearGatewayTestHandlers();
    delete process.env.AI_GATEWAY_API_KEY;
  });

  it("el modelo barato es el mas economico entre los Gemini del catalogo del Gateway", () => {
    const gemini = Object.values(CANONICAL_GATEWAY_MODEL_CATALOG)
      .filter((m) => m.ownerProvider === "google_gemini")
      .map((m) => m.canonicalModelId);
    const cost = (id: string) => PRICING_RATES[id].inputPer1M + PRICING_RATES[id].outputPer1M;
    const cheapest = gemini.reduce((a, b) => (cost(a) <= cost(b) ? a : b));
    expect(CHEAPEST_GEMINI_MODEL).toBe(cheapest);
  });

  it("el contexto solo es visible dentro de la ejecucion degradada", async () => {
    expect(isDegradedQuotaTierActive()).toBe(false);
    await runWithQuotaTier(true, async () => expect(isDegradedQuotaTierActive()).toBe(true));
    await runWithQuotaTier(false, async () => expect(isDegradedQuotaTierActive()).toBe(false));
    expect(isDegradedQuotaTierActive()).toBe(false);
  });

  it("runAiGateway usa el modelo barato cuando la cuota concedio nivel degradado, y el solicitado si no", async () => {
    process.env.AI_GATEWAY_API_KEY = "dummy-key";
    const seen: string[] = [];
    registerGatewayTestHandler(async (req: { gatewayModelSlug?: string }) => {
      seen.push(String(req.gatewayModelSlug));
      return { text: "ok", selectedInferenceProvider: "google", usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } };
    });
    const base = { operation: "test", prompt: "hola", model: "gemini-3.6-flash", persistMetrics: false } as never;
    await runWithQuotaTier(true, () => runAiGateway(base));
    await runWithQuotaTier(false, () => runAiGateway(base));
    expect(seen[0]).toContain(CHEAPEST_GEMINI_MODEL);
    expect(seen[1]).toContain("gemini-3.6-flash");
  });
});
