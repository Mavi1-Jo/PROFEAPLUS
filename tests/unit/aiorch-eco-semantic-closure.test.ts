import { describe, it, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PeriodicModelOptimizer } from "@/lib/ai-orchestrator-economics/optimizer/periodic-optimizer";
import {
  computeRoutingScorecard,
  type CaseExecutionRawEvidence,
} from "@/lib/ai-orchestrator-economics/benchmark/scorecard-engine";
import {
  adjudicateEvaluationGroupComparability,
} from "@/lib/ai-orchestrator-economics/benchmark/comparability-adjudicator";
import {
  DEFAULT_OPTIMIZER_POLICY_V3,
} from "@/lib/ai-orchestrator-economics/optimizer/policy";
import type { PersistedGateEvidenceV1 } from "@/lib/ai-orchestrator-economics/benchmark/types";

describe("AIORCH-ECO: Mandatory Semantic Closure Tests (Section 16 Requirements)", () => {
  const routingKey = "reinforcement.generate:ahorro:generator";
  const validEvalGroupId = "eval-group-comparable-001";
  const completedEvalGroupId = "eval-group-completed-001";

  const validGateEvidenceV1: PersistedGateEvidenceV1 = {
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

  // 1. COMPLETED group cannot optimize
  it("1. COMPLETED group cannot optimize", async () => {
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "ai_model_benchmark_evaluation_groups") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(async () => ({
                  data: {
                    evaluation_group_id: completedEvalGroupId,
                    status: "COMPLETED", // COMPLETED but NOT YET COMPARABLE
                    expected_run_count: 2,
                    expected_case_result_count: 6,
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
    await expect(
      optimizer.runOptimizationCycle({ evaluationGroupId: completedEvalGroupId })
    ).rejects.toThrowError(/is not in COMPARABLE state/);
  });

  // 2. COMPARABLE group can optimize
  it("2. COMPARABLE group can optimize", async () => {
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "ai_model_benchmark_evaluation_groups") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(async () => ({
                  data: {
                    evaluation_group_id: validEvalGroupId,
                    status: "COMPARABLE",
                    expected_run_count: 1,
                    expected_case_result_count: 3,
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
                    benchmark_run_id: "run-1",
                    routing_decision_key: routingKey,
                    candidate_id: "cand-1",
                    registry_version_id: "regver-1",
                  },
                ],
                error: null,
              })),
            })),
          };
        }
        if (table === "ai_model_benchmark_case_results") {
          return {
            select: vi.fn(() => ({
              in: vi.fn(() => ({
                order: vi.fn(async () => ({
                  data: [
                    { case_id: "c1", candidate_id: "cand-1", registry_version_id: "regver-1", routing_decision_key: routingKey, reliability_status: "SUCCESS", passed: true, estimated_cost_usd: 0.0001, input_tokens: 100, output_tokens: 50, latency_ms: 500, gate_evidence: validGateEvidenceV1 },
                    { case_id: "c2", candidate_id: "cand-1", registry_version_id: "regver-1", routing_decision_key: routingKey, reliability_status: "SUCCESS", passed: true, estimated_cost_usd: 0.0001, input_tokens: 100, output_tokens: 50, latency_ms: 500, gate_evidence: validGateEvidenceV1 },
                    { case_id: "c3", candidate_id: "cand-1", registry_version_id: "regver-1", routing_decision_key: routingKey, reliability_status: "SUCCESS", passed: true, estimated_cost_usd: 0.0001, input_tokens: 100, output_tokens: 50, latency_ms: 500, gate_evidence: validGateEvidenceV1 },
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
              data: [{ candidate_id: "cand-1", provider_model_id: "gemini-2.5-flash" }],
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
                  })),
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
    const result = await optimizer.runOptimizationCycle({ evaluationGroupId: validEvalGroupId });

    expect(result.evaluationGroupId).toBe(validEvalGroupId);
    expect(result.scorecards[0].recommendation_status).toBe("RECOMMEND");
    expect(result.scorecards[0].recommended_model_id).toBe("gemini-2.5-flash");
  });

  // 3 & 4. Adjudicator promotes valid COMPLETED -> COMPARABLE
  it("3 & 4. adjudicator promotes valid COMPLETED -> COMPARABLE", async () => {
    let updatedStatus: string | null = null;
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "ai_model_benchmark_evaluation_groups") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                maybeSingle: vi.fn(async () => ({
                  data: {
                    evaluation_group_id: "group-adjudicate-1",
                    status: "COMPLETED",
                    suite_id: "suite-1",
                    suite_snapshot_hash: "hash-suite",
                    policy_version: 3,
                    policy_snapshot_hash: "hash-policy",
                    expected_run_count: 1,
                    expected_case_result_count: 1,
                    authorization_metadata: { admin: true },
                  },
                  error: null,
                })),
              })),
            })),
            update: vi.fn((payload: { status: string }) => {
              updatedStatus = payload.status;
              return {
                eq: vi.fn(async () => ({ data: null, error: null })),
              };
            }),
          };
        }
        if (table === "ai_model_benchmark_runs") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(async () => ({
                data: [
                  {
                    benchmark_run_id: "run-adj-1",
                    evaluation_group_id: "group-adjudicate-1",
                    routing_decision_key: routingKey,
                    candidate_id: "c-1",
                    registry_version_id: "v-1",
                    capability_profile_id: "cp-1",
                    price_snapshot_id: "ps-1",
                    suite_id: "suite-1",
                    suite_snapshot_hash: "hash-suite",
                    benchmark_policy_version: 3,
                    generation_parameters_hash: "gen-hash-1",
                    authorized_by: "admin-1",
                  },
                ],
                error: null,
              })),
            })),
          };
        }
        if (table === "ai_model_benchmark_case_results") {
          return {
            select: vi.fn(() => ({
              in: vi.fn(async () => ({
                data: [
                  {
                    benchmark_case_result_id: "cr-1",
                    benchmark_run_id: "run-adj-1",
                    routing_decision_key: routingKey,
                    gate_evidence: validGateEvidenceV1,
                  },
                ],
                error: null,
              })),
            })),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const result = await adjudicateEvaluationGroupComparability("group-adjudicate-1", {
      client: mockSupabase,
    });

    expect(result.valid).toBe(true);
    expect(result.status).toBe("COMPARABLE");
    expect(updatedStatus).toBe("COMPARABLE");
  });

  // 5. Invalid COMPLETED -> INVALIDATED
  it("5. invalid COMPLETED -> INVALIDATED when required runs are missing", async () => {
    let updatedStatus: string | null = null;
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "ai_model_benchmark_evaluation_groups") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                maybeSingle: vi.fn(async () => ({
                  data: {
                    evaluation_group_id: "group-invalid-1",
                    status: "COMPLETED",
                    expected_run_count: 9,
                    expected_case_result_count: 27,
                  },
                  error: null,
                })),
              })),
            })),
            update: vi.fn((payload: { status: string }) => {
              updatedStatus = payload.status;
              return {
                eq: vi.fn(async () => ({ data: null, error: null })),
              };
            }),
          };
        }
        if (table === "ai_model_benchmark_runs") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(async () => ({
                data: [], // 0 runs instead of 9!
                error: null,
              })),
            })),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const result = await adjudicateEvaluationGroupComparability("group-invalid-1", {
      client: mockSupabase,
    });

    expect(result.valid).toBe(false);
    expect(result.status).toBe("INVALIDATED");
    expect(updatedStatus).toBe("INVALIDATED");
  });

  // 6 & 7. Selector skips newer COMPLETED and newer INVALIDATED
  it("6 & 7. selector skips newer COMPLETED and newer INVALIDATED and selects older COMPARABLE", async () => {
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "ai_model_benchmark_evaluation_groups") {
          return {
            select: vi.fn(() => ({
              order: vi.fn(async () => ({
                data: [
                  { evaluation_group_id: "g-newest-completed", status: "COMPLETED", expected_run_count: 1, expected_case_result_count: 1 },
                  { evaluation_group_id: "g-newest-invalidated", status: "INVALIDATED", expected_run_count: 1, expected_case_result_count: 1 },
                  { evaluation_group_id: "g-older-comparable", status: "COMPARABLE", expected_run_count: 1, expected_case_result_count: 1 },
                ],
                error: null,
              })),
            })),
          };
        }
        if (table === "ai_model_benchmark_runs") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(async () => ({
                data: [
                  { benchmark_run_id: "r-1", routing_decision_key: routingKey, candidate_id: "c-1", registry_version_id: "v-1", capability_profile_id: "cp-1" },
                ],
                error: null,
              })),
            })),
          };
        }
        if (table === "ai_model_benchmark_case_results") {
          return {
            select: vi.fn(() => ({
              in: vi.fn(async () => ({
                data: [
                  { benchmark_case_result_id: "cr-1", routing_decision_key: routingKey, gate_evidence: validGateEvidenceV1 },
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
    const selected = await optimizer.findLatestEligibleComparableEvaluationGroup();

    expect(selected).toBe("g-older-comparable");
  });

  // 9, 10, 11. Unsupported gate_evidence version blocks recommendation
  it("9, 10, 11. unsupported gate_evidence version blocks recommendation", () => {
    const unsupportedEvidence: CaseExecutionRawEvidence[] = [
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        candidateId: "cand-1",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        gateEvidence: { version: 999 } as unknown as PersistedGateEvidenceV1, // Unsupported version!
      },
      {
        caseId: "c2",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        candidateId: "cand-1",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        gateEvidence: { version: 999 } as unknown as PersistedGateEvidenceV1,
      },
      {
        caseId: "c3",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        candidateId: "cand-1",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        gateEvidence: { version: 999 } as unknown as PersistedGateEvidenceV1,
      },
    ];

    const scorecard = computeRoutingScorecard(routingKey, unsupportedEvidence, DEFAULT_OPTIMIZER_POLICY_V3);
    expect(scorecard.recommendation_status).toBe("NO_RECOMMENDATION_FAILED_HARD_GATES");
    expect(scorecard.recommended_model_id).toBeNull();
  });

  // 12. Missing capability evidence => UNKNOWN => cannot recommend
  it("12. missing capability evidence => UNKNOWN => cannot recommend", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        gateEvidence: {
          ...validGateEvidenceV1,
          capability: { state: "UNKNOWN" },
        },
      },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, DEFAULT_OPTIMIZER_POLICY_V3);
    const gate = scorecard.candidates[0].hard_gate_results.find((g) => g.gate === "CAPABILITY_GATE");
    expect(gate?.state).toBe("UNKNOWN");
    expect(gate?.passed).toBe(false);
  });

  // 13. Missing privacy evidence => UNKNOWN => cannot recommend
  it("13. missing privacy evidence => UNKNOWN => cannot recommend", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        gateEvidence: {
          ...validGateEvidenceV1,
          privacy: { state: "UNKNOWN" },
        },
      },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, DEFAULT_OPTIMIZER_POLICY_V3);
    const gate = scorecard.candidates[0].hard_gate_results.find((g) => g.gate === "DATA_POLICY_PRIVACY_GATE");
    expect(gate?.state).toBe("UNKNOWN");
    expect(gate?.passed).toBe(false);
  });

  // 14. Missing provider availability evidence => UNKNOWN => cannot recommend
  it("14. missing provider availability evidence => UNKNOWN => cannot recommend", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        gateEvidence: {
          ...validGateEvidenceV1,
          providerAvailability: { state: "UNKNOWN" },
        },
      },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, DEFAULT_OPTIMIZER_POLICY_V3);
    const gate = scorecard.candidates[0].hard_gate_results.find((g) => g.gate === "PROVIDER_AVAILABILITY_GATE");
    expect(gate?.state).toBe("UNKNOWN");
    expect(gate?.passed).toBe(false);
  });

  // 15. Missing price evidence => UNKNOWN => cannot recommend
  it("15. missing price evidence => UNKNOWN => cannot recommend", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        gateEvidence: {
          ...validGateEvidenceV1,
          priceEvidence: { state: "UNKNOWN" },
        },
      },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, DEFAULT_OPTIMIZER_POLICY_V3);
    const gate = scorecard.candidates[0].hard_gate_results.find((g) => g.gate === "PRICE_EVIDENCE_GATE");
    expect(gate?.state).toBe("UNKNOWN");
    expect(gate?.passed).toBe(false);
  });

  // 16. Missing safety evidence => UNKNOWN => cannot recommend
  it("16. missing safety evidence => UNKNOWN => cannot recommend", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        gateEvidence: {
          ...validGateEvidenceV1,
          safety: { state: "UNKNOWN" },
        },
      },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, DEFAULT_OPTIMIZER_POLICY_V3);
    const gate = scorecard.candidates[0].hard_gate_results.find((g) => g.gate === "SAFETY_GATE");
    expect(gate?.state).toBe("UNKNOWN");
    expect(gate?.passed).toBe(false);
  });

  // 17. Missing structured-output evidence blocks when structured output required
  it("17. missing structured-output evidence blocks when structured output required", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        gateEvidence: {
          ...validGateEvidenceV1,
          structuredOutput: { state: "UNKNOWN" },
        },
      },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, DEFAULT_OPTIMIZER_POLICY_V3);
    const gate = scorecard.candidates[0].hard_gate_results.find((g) => g.gate === "STRUCTURED_OUTPUT_GATE");
    expect(gate?.state).toBe("UNKNOWN");
    expect(gate?.passed).toBe(false);
  });

  // 18. Missing context evidence blocks when context requirement applies
  it("18. missing context evidence blocks when context requirement applies", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        gateEvidence: {
          ...validGateEvidenceV1,
          context: { state: "UNKNOWN" },
        },
      },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, DEFAULT_OPTIMIZER_POLICY_V3);
    const gate = scorecard.candidates[0].hard_gate_results.find((g) => g.gate === "CONTEXT_CAPABILITY_GATE");
    expect(gate?.state).toBe("UNKNOWN");
    expect(gate?.passed).toBe(false);
  });

  // 19. Missing modality evidence blocks when modality requirement applies
  it("19. missing modality evidence blocks when modality requirement applies", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        gateEvidence: {
          ...validGateEvidenceV1,
          modality: { state: "UNKNOWN" },
        },
      },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, DEFAULT_OPTIMIZER_POLICY_V3);
    const gate = scorecard.candidates[0].hard_gate_results.find((g) => g.gate === "MODALITY_GATE");
    expect(gate?.state).toBe("UNKNOWN");
    expect(gate?.passed).toBe(false);
  });

  // 20. Structured output NOT_APPLICABLE is neutral when operation does not require it
  it("20. structured output NOT_APPLICABLE is neutral", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        gateEvidence: {
          ...validGateEvidenceV1,
          structuredOutput: { state: "NOT_APPLICABLE" },
        },
      },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, DEFAULT_OPTIMIZER_POLICY_V3);
    const gate = scorecard.candidates[0].hard_gate_results.find((g) => g.gate === "STRUCTURED_OUTPUT_GATE");
    expect(gate?.state).toBe("NOT_APPLICABLE");
    expect(gate?.passed).toBe(true);
  });

  // 21. Modality NOT_APPLICABLE is neutral when no modality requirement exists
  it("21. modality NOT_APPLICABLE is neutral", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        gateEvidence: {
          ...validGateEvidenceV1,
          modality: { state: "NOT_APPLICABLE" },
        },
      },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, DEFAULT_OPTIMIZER_POLICY_V3);
    const gate = scorecard.candidates[0].hard_gate_results.find((g) => g.gate === "MODALITY_GATE");
    expect(gate?.state).toBe("NOT_APPLICABLE");
    expect(gate?.passed).toBe(true);
  });

  // 22. Candidate with UNKNOWN required gate and perfect quality cannot win
  it("22. candidate with UNKNOWN required gate and perfect quality cannot win", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      // Candidate A: 100% pass, but UNKNOWN capability
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "gemini-3.8-flash",
        candidateId: "cand-A",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        latencyMs: 100,
        gateEvidence: { ...validGateEvidenceV1, capability: { state: "UNKNOWN" } },
      },
      {
        caseId: "c2",
        routingDecisionKey: routingKey,
        modelId: "gemini-3.8-flash",
        candidateId: "cand-A",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        latencyMs: 100,
        gateEvidence: { ...validGateEvidenceV1, capability: { state: "UNKNOWN" } },
      },
      {
        caseId: "c3",
        routingDecisionKey: routingKey,
        modelId: "gemini-3.8-flash",
        candidateId: "cand-A",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0001,
        latencyMs: 100,
        gateEvidence: { ...validGateEvidenceV1, capability: { state: "UNKNOWN" } },
      },
      // Candidate B: 100% pass, all gates PASS
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        candidateId: "cand-B",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0002,
        latencyMs: 500,
        gateEvidence: validGateEvidenceV1,
      },
      {
        caseId: "c2",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        candidateId: "cand-B",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0002,
        latencyMs: 500,
        gateEvidence: validGateEvidenceV1,
      },
      {
        caseId: "c3",
        routingDecisionKey: routingKey,
        modelId: "gemini-2.5-flash",
        candidateId: "cand-B",
        reliabilityStatus: "SUCCESS",
        passed: true,
        estimatedCostUsd: 0.0002,
        latencyMs: 500,
        gateEvidence: validGateEvidenceV1,
      },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, DEFAULT_OPTIMIZER_POLICY_V3);
    expect(scorecard.recommended_model_id).toBe("gemini-2.5-flash");
  });

  // 23. Candidate with all gates PASS and sufficient evidence can rank
  it("23. candidate with all gates PASS and sufficient evidence can rank", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0001, gateEvidence: validGateEvidenceV1 },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0001, gateEvidence: validGateEvidenceV1 },
      { caseId: "c3", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0001, gateEvidence: validGateEvidenceV1 },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, DEFAULT_OPTIMIZER_POLICY_V3);
    expect(scorecard.candidates[0].hard_gate_pass).toBe(true);
    expect(scorecard.recommendation_status).toBe("RECOMMEND");
  });

  // 24. INSUFFICIENT_SAMPLE still cannot rank
  it("24. INSUFFICIENT_SAMPLE still cannot rank", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0001, gateEvidence: validGateEvidenceV1 },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, DEFAULT_OPTIMIZER_POLICY_V3);
    expect(scorecard.candidates[0].evidence_sufficiency_status).toBe("INSUFFICIENT_SAMPLE");
    expect(scorecard.recommendation_status).toBe("NO_RECOMMENDATION_INSUFFICIENT_EVIDENCE");
  });

  // 25. Legacy result without gate_evidence cannot create new recommendation
  it("25. legacy result without gate_evidence cannot create new recommendation", () => {
    const legacyEvidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0001 },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0001 },
      { caseId: "c3", routingDecisionKey: routingKey, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0001 },
    ];

    const scorecard = computeRoutingScorecard(routingKey, legacyEvidence, DEFAULT_OPTIMIZER_POLICY_V3);
    expect(scorecard.recommendation_status).toBe("NO_RECOMMENDATION_FAILED_HARD_GATES");
  });

  // 26. Single benchmarkRunId cannot create canonical new recommendation
  it("26. single benchmarkRunId without evaluationGroupId cannot create canonical new recommendation", async () => {
    const mockSupabase = {} as SupabaseClient;
    const optimizer = new PeriodicModelOptimizer(mockSupabase);

    await expect(
      optimizer.runOptimizationCycle({ benchmarkRunId: "single-run-id" })
    ).rejects.toThrowError(/CANONICAL_OPTIMIZER_GROUP_ONLY/);
  });
});
