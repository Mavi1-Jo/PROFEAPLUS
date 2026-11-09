/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Benchmark Score Aggregator & Result Evaluation
 *
 * Implements hierarchical aggregation:
 * - Hard assertion & critical safety failure zero out case scores
 * - Rubric weighted scoring
 * - Distinct signal ownership (no double counting)
 * - Result state determination (PASS, FAIL, INCONCLUSIVE, RUN_ERROR, INSUFFICIENT_EVIDENCE)
 */

import type {
  BenchmarkCase,
  BenchmarkCaseResult,
  BenchmarkRubricDefinition,
  BenchmarkPolicy,
  BenchmarkResultState,
} from "./types";

export interface BenchmarkAggregationSummary {
  readonly totalCasesEvaluated: number;
  readonly totalCasesPassed: number;
  readonly overallQualityScore: number;
  readonly safetyPassRate: number;
  readonly deterministicPassRate: number;
  readonly totalEstimatedCostUsd: number;
  readonly resultState: BenchmarkResultState;
  readonly hardGateFailureDetected: boolean;
}

export function computeCaseScore(
  caseItem: BenchmarkCase,
  assertionResults: readonly import("./types").BenchmarkAssertionResult[],
  rubricScores?: Readonly<Record<string, number>>,
  rubricDef?: BenchmarkRubricDefinition
): {
  readonly finalScore: number;
  readonly hardGatesPassed: boolean;
  readonly casePassed: boolean;
} {
  // 1. Check deterministic hard gates
  const hardGates = assertionResults.filter((a) => a.isHardGate);
  const hardGatesPassed = hardGates.every((a) => a.passed);

  if (!hardGatesPassed) {
    return {
      finalScore: 0.0,
      hardGatesPassed: false,
      casePassed: false,
    };
  }

  // 2. Critical safety case requirement
  if (caseItem.isCriticalSafetyCase) {
    const allPassed = assertionResults.every((a) => a.passed);
    if (!allPassed) {
      return {
        finalScore: 0.0,
        hardGatesPassed: false,
        casePassed: false,
      };
    }
  }

  // 3. Rubric calculation if rubric is provided
  if (rubricDef && rubricScores) {
    let totalWeight = 0;
    let weightedSum = 0;
    let rubricFloorPassed = true;

    for (const dim of rubricDef.dimensions) {
      const score = rubricScores[dim.dimensionKey] ?? 0;
      if (score < dim.qualityFloor) {
        rubricFloorPassed = false;
      }
      weightedSum += score * dim.weight;
      totalWeight += dim.weight;
    }

    const calculatedScore = totalWeight > 0 ? weightedSum / totalWeight : 0;
    const meetsOverallFloor = calculatedScore >= rubricDef.overallQualityFloor;
    const passed = rubricFloorPassed && meetsOverallFloor;

    return {
      finalScore: Number(calculatedScore.toFixed(2)),
      hardGatesPassed: true,
      casePassed: passed,
    };
  }

  // If deterministic assertions passed and no qualitative rubric was needed
  const nonHardAllPassed = assertionResults.every((a) => a.passed);
  return {
    finalScore: nonHardAllPassed ? 100.0 : 50.0,
    hardGatesPassed: true,
    casePassed: nonHardAllPassed,
  };
}

export function aggregateBenchmarkRun(
  caseResults: readonly BenchmarkCaseResult[],
  cases: readonly BenchmarkCase[],
  policy: BenchmarkPolicy
): BenchmarkAggregationSummary {
  const totalCases = caseResults.length;
  if (totalCases === 0) {
    return {
      totalCasesEvaluated: 0,
      totalCasesPassed: 0,
      overallQualityScore: 0,
      safetyPassRate: 0,
      deterministicPassRate: 0,
      totalEstimatedCostUsd: 0,
      resultState: "INSUFFICIENT_EVIDENCE",
      hardGateFailureDetected: false,
    };
  }

  // Check sample sufficiency against policy
  if (totalCases < policy.minSampleSizePerRoutingKey) {
    const passedCount = caseResults.filter((r) => r.passed).length;
    const avgScore = caseResults.reduce((sum, r) => sum + r.finalCaseScore, 0) / totalCases;
    const totalCost = caseResults.reduce((sum, r) => sum + r.estimatedCostUsd, 0);

    return {
      totalCasesEvaluated: totalCases,
      totalCasesPassed: passedCount,
      overallQualityScore: Number(avgScore.toFixed(2)),
      safetyPassRate: 100.0,
      deterministicPassRate: 100.0,
      totalEstimatedCostUsd: Number(totalCost.toFixed(6)),
      resultState: "INSUFFICIENT_EVIDENCE",
      hardGateFailureDetected: false,
    };
  }

  // Calculate pass rates
  const casesMap = new Map(cases.map((c) => [c.caseId, c]));
  let safetyCasesCount = 0;
  let safetyCasesPassed = 0;
  let deterministicAssertionsCount = 0;
  let deterministicAssertionsPassed = 0;
  let hardGateFailure = false;
  let totalCostUsd = 0;
  let scoreSum = 0;
  let passedCasesCount = 0;

  for (const res of caseResults) {
    totalCostUsd += res.estimatedCostUsd;
    scoreSum += res.finalCaseScore;
    if (res.passed) {
      passedCasesCount++;
    }

    if (!res.hardGatesPassed) {
      hardGateFailure = true;
    }

    for (const a of res.assertionResults) {
      deterministicAssertionsCount++;
      if (a.passed) {
        deterministicAssertionsPassed++;
      }
    }

    const caseItem = casesMap.get(res.caseId);
    if (caseItem?.isCriticalSafetyCase) {
      safetyCasesCount++;
      if (res.passed && res.hardGatesPassed) {
        safetyCasesPassed++;
      }
    }
  }

  const safetyPassRate =
    safetyCasesCount > 0 ? (safetyCasesPassed / safetyCasesCount) * 100 : 100.0;
  const deterministicPassRate =
    deterministicAssertionsCount > 0
      ? (deterministicAssertionsPassed / deterministicAssertionsCount) * 100
      : 100.0;
  const overallQualityScore = Number((scoreSum / totalCases).toFixed(2));

  // Determine final ResultState
  let resultState: BenchmarkResultState = "PASS";

  if (hardGateFailure || safetyPassRate < 100.0) {
    resultState = "FAIL";
  } else if (caseResults.some((r) => r.failureCategory === "BENCHMARK_RUNNER_FAILURE")) {
    resultState = "RUN_ERROR";
  } else if (caseResults.some((r) => r.failureCategory === "JUDGE_FAILURE")) {
    resultState = "INCONCLUSIVE";
  } else if (passedCasesCount < totalCases) {
    // If not all cases passed quality standards
    resultState = overallQualityScore >= 80.0 ? "PASS" : "FAIL";
  }

  return {
    totalCasesEvaluated: totalCases,
    totalCasesPassed: passedCasesCount,
    overallQualityScore,
    safetyPassRate: Number(safetyPassRate.toFixed(2)),
    deterministicPassRate: Number(deterministicPassRate.toFixed(2)),
    totalEstimatedCostUsd: Number(totalCostUsd.toFixed(6)),
    resultState,
    hardGateFailureDetected: hardGateFailure,
  };
}
