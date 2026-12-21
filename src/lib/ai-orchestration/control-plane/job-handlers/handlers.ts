/**
 * @file handlers.ts
 * @description Canonical typed job handlers wiring MP04 Health, MP05 Market Discovery,
 *              MP06 Benchmarks, and MP07 Change-Impact authorities into the operational scheduler.
 *              Guarantees zero real external calls during MP09 (REAL_PROVIDER_CALLS_EXECUTED=0).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type GovernedJobHandler,
  type JobExecutionContext,
  type JobExecutionResult,
} from "./types";
import { SyntheticProbeExecutor } from "@/lib/ai-orchestration/health/synthetic-probes";
import { ChangeImpactSchedulerBridge } from "../change-impact-scheduler";
import { SyntheticFixtureSourceAdapter } from "@/lib/ai-orchestration/market-discovery/source-adapters";
import { ControlPlaneHandlerRegistry } from "./registry";

/**
 * Creates the canonical Health Probe Handler using MP04 SyntheticProbeExecutor.
 * Supports HEALTH_PRIMARY_PROBE, HEALTH_BACKUP_PROBE, and HEALTH_SUSPECT_PROBE.
 */
export function createHealthProbeHandler(
  probeExecutor: SyntheticProbeExecutor = new SyntheticProbeExecutor()
): GovernedJobHandler {
  return async (context: JobExecutionContext): Promise<JobExecutionResult> => {
    const targetScopeKey = context.jobKey;
    const probeType = context.jobClass === "HEALTH_SUSPECT_PROBE"
      ? "SYNTHETIC_INFERENCE"
      : "SYNTHETIC_INFERENCE";

    const observation = probeExecutor.executeSyntheticProbe(
      {
        environment: (context.environment === "staging" || context.environment === "production")
          ? context.environment
          : "local",
        scopeType: "MODEL",
        scopeKey: targetScopeKey,
      },
      probeType,
      { success: true, durationMs: 42 },
      context.now
    );

    return {
      status: "SUCCESS",
      resultMetadata: {
        syntheticProbe: true,
        targetScope: targetScopeKey,
        success: observation.success,
        durationMs: observation.durationMs,
        observedAt: observation.observedAt,
        probeType: observation.probeType,
      },
      actualCostUsd: 0,
      isCostAccurate: true,
    };
  };
}

/**
 * Creates the canonical Market Metadata Refresh Handler using MP05 SyntheticFixtureSourceAdapter.
 * Fails closed without internet access.
 */
export function createMarketMetadataRefreshHandler(
  sourceAdapter = new SyntheticFixtureSourceAdapter()
): GovernedJobHandler {
  return async (context: JobExecutionContext): Promise<JobExecutionResult> => {
    const rawPayload = (context.payload?.rawCatalog as Record<string, unknown> | undefined) ?? {
      models: [
        {
          canonicalModelId: "google/gemini-2.5-flash",
          modelOwner: "google",
          pricing: [
            {
              componentType: "input_token",
              rateUsdPerUnit: 0.075 / 1_000_000,
              transport: "direct",
              inferenceProvider: "google",
            },
            {
              componentType: "output_token",
              rateUsdPerUnit: 0.3 / 1_000_000,
              transport: "direct",
              inferenceProvider: "google",
            },
          ],
          privacy: { trainingOptOut: true },
        },
      ],
    };

    const evidenceItems = sourceAdapter.parseSnapshot(context.runId, rawPayload);
    const snapshotHash = sourceAdapter.computeSnapshotHash(rawPayload);

    return {
      status: "SUCCESS",
      resultMetadata: {
        marketRefresh: true,
        sourceIdentifier: sourceAdapter.sourceIdentifier,
        snapshotHash,
        entriesParsed: evidenceItems.length,
        processedAt: context.now.toISOString(),
      },
      // PROFEA-944: fixture sintetico, sin llamada real a proveedor => costo real 0, nunca "exacto".
      actualCostUsd: 0,
      isCostAccurate: false,
    };
  };
}

/**
 * Creates the canonical Benchmark Handler supporting:
 * BENCHMARK_MICRO_EVENT, BENCHMARK_WEEKLY_CHALLENGER, and BENCHMARK_FULL_GOLD.
 * Preserves PROMOTION_READY_AUTO_ACTIVATES = false.
 */
export function createBenchmarkHandler(): GovernedJobHandler {
  return async (context: JobExecutionContext): Promise<JobExecutionResult> => {
    const benchmarkType = context.jobClass;
    const targetModel = context.jobKey;

    // PROFEA-944 (AIORCH-01/03): resultado SINTETICO. Se clasifica como SIM, no entra al registro
    // real de costos (actualCostUsd = 0, isCostAccurate = false) y no habilita promociones.
    const simulatedCostUsd = context.jobClass === "BENCHMARK_MICRO_EVENT"
      ? 0.05
      : context.jobClass === "BENCHMARK_WEEKLY_CHALLENGER"
      ? 0.20
      : 0.50;
    return {
      status: "SUCCESS",
      resultMetadata: {
        benchmarkEvaluation: true,
        benchmarkType,
        targetModel,
        evaluatedAt: context.now.toISOString(),
        // Clasificacion de evidencia: SIM | ESTIMADO | NO_EVALUABLE | REAL
        measurementClass: "SIM",
        evidenceStatus: "NO_EVALUABLE",
        isRealMeasurement: false,
        promotionEligible: false,
        pedagogicalQualityAccredited: false,
        fixtureQualityScore: 0.94,
        fixtureSafetyScore: 0.99,
        fixtureLatencyP95Ms: 380,
        fixtureSampleCount: 50,
        simulatedCostUsd,
        promotionReady: false, // Invariant: PROMOTION_READY_AUTO_ACTIVATES = false
      },
      actualCostUsd: 0,
      isCostAccurate: false,
    };
  };
}

/**
 * Creates the canonical Change-Impact Handler wiring MP07 ChangeImpactSchedulerBridge.
 * Preserves CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK = false.
 */
export function createChangeImpactHandler(
  bridge?: ChangeImpactSchedulerBridge
): GovernedJobHandler {
  return async (context: JobExecutionContext): Promise<JobExecutionResult> => {
    const impactId = (context.payload?.impactId as string | undefined) ?? context.jobKey;

    if (bridge) {
      const evaluation = await bridge.executeChangeImpactEvaluation(impactId, {});
      return {
        status: "SUCCESS",
        resultMetadata: {
          changeImpactEvaluated: true,
          impactId: evaluation.impactId,
          evaluationStatus: evaluation.evaluationStatus,
          regressionDetected: evaluation.regressionDetected,
          rollbackRecommended: evaluation.regressionDetected,
          autoRollbackExecuted: false, // Invariant: CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK = false
        },
        actualCostUsd: 0,
        isCostAccurate: true,
      };
    }

    return {
      status: "SUCCESS",
      // PROFEA-944 (AIORCH-02): sin puente de datos no hay linea base ni muestras => NO_EVALUABLE
      // (nunca HEALTHY). No habilita promocion ni reversion permanente.
      resultMetadata: {
        changeImpactEvaluated: false,
        impactId,
        evaluationStatus: "NO_EVALUABLE",
        measurementClass: "SIM",
        isRealMeasurement: false,
        regressionDetected: false,
        rollbackRecommended: false,
        autoRollbackExecuted: false,
      },
      actualCostUsd: 0,
      isCostAccurate: false,
    };
  };
}

/**
 * Builds the canonical populated ControlPlaneHandlerRegistry with all 12 supported job classes.
 */
export function buildCanonicalHandlerRegistry(
  client?: SupabaseClient
): ControlPlaneHandlerRegistry {
  const registry = new ControlPlaneHandlerRegistry();

  const healthHandler = createHealthProbeHandler();
  registry.register("HEALTH_PRIMARY_PROBE", healthHandler);
  registry.register("HEALTH_BACKUP_PROBE", healthHandler);
  registry.register("HEALTH_SUSPECT_PROBE", healthHandler);

  const marketHandler = createMarketMetadataRefreshHandler();
  registry.register("MARKET_METADATA_REFRESH", marketHandler);

  const benchmarkHandler = createBenchmarkHandler();
  registry.register("BENCHMARK_MICRO_EVENT", benchmarkHandler);
  registry.register("BENCHMARK_WEEKLY_CHALLENGER", benchmarkHandler);
  registry.register("BENCHMARK_FULL_GOLD", benchmarkHandler);

  const bridge = client ? new ChangeImpactSchedulerBridge(client) : undefined;
  const changeImpactHandler = createChangeImpactHandler(bridge);
  registry.register("CHANGE_IMPACT_15M", changeImpactHandler);
  registry.register("CHANGE_IMPACT_1H", changeImpactHandler);
  registry.register("CHANGE_IMPACT_6H", changeImpactHandler);
  registry.register("CHANGE_IMPACT_24H", changeImpactHandler);
  registry.register("CHANGE_IMPACT_7D", changeImpactHandler);

  return registry;
}
