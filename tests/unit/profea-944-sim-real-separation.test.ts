import { describe, expect, it } from "vitest";
import {
  createBenchmarkHandler,
  createChangeImpactHandler,
  createMarketMetadataRefreshHandler,
} from "@/lib/ai-orchestration/control-plane/job-handlers/handlers";

const ctx = (jobClass: string) =>
  ({
    environment: "local",
    runId: "r1",
    jobClass,
    jobKey: "google/gemini-2.5-flash",
    scheduledFor: "2026-09-10T12:00:00Z",
    policyVersion: 1,
    workerId: "w1",
    fencingToken: 1,
    now: new Date("2026-09-10T12:00:00Z"),
  }) as never;

describe("PROFEA-944 separacion SIM / REAL del orquestador", () => {
  it.each(["BENCHMARK_MICRO_EVENT", "BENCHMARK_WEEKLY_CHALLENGER", "BENCHMARK_FULL_GOLD"])(
    "%s es SIM: sin costo real, sin exactitud, sin promocion ni calidad pedagogica acreditada",
    async (job) => {
      const r = await createBenchmarkHandler()(ctx(job));
      expect(r.resultMetadata).toMatchObject({
        measurementClass: "SIM",
        evidenceStatus: "NO_EVALUABLE",
        isRealMeasurement: false,
        promotionEligible: false,
        pedagogicalQualityAccredited: false,
        promotionReady: false,
      });
      expect(r.actualCostUsd).toBe(0);
      expect(r.isCostAccurate).toBe(false);
      expect(r.resultMetadata.simulatedCostUsd).toBeGreaterThan(0);
      // los puntajes de fixture no se exponen como mediciones
      expect(r.resultMetadata).not.toHaveProperty("qualityScore");
      expect(r.resultMetadata).not.toHaveProperty("safetyScore");
    },
  );

  it("cambio de impacto sin puente de datos es NO_EVALUABLE, nunca HEALTHY", async () => {
    const r = await createChangeImpactHandler()(ctx("CHANGE_IMPACT_EVALUATION"));
    expect(r.resultMetadata).toMatchObject({
      evaluationStatus: "NO_EVALUABLE",
      changeImpactEvaluated: false,
      regressionDetected: false,
      autoRollbackExecuted: false,
    });
    expect(r.isCostAccurate).toBe(false);
  });

  it("refresco de mercado con fixture no registra costo real ni exactitud", async () => {
    const r = await createMarketMetadataRefreshHandler()(ctx("MARKET_METADATA_REFRESH"));
    expect(r.actualCostUsd).toBe(0);
    expect(r.isCostAccurate).toBe(false);
  });
});
