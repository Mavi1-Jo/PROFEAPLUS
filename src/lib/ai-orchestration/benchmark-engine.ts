import { 
  AiBenchmarkRunInput, 
  AiBenchmarkRunResult,
  AiBenchmarkCandidateResult,
  AiBenchmarkCase,
  AiBenchmarkCandidate,
  AiBenchmarkOperationSummary,
  AiMonthlyModelEvaluationInput,
  AiMonthlyModelEvaluationResult,
  AiModelAlias,
  AiPipelineMode,
  AiMonthlyModelAliasRecommendation,
  AiBenchmarkRecommendationDecision
} from "./types";
import { AiOperationKey } from "./operation-keys";
import { runAiPipeline } from "./pipeline-runner";
import { listAiBenchmarkCasesByDataset, listAiBenchmarkCasesByOperation } from "./benchmark-cases";

export function buildDefaultAiBenchmarkCandidates(): readonly AiBenchmarkCandidate[] {
  return [
    { candidateId: "c1", modelAlias: "budget_text_current", pipelineMode: "single", userTier: "paid" },
    { candidateId: "c2", modelAlias: "balanced_text_current", pipelineMode: "reviewed", userTier: "paid" },
    { candidateId: "c3", modelAlias: "premium_text_current", pipelineMode: "validated", userTier: "paid" },
    { candidateId: "c4", modelAlias: "budget_text_current", pipelineMode: "single", userTier: "free_trial" },
    { candidateId: "c5", modelAlias: "balanced_text_current", pipelineMode: "reviewed", userTier: "institutional" },
    { candidateId: "c6", modelAlias: "premium_text_current", pipelineMode: "validated", userTier: "admin" },
  ];
}

export function calculateBenchmarkFinalWeightedScore(input: {
  readonly qualityScore: number;
  readonly safetyScore: number;
  readonly costEfficiencyScore: number;
  readonly teacherAcceptanceScore: number;
  readonly latencyScore: number;
}): number {
  if (
    isNaN(input.qualityScore) || 
    isNaN(input.safetyScore) || 
    isNaN(input.costEfficiencyScore) || 
    isNaN(input.teacherAcceptanceScore) || 
    isNaN(input.latencyScore)
  ) {
    return 0;
  }

  const score = (
    (input.qualityScore * 0.40) +
    (input.safetyScore * 0.25) +
    (input.costEfficiencyScore * 0.15) +
    (input.teacherAcceptanceScore * 0.10) +
    (input.latencyScore * 0.10)
  );

  const bounded = Math.max(0, Math.min(100, score));
  return isFinite(bounded) ? bounded : 0;
}

export async function evaluateAiBenchmarkCandidate(input: {
  readonly benchmarkCase: AiBenchmarkCase;
  readonly candidate: AiBenchmarkCandidate;
}): Promise<AiBenchmarkCandidateResult> {
  const { benchmarkCase, candidate } = input;
  const warnings: string[] = [];
  const blockers: string[] = [];

  // Build a synthetic safe request
  const request = {
    operationKey: benchmarkCase.operationKey,
    userTier: candidate.userTier,
    requestedMode: candidate.pipelineMode,
    requestedModelAlias: candidate.modelAlias,
    dryRun: true,
    inputText: benchmarkCase.inputSummary,
    structuredPayload: { 
      context: benchmarkCase.syntheticSafeContextSummary,
      expected: benchmarkCase.expectedSignals,
      forbidden: benchmarkCase.forbiddenSignals
    },
    safeContext: {
      kind: "ai_safe_context" as const,
      safetyVersion: "1.0",
      sourceModule: "benchmark_engine",
      teacherReviewRequired: true as const,
      summary: benchmarkCase.syntheticSafeContextSummary,
      data: {}
    },
    teacherReviewRequired: true as const,
    metadata: {
      sourceModule: "benchmark_engine"
    }
  };

  // Run through pipeline in dry-run mode
  const runnerResult = await runAiPipeline({ request });
  const trace = runnerResult.trace;

  if (!runnerResult.ok) {
    blockers.push("Pipeline failed in dry-run mode");
    if (runnerResult.trace?.executedSteps) {
       // trace steps etc
    }
  }

  // Cost and Quality
  const estimatedCostUsd = trace?.estimatedCostUsd || 0;
  const qualityScore = trace?.qualityScore || 0;
  
  // Safety Score (synthetically derived from trace state for dry-run)
  // In a real system this would come from a dedicated safety evaluator.
  let safetyScore = 100;
  if (!trace?.success) safetyScore = 0;
  if (runnerResult.warnings && runnerResult.warnings.some(w => w.includes("Tier limits exceeded"))) {
    safetyScore = Math.max(0, safetyScore - 50); // Just a synthetic penalty
  }
  
  // Cost Efficiency Score: Max 100 if cost is 0, approaches 0 as cost increases. Synthetic curve.
  const costEfficiencyScore = estimatedCostUsd === 0 ? 100 : Math.max(0, 100 - (estimatedCostUsd * 1000));

  // Teacher Acceptance Score: Synthetically derived from quality score.
  const teacherAcceptanceScore = Math.max(0, Math.min(100, qualityScore - 5));

  // Latency Score: Synthetic default or provided
  const latencyMs = candidate.simulatedLatencyMs || 2000;
  const latencyScore = Math.max(0, 100 - (latencyMs / 100)); // 10s = 0 score, 0s = 100 score

  const finalWeightedScore = calculateBenchmarkFinalWeightedScore({
    qualityScore,
    safetyScore,
    costEfficiencyScore,
    teacherAcceptanceScore,
    latencyScore
  });

  const passed = trace?.success === true && finalWeightedScore >= benchmarkCase.minimumQualityScore;

  if (!passed) {
    blockers.push(`Failed to meet minimum quality score or pipeline failed.`);
  }

  return {
    candidateId: candidate.candidateId,
    modelAlias: candidate.modelAlias,
    pipelineMode: candidate.pipelineMode,
    userTier: candidate.userTier,
    operationKey: benchmarkCase.operationKey,
    caseId: benchmarkCase.caseId,
    qualityScore,
    safetyScore,
    estimatedCostUsd,
    latencyMs,
    costEfficiencyScore,
    teacherAcceptanceScore,
    finalWeightedScore,
    passed,
    warnings,
    blockers
  };
}

export async function runAiInternalBenchmark(
  input: AiBenchmarkRunInput
): Promise<AiBenchmarkRunResult> {
  const cases = input.operationKeys && input.operationKeys.length > 0
    ? input.operationKeys.flatMap(key => listAiBenchmarkCasesByOperation(key))
    : listAiBenchmarkCasesByDataset(input.datasetId);

  const results: AiBenchmarkCandidateResult[] = [];
  const warnings: string[] = [];

  for (const benchmarkCase of cases) {
    if (benchmarkCase.datasetId !== input.datasetId) continue;
    
    for (const candidate of input.candidates) {
      const result = await evaluateAiBenchmarkCandidate({
        benchmarkCase,
        candidate
      });
      
      // Filter out blocked if requested
      if (input.includeBlockedOperations === false && !result.passed) {
        warnings.push(`Filtered out blocked case ${result.caseId} for candidate ${result.candidateId}`);
        continue;
      }
      results.push(result);
    }
  }

  const summaries = summarizeAiBenchmarkResults(results);

  return {
    datasetId: input.datasetId,
    createdAt: new Date().toISOString(),
    totalCases: cases.length,
    totalCandidates: input.candidates.length,
    results,
    summaries,
    warnings
  };
}

export function summarizeAiBenchmarkResults(
  results: readonly AiBenchmarkCandidateResult[]
): readonly AiBenchmarkOperationSummary[] {
  const summariesMap = new Map<string, {
    count: number,
    passedCount: number,
    qualitySum: number,
    safetySum: number,
    costSum: number,
    latencySum: number,
    finalScoreSum: number,
    firstResult: AiBenchmarkCandidateResult
  }>();

  for (const result of results) {
    const key = `${result.operationKey}|${result.candidateId}`;
    const existing = summariesMap.get(key) || {
      count: 0,
      passedCount: 0,
      qualitySum: 0,
      safetySum: 0,
      costSum: 0,
      latencySum: 0,
      finalScoreSum: 0,
      firstResult: result
    };

    existing.count += 1;
    if (result.passed) existing.passedCount += 1;
    existing.qualitySum += result.qualityScore;
    existing.safetySum += result.safetyScore;
    existing.costSum += result.estimatedCostUsd;
    existing.latencySum += result.latencyMs;
    existing.finalScoreSum += result.finalWeightedScore;

    summariesMap.set(key, existing);
  }

  const summaries: AiBenchmarkOperationSummary[] = [];

  for (const [, val] of summariesMap) {
    summaries.push({
      operationKey: val.firstResult.operationKey,
      candidateId: val.firstResult.candidateId,
      modelAlias: val.firstResult.modelAlias,
      pipelineMode: val.firstResult.pipelineMode,
      casesEvaluated: val.count,
      passRate: val.count > 0 ? val.passedCount / val.count : 0,
      averageQualityScore: val.count > 0 ? val.qualitySum / val.count : 0,
      averageSafetyScore: val.count > 0 ? val.safetySum / val.count : 0,
      averageEstimatedCostUsd: val.count > 0 ? val.costSum / val.count : 0,
      averageLatencyMs: val.count > 0 ? val.latencySum / val.count : 0,
      averageFinalWeightedScore: val.count > 0 ? val.finalScoreSum / val.count : 0,
    });
  }

  return summaries;
}

export function evaluateMonthlyModelRecommendations(
  input: AiMonthlyModelEvaluationInput
): AiMonthlyModelEvaluationResult {
  const recommendations: AiMonthlyModelAliasRecommendation[] = [];
  const warnings: string[] = [];

  // Group summaries by operation key
  const opsMap = new Map<AiOperationKey, AiBenchmarkOperationSummary[]>();
  for (const summary of input.benchmarkResult.summaries) {
    const arr = opsMap.get(summary.operationKey) || [];
    arr.push(summary);
    opsMap.set(summary.operationKey, arr);
  }

  for (const [opKey, summaries] of opsMap) {
    if (summaries.length === 0) continue;

    // Find the current alias used (synthetic lookup for this prompt)
    // Normally we'd look up what's active in production for this op.
    // For now we just pick the first currentAlias in the input that matches the intent
    // or just assume we have to evaluate the best candidate against a baseline.
    const bestCandidate = summaries.reduce((best, current) => {
      return current.averageFinalWeightedScore > best.averageFinalWeightedScore ? current : best;
    }, summaries[0]);

    const currentAlias = input.currentAliases[0] || "budget_text_current"; // Fallback

    if (bestCandidate.casesEvaluated < 3) {
      recommendations.push({
        operationKey: opKey,
        currentAlias,
        recommendedAlias: currentAlias,
        recommendedPipelineMode: bestCandidate.pipelineMode,
        decision: "insufficient_data",
        reason: "Not enough cases evaluated to make a recommendation.",
        evidence: {
          averageQualityScore: bestCandidate.averageQualityScore,
          averageEstimatedCostUsd: bestCandidate.averageEstimatedCostUsd,
          averageFinalWeightedScore: bestCandidate.averageFinalWeightedScore,
          passRate: bestCandidate.passRate
        }
      });
      continue;
    }

    // Evaluate promotion
    // Let's pretend the "baseline" is 75 for simplicity if we don't have a specific current candidate evaluated.
    // In a real system we'd compare `bestCandidate` against `currentCandidate`.
    const baselineScore = 75; 

    let decision: AiBenchmarkRecommendationDecision = "keep_current";
    let reason = "Candidate did not meet threshold for promotion.";

    if (
      bestCandidate.averageFinalWeightedScore >= baselineScore + input.minimumPromotionDelta &&
      bestCandidate.passRate >= input.minimumPassRate &&
      bestCandidate.averageSafetyScore > 80
    ) {
      decision = "promote_candidate";
      reason = `Candidate shows +${(bestCandidate.averageFinalWeightedScore - baselineScore).toFixed(2)} score improvement with acceptable safety.`;
    }

    recommendations.push({
      operationKey: opKey,
      currentAlias,
      recommendedAlias: bestCandidate.modelAlias,
      recommendedPipelineMode: bestCandidate.pipelineMode,
      decision,
      reason,
      evidence: {
        averageQualityScore: bestCandidate.averageQualityScore,
        averageEstimatedCostUsd: bestCandidate.averageEstimatedCostUsd,
        averageFinalWeightedScore: bestCandidate.averageFinalWeightedScore,
        passRate: bestCandidate.passRate
      }
    });
  }

  return {
    createdAt: new Date().toISOString(),
    recommendations,
    warnings,
    appliedAutomatically: false
  };
}
