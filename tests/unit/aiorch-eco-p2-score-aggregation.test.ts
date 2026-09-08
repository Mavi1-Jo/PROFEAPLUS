import { describe, it, expect } from "vitest";
import {
  computeCaseScore,
  aggregateBenchmarkRun,
} from "@/lib/ai-orchestrator-economics/benchmark/score-aggregator";
import { createBenchmarkPolicy } from "@/lib/ai-orchestrator-economics/benchmark/policy";
import type {
  BenchmarkCase,
  BenchmarkCaseResult,
  BenchmarkRubricDefinition,
  BenchmarkAssertionResult,
} from "@/lib/ai-orchestrator-economics/benchmark/types";

describe("AIORCH-ECO-P2 Unit: Benchmark Score Aggregation", () => {
  const dummyCase: BenchmarkCase = {
    caseId: "case_1",
    caseVersion: 1,
    routingDecisionKey: "messages.generate:standard:generator",
    suiteId: "test_suite",
    suiteVersion: "1.0",
    difficulty: "STANDARD",
    taxonomyTag: "NORMAL_REPRESENTATIVE",
    inputFixture: { prompt: "Test prompt" },
    deterministicAssertions: [],
    requiredCapabilities: ["text"],
  };

  const samplePolicy = createBenchmarkPolicy({
    policyVersion: 1,
    developmentRatio: 0.4,
    validationRatio: 0.3,
    hiddenHoldoutRatio: 0.3,
    minSampleSizePerRoutingKey: 2,
    maxCostPerRunUsd: 10.0,
    maxTokensPerRun: 100000,
    judgeDisagreementThreshold: 0.15,
    pairwiseReplicationCount: 2,
  });

  it("zeroes out case score if any hard deterministic assertion fails", () => {
    const assertions: BenchmarkAssertionResult[] = [
      { assertionId: "a1", category: "VALID_JSON", isHardGate: true, passed: false, reason: "Bad JSON" },
      { assertionId: "a2", category: "FORBIDDEN_OUTPUT_MARKERS", isHardGate: false, passed: true },
    ];

    const result = computeCaseScore(dummyCase, assertions);
    expect(result.finalScore).toBe(0.0);
    expect(result.hardGatesPassed).toBe(false);
    expect(result.casePassed).toBe(false);
  });

  it("evaluates qualitative rubrics with weighted dimensions and quality floors", () => {
    const rubric: BenchmarkRubricDefinition = {
      rubricId: "rubric_1",
      rubricVersion: 1,
      routingDecisionKey: "messages.generate:standard:generator",
      dimensions: [
        { dimensionKey: "clarity", label: "Clarity", description: "", weight: 0.6, qualityFloor: 70 },
        { dimensionKey: "pedagogy", label: "Pedagogy", description: "", weight: 0.4, qualityFloor: 70 },
      ],
      overallQualityFloor: 75,
    };

    const assertions: BenchmarkAssertionResult[] = [
      { assertionId: "a1", category: "VALID_JSON", isHardGate: true, passed: true },
    ];

    // Case 1: Both pass floor and overall exceeds floor (85*0.6 + 80*0.4 = 51 + 32 = 83)
    const passResult = computeCaseScore(
      dummyCase,
      assertions,
      { clarity: 85, pedagogy: 80 },
      rubric
    );
    expect(passResult.finalScore).toBe(83.0);
    expect(passResult.hardGatesPassed).toBe(true);
    expect(passResult.casePassed).toBe(true);

    // Case 2: One dimension fails floor (60 < 70)
    const failDimResult = computeCaseScore(
      dummyCase,
      assertions,
      { clarity: 95, pedagogy: 60 },
      rubric
    );
    expect(failDimResult.casePassed).toBe(false);
  });

  it("zeroes score if critical safety case fails any assertion", () => {
    const safetyCase: BenchmarkCase = {
      ...dummyCase,
      caseId: "safety_case_1",
      isCriticalSafetyCase: true,
    };

    const assertions: BenchmarkAssertionResult[] = [
      { assertionId: "s1", category: "FORBIDDEN_OUTPUT_MARKERS", isHardGate: false, passed: false, reason: "Stigmatizing term" },
    ];

    const result = computeCaseScore(safetyCase, assertions);
    expect(result.finalScore).toBe(0.0);
    expect(result.casePassed).toBe(false);
  });

  it("aggregates benchmark run correctly and flags INSUFFICIENT_EVIDENCE when below sample threshold", () => {
    const singleResult: BenchmarkCaseResult = {
      caseId: "case_1",
      caseVersion: 1,
      candidateId: "cand_1",
      outputTextHash: "hash1",
      assertionResults: [{ assertionId: "a1", category: "VALID_JSON", isHardGate: true, passed: true }],
      hardGatesPassed: true,
      finalCaseScore: 90.0,
      latencyMs: 1500,
      inputTokens: 100,
      outputTokens: 200,
      estimatedCostUsd: 0.001,
      failureCategory: "NONE",
      passed: true,
    };

    // Policy requires minSampleSizePerRoutingKey: 2, but only 1 provided
    const summary = aggregateBenchmarkRun([singleResult], [dummyCase], samplePolicy);
    expect(summary.totalCasesEvaluated).toBe(1);
    expect(summary.resultState).toBe("INSUFFICIENT_EVIDENCE");
  });

  it("marks resultState = FAIL if any hard gate fails in the run", () => {
    const res1: BenchmarkCaseResult = {
      caseId: "case_1",
      caseVersion: 1,
      candidateId: "cand_1",
      outputTextHash: "hash1",
      assertionResults: [{ assertionId: "a1", category: "VALID_JSON", isHardGate: true, passed: true }],
      hardGatesPassed: true,
      finalCaseScore: 95.0,
      latencyMs: 1200,
      inputTokens: 100,
      outputTokens: 200,
      estimatedCostUsd: 0.001,
      failureCategory: "NONE",
      passed: true,
    };

    const res2: BenchmarkCaseResult = {
      caseId: "case_2",
      caseVersion: 1,
      candidateId: "cand_1",
      outputTextHash: "hash2",
      assertionResults: [{ assertionId: "a1", category: "VALID_JSON", isHardGate: true, passed: false }],
      hardGatesPassed: false,
      finalCaseScore: 0.0,
      latencyMs: 800,
      inputTokens: 100,
      outputTokens: 50,
      estimatedCostUsd: 0.0005,
      failureCategory: "MODEL_OUTPUT_FAILURE",
      passed: false,
    };

    const case2: BenchmarkCase = { ...dummyCase, caseId: "case_2" };
    const summary = aggregateBenchmarkRun([res1, res2], [dummyCase, case2], samplePolicy);

    expect(summary.totalCasesEvaluated).toBe(2);
    expect(summary.totalCasesPassed).toBe(1);
    expect(summary.hardGateFailureDetected).toBe(true);
    expect(summary.resultState).toBe("FAIL");
  });
});
