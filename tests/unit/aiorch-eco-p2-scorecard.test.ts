import { describe, it, expect } from "vitest";
import {
  computeRoutingScorecard,
  type CaseExecutionRawEvidence,
} from "@/lib/ai-orchestrator-economics/benchmark/scorecard-engine";
import { DEFAULT_OPTIMIZER_POLICY_V1 } from "@/lib/ai-orchestrator-economics/optimizer/policy";
import type { PersistedGateEvidenceV1 } from "@/lib/ai-orchestrator-economics/benchmark/types";

describe("AIORCH-ECO-P2: Scorecard & Recommendation Engine Unit Tests", () => {
  const routingKey = "reinforcement.generate:ahorro:generator";

  const validGateEvidence: PersistedGateEvidenceV1 = {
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

  it("A. separates quality from reliability", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "model-a", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "model-a", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c3", routingDecisionKey: routingKey, modelId: "model-a", reliabilityStatus: "TRANSPORT_FAILURE", passed: false, estimatedCostUsd: 0, gateEvidence: validGateEvidence },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence);
    const score = scorecard.candidates.find((c) => c.model_id === "model-a")!;

    expect(score.attempts).toBe(3);
    expect(score.provider_success_count).toBe(2);
    expect(score.provider_failure_count).toBe(1);
    expect(score.reliability_rate).toBeCloseTo(0.6667, 2);
    expect(score.evaluated_count).toBe(2);
    expect(score.deterministic_pass_count).toBe(2);
    expect(score.quality_pass_rate_on_evaluated).toBe(1.0); // 100% on evaluated responses!
  });

  it("B. provider 503 lowers reliability but does not create pedagogical FAIL", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "gemini-3.8-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "gemini-3.8-flash", reliabilityStatus: "TRANSPORT_FAILURE", passed: false, estimatedCostUsd: 0, gateEvidence: validGateEvidence },
      { caseId: "c3", routingDecisionKey: routingKey, modelId: "gemini-3.8-flash", reliabilityStatus: "TRANSPORT_FAILURE", passed: false, estimatedCostUsd: 0, gateEvidence: validGateEvidence },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence);
    const score = scorecard.candidates.find((c) => c.model_id === "gemini-3.8-flash")!;

    expect(score.deterministic_fail_count).toBe(0); // 0 pedagogical fails
    expect(score.not_evaluated_count).toBe(2);
    expect(score.quality_pass_rate_on_evaluated).toBe(1.0);
    expect(score.reliability_rate).toBeCloseTo(0.3333, 2);
  });

  it("C. cheap model cannot win if quality hard gate fails", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      // cheap model: $0.0001, but only 1/3 pass quality
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "cheap-fail-model", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.0001, gateEvidence: validGateEvidence },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "cheap-fail-model", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.0001, gateEvidence: validGateEvidence },
      { caseId: "c3", routingDecisionKey: routingKey, modelId: "cheap-fail-model", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.0001, gateEvidence: validGateEvidence },
      // higher cost model: $0.001, 3/3 pass quality
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "high-quality-model", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "high-quality-model", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c3", routingDecisionKey: routingKey, modelId: "high-quality-model", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence);
    expect(scorecard.recommendation_status).toBe("RECOMMEND");
    expect(scorecard.recommended_model_id).toBe("high-quality-model");
    const cheapScore = scorecard.candidates.find((c) => c.model_id === "cheap-fail-model")!;
    expect(cheapScore.hard_gate_pass).toBe(false);
  });

  it("D. failing required hard gates results in NO_RECOMMENDATION_FAILED_HARD_GATES", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "bad-model", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "bad-model", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c3", routingDecisionKey: routingKey, modelId: "bad-model", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence);
    expect(scorecard.recommendation_status).toBe("NO_RECOMMENDATION_FAILED_HARD_GATES");
    expect(scorecard.recommended_model_id).toBeNull();
  });

  it("E. generates recommendations per routing key independently", () => {
    const key1 = "reinforcement.generate:ahorro:generator";
    const key2 = "question_bank.generate:standard:generator";

    const evidence: CaseExecutionRawEvidence[] = [
      // key1: model-a is better
      { caseId: "c1", routingDecisionKey: key1, modelId: "model-a", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c2", routingDecisionKey: key1, modelId: "model-a", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c3", routingDecisionKey: key1, modelId: "model-a", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c1", routingDecisionKey: key1, modelId: "model-b", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c2", routingDecisionKey: key1, modelId: "model-b", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c3", routingDecisionKey: key1, modelId: "model-b", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      // key2: model-b is better
      { caseId: "c4", routingDecisionKey: key2, modelId: "model-a", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c5", routingDecisionKey: key2, modelId: "model-a", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c6", routingDecisionKey: key2, modelId: "model-a", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c4", routingDecisionKey: key2, modelId: "model-b", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c5", routingDecisionKey: key2, modelId: "model-b", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c6", routingDecisionKey: key2, modelId: "model-b", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
    ];

    const scorecard1 = computeRoutingScorecard(key1, evidence);
    const scorecard2 = computeRoutingScorecard(key2, evidence);

    expect(scorecard1.recommended_model_id).toBe("model-a");
    expect(scorecard2.recommended_model_id).toBe("model-b");
  });

  it("F. recommendations are purely read-only and immutable", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "model-a", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "model-a", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c3", routingDecisionKey: routingKey, modelId: "model-a", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence);
    expect(Object.isFrozen(scorecard)).toBe(true);
    expect(Object.isFrozen(scorecard.candidates)).toBe(true);
  });

  it("G. produces deterministic scorecard on identical input evidence", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c3", routingDecisionKey: routingKey, modelId: "gemini-3.6-flash", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
    ];

    const run1 = computeRoutingScorecard(routingKey, evidence);
    const run2 = computeRoutingScorecard(routingKey, evidence);

    expect(run1).toEqual(run2);
  });

  it("H. scores evidence without requiring raw Gold prompt or response payloads", () => {
    const metadataOnlyEvidence: CaseExecutionRawEvidence = {
      caseId: "holdout-case-01",
      routingDecisionKey: routingKey,
      modelId: "gemini-3.6-flash",
      reliabilityStatus: "SUCCESS",
      passed: true,
      estimatedCostUsd: 0.0015,
      totalTokens: 300,
      gateEvidence: validGateEvidence,
    };

    const scorecard = computeRoutingScorecard(routingKey, [metadataOnlyEvidence], {
      ...DEFAULT_OPTIMIZER_POLICY_V1,
      reliabilityGateMinimum: 0.5,
      qualityGateMinimum: 0.5,
      minimumEvidenceAttempts: 1,
      minimumEvaluatedResponses: 1,
    });

    expect(scorecard.recommendation_status).toBe("RECOMMEND");
    expect(scorecard.recommended_model_id).toBe("gemini-3.6-flash");
  });

  it("I. returns null for cost_per_successful_evaluated_case when deterministic pass count is 0 (M03)", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "fail-model", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.005, gateEvidence: validGateEvidence },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "fail-model", reliabilityStatus: "SUCCESS", passed: false, estimatedCostUsd: 0.005, gateEvidence: validGateEvidence },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, {
      ...DEFAULT_OPTIMIZER_POLICY_V1,
      minimumEvidenceAttempts: 2,
      minimumEvaluatedResponses: 2,
    });
    const candidateScore = scorecard.candidates.find((c) => c.model_id === "fail-model")!;

    expect(candidateScore.deterministic_pass_count).toBe(0);
    expect(candidateScore.cost_per_successful_evaluated_case).toBeNull();
  });

  it("J. evaluates all 10 hard gates and fails if any required gate is violated (B08)", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      {
        caseId: "c1",
        routingDecisionKey: routingKey,
        modelId: "schema-fail-model",
        reliabilityStatus: "SUCCESS",
        passed: true,
        gateEvidence: {
          ...validGateEvidence,
          structuredOutput: { state: "FAIL", detail: "2 case(s) produced invalid JSON schema" },
        },
        estimatedCostUsd: 0.001,
      },
      {
        caseId: "c2",
        routingDecisionKey: routingKey,
        modelId: "schema-fail-model",
        reliabilityStatus: "SUCCESS",
        passed: true,
        gateEvidence: {
          ...validGateEvidence,
          structuredOutput: { state: "FAIL", detail: "2 case(s) produced invalid JSON schema" },
        },
        estimatedCostUsd: 0.001,
      },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, {
      ...DEFAULT_OPTIMIZER_POLICY_V1,
      minimumEvidenceAttempts: 2,
      minimumEvaluatedResponses: 2,
    });
    const candidateScore = scorecard.candidates.find((c) => c.model_id === "schema-fail-model")!;

    expect(candidateScore.hard_gate_pass).toBe(false);
    expect(candidateScore.hard_gate_failures).toContain(
      "STRUCTURED_OUTPUT_GATE: Candidate produced invalid JSON schema"
    );
    expect(candidateScore.hard_gate_results.length).toBe(10);
  });

  it("K. multi-dimensional ranking considers latency among hard-gate-passing models (B09)", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      // Model Fast: 100% quality, 100% reliability, 150ms latency
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "model-fast", reliabilityStatus: "SUCCESS", passed: true, latencyMs: 150, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "model-fast", reliabilityStatus: "SUCCESS", passed: true, latencyMs: 150, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      // Model Slow: 100% quality, 100% reliability, 4500ms latency
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "model-slow", reliabilityStatus: "SUCCESS", passed: true, latencyMs: 4500, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "model-slow", reliabilityStatus: "SUCCESS", passed: true, latencyMs: 4500, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, {
      ...DEFAULT_OPTIMIZER_POLICY_V1,
      minimumEvidenceAttempts: 2,
      minimumEvaluatedResponses: 2,
    });

    const scoreFast = scorecard.candidates.find((c) => c.model_id === "model-fast")!;
    const scoreSlow = scorecard.candidates.find((c) => c.model_id === "model-slow")!;

    expect(scoreFast.composite_rank_score).toBeGreaterThan(scoreSlow.composite_rank_score);
    expect(scorecard.recommended_model_id).toBe("model-fast");
  });

  it("L. requires both minimum attempts and minimum evaluated responses (M02)", () => {
    const evidence: CaseExecutionRawEvidence[] = [
      // 3 attempts, but only 1 evaluated response (2 transport failures)
      { caseId: "c1", routingDecisionKey: routingKey, modelId: "flakey-model", reliabilityStatus: "SUCCESS", passed: true, estimatedCostUsd: 0.001, gateEvidence: validGateEvidence },
      { caseId: "c2", routingDecisionKey: routingKey, modelId: "flakey-model", reliabilityStatus: "TRANSPORT_FAILURE", passed: false, estimatedCostUsd: 0, gateEvidence: validGateEvidence },
      { caseId: "c3", routingDecisionKey: routingKey, modelId: "flakey-model", reliabilityStatus: "TRANSPORT_FAILURE", passed: false, estimatedCostUsd: 0, gateEvidence: validGateEvidence },
    ];

    const scorecard = computeRoutingScorecard(routingKey, evidence, {
      ...DEFAULT_OPTIMIZER_POLICY_V1,
      minimumEvidenceAttempts: 3,
      minimumEvaluatedResponses: 2,
    });

    const candidate = scorecard.candidates.find((c) => c.model_id === "flakey-model")!;
    expect(candidate.evidence_sufficiency_status).toBe("INSUFFICIENT_SAMPLE");
    expect(scorecard.recommendation_status).toBe("NO_RECOMMENDATION_INSUFFICIENT_EVIDENCE");
  });
});
