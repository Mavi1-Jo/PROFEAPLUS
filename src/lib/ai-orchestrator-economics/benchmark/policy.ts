/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Benchmark Policy Schema & Dynamic Validation
 *
 * Implements versioned policy structures without hardcoded static numeric defaults.
 */

import type { BenchmarkPolicy, BenchmarkComparisonMode, BenchmarkGenerationParameters } from "./types";

export function createBenchmarkPolicy(config: {
  readonly policyVersion: number;
  readonly effectiveFrom?: string;
  readonly developmentRatio: number;
  readonly validationRatio: number;
  readonly hiddenHoldoutRatio: number;
  readonly minSampleSizePerRoutingKey: number;
  readonly maxCostPerRunUsd: number;
  readonly maxTokensPerRun: number;
  readonly judgeDisagreementThreshold: number;
  readonly pairwiseReplicationCount: number;
  readonly comparisonModes?: Readonly<Record<string, BenchmarkComparisonMode>>;
  readonly defaultGenerationParameters?: Partial<BenchmarkGenerationParameters>;
}): BenchmarkPolicy {
  // Validate dataset split ratios sum approximately to 1.0
  const ratioSum = config.developmentRatio + config.validationRatio + config.hiddenHoldoutRatio;
  if (Math.abs(ratioSum - 1.0) > 0.001) {
    throw new Error(
      `[benchmark-policy] Dataset split ratios must sum to 1.0 (got ${ratioSum.toFixed(3)})`
    );
  }

  if (config.developmentRatio < 0 || config.validationRatio < 0 || config.hiddenHoldoutRatio < 0) {
    throw new Error("[benchmark-policy] Dataset split ratios cannot be negative");
  }

  if (config.minSampleSizePerRoutingKey <= 0) {
    throw new Error("[benchmark-policy] minSampleSizePerRoutingKey must be a positive integer");
  }

  if (config.maxCostPerRunUsd <= 0 || config.maxTokensPerRun <= 0) {
    throw new Error("[benchmark-policy] Budget ceilings (cost, tokens) must be positive values");
  }

  const defaultGenParams: BenchmarkGenerationParameters = {
    temperature: config.defaultGenerationParameters?.temperature ?? null,
    topP: config.defaultGenerationParameters?.topP ?? null,
    topK: config.defaultGenerationParameters?.topK ?? null,
    seed: config.defaultGenerationParameters?.seed ?? null,
    maxOutputTokens: config.defaultGenerationParameters?.maxOutputTokens ?? 4096,
    stopSequences: config.defaultGenerationParameters?.stopSequences ?? null,
    providerSpecificControls: config.defaultGenerationParameters?.providerSpecificControls ?? {},
  };

  return Object.freeze({
    policyVersion: config.policyVersion,
    effectiveFrom: config.effectiveFrom || new Date().toISOString(),
    datasetSplits: Object.freeze({
      developmentRatio: config.developmentRatio,
      validationRatio: config.validationRatio,
      hiddenHoldoutRatio: config.hiddenHoldoutRatio,
    }),
    minSampleSizePerRoutingKey: config.minSampleSizePerRoutingKey,
    maxCostPerRunUsd: config.maxCostPerRunUsd,
    maxTokensPerRun: config.maxTokensPerRun,
    judgeDisagreementThreshold: config.judgeDisagreementThreshold,
    pairwiseReplicationCount: config.pairwiseReplicationCount,
    comparisonModes: Object.freeze({ ...(config.comparisonModes || {}) }),
    defaultGenerationParameters: Object.freeze(defaultGenParams),
  });
}
