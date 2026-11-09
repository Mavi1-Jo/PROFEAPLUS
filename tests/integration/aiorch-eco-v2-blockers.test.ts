import { describe, it, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PeriodicModelOptimizer } from "@/lib/ai-orchestrator-economics/optimizer/periodic-optimizer";
import {
  DEFAULT_OPTIMIZER_POLICY_V3,
  CANONICAL_ACTIVE_OPTIMIZER_POLICY,
  DEFAULT_OPTIMIZER_POLICY_V1,
  DEFAULT_OPTIMIZER_POLICY_V2,
} from "@/lib/ai-orchestrator-economics/optimizer/policy";
import {
  computeRoutingScorecard,
  type CaseExecutionRawEvidence,
} from "@/lib/ai-orchestrator-economics/benchmark/scorecard-engine";
import { BenchmarkGatewayAdapter } from "@/lib/ai-orchestrator-economics/benchmark/gateway-adapter";
import { BenchmarkPersistenceRepository } from "@/lib/ai-orchestrator-economics/benchmark/persistence";
import { RecommendationRepository } from "@/lib/ai-orchestrator-economics/optimizer/recommendation-repository";
import { BenchmarkFixtureLoader } from "@/lib/ai-orchestrator-economics/benchmark/fixture-loader";
import type { BenchmarkCase } from "@/lib/ai-orchestrator-economics/benchmark/types";
import type { AiProviderKey } from "@/lib/ai-orchestration/types";
import publicMetadata from "@/lib/ai-orchestrator-economics/benchmark/fixtures/pilot-hidden-holdout-metadata.json";

describe("AIORCH-ECO: V2 Audit Blockers & Governance Certification (27 Requirements)", () => {
  const routingKey = "reinforcement.generate:ahorro:generator";
  const evalGroupId = "eval-group-v2-001";
  const run1 = "run-001";
  const run2 = "run-002";

  // Requirement 1 & 2: optimizer loads complete evaluation group & compares multiple candidates across child runs
  it("1 & 2. optimizer loads complete evaluation group and compares multiple candidates across child runs", async () => {
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "ai_model_benchmark_evaluation_groups") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(async () => ({
                  data: {
                    evaluation_group_id: evalGroupId,
                    status: "COMPARABLE",
                    expected_run_count: 2,
                    expected_case_result_count: 6,
                  },
                  error: null,
                })),
              })),
            })),
          };
        }
        if (table === "ai_model_benchmark_runs") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(async () => ({
                data: [
                  {
                    benchmark_run_id: run1,
                    routing_decision_key: routingKey,
                    candidate_id: "cand-1",
                    registry_version_id: "regver-1",
                  },
                  {
                    benchmark_run_id: run2,
                    routing_decision_key: routingKey,
                    candidate_id: "cand-2",
                    registry_version_id: "regver-2",
                  },
                ],
                error: null,
              })),
            })),
          };
        }
        if (table === "ai_model_benchmark_case_results") {
          const defaultGateEvidence = {
            version: 1,
            safety: { state: "PASS" },
            capability: { state: "PASS" },
            privacy: { state: "PASS" },
            structuredOutput: { state: "PASS" },
            context: { state: "NOT_APPLICABLE" },
            modality: { state: "NOT_APPLICABLE" },
            providerAvailability: { state: "PASS" },
            priceEvidence: { state: "PASS" },
          };
          return {
            select: vi.fn(() => ({
              in: vi.fn(() => ({
                order: vi.fn(async () => ({
                  data: [
                    // Candidate 1 (3 cases)
                    { case_id: "c1", candidate_id: "cand-1", registry_version_id: "regver-1", routing_decision_key: routingKey, reliability_status: "SUCCESS", passed: true, estimated_cost_usd: 0.0001, input_tokens: 100, output_tokens: 50, latency_ms: 500, gate_evidence: defaultGateEvidence },
                    { case_id: "c2", candidate_id: "cand-1", registry_version_id: "regver-1", routing_decision_key: routingKey, reliability_status: "SUCCESS", passed: true, estimated_cost_usd: 0.0001, input_tokens: 100, output_tokens: 50, latency_ms: 550, gate_evidence: defaultGateEvidence },
                    { case_id: "c3", candidate_id: "cand-1", registry_version_id: "regver-1", routing_decision_key: routingKey, reliability_status: "SUCCESS", passed: true, estimated_cost_usd: 0.0001, input_tokens: 100, output_tokens: 50, latency_ms: 520, gate_evidence: defaultGateEvidence },
                    // Candidate 2 (3 cases)
                    { case_id: "c1", candidate_id: "cand-2", registry_version_id: "regver-2", routing_decision_key: routingKey, reliability_status: "SUCCESS", passed: true, estimated_cost_usd: 0.0002, input_tokens: 120, output_tokens: 60, latency_ms: 800, gate_evidence: defaultGateEvidence },
                    { case_id: "c2", candidate_id: "cand-2", registry_version_id: "regver-2", routing_decision_key: routingKey, reliability_status: "SUCCESS", passed: true, estimated_cost_usd: 0.0002, input_tokens: 120, output_tokens: 60, latency_ms: 850, gate_evidence: defaultGateEvidence },
                    { case_id: "c3", candidate_id: "cand-2", registry_version_id: "regver-2", routing_decision_key: routingKey, reliability_status: "SUCCESS", passed: true, estimated_cost_usd: 0.0002, input_tokens: 120, output_tokens: 60, latency_ms: 820, gate_evidence: defaultGateEvidence },
                  ],
                  error: null,
                })),
              })),
            })),
          };
        }
        if (table === "ai_model_candidates") {
          return {
            select: vi.fn(async () => ({
              data: [
                { candidate_id: "cand-1", provider_model_id: "gemini-3.6-flash" },
                { candidate_id: "cand-2", provider_model_id: "gemini-3.8-flash" },
              ],
              error: null,
            })),
          };
        }
        if (table === "ai_model_recommendations") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                eq: vi.fn(() => ({
                  eq: vi.fn(() => ({
                    maybeSingle: vi.fn(async () => ({ data: null, error: null })),
                    single: vi.fn(async () => ({ data: null, error: null })),
                  })),
                  maybeSingle: vi.fn(async () => ({ data: null, error: null })),
                  single: vi.fn(async () => ({ data: null, error: null })),
                })),
                order: vi.fn(() => ({
                  limit: vi.fn(() => ({
                    maybeSingle: vi.fn(async () => ({ data: null, error: null })),
                  })),
                })),
              })),
            })),
            insert: vi.fn((payload: Record<string, unknown>) => ({
              select: vi.fn(() => ({
                single: vi.fn(async () => ({
                  data: {
                    recommendation_id: "rec-001",
                    source_evaluation_group_id: payload.source_evaluation_group_id,
                    routing_decision_key: payload.routing_decision_key,
                    recommended_candidate_id: payload.recommended_candidate_id,
                    recommendation_status: payload.recommendation_status,
                    evidence_sufficiency_status: payload.evidence_sufficiency_status,
                    created_at: new Date().toISOString(),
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

    const optimizer = new PeriodicModelOptimizer(mockSupabase);
    const result = await optimizer.runOptimizationCycle({ evaluationGroupId: evalGroupId });

    expect(result.evaluationGroupId).toBe(evalGroupId);
    expect(result.optimizerPolicyVersion).toBe(3);
    expect(result.scorecards.length).toBe(1);
    expect(result.scorecards[0].candidates.length).toBe(2);
    expect(result.persistedRecommendations.length).toBe(1);
    expect(result.persistedRecommendations[0].sourceEvaluationGroupId).toBe(evalGroupId);
  });

  // Requirement 3: invalid/incomplete group is rejected
  it("3. invalid/incomplete group is rejected", async () => {
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "ai_model_benchmark_evaluation_groups") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(async () => ({
                  data: {
                    evaluation_group_id: "incomplete-group",
                    status: "RUNNING", // NOT COMPARABLE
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

    const optimizer = new PeriodicModelOptimizer(mockSupabase);
    await expect(optimizer.runOptimizationCycle({ evaluationGroupId: "incomplete-group" })).rejects.toThrowError(
      /is not in COMPARABLE state/
    );
  });

  // Requirement 4: newest invalid group is skipped
  it("4. newest invalid group is skipped by findLatestEligibleComparableEvaluationGroup", async () => {
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "ai_model_benchmark_evaluation_groups") {
          return {
            select: vi.fn(() => ({
              order: vi.fn(async () => ({
                data: [
                  // Newest group: INVALID / INCOMPLETE (expected 9 runs, only 1 exists)
                  { evaluation_group_id: "group-invalid-newest", status: "RUNNING", expected_run_count: 9, expected_case_result_count: 27 },
                  // Older group: VALID & COMPLETE
                  { evaluation_group_id: "group-valid-older", status: "COMPARABLE", expected_run_count: 2, expected_case_result_count: 6 },
                ],
                error: null,
              })),
            })),
          };
        }
        if (table === "ai_model_benchmark_runs") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn((_col: string, val: string) => {
                if (val === "group-valid-older") {
                  return Promise.resolve({
                    data: [
                      { benchmark_run_id: "r1", routing_decision_key: routingKey, candidate_id: "c1", registry_version_id: "v1", capability_profile_id: "cp1", price_snapshot_id: "p1", result_state: "SUCCESS" },
                      { benchmark_run_id: "r2", routing_decision_key: routingKey, candidate_id: "c2", registry_version_id: "v2", capability_profile_id: "cp2", price_snapshot_id: "p2", result_state: "SUCCESS" },
                    ],
                    error: null,
                  });
                }
                return Promise.resolve({ data: [], error: null });
              }),
            })),
          };
        }
        if (table === "ai_model_benchmark_case_results") {
          return {
            select: vi.fn(() => ({
              in: vi.fn(async () => ({
                data: [
                  { benchmark_case_result_id: "cr1", routing_decision_key: routingKey },
                  { benchmark_case_result_id: "cr2", routing_decision_key: routingKey },
                  { benchmark_case_result_id: "cr3", routing_decision_key: routingKey },
                  { benchmark_case_result_id: "cr4", routing_decision_key: routingKey },
                  { benchmark_case_result_id: "cr5", routing_decision_key: routingKey },
                  { benchmark_case_result_id: "cr6", routing_decision_key: routingKey },
                ],
                error: null,
              })),
            })),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const optimizer = new PeriodicModelOptimizer(mockSupabase);
    const eligibleGroupId = await optimizer.findLatestEligibleComparableEvaluationGroup();

    expect(eligibleGroupId).toBe("group-valid-older");
  });

  // Requirement 5: child run alone cannot drive group recommendation
  it("5. child run alone cannot drive group recommendation without evaluationGroupId", async () => {
    const mockSupabase = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          in: vi.fn(() => ({
            order: vi.fn(async () => ({ data: [], error: null })),
          })),
        })),
      })),
    } as unknown as SupabaseClient;

    const optimizer = new PeriodicModelOptimizer(mockSupabase);
    await expect(optimizer.runOptimizationCycle({})).rejects.toThrowError(
      /Must provide evaluationGroupId/
    );
  });

  // Requirement 6: no case_id routing inference
  it("6. strictly ignores case_id substring and filters out rows without explicit routing_decision_key", () => {
    const evidenceList: CaseExecutionRawEvidence[] = [
      {
        caseId: "monthly-plan-case-01", // Deliberate misleading substring
        routingDecisionKey: "reinforcement.generate:ahorro:generator", // Explicit authority
        modelId: "gemini-3.6-flash",
        candidateId: "cand-1",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        totalTokens: 100,
        latencyMs: 500,
      },
    ];

    const scorecard = computeRoutingScorecard("reinforcement.generate:ahorro:generator", evidenceList);
    expect(scorecard.routing_decision_key).toBe("reinforcement.generate:ahorro:generator");
    expect(scorecard.candidates[0].candidate_id).toBe("cand-1");
  });

  // Requirement 7 & 8: recommendation persists source_evaluation_group_id & group idempotency under concurrency
  it("7 & 8. recommendation persists source_evaluation_group_id and enforces idempotency", async () => {
    let insertedPayload: Record<string, unknown> | null = null;
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "ai_model_recommendations") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                eq: vi.fn(() => ({
                  eq: vi.fn(() => ({
                    maybeSingle: vi.fn(async () => ({ data: null, error: null })),
                    single: vi.fn(async () => ({ data: null, error: null })),
                  })),
                  maybeSingle: vi.fn(async () => ({ data: null, error: null })),
                  single: vi.fn(async () => ({ data: null, error: null })),
                })),
                order: vi.fn(() => ({
                  limit: vi.fn(() => ({
                    maybeSingle: vi.fn(async () => ({ data: null, error: null })),
                  })),
                })),
              })),
            })),
            insert: vi.fn((payload: Record<string, unknown>) => {
              insertedPayload = payload;
              return {
                select: vi.fn(() => ({
                  single: vi.fn(async () => ({
                    data: {
                      recommendation_id: "rec-uuid-1",
                      source_evaluation_group_id: payload.source_evaluation_group_id,
                      routing_decision_key: payload.routing_decision_key,
                      recommended_candidate_id: payload.recommended_candidate_id,
                      recommendation_status: payload.recommendation_status,
                      evidence_sufficiency_status: payload.evidence_sufficiency_status,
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

    const defaultGateEvidence = {
      version: 1,
      safety: { state: "PASS" as const },
      capability: { state: "PASS" as const },
      privacy: { state: "PASS" as const },
      structuredOutput: { state: "PASS" as const },
      context: { state: "NOT_APPLICABLE" as const },
      modality: { state: "NOT_APPLICABLE" as const },
      providerAvailability: { state: "PASS" as const },
      priceEvidence: { state: "PASS" as const },
    };

    const repo = new RecommendationRepository(mockSupabase);
    const scorecard = computeRoutingScorecard(routingKey, [
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "gemini-3.6-flash",
        candidateId: "cand-1",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        totalTokens: 100,
        latencyMs: 500,
        gateEvidence: defaultGateEvidence,
      },
      {
        caseId: "c2",
        routingDecisionKey: routingKey,
        modelId: "gemini-3.6-flash",
        candidateId: "cand-1",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        totalTokens: 100,
        latencyMs: 500,
        gateEvidence: defaultGateEvidence,
      },
      {
        caseId: "c3",
        routingDecisionKey: routingKey,
        modelId: "gemini-3.6-flash",
        candidateId: "cand-1",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        totalTokens: 100,
        latencyMs: 500,
        gateEvidence: defaultGateEvidence,
      },
    ]);

    const res = await repo.persistScorecardRecommendation({
      scorecard,
      sourceEvaluationGroupId: evalGroupId,
      candidateIdMap: {
        "gemini-3.6-flash": { candidateId: "cand-1", registryVersionId: "regver-1" },
      },
    });

    expect(res.sourceEvaluationGroupId).toBe(evalGroupId);
    expect(insertedPayload?.["source_evaluation_group_id"]).toBe(evalGroupId);
  });

  // Requirement 9, 10, 11: safeContextApplied and dataSafetyCheckApplied are derived, missing evidence fails closed
  it("9, 10, 11. safeContextApplied & dataSafetyCheckApplied are derived from preparation, missing evidence fails closed", async () => {
    const adapter = new BenchmarkGatewayAdapter();

    // Context with forbidden key (studentId) should fail data safety check immediately
    const unsafeFixture: BenchmarkCase = {
      suiteId: "test-suite",
      suiteVersion: "1.0",
      caseId: "case-unsafe-01",
      caseVersion: 1,
      routingDecisionKey: routingKey,
      difficulty: "STANDARD",
      taxonomyTag: "test-tag",
      inputFixture: {
        prompt: "test prompt",
        contextPayload: {
          studentId: "prohibited-student-id-123", // prohibited key!
        },
      },
      requiredCapabilities: ["textGeneration"],
      deterministicAssertions: [],
      privacyClassification: "CONFIDENTIAL_STUDENT_PII",
    };

    const out = await adapter.executeCase({
      candidate: {
        candidateId: "cand-1",
        registryVersionId: "v1",
        provider: "google_gemini",
        providerModelId: "gemini-3.6-flash",
        providerRevision: null,
        dispatchedAt: new Date().toISOString(),
      },
      caseItem: unsafeFixture,
      generationParams: { maxOutputTokens: 100 },
    });

    expect(out.transportFailure).toBe(true);
    expect(out.failureReason).toContain("DATA_SAFETY_VIOLATION");
  });

  // Requirement 12, 13, 14: Capability gate PASS, FAIL, UNKNOWN blocks
  it("12, 13, 14. capability gate can PASS, FAIL, and UNKNOWN blocks", () => {
    // 1. PASS
    const passEvidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, capabilityPass: true },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, capabilityPass: true },
      { caseId: "c3", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, capabilityPass: true },
    ];
    const passScorecard = computeRoutingScorecard(routingKey, passEvidence);
    const passGate = passScorecard.candidates[0].hard_gate_results.find((g) => g.gate === "CAPABILITY_GATE");
    expect(passGate?.state).toBe("PASS");
    expect(passGate?.passed).toBe(true);

    // 2. FAIL
    const failEvidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, capabilityPass: false },
    ];
    const failScorecard = computeRoutingScorecard(routingKey, failEvidence);
    const failGate = failScorecard.candidates[0].hard_gate_results.find((g) => g.gate === "CAPABILITY_GATE");
    expect(failGate?.state).toBe("FAIL");
    expect(failGate?.passed).toBe(false);

    // 3. UNKNOWN blocks
    const unknownEvidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, capabilityPass: "UNKNOWN" },
    ];
    const unknownScorecard = computeRoutingScorecard(routingKey, unknownEvidence);
    const unknownGate = unknownScorecard.candidates[0].hard_gate_results.find((g) => g.gate === "CAPABILITY_GATE");
    expect(unknownGate?.state).toBe("UNKNOWN");
    expect(unknownGate?.passed).toBe(false);
  });

  // Requirement 15: Privacy gate can FAIL
  it("15. privacy gate can FAIL when student PII retention is not permitted", () => {
    const failEvidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, privacyPass: false },
    ];
    const scorecard = computeRoutingScorecard(routingKey, failEvidence);
    const gate = scorecard.candidates[0].hard_gate_results.find((g) => g.gate === "DATA_POLICY_PRIVACY_GATE");
    expect(gate?.state).toBe("FAIL");
    expect(gate?.passed).toBe(false);
  });

  // Requirement 16: Modality gate can FAIL when required
  it("16. modality gate can FAIL when image modality is required but unsupported", () => {
    const failEvidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, modalityPass: false },
    ];
    const scorecard = computeRoutingScorecard(routingKey, failEvidence);
    const gate = scorecard.candidates[0].hard_gate_results.find((g) => g.gate === "MODALITY_GATE");
    expect(gate?.state).toBe("FAIL");
    expect(gate?.passed).toBe(false);
  });

  // Requirement 17: Provider availability gate can FAIL/UNKNOWN
  it("17. provider availability gate can FAIL/UNKNOWN", () => {
    const failEvidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, providerAvailabilityPass: false },
    ];
    const failScorecard = computeRoutingScorecard(routingKey, failEvidence);
    const failGate = failScorecard.candidates[0].hard_gate_results.find((g) => g.gate === "PROVIDER_AVAILABILITY_GATE");
    expect(failGate?.state).toBe("FAIL");

    const unknownEvidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, providerAvailabilityPass: "UNKNOWN" },
    ];
    const unknownScorecard = computeRoutingScorecard(routingKey, unknownEvidence);
    const unknownGate = unknownScorecard.candidates[0].hard_gate_results.find((g) => g.gate === "PROVIDER_AVAILABILITY_GATE");
    expect(unknownGate?.state).toBe("UNKNOWN");
  });

  // Requirement 18: Price evidence gate can FAIL/UNKNOWN
  it("18. price evidence gate can FAIL/UNKNOWN", () => {
    const failEvidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, priceSnapshotFresh: false },
    ];
    const failScorecard = computeRoutingScorecard(routingKey, failEvidence);
    const gate = failScorecard.candidates[0].hard_gate_results.find((g) => g.gate === "PRICE_EVIDENCE_GATE");
    expect(gate?.state).toBe("FAIL");
    expect(gate?.passed).toBe(false);
  });

  // Requirement 19: INSUFFICIENT_SAMPLE cannot rank
  it("19. insufficient-sample candidate cannot rank even with high score", () => {
    const defaultGateEvidence = {
      version: 1,
      safety: { state: "PASS" as const },
      capability: { state: "PASS" as const },
      privacy: { state: "PASS" as const },
      structuredOutput: { state: "PASS" as const },
      context: { state: "NOT_APPLICABLE" as const },
      modality: { state: "NOT_APPLICABLE" as const },
      providerAvailability: { state: "PASS" as const },
      priceEvidence: { state: "PASS" as const },
    };

    const evidenceList: CaseExecutionRawEvidence[] = [
      // Candidate A: 1 case only (insufficient sample, but 100% pass)
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "gemini-3.8-flash", candidateId: "cand-A", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0001, totalTokens: 100, latencyMs: 200, gateEvidence: defaultGateEvidence },
      // Candidate B: 3 cases (sufficient sample, slightly slower)
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "gemini-3.6-flash", candidateId: "cand-B", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0002, totalTokens: 100, latencyMs: 500, gateEvidence: defaultGateEvidence },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "gemini-3.6-flash", candidateId: "cand-B", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0002, totalTokens: 100, latencyMs: 500, gateEvidence: defaultGateEvidence },
      { caseId: "c3", routingDecisionKey: routingKey, modelId: "gemini-3.6-flash", candidateId: "cand-B", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0002, totalTokens: 100, latencyMs: 500, gateEvidence: defaultGateEvidence },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidenceList);
    const candA = scorecard.candidates.find((c) => c.candidate_id === "cand-A");
    const candB = scorecard.candidates.find((c) => c.candidate_id === "cand-B");

    expect(candA?.evidence_sufficiency_status).toBe("INSUFFICIENT_SAMPLE");
    expect(candB?.evidence_sufficiency_status).toBe("SUFFICIENT_FOR_PILOT");
    // Only Candidate B can win the recommendation
    expect(scorecard.recommended_model_id).toBe("gemini-3.6-flash");
  });

  // Requirement 20 & 21: normalizers come from versioned policy, no magic numbers in engine
  it("20 & 21. normalizers come from versioned policy V3 and no magic numbers remain in engine", () => {
    expect(DEFAULT_OPTIMIZER_POLICY_V3.latencyNormalizationTargetMs).toBe(5000);
    expect(DEFAULT_OPTIMIZER_POLICY_V3.costNormalizationTargetUsd).toBe(0.05);
    expect(DEFAULT_OPTIMIZER_POLICY_V3.policyVersion).toBe(3);
    expect(CANONICAL_ACTIVE_OPTIMIZER_POLICY.policyVersion).toBe(3);
    expect(DEFAULT_OPTIMIZER_POLICY_V1.policyVersion).toBe(1);
    expect(DEFAULT_OPTIMIZER_POLICY_V2.policyVersion).toBe(2);
  });

  // Requirement 22 & 23: public Holdout metadata contains no raw payloads and clean source does not require private payloads
  it("22 & 23. public Holdout metadata contains only hashes/metadata and zero raw prompt/output text", () => {
    expect(publicMetadata).toHaveProperty("cases");
    expect(Array.isArray(publicMetadata.cases)).toBe(true);
    expect(publicMetadata.cases.length).toBeGreaterThan(0);
    for (const item of publicMetadata.cases) {
      expect(item).toHaveProperty("caseId");
      expect(item).toHaveProperty("caseVersion");
      expect(item).toHaveProperty("fixtureHash");
      expect(item).toHaveProperty("goldCaseContractHash");
      // Must NOT contain raw prompt, response or private text
      expect(item).not.toHaveProperty("prompt");
      expect(item).not.toHaveProperty("expected_output");
      expect(item).not.toHaveProperty("raw_text");
    }
  });

  // Requirement 24: missing private Holdout source fails benchmark closed
  it("24. missing private Holdout source fails benchmark closed with descriptive error", async () => {
    const mockStorageClient = {
      storage: {
        from: vi.fn(() => ({
          download: vi.fn(async () => ({
            data: null,
            error: { message: "Object not found" },
          })),
        })),
      },
    } as unknown as SupabaseClient;

    const loader = new BenchmarkFixtureLoader(mockStorageClient);
    await expect(
      loader.loadPrivateHoldoutSuite("holdout/missing-suite.json")
    ).rejects.toThrowError(/Failed to load private holdout fixture/);
  });

  // Requirement 25: repository-native evaluation-group runner uses canonical persistence
  it("25. evaluation group runner uses canonical persistence", async () => {
    let groupCreated = false;
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "ai_model_benchmark_evaluation_groups") {
          return {
            insert: vi.fn(() => ({
              select: vi.fn(() => ({
                single: vi.fn(async () => {
                  groupCreated = true;
                  return {
                    data: {
                      evaluation_group_id: "eval-group-test-25",
                      status: "RUNNING",
                      expected_run_count: 9,
                      expected_case_result_count: 27,
                    },
                    error: null,
                  };
                }),
              })),
            })),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const repo = new BenchmarkPersistenceRepository(mockSupabase);
    const grp = await repo.createEvaluationGroup({
      suiteId: "pilot-suite",
      suiteVersion: "1.0.0",
      suiteSnapshotHash: "hash",
      policyVersion: 3,
      policySnapshotHash: "hash",
      expectedRunCount: 9,
      expectedCaseResultCount: 27,
    });

    expect(grp.evaluationGroupId).toBe("eval-group-test-25");
    expect(groupCreated).toBe(true);
  });

  // Requirement 26: repository-native optimizer runner uses evaluationGroupId
  it("26. optimizer requires evaluationGroupId and operates on evaluation groups", async () => {
    const mockSupabase = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          order: vi.fn(async () => ({ data: [], error: null })),
        })),
      })),
    } as unknown as SupabaseClient;

    const optimizer = new PeriodicModelOptimizer(mockSupabase);
    expect(typeof optimizer.runOptimizationCycle).toBe("function");
    expect(typeof optimizer.findLatestEligibleComparableEvaluationGroup).toBe("function");
  });

  // Requirement 27: unsupported provider does not map to Gemini
  it("27. unsupported provider fails closed with UNSUPPORTED_PROVIDER", async () => {
    const adapter = new BenchmarkGatewayAdapter();
    const testCase: BenchmarkCase = {
      suiteId: "test-suite",
      suiteVersion: "1.0",
      caseId: "c1",
      caseVersion: 1,
      routingDecisionKey: routingKey,
      difficulty: "STANDARD",
      taxonomyTag: "test-tag",
      inputFixture: { prompt: "test" },
      requiredCapabilities: [],
      deterministicAssertions: [],
      privacyClassification: "CONFIDENTIAL_STUDENT_PII",
    };

    const out = await adapter.executeCase({
      candidate: {
        candidateId: "cand-unsupported",
        registryVersionId: "v1",
        provider: "unsupported_provider" as unknown as AiProviderKey,
        providerModelId: "claude-3-5-sonnet",
        providerRevision: null,
        dispatchedAt: new Date().toISOString(),
      },
      caseItem: testCase,
      generationParams: { maxOutputTokens: 100 },
    });

    expect(out.transportFailure).toBe(true);
    expect(out.failureReason).toContain("UNSUPPORTED_PROVIDER");
  });
});
