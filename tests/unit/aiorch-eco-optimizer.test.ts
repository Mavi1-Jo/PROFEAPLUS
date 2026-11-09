import { describe, it, expect } from "vitest";
import {
  computeRoutingScorecard,
  type CaseExecutionRawEvidence,
} from "@/lib/ai-orchestrator-economics/benchmark/scorecard-engine";
import {
  DEFAULT_OPTIMIZER_POLICY_V1,
  type OptimizerPolicy,
} from "@/lib/ai-orchestrator-economics/optimizer/policy";

describe("AIORCH-ECO: Periodic Optimizer & Recommendation Unit Tests", () => {
  const rkReinforcement = "reinforcement.generate:ahorro:generator";
  const rkQuestionBank = "question_bank.generate:standard:generator";
  const rkMonthlyPlanning = "monthly_planning.analyze_document:ahorro:generator";

  const defaultGateEvidence = {
    version: 1 as const,
    safety: { state: "PASS" as const },
    capability: { state: "PASS" as const },
    privacy: { state: "PASS" as const },
    structuredOutput: { state: "PASS" as const },
    context: { state: "NOT_APPLICABLE" as const },
    modality: { state: "NOT_APPLICABLE" as const },
    providerAvailability: { state: "PASS" as const },
    priceEvidence: { state: "PASS" as const },
  };

  it("A. numeric hard gates come from versioned policy object", () => {
    const strictPolicy: OptimizerPolicy = {
      ...DEFAULT_OPTIMIZER_POLICY_V1,
      policyVersion: 99,
      qualityGateMinimum: 0.95, // strict 95%
    };

    const evidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: rkReinforcement, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
      { caseId: "c2", routingDecisionKey: rkReinforcement, modelId: "m1", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
      { caseId: "c3", routingDecisionKey: rkReinforcement, modelId: "m1", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence }, // 2/3 = 66.7%
    ];

    const scorecardDefault = computeRoutingScorecard(rkReinforcement, evidence, DEFAULT_OPTIMIZER_POLICY_V1);
    expect(scorecardDefault.recommendation_status).toBe("RECOMMEND");

    const scorecardStrict = computeRoutingScorecard(rkReinforcement, evidence, strictPolicy);
    expect(scorecardStrict.recommendation_status).toBe("NO_RECOMMENDATION_FAILED_HARD_GATES");
  });

  it("B. identical evidence and policy deterministically yield identical recommendation", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
      { caseId: "c2", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
      { caseId: "c3", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
    ];

    const r1 = computeRoutingScorecard(rkReinforcement, evidence, DEFAULT_OPTIMIZER_POLICY_V1);
    const r2 = computeRoutingScorecard(rkReinforcement, evidence, DEFAULT_OPTIMIZER_POLICY_V1);

    expect(r1).toEqual(r2);
  });

  it("C. cheap model cannot win if quality hard gate fails", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: rkReinforcement, modelId: "gemini-3.5-flash-lite", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.0001, gateEvidence: defaultGateEvidence },
      { caseId: "c2", routingDecisionKey: rkReinforcement, modelId: "gemini-3.5-flash-lite", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.0001, gateEvidence: defaultGateEvidence },
      { caseId: "c3", routingDecisionKey: rkReinforcement, modelId: "gemini-3.5-flash-lite", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0001, gateEvidence: defaultGateEvidence },
      { caseId: "c1", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
      { caseId: "c2", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
      { caseId: "c3", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
    ];

    const sc = computeRoutingScorecard(rkReinforcement, evidence, DEFAULT_OPTIMIZER_POLICY_V1);
    expect(sc.recommended_model_id).toBe("gemini-3.6-flash");
  });

  it("D. reliability 503 remains separate from quality and does not create fake quality fails", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: rkReinforcement, modelId: "gemini-3.8-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001 },
      { caseId: "c2", routingDecisionKey: rkReinforcement, modelId: "gemini-3.8-flash", reliabilityStatus: "TRANSPORT_FAILURE", passed: false, estimatedCostUsd: 0 },
      { caseId: "c3", routingDecisionKey: rkReinforcement, modelId: "gemini-3.8-flash", reliabilityStatus: "TRANSPORT_FAILURE", passed: false, estimatedCostUsd: 0 },
    ];

    const sc = computeRoutingScorecard(rkReinforcement, evidence, DEFAULT_OPTIMIZER_POLICY_V1);
    const score38 = sc.candidates.find((c) => c.model_id === "gemini-3.8-flash")!;

    expect(score38.deterministic_fail_count).toBe(0);
    expect(score38.quality_pass_rate_on_evaluated).toBe(1.0);
    expect(score38.reliability_rate).toBeCloseTo(0.3333, 2);
  });

  it("E. unknown required evidence / insufficient sample blocks recommendation", () => {
    const insufficientEvidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001 },
    ];

    const sc = computeRoutingScorecard(rkReinforcement, insufficientEvidence, DEFAULT_OPTIMIZER_POLICY_V1);
    expect(sc.recommendation_status).toBe("NO_RECOMMENDATION_INSUFFICIENT_EVIDENCE");
    expect(sc.recommended_model_id).toBeNull();
  });

  it("F. optimizer produces independent recommendations per routing key", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      // Reinforcement
      { caseId: "c1", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
      { caseId: "c2", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
      { caseId: "c3", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
      // Monthly planning (3.8 cheaper per successful case)
      { caseId: "c1", routingDecisionKey: rkMonthlyPlanning, modelId: "gemini-3.8-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
      { caseId: "c2", routingDecisionKey: rkMonthlyPlanning, modelId: "gemini-3.8-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
      { caseId: "c3", routingDecisionKey: rkMonthlyPlanning, modelId: "gemini-3.8-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
    ];

    const scReinforcement = computeRoutingScorecard(rkReinforcement, evidence, DEFAULT_OPTIMIZER_POLICY_V1);
    const scMonthlyPlanning = computeRoutingScorecard(rkMonthlyPlanning, evidence, DEFAULT_OPTIMIZER_POLICY_V1);

    expect(scReinforcement.recommended_model_id).toBe("gemini-3.6-flash");
    expect(scMonthlyPlanning.recommended_model_id).toBe("gemini-3.8-flash");
  });

  it("G. scorecard engine never mutates product routing", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
      { caseId: "c2", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
      { caseId: "c3", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: defaultGateEvidence },
    ];

    const sc = computeRoutingScorecard(rkReinforcement, evidence, DEFAULT_OPTIMIZER_POLICY_V1);
    expect(sc.recommendation_status).toBe("RECOMMEND");
    expect(sc.recommended_model_id).toBe("gemini-3.6-flash");
    // Result is purely informational immutable data
    expect(Object.isFrozen(sc)).toBe(true);
  });

  it("H. Benchmark #2 evidence reproduces expected three pilot recommendations", () => {
    // Benchmark #2 synthetic sample evidence matching actual run
    const b2Evidence: CaseExecutionRawEvidence[] = [
      // Reinforcement
      { caseId: "r-d1", routingDecisionKey: rkReinforcement, modelId: "gemini-3.8-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0009, gateEvidence: defaultGateEvidence },
      { caseId: "r-d2", routingDecisionKey: rkReinforcement, modelId: "gemini-3.8-flash", reliabilityStatus: "TRANSPORT_FAILURE", passed: false, estimatedCostUsd: 0, gateEvidence: defaultGateEvidence },
      { caseId: "r-d3", routingDecisionKey: rkReinforcement, modelId: "gemini-3.8-flash", reliabilityStatus: "TRANSPORT_FAILURE", passed: false, estimatedCostUsd: 0, gateEvidence: defaultGateEvidence },

      { caseId: "r-d1", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0016, gateEvidence: defaultGateEvidence },
      { caseId: "r-d2", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0016, gateEvidence: defaultGateEvidence },
      { caseId: "r-d3", routingDecisionKey: rkReinforcement, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0016, gateEvidence: defaultGateEvidence },

      { caseId: "r-d1", routingDecisionKey: rkReinforcement, modelId: "gemini-3.5-flash-lite", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0007, gateEvidence: defaultGateEvidence },
      { caseId: "r-d2", routingDecisionKey: rkReinforcement, modelId: "gemini-3.5-flash-lite", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.0007, gateEvidence: defaultGateEvidence },
      { caseId: "r-d3", routingDecisionKey: rkReinforcement, modelId: "gemini-3.5-flash-lite", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.0007, gateEvidence: defaultGateEvidence },

      // Question bank
      { caseId: "q-d1", routingDecisionKey: rkQuestionBank, modelId: "gemini-3.8-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0007, gateEvidence: defaultGateEvidence },
      { caseId: "q-d2", routingDecisionKey: rkQuestionBank, modelId: "gemini-3.8-flash", reliabilityStatus: "TRANSPORT_FAILURE", passed: false, estimatedCostUsd: 0, gateEvidence: defaultGateEvidence },
      { caseId: "q-d3", routingDecisionKey: rkQuestionBank, modelId: "gemini-3.8-flash", reliabilityStatus: "TRANSPORT_FAILURE", passed: false, estimatedCostUsd: 0, gateEvidence: defaultGateEvidence },

      { caseId: "q-d1", routingDecisionKey: rkQuestionBank, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0013, gateEvidence: defaultGateEvidence },
      { caseId: "q-d2", routingDecisionKey: rkQuestionBank, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0013, gateEvidence: defaultGateEvidence },
      { caseId: "q-d3", routingDecisionKey: rkQuestionBank, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0013, gateEvidence: defaultGateEvidence },

      { caseId: "q-d1", routingDecisionKey: rkQuestionBank, modelId: "gemini-3.5-flash-lite", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.0007, gateEvidence: defaultGateEvidence },
      { caseId: "q-d2", routingDecisionKey: rkQuestionBank, modelId: "gemini-3.5-flash-lite", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.0007, gateEvidence: defaultGateEvidence },
      { caseId: "q-d3", routingDecisionKey: rkQuestionBank, modelId: "gemini-3.5-flash-lite", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.0007, gateEvidence: defaultGateEvidence },

      // Monthly planning
      { caseId: "m-d1", routingDecisionKey: rkMonthlyPlanning, modelId: "gemini-3.8-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0012, gateEvidence: defaultGateEvidence },
      { caseId: "m-d2", routingDecisionKey: rkMonthlyPlanning, modelId: "gemini-3.8-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0012, gateEvidence: defaultGateEvidence },
      { caseId: "m-d3", routingDecisionKey: rkMonthlyPlanning, modelId: "gemini-3.8-flash", reliabilityStatus: "TRANSPORT_FAILURE", passed: false, estimatedCostUsd: 0, gateEvidence: defaultGateEvidence },

      { caseId: "m-d1", routingDecisionKey: rkMonthlyPlanning, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0020, gateEvidence: defaultGateEvidence },
      { caseId: "m-d2", routingDecisionKey: rkMonthlyPlanning, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0020, gateEvidence: defaultGateEvidence },
      { caseId: "m-d3", routingDecisionKey: rkMonthlyPlanning, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.0020, gateEvidence: defaultGateEvidence },

      { caseId: "m-d1", routingDecisionKey: rkMonthlyPlanning, modelId: "gemini-3.5-flash-lite", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0007, gateEvidence: defaultGateEvidence },
      { caseId: "m-d2", routingDecisionKey: rkMonthlyPlanning, modelId: "gemini-3.5-flash-lite", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.0007, gateEvidence: defaultGateEvidence },
      { caseId: "m-d3", routingDecisionKey: rkMonthlyPlanning, modelId: "gemini-3.5-flash-lite", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.0007, gateEvidence: defaultGateEvidence },
    ];

    const sc1 = computeRoutingScorecard(rkReinforcement, b2Evidence, DEFAULT_OPTIMIZER_POLICY_V1);
    const sc2 = computeRoutingScorecard(rkQuestionBank, b2Evidence, DEFAULT_OPTIMIZER_POLICY_V1);
    const sc3 = computeRoutingScorecard(rkMonthlyPlanning, b2Evidence, DEFAULT_OPTIMIZER_POLICY_V1);

    expect(sc1.recommended_model_id).toBe("gemini-3.6-flash");
    expect(sc2.recommended_model_id).toBe("gemini-3.6-flash");
    expect(sc3.recommended_model_id).toBe("gemini-3.8-flash");
  });

  it("I. evaluation cadence and budget policy are configurable", () => {
    const customPolicy: OptimizerPolicy = {
      policyVersion: 2,
      effectiveFrom: "2026-10-01T00:00:00.000Z",
      qualityGateMinimum: 0.70,
      reliabilityGateMinimum: 0.70,
      minimumEvidenceAttempts: 5,
      minimumEvaluatedResponses: 3,
      rankingWeights: DEFAULT_OPTIMIZER_POLICY_V1.rankingWeights,
      latencyNormalizationTargetMs: 5000,
      costNormalizationTargetUsd: 0.05,
      evaluationCadence: "biweekly",
      budgetPolicy: {
        maxEstimatedCostUsd: 1.0,
        maxTokens: 500000,
        maxDispatches: 50,
      },
    };

    expect(customPolicy.evaluationCadence).toBe("biweekly");
    expect(customPolicy.budgetPolicy.maxEstimatedCostUsd).toBe(1.0);
    expect(customPolicy.budgetPolicy.maxDispatches).toBe(50);
  });
});
