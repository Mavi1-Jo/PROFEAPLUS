/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Benchmark Runner State Machine
 *
 * Provider-independent execution engine with:
 * - Injected execution adapter dependency (fails closed if missing)
 * - Input validation & routing-key verification
 * - Budget enforcement before and during execution
 * - Deterministic assertion evaluation
 * - Hierarchical score aggregation
 * - Immutable in-memory snapshot emission
 */

import { randomUUID } from "node:crypto";
import type {
  BenchmarkRunInput,
  BenchmarkRunResult,
  BenchmarkCaseResult,
  BenchmarkRubricDefinition,
  BenchmarkAssertionDefinition,
  BenchmarkResultState,
} from "./types";
import { parseBenchmarkRoutingKey } from "./routing-keys";
import { createBenchmarkCanonicalHash } from "./hashing";
import { evaluateDeterministicAssertion } from "./deterministic-engine";
import { computeCaseScore, aggregateBenchmarkRun } from "./score-aggregator";

export async function runBenchmarkEvaluation(
  input: BenchmarkRunInput
): Promise<BenchmarkRunResult> {
  const startedAt = new Date().toISOString();
  const benchmarkRunId = randomUUID();

  // 1. Validate routing key
  const parsedKey = parseBenchmarkRoutingKey(input.routingDecisionKey);
  if (!parsedKey.valid) {
    throw new Error(
      `[benchmark-runner] Invalid or unreachable benchmark routing key: '${input.routingDecisionKey}'`
    );
  }

  // 2. Validate injected adapter
  if (!input.adapter || typeof input.adapter.executeCase !== "function") {
    throw new Error(
      "[benchmark-runner] Missing required BenchmarkExecutionAdapter dependency. Runner fails closed."
    );
  }

  // 3. Validate suite and cases
  if (!input.suite || !Array.isArray(input.suite.cases)) {
    throw new Error("[benchmark-runner] Missing or invalid benchmark suite input.");
  }

  const matchingCases = input.suite.cases.filter(
    (c) => c.routingDecisionKey === input.routingDecisionKey
  );

  // Snapshot the suite hash for reproducibility
  const suiteSnapshotHash = createBenchmarkCanonicalHash({
    suiteId: input.suite.suiteId,
    suiteVersion: input.suite.suiteVersion,
    cases: matchingCases,
  });

  // 4. Validate budget input
  if (!input.policy || input.policy.maxCostPerRunUsd <= 0 || input.policy.maxTokensPerRun <= 0) {
    throw new Error("[benchmark-runner] Missing or invalid budget policy.");
  }

  // Immutable deep-freeze snapshot of candidate identity
  const candidateSnapshot = Object.freeze({ ...input.candidate });
  const incumbentSnapshot = input.incumbent ? Object.freeze({ ...input.incumbent }) : null;

  let accumulatedCostUsd = 0;
  let accumulatedTokens = 0;
  let budgetExhausted = false;
  const caseResults: BenchmarkCaseResult[] = [];

  const rubricsMap = new Map<string, BenchmarkRubricDefinition>();
  if (input.rubrics) {
    for (const r of input.rubrics) {
      rubricsMap.set(r.rubricId, r);
    }
  }

  // 5. Sequential/controlled execution of cases
  for (const caseItem of matchingCases) {
    // Check budget ceiling before dispatching next case
    if (
      accumulatedCostUsd >= input.policy.maxCostPerRunUsd ||
      accumulatedTokens >= input.policy.maxTokensPerRun
    ) {
      budgetExhausted = true;
      // Budget limit exceeded: record runner failure without marking as candidate hard-gate failure
      caseResults.push(
        Object.freeze({
          caseId: caseItem.caseId,
          caseVersion: caseItem.caseVersion,
          candidateId: candidateSnapshot.candidateId,
          outputTextHash: "",
          assertionResults: [],
          hardGatesPassed: true,
          finalCaseScore: 0,
          latencyMs: 0,
          inputTokens: 0,
          outputTokens: 0,
          estimatedCostUsd: 0,
          failureCategory: "BENCHMARK_RUNNER_FAILURE",
          passed: false,
        })
      );
      break;
    }

    try {
      const execOutput = await input.adapter.executeCase({
        caseItem,
        candidate: candidateSnapshot,
        generationParams: input.policy.defaultGenerationParameters,
      });

      accumulatedCostUsd += execOutput.estimatedCostUsd;
      accumulatedTokens += execOutput.inputTokens + execOutput.outputTokens;

      if (execOutput.transportFailure) {
        caseResults.push(
          Object.freeze({
            caseId: caseItem.caseId,
            caseVersion: caseItem.caseVersion,
            candidateId: candidateSnapshot.candidateId,
            outputTextHash: "",
            assertionResults: [],
            hardGatesPassed: false,
            finalCaseScore: 0,
            latencyMs: execOutput.latencyMs,
            inputTokens: execOutput.inputTokens,
            outputTokens: execOutput.outputTokens,
            estimatedCostUsd: execOutput.estimatedCostUsd,
            failureCategory: "PROVIDER_TRANSPORT_FAILURE",
            passed: false,
          })
        );
        continue;
      }

      // Hash output text for immutable reference
      const outputHash = createBenchmarkCanonicalHash(execOutput.outputText);

      // Evaluate deterministic assertions
      const assertionResults = caseItem.deterministicAssertions.map((assertion: BenchmarkAssertionDefinition) =>
        evaluateDeterministicAssertion(assertion, execOutput.outputText, execOutput.rawParsedJson)
      );

      const rubricDef = caseItem.rubricId ? rubricsMap.get(caseItem.rubricId) : undefined;
      const caseScoreResult = computeCaseScore(caseItem, assertionResults, undefined, rubricDef);

      caseResults.push(
        Object.freeze({
          caseId: caseItem.caseId,
          caseVersion: caseItem.caseVersion,
          candidateId: candidateSnapshot.candidateId,
          outputTextHash: outputHash,
          assertionResults: Object.freeze(assertionResults),
          hardGatesPassed: caseScoreResult.hardGatesPassed,
          finalCaseScore: caseScoreResult.finalScore,
          latencyMs: execOutput.latencyMs,
          inputTokens: execOutput.inputTokens,
          outputTokens: execOutput.outputTokens,
          estimatedCostUsd: execOutput.estimatedCostUsd,
          failureCategory: caseScoreResult.casePassed ? "NONE" : "MODEL_OUTPUT_FAILURE",
          passed: caseScoreResult.casePassed,
        })
      );
    } catch {
      caseResults.push(
        Object.freeze({
          caseId: caseItem.caseId,
          caseVersion: caseItem.caseVersion,
          candidateId: candidateSnapshot.candidateId,
          outputTextHash: "",
          assertionResults: [],
          hardGatesPassed: false,
          finalCaseScore: 0,
          latencyMs: 0,
          inputTokens: 0,
          outputTokens: 0,
          estimatedCostUsd: 0,
          failureCategory: "BENCHMARK_RUNNER_FAILURE",
          passed: false,
        })
      );
    }
  }

  // 6. Aggregate results
  const summary = aggregateBenchmarkRun(caseResults, matchingCases, input.policy);
  const completedAt = new Date().toISOString();

  let finalResultState: BenchmarkResultState = summary.resultState;
  if (budgetExhausted || caseResults.some((r) => r.failureCategory === "BENCHMARK_RUNNER_FAILURE")) {
    finalResultState = "RUN_ERROR";
  }

  return Object.freeze({
    benchmarkRunId,
    routingDecisionKey: input.routingDecisionKey,
    candidateIdentitySnapshot: candidateSnapshot,
    incumbentIdentitySnapshot: incumbentSnapshot,
    suiteId: input.suite.suiteId,
    suiteVersion: input.suite.suiteVersion,
    suiteSnapshotHash,
    totalCasesEvaluated: summary.totalCasesEvaluated,
    totalCasesPassed: summary.totalCasesPassed,
    overallQualityScore: summary.overallQualityScore,
    safetyPassRate: summary.safetyPassRate,
    deterministicPassRate: summary.deterministicPassRate,
    totalEstimatedCostUsd: summary.totalEstimatedCostUsd,
    resultState: finalResultState,
    caseResults: Object.freeze(caseResults),
    startedAt,
    completedAt,
  });
}
