import { describe, it, expect, vi } from "vitest";
import { runBenchmarkEvaluation } from "@/lib/ai-orchestrator-economics/benchmark/runner";
import { createBenchmarkPolicy } from "@/lib/ai-orchestrator-economics/benchmark/policy";
import type {
  BenchmarkSuite,
  BenchmarkModelExecutionIdentity,
  BenchmarkExecutionAdapter,
  BenchmarkExecutionOutput,
  BenchmarkRoutingKey,
} from "@/lib/ai-orchestrator-economics/benchmark/types";

describe("AIORCH-ECO-P2 Unit: Benchmark Runner State Machine", () => {
  const dummyCandidate: BenchmarkModelExecutionIdentity = {
    candidateId: "cand_uuid_123",
    registryVersionId: "reg_ver_456",
    provider: "google_gemini",
    providerModelId: "gemini-2.5-pro",
    providerRevision: null,
    dispatchedAt: new Date().toISOString(),
  };

  const dummySuite: BenchmarkSuite = {
    suiteId: "test_suite_v1",
    suiteVersion: "1.0.0",
    name: "Test Suite",
    description: "Sample test suite",
    cases: [
      {
        caseId: "c1",
        caseVersion: 1,
        routingDecisionKey: "messages.generate:standard:generator",
        suiteId: "test_suite_v1",
        suiteVersion: "1.0.0",
        difficulty: "BASIC",
        taxonomyTag: "NORMAL_REPRESENTATIVE",
        inputFixture: { prompt: "Generar mensaje" },
        deterministicAssertions: [
          { assertionId: "a1", category: "VALID_JSON", isHardGate: true },
          { assertionId: "a2", category: "REQUIRED_FIELDS", isHardGate: true, requiredFields: ["mensaje"] },
        ],
        requiredCapabilities: ["text"],
      },
      {
        caseId: "c2",
        caseVersion: 1,
        routingDecisionKey: "messages.generate:standard:generator",
        suiteId: "test_suite_v1",
        suiteVersion: "1.0.0",
        difficulty: "STANDARD",
        taxonomyTag: "NORMAL_REPRESENTATIVE",
        inputFixture: { prompt: "Generar recordatorio" },
        deterministicAssertions: [
          { assertionId: "a3", category: "VALID_JSON", isHardGate: true },
        ],
        requiredCapabilities: ["text"],
      },
    ],
  };

  const samplePolicy = createBenchmarkPolicy({
    policyVersion: 1,
    developmentRatio: 0.4,
    validationRatio: 0.3,
    hiddenHoldoutRatio: 0.3,
    minSampleSizePerRoutingKey: 2,
    maxCostPerRunUsd: 1.0,
    maxTokensPerRun: 50000,
    judgeDisagreementThreshold: 0.15,
    pairwiseReplicationCount: 2,
  });

  it("executes benchmark evaluation successfully with injected fake adapter", async () => {
    const fakeAdapter: BenchmarkExecutionAdapter = {
      executeCase: vi.fn().mockResolvedValue({
        outputText: '{"mensaje": "Estimado apoderado...", "tipo": "informativo"}',
        rawParsedJson: { mensaje: "Estimado apoderado...", tipo: "informativo" },
        latencyMs: 1200,
        inputTokens: 150,
        outputTokens: 250,
        estimatedCostUsd: 0.0005,
      } as BenchmarkExecutionOutput),
    };

    const result = await runBenchmarkEvaluation({
      routingDecisionKey: "messages.generate:standard:generator",
      candidate: dummyCandidate,
      suite: dummySuite,
      policy: samplePolicy,
      adapter: fakeAdapter,
    });

    expect(result.benchmarkRunId).toBeDefined();
    expect(result.suiteSnapshotHash.length).toBe(64);
    expect(result.totalCasesEvaluated).toBe(2);
    expect(result.totalCasesPassed).toBe(2);
    expect(result.resultState).toBe("PASS");
    expect(fakeAdapter.executeCase).toHaveBeenCalledTimes(2);
  });

  it("fails closed when missing required execution adapter", async () => {
    await expect(
      runBenchmarkEvaluation({
        routingDecisionKey: "messages.generate:standard:generator",
        candidate: dummyCandidate,
        suite: dummySuite,
        policy: samplePolicy,
        adapter: null as unknown as BenchmarkExecutionAdapter,
      })
    ).rejects.toThrow("Missing required BenchmarkExecutionAdapter dependency");
  });

  it("fails closed on invalid or unreachable routing key", async () => {
    const fakeAdapter: BenchmarkExecutionAdapter = {
      executeCase: vi.fn(),
    };

    await expect(
      runBenchmarkEvaluation({
        routingDecisionKey: "evaluations.generate:standard:generator" as unknown as BenchmarkRoutingKey,
        candidate: dummyCandidate,
        suite: dummySuite,
        policy: samplePolicy,
        adapter: fakeAdapter,
      })
    ).rejects.toThrow("Invalid or unreachable benchmark routing key");
  });

  it("enforces budget limits and halts execution when cost ceiling is reached", async () => {
    const tightBudgetPolicy = createBenchmarkPolicy({
      policyVersion: 1,
      developmentRatio: 0.4,
      validationRatio: 0.3,
      hiddenHoldoutRatio: 0.3,
      minSampleSizePerRoutingKey: 2,
      maxCostPerRunUsd: 0.0001, // Very low ceiling
      maxTokensPerRun: 50000,
      judgeDisagreementThreshold: 0.15,
      pairwiseReplicationCount: 2,
    });

    const expensiveAdapter: BenchmarkExecutionAdapter = {
      executeCase: vi.fn().mockResolvedValue({
        outputText: '{"mensaje": "Hola"}',
        latencyMs: 1000,
        inputTokens: 100,
        outputTokens: 100,
        estimatedCostUsd: 0.01, // Exceeds budget on first case
      } as BenchmarkExecutionOutput),
    };

    const result = await runBenchmarkEvaluation({
      routingDecisionKey: "messages.generate:standard:generator",
      candidate: dummyCandidate,
      suite: dummySuite,
      policy: tightBudgetPolicy,
      adapter: expensiveAdapter,
    });

    // First case executed, second case aborted due to budget limit
    expect(expensiveAdapter.executeCase).toHaveBeenCalledTimes(1);
    expect(result.caseResults.some((r) => r.failureCategory === "BENCHMARK_RUNNER_FAILURE")).toBe(true);
    expect(result.resultState).toBe("RUN_ERROR");
  });

  it("records provider transport failures without crashing runner", async () => {
    const failingAdapter: BenchmarkExecutionAdapter = {
      executeCase: vi.fn().mockResolvedValue({
        outputText: "",
        latencyMs: 500,
        inputTokens: 0,
        outputTokens: 0,
        estimatedCostUsd: 0,
        transportFailure: true,
        failureReason: "HTTP 503 Provider Outage",
      } as BenchmarkExecutionOutput),
    };

    const result = await runBenchmarkEvaluation({
      routingDecisionKey: "messages.generate:standard:generator",
      candidate: dummyCandidate,
      suite: dummySuite,
      policy: samplePolicy,
      adapter: failingAdapter,
    });

    expect(result.caseResults[0].failureCategory).toBe("PROVIDER_TRANSPORT_FAILURE");
    expect(result.caseResults[0].passed).toBe(false);
    expect(result.resultState).toBe("FAIL");
  });

  it("ensures in-memory snapshots remain immutable after caller-side mutation", async () => {
    const mutableCandidate = { ...dummyCandidate };
    const fakeAdapter: BenchmarkExecutionAdapter = {
      executeCase: vi.fn().mockResolvedValue({
        outputText: '{"mensaje": "test"}',
        latencyMs: 1000,
        inputTokens: 10,
        outputTokens: 20,
        estimatedCostUsd: 0.0001,
      } as BenchmarkExecutionOutput),
    };

    const result = await runBenchmarkEvaluation({
      routingDecisionKey: "messages.generate:standard:generator",
      candidate: mutableCandidate,
      suite: dummySuite,
      policy: samplePolicy,
      adapter: fakeAdapter,
    });

    // Mutate caller candidate object
    (mutableCandidate as { providerModelId: string }).providerModelId = "MUTATED_MODEL_NAME";

    // Result snapshot must be frozen and unaffected
    expect(result.candidateIdentitySnapshot.providerModelId).toBe("gemini-2.5-pro");
  });
});
