import { describe, it, expect, vi } from "vitest";
import { ChangeImpactSchedulerBridge } from "@/lib/ai-orchestration/control-plane/change-impact-scheduler";

// PROFEA-944 (AIORCH-02): sin mediciones no se inventan métricas ni se informa "saludable".
function bridgeWith(evaluate: ReturnType<typeof vi.fn>) {
  const bridge = new ChangeImpactSchedulerBridge({ from: vi.fn() } as never);
  (bridge as unknown as { impactRepo: unknown }).impactRepo = { evaluateChangeImpact: evaluate };
  return bridge;
}

describe("PROFEA-944 evaluación de impacto sin datos", () => {
  it("no rellena métricas y declara cero muestras", async () => {
    const evaluate = vi.fn(async (_input: Record<string, unknown>) => ({ changeImpact: {} }));
    await bridgeWith(evaluate).executeChangeImpactEvaluation("impacto-1", {});
    const input = evaluate.mock.calls[0][0];
    expect(input.sampleCount).toBe(0);
    for (const key of ["observedErrorRate", "observedSchemaFailureRate", "observedLatencyP95Ms", "observedFallbackRate", "observedCostPerSuccessUsd", "observedQualityScore"]) {
      expect(input[key]).toBeUndefined();
    }
  });

  it("entrega las mediciones que sí recibe", async () => {
    const evaluate = vi.fn(async (_input: Record<string, unknown>) => ({ changeImpact: {} }));
    await bridgeWith(evaluate).executeChangeImpactEvaluation("impacto-1", { sampleCount: 25, observedErrorRate: 0.02 });
    expect(evaluate.mock.calls[0][0]).toMatchObject({ sampleCount: 25, observedErrorRate: 0.02 });
  });
});
