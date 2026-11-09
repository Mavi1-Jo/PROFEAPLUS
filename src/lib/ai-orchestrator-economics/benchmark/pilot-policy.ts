/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Versioned Pilot Benchmark Policy
 *
 * Explicit numeric boundaries for the first source-certified deterministic pilot.
 */

import type { BenchmarkPolicy } from "./types";

export const PILOT_BENCHMARK_POLICY: BenchmarkPolicy = Object.freeze({
  policyVersion: 2,
  effectiveFrom: "2026-09-07T00:00:00.000Z",
  datasetSplits: Object.freeze({
    developmentRatio: 0.34,
    validationRatio: 0.33,
    hiddenHoldoutRatio: 0.33,
  }),
  minSampleSizePerRoutingKey: 3,
  maxCostPerRunUsd: 0.50,
  maxTokensPerRun: 200000,
  judgeDisagreementThreshold: 0.20,
  pairwiseReplicationCount: 1,
  comparisonModes: Object.freeze({
    "reinforcement.generate:ahorro:generator": "ABSOLUTE_ONLY",
    "question_bank.generate:standard:generator": "ABSOLUTE_ONLY",
    "monthly_planning.analyze_document:ahorro:generator": "ABSOLUTE_ONLY",
  }),
  defaultGenerationParameters: Object.freeze({
    maxOutputTokens: 4096,
  }),
});
