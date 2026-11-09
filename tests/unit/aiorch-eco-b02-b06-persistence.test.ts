import { describe, it, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  BenchmarkPersistenceRepository,
  type CreateBenchmarkRunAuthorizationInput,
  type AppendBenchmarkCaseResultInput,
} from "@/lib/ai-orchestrator-economics/benchmark/persistence";
import { DEFAULT_OPTIMIZER_POLICY_V1 } from "@/lib/ai-orchestrator-economics/optimizer/policy";

describe("AIORCH-ECO: Benchmark Application Persistence (B02, B06)", () => {
  const routingKey = "reinforcement.generate:ahorro:generator";
  const runId = "run-uuid-11111";
  const evalGroupId = "eval-group-uuid-22222";

  it("1 & 2 & 3. creates evaluation group and links child run with single routing key and single candidate (B02)", async () => {
    let runInsertedPayload: Record<string, unknown> | null = null;

    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "ai_model_benchmark_evaluation_groups") {
          return {
            insert: vi.fn((payload: Record<string, unknown>) => ({
              select: vi.fn(() => ({
                single: vi.fn(async () => ({
                  data: {
                    evaluation_group_id: evalGroupId,
                    suite_id: payload.suite_id,
                    suite_version: payload.suite_version,
                    suite_snapshot_hash: payload.suite_snapshot_hash,
                    policy_version: payload.policy_version,
                    policy_snapshot_hash: payload.policy_snapshot_hash,
                    expected_run_count: payload.expected_run_count,
                    expected_case_result_count: payload.expected_case_result_count,
                    status: "RUNNING",
                    authorization_metadata: payload.authorization_metadata,
                    created_at: new Date().toISOString(),
                    completed_at: null,
                  },
                  error: null,
                })),
              })),
            })),
          };
        }
        if (table === "ai_model_benchmark_runs") {
          return {
            insert: vi.fn((payload: Record<string, unknown>) => {
              runInsertedPayload = payload;
              return {
                select: vi.fn(() => ({
                  single: vi.fn(async () => ({
                    data: {
                      benchmark_run_id: runId,
                      evaluation_group_id: payload.evaluation_group_id,
                      routing_decision_key: payload.routing_decision_key,
                      candidate_id: payload.candidate_id,
                      registry_version_id: payload.registry_version_id,
                      provider: payload.provider,
                      provider_model_id: payload.provider_model_id,
                      provider_revision: payload.provider_revision,
                      capability_profile_id: payload.capability_profile_id,
                      capability_profile_hash: payload.capability_profile_hash,
                      price_snapshot_id: payload.price_snapshot_id,
                      suite_id: payload.suite_id,
                      suite_version: payload.suite_version,
                      suite_snapshot_hash: payload.suite_snapshot_hash,
                      benchmark_policy_version: payload.benchmark_policy_version,
                      benchmark_policy_snapshot: payload.benchmark_policy_snapshot,
                      generation_parameters_snapshot: payload.generation_parameters_snapshot,
                      generation_parameters_hash: payload.generation_parameters_hash,
                      budget_authorization_snapshot: payload.budget_authorization_snapshot,
                      authorized_by: payload.authorized_by,
                      authorized_at: payload.authorized_at,
                      created_at: new Date().toISOString(),
                    },
                    error: null,
                  })),
                })),
              };
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const repo = new BenchmarkPersistenceRepository(mockSupabase);

    // Create evaluation group
    const group = await repo.createEvaluationGroup({
      suiteId: "pilot-suite",
      suiteVersion: "1.0.0",
      suiteSnapshotHash: "suitehash123",
      policyVersion: 1,
      policySnapshotHash: "policyhash123",
      expectedRunCount: 9,
      expectedCaseResultCount: 27,
    });

    expect(group.evaluationGroupId).toBe(evalGroupId);
    expect(group.status).toBe("RUNNING");

    // Create child benchmark run linked to evaluation group
    const runInput: CreateBenchmarkRunAuthorizationInput = {
      benchmarkRunId: runId,
      evaluationGroupId: group.evaluationGroupId,
      routingDecisionKey: routingKey,
      candidateIdentity: {
        candidateId: "cand-1",
        registryVersionId: "regver-1",
        provider: "google_gemini",
        providerModelId: "gemini-3.6-flash",
        providerRevision: null,
        dispatchedAt: new Date().toISOString(),
      },
      capabilityProfileId: "cap-1",
      capabilityProfileHash: "caphash123",
      suiteId: "pilot-suite",
      suiteVersion: "1.0.0",
      suiteSnapshotHash: "suitehash123",
      policy: {
        ...DEFAULT_OPTIMIZER_POLICY_V1,
        datasetSplits: { developmentRatio: 0.3, validationRatio: 0.3, hiddenHoldoutRatio: 0.4 },
        minSampleSizePerRoutingKey: 3,
        maxCostPerRunUsd: 0.5,
        maxTokensPerRun: 200000,
        judgeDisagreementThreshold: 0.2,
        pairwiseReplicationCount: 1,
        comparisonModes: {},
        defaultGenerationParameters: { maxOutputTokens: 2048 },
      },
      generationParameters: { maxOutputTokens: 2048 },
      budgetAuthorization: {
        maxCostPerRunUsd: 0.5,
        maxTokensPerRun: 200000,
        authorizedByAdmin: "admin-1",
      },
      authorizedBy: "admin-1",
    };

    const run = await repo.createBenchmarkRunAuthorization(runInput);

    expect(run.evaluationGroupId).toBe(evalGroupId);
    expect(run.routingDecisionKey).toBe(routingKey);
    expect(run.candidateId).toBe("cand-1");
    expect(runInsertedPayload).not.toBeNull();
    expect((runInsertedPayload as Record<string, unknown> | null)?.["evaluation_group_id"]).toBe(evalGroupId);
    expect((runInsertedPayload as Record<string, unknown> | null)?.["routing_decision_key"]).toBe(routingKey);
  });

  it("4 & 5 & 7. persists exact routing_decision_key on case result without deriving from case_id (B06)", async () => {
    let caseInsertedPayload: Record<string, unknown> | null = null;

    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "ai_model_benchmark_runs") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(async () => ({
                  data: {
                    benchmark_run_id: runId,
                    routing_decision_key: routingKey, // "reinforcement.generate:ahorro:generator"
                  },
                  error: null,
                })),
              })),
            })),
          };
        }
        if (table === "ai_model_benchmark_case_results") {
          return {
            insert: vi.fn((payload: Record<string, unknown>) => {
              caseInsertedPayload = payload;
              return {
                select: vi.fn(() => ({
                  single: vi.fn(async () => ({
                    data: {
                      benchmark_case_result_id: "case-res-1",
                      benchmark_case_execution_id: payload.benchmark_case_execution_id,
                      benchmark_run_id: payload.benchmark_run_id,
                      routing_decision_key: payload.routing_decision_key,
                      case_id: payload.case_id,
                      case_version: payload.case_version,
                      case_snapshot_hash: payload.case_snapshot_hash,
                      candidate_id: payload.candidate_id,
                      registry_version_id: payload.registry_version_id,
                      correlationId: payload.correlationId,
                      attempt_index: payload.attempt_index,
                      output_text_hash: payload.output_text_hash,
                      assertion_results: payload.assertion_results,
                      rubric_scores: payload.rubric_scores,
                      hard_gates_passed: payload.hard_gates_passed,
                      pedagogical_evaluation_status: payload.pedagogical_evaluation_status,
                      pedagogical_score: payload.pedagogical_score,
                      reliability_status: payload.reliability_status,
                      latency_ms: payload.latency_ms,
                      input_tokens: payload.input_tokens,
                      output_tokens: payload.output_tokens,
                      estimated_cost_usd: payload.estimated_cost_usd,
                      failure_category: payload.failure_category,
                      passed: payload.passed,
                      generation_parameters_snapshot: payload.generation_parameters_snapshot,
                      generation_parameters_hash: payload.generation_parameters_hash,
                      created_at: new Date().toISOString(),
                    },
                    error: null,
                  })),
                })),
              };
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const repo = new BenchmarkPersistenceRepository(mockSupabase);

    // Use a deliberately misleading case_id to prove routing_decision_key is NOT derived from case_id
    const misleadingCaseId = "monthly-plan-looking-name-but-not-authority";

    const caseInput: AppendBenchmarkCaseResultInput = {
      benchmarkCaseExecutionId: "exec-1",
      benchmarkRunId: runId,
      caseId: misleadingCaseId,
      caseVersion: 1,
      caseSnapshotHash: "casehash123",
      candidateId: "cand-1",
      registryVersionId: "regver-1",
      correlationId: "corr-1",
      hardGatesPassed: true,
      pedagogicalEvaluationStatus: "EVALUATED_PASS",
      reliabilityStatus: "SUCCESS",
      failureCategory: "NONE",
      passed: true,
    };

    const caseResult = await repo.appendBenchmarkCaseResult(caseInput);

    expect(caseResult.routingDecisionKey).toBe(routingKey);
    expect(caseResult.caseId).toBe(misleadingCaseId);
    expect(caseInsertedPayload).not.toBeNull();
    expect((caseInsertedPayload as Record<string, unknown> | null)?.["routing_decision_key"]).toBe(routingKey);
    expect((caseInsertedPayload as Record<string, unknown> | null)?.["routing_decision_key"]).not.toContain("monthly-plan");
  });

  it("6. rejects case result if supplied routing_decision_key mismatches authorized run (fail-closed)", async () => {
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "ai_model_benchmark_runs") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(async () => ({
                  data: {
                    benchmark_run_id: runId,
                    routing_decision_key: routingKey, // "reinforcement.generate:ahorro:generator"
                  },
                  error: null,
                })),
              })),
            })),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const repo = new BenchmarkPersistenceRepository(mockSupabase);

    const mismatchedInput: AppendBenchmarkCaseResultInput = {
      benchmarkCaseExecutionId: "exec-2",
      benchmarkRunId: runId,
      caseId: "case-01",
      caseVersion: 1,
      caseSnapshotHash: "casehash123",
      candidateId: "cand-1",
      registryVersionId: "regver-1",
      routingDecisionKey: "question_bank.generate:standard:generator", // MISMATCH!
      correlationId: "corr-2",
      hardGatesPassed: true,
      pedagogicalEvaluationStatus: "EVALUATED_PASS",
      reliabilityStatus: "SUCCESS",
      failureCategory: "NONE",
      passed: true,
    };

    await expect(repo.appendBenchmarkCaseResult(mismatchedInput)).rejects.toThrowError(
      /MISMATCHED_CASE_ROUTING_KEY/
    );
  });
});
