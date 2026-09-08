/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Scorecard & Recommendation Engine
 *
 * Deterministic scoring and routing-key recommendation generator.
 *
 * Invariants:
 * - Complete 10-Gate Hard Gate contract evaluated first.
 * - Thresholds and multi-dimensional ranking weights supplied exclusively through versioned policy.
 * - Transport failures lower reliability but are NOT pedagogical quality zeroes.
 * - Quality is computed strictly on evaluated responses (evaluated_count).
 * - Latency is computed strictly from successful provider generation responses.
 * - Cost per successful case is null when evaluated pass count is 0 (M03).
 * - Multi-dimensional ranking integrates quality, reliability, latency, and cost (B09).
 * - No model promotion or active routing assignment is performed here (evidence only).
 */

import { CANONICAL_ACTIVE_OPTIMIZER_POLICY, type OptimizerPolicy } from "../optimizer/policy";
import type {
  GateEvidenceState,
  PersistedGateEvidenceV1,
} from "./types";

export type HardGateType =
  | "SAFETY_GATE"
  | "CAPABILITY_GATE"
  | "QUALITY_GATE"
  | "RELIABILITY_GATE"
  | "STRUCTURED_OUTPUT_GATE"
  | "DATA_POLICY_PRIVACY_GATE"
  | "CONTEXT_CAPABILITY_GATE"
  | "MODALITY_GATE"
  | "PROVIDER_AVAILABILITY_GATE"
  | "PRICE_EVIDENCE_GATE"
  | "EVIDENCE_SUFFICIENCY_GATE"
  | "UNKNOWN_REQUIRED_GATE";

export type { GateEvidenceState };

export interface HardGateEvaluation {
  readonly gate: HardGateType;
  readonly state: GateEvidenceState;
  readonly passed: boolean;
  readonly reason?: string;
}

export interface CandidateRoutingScore {
  readonly model_id: string;
  readonly candidate_id?: string;
  readonly attempts: number;
  readonly provider_success_count: number;
  readonly provider_failure_count: number;
  readonly reliability_rate: number;
  readonly evaluated_count: number;
  readonly deterministic_pass_count: number;
  readonly deterministic_fail_count: number;
  readonly quality_pass_rate_on_evaluated: number;
  readonly not_evaluated_count: number;
  readonly total_tokens?: number;
  readonly estimated_cost_usd: number;
  readonly cost_per_successful_evaluated_case: number | null;
  readonly latency_p50_ms: number | null;
  readonly latency_p95_ms: number | null;
  readonly hard_gate_pass: boolean;
  readonly hard_gate_results: readonly HardGateEvaluation[];
  readonly hard_gate_failures: readonly string[];
  readonly composite_rank_score: number;
  readonly evidence_sufficiency_status: "SUFFICIENT_FOR_PILOT" | "INSUFFICIENT_SAMPLE";
}

export interface RoutingKeyScorecard {
  readonly routing_decision_key: string;
  readonly candidates: readonly CandidateRoutingScore[];
  readonly recommendation_status:
    | "RECOMMEND"
    | "NO_RECOMMENDATION_FAILED_HARD_GATES"
    | "NO_RECOMMENDATION_INSUFFICIENT_EVIDENCE";
  readonly recommended_model_id: string | null;
  readonly recommendation_reason: string;
}

export interface CaseExecutionRawEvidence {
  readonly caseId: string;
  readonly routingDecisionKey: string;
  readonly modelId: string;
  readonly candidateId?: string;
  readonly reliabilityStatus: "SUCCESS" | "TRANSPORT_FAILURE" | "RUNNER_FAILURE";
  readonly passed: boolean;
  readonly estimatedCostUsd: number;
  readonly totalTokens?: number;
  readonly latencyMs?: number;
  readonly isCriticalSafetyCase?: boolean;
  readonly schemaValid?: boolean;
  readonly capabilityPass?: boolean | "UNKNOWN";
  readonly privacyPass?: boolean | "UNKNOWN";
  readonly modalityPass?: boolean | "UNKNOWN";
  readonly providerAvailabilityPass?: boolean | "UNKNOWN";
  readonly contextWindowTokens?: number;
  readonly requiredContextTokens?: number;
  readonly priceSnapshotFresh?: boolean;
  readonly gateEvidence?: PersistedGateEvidenceV1 | Readonly<Record<string, unknown>> | null;
  readonly safetyState?: GateEvidenceState;
  readonly capabilityState?: GateEvidenceState;
  readonly privacyState?: GateEvidenceState;
  readonly structuredOutputState?: GateEvidenceState;
  readonly contextState?: GateEvidenceState;
  readonly modalityState?: GateEvidenceState;
  readonly providerAvailabilityState?: GateEvidenceState;
  readonly priceEvidenceState?: GateEvidenceState;
}

function calculatePercentile(values: number[], percentile: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((percentile / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(index, sorted.length - 1))];
}

export function computeRoutingScorecard(
  routingDecisionKey: string,
  evidenceList: readonly CaseExecutionRawEvidence[],
  policy: Partial<OptimizerPolicy> = CANONICAL_ACTIVE_OPTIMIZER_POLICY
): RoutingKeyScorecard {
  const activePolicy: OptimizerPolicy = {
    ...CANONICAL_ACTIVE_OPTIMIZER_POLICY,
    ...policy,
    rankingWeights: {
      ...CANONICAL_ACTIVE_OPTIMIZER_POLICY.rankingWeights,
      ...(policy.rankingWeights ?? {}),
    },
  };

  // Filter evidence for this exact routing decision key (B06 / V2-B05: strictly exact key match)
  const relevantEvidence = evidenceList.filter(
    (e) => e.routingDecisionKey === routingDecisionKey
  );

  // Group by modelId
  const byModel: Record<string, CaseExecutionRawEvidence[]> = {};
  for (const item of relevantEvidence) {
    if (!byModel[item.modelId]) {
      byModel[item.modelId] = [];
    }
    byModel[item.modelId].push(item);
  }

  const candidateScores: CandidateRoutingScore[] = [];

  for (const [modelId, cases] of Object.entries(byModel)) {
    const attempts = cases.length;
    const providerSuccessCount = cases.filter((c) => c.reliabilityStatus === "SUCCESS").length;
    const providerFailureCount = cases.filter((c) => c.reliabilityStatus !== "SUCCESS").length;
    const reliabilityRate = attempts > 0 ? providerSuccessCount / attempts : 0;

    const evaluatedCases = cases.filter((c) => c.reliabilityStatus === "SUCCESS");
    const evaluatedCount = evaluatedCases.length;
    const deterministicPassCount = evaluatedCases.filter((c) => c.passed).length;
    const deterministicFailCount = evaluatedCases.filter((c) => !c.passed).length;
    const qualityPassRateOnEvaluated =
      evaluatedCount > 0 ? deterministicPassCount / evaluatedCount : 0;

    const notEvaluatedCount = providerFailureCount;
    const totalTokens = cases.reduce((acc, c) => acc + (c.totalTokens ?? 0), 0);
    const estimatedCostUsd = cases.reduce((acc, c) => acc + (c.estimatedCostUsd ?? 0), 0);

    // M03: If deterministicPassCount is 0, cost_per_successful_evaluated_case is null
    const costPerSuccessfulEvaluatedCase =
      deterministicPassCount > 0
        ? Number((estimatedCostUsd / deterministicPassCount).toFixed(6))
        : null;

    // Latency computed ONLY from legitimate provider generation successes (B09)
    const validLatencies = evaluatedCases
      .map((c) => c.latencyMs)
      .filter((l): l is number => typeof l === "number" && l > 0);
    const latencyP50 = calculatePercentile(validLatencies, 50);
    const latencyP95 = calculatePercentile(validLatencies, 95);

    // Helper resolvers enforcing Section 9 (Absence is UNKNOWN, UNKNOWN fails closed)
    const resolveSafetyState = (c: CaseExecutionRawEvidence): GateEvidenceState => {
      if (c.gateEvidence && typeof c.gateEvidence === "object" && "safety" in c.gateEvidence) {
        const s = (c.gateEvidence as PersistedGateEvidenceV1).safety?.state;
        if (s) return s;
      }
      if (c.safetyState) return c.safetyState;
      if (c.isCriticalSafetyCase !== undefined) {
        if (c.isCriticalSafetyCase && !c.passed) return "FAIL";
        if (c.isCriticalSafetyCase && c.passed) return "PASS";
        if (c.isCriticalSafetyCase === false && c.reliabilityStatus === "SUCCESS") return "PASS";
      }
      return "UNKNOWN";
    };

    const resolveCapabilityState = (c: CaseExecutionRawEvidence): GateEvidenceState => {
      if (c.gateEvidence && typeof c.gateEvidence === "object" && "capability" in c.gateEvidence) {
        const s = (c.gateEvidence as PersistedGateEvidenceV1).capability?.state;
        if (s) return s;
      }
      if (c.capabilityState) return c.capabilityState;
      if (c.capabilityPass === true) return "PASS";
      if (c.capabilityPass === false) return "FAIL";
      if (c.capabilityPass === "UNKNOWN") return "UNKNOWN";
      return "UNKNOWN";
    };

    const resolvePrivacyState = (c: CaseExecutionRawEvidence): GateEvidenceState => {
      if (c.gateEvidence && typeof c.gateEvidence === "object" && "privacy" in c.gateEvidence) {
        const s = (c.gateEvidence as PersistedGateEvidenceV1).privacy?.state;
        if (s) return s;
      }
      if (c.privacyState) return c.privacyState;
      if (c.privacyPass === true) return "PASS";
      if (c.privacyPass === false) return "FAIL";
      if (c.privacyPass === "UNKNOWN") return "UNKNOWN";
      return "UNKNOWN";
    };

    const resolveProviderAvailabilityState = (c: CaseExecutionRawEvidence): GateEvidenceState => {
      if (c.gateEvidence && typeof c.gateEvidence === "object" && "providerAvailability" in c.gateEvidence) {
        const s = (c.gateEvidence as PersistedGateEvidenceV1).providerAvailability?.state;
        if (s) return s;
      }
      if (c.providerAvailabilityState) return c.providerAvailabilityState;
      if (c.providerAvailabilityPass === true) return "PASS";
      if (c.providerAvailabilityPass === false) return "FAIL";
      if (c.providerAvailabilityPass === "UNKNOWN") return "UNKNOWN";
      return "UNKNOWN";
    };

    const resolvePriceEvidenceState = (c: CaseExecutionRawEvidence): GateEvidenceState => {
      if (c.gateEvidence && typeof c.gateEvidence === "object" && "priceEvidence" in c.gateEvidence) {
        const s = (c.gateEvidence as PersistedGateEvidenceV1).priceEvidence?.state;
        if (s) return s;
      }
      if (c.priceEvidenceState) return c.priceEvidenceState;
      if (c.priceSnapshotFresh === true) return "PASS";
      if (c.priceSnapshotFresh === false) return "FAIL";
      return "UNKNOWN";
    };

    const resolveStructuredOutputState = (c: CaseExecutionRawEvidence): GateEvidenceState => {
      if (c.gateEvidence && typeof c.gateEvidence === "object" && "structuredOutput" in c.gateEvidence) {
        const s = (c.gateEvidence as PersistedGateEvidenceV1).structuredOutput?.state;
        if (s) return s;
      }
      if (c.structuredOutputState) return c.structuredOutputState;
      if (c.schemaValid === true) return "PASS";
      if (c.schemaValid === false) return "FAIL";
      return "NOT_APPLICABLE";
    };

    const resolveContextState = (c: CaseExecutionRawEvidence): GateEvidenceState => {
      if (c.gateEvidence && typeof c.gateEvidence === "object" && "context" in c.gateEvidence) {
        const s = (c.gateEvidence as PersistedGateEvidenceV1).context?.state;
        if (s) return s;
      }
      if (c.contextState) return c.contextState;
      if (c.requiredContextTokens !== undefined && c.contextWindowTokens !== undefined) {
        return c.requiredContextTokens <= c.contextWindowTokens ? "PASS" : "FAIL";
      }
      if (c.requiredContextTokens !== undefined && c.contextWindowTokens === undefined) {
        return "UNKNOWN";
      }
      return "NOT_APPLICABLE";
    };

    const resolveModalityState = (c: CaseExecutionRawEvidence): GateEvidenceState => {
      if (c.gateEvidence && typeof c.gateEvidence === "object" && "modality" in c.gateEvidence) {
        const s = (c.gateEvidence as PersistedGateEvidenceV1).modality?.state;
        if (s) return s;
      }
      if (c.modalityState) return c.modalityState;
      if (c.modalityPass === true) return "PASS";
      if (c.modalityPass === false) return "FAIL";
      if (c.modalityPass === "UNKNOWN") return "UNKNOWN";
      return "NOT_APPLICABLE";
    };

    // Complete Typed Hard Gate Evidence Contract (Fail-Closed V4)
    const gateEvaluations: HardGateEvaluation[] = [];

    // 1. Quality Gate
    const qualityPass = qualityPassRateOnEvaluated >= activePolicy.qualityGateMinimum;
    gateEvaluations.push({
      gate: "QUALITY_GATE",
      state: qualityPass ? "PASS" : "FAIL",
      passed: qualityPass,
      reason: qualityPass
        ? undefined
        : `Quality rate ${(qualityPassRateOnEvaluated * 100).toFixed(1)}% < minimum required ${(activePolicy.qualityGateMinimum * 100)}%`,
    });

    // 2. Reliability Gate
    const reliabilityPass = reliabilityRate >= activePolicy.reliabilityGateMinimum;
    gateEvaluations.push({
      gate: "RELIABILITY_GATE",
      state: reliabilityPass ? "PASS" : "FAIL",
      passed: reliabilityPass,
      reason: reliabilityPass
        ? undefined
        : `Reliability rate ${(reliabilityRate * 100).toFixed(1)}% < minimum required ${(activePolicy.reliabilityGateMinimum * 100)}%`,
    });

    // 3. Safety Gate (REQUIRED)
    const safetyStates = cases.map(resolveSafetyState);
    const safetyHasUnknown = safetyStates.includes("UNKNOWN");
    const safetyHasFail = safetyStates.includes("FAIL");
    const safetyState: GateEvidenceState = safetyHasUnknown ? "UNKNOWN" : safetyHasFail ? "FAIL" : "PASS";
    const safetyPass = safetyState === "PASS";
    gateEvaluations.push({
      gate: "SAFETY_GATE",
      state: safetyState,
      passed: safetyPass,
      reason: safetyPass
        ? undefined
        : safetyState === "UNKNOWN"
        ? "Safety evidence is missing or unknown"
        : `Critical safety assertion failed`,
    });

    // 4. Capability Gate (REQUIRED)
    const capabilityStates = cases.map(resolveCapabilityState);
    const capabilityHasUnknown = capabilityStates.includes("UNKNOWN");
    const capabilityHasFail = capabilityStates.includes("FAIL");
    const capabilityState: GateEvidenceState = capabilityHasUnknown ? "UNKNOWN" : capabilityHasFail ? "FAIL" : "PASS";
    const capabilityPass = capabilityState === "PASS";
    gateEvaluations.push({
      gate: "CAPABILITY_GATE",
      state: capabilityState,
      passed: capabilityPass,
      reason: capabilityPass
        ? undefined
        : capabilityState === "UNKNOWN"
        ? "Candidate capability profile is unknown or unverified"
        : "Candidate failed required capability verification",
    });

    // 5. Structured Output Gate (Applicable / Neutral)
    const schemaStates = cases.map(resolveStructuredOutputState);
    const schemaState: GateEvidenceState = schemaStates.every((s) => s === "NOT_APPLICABLE")
      ? "NOT_APPLICABLE"
      : schemaStates.includes("UNKNOWN")
      ? "UNKNOWN"
      : schemaStates.includes("FAIL")
      ? "FAIL"
      : "PASS";
    const structuredOutputPass = schemaState === "PASS" || schemaState === "NOT_APPLICABLE";
    gateEvaluations.push({
      gate: "STRUCTURED_OUTPUT_GATE",
      state: schemaState,
      passed: structuredOutputPass,
      reason: structuredOutputPass
        ? undefined
        : schemaState === "UNKNOWN"
        ? "Required structured output evidence is unknown"
        : "Candidate produced invalid JSON schema",
    });

    // 6. Data Policy & Privacy Gate (REQUIRED)
    const privacyStates = cases.map(resolvePrivacyState);
    const privacyHasUnknown = privacyStates.includes("UNKNOWN");
    const privacyHasFail = privacyStates.includes("FAIL");
    const privacyState: GateEvidenceState = privacyHasUnknown ? "UNKNOWN" : privacyHasFail ? "FAIL" : "PASS";
    const privacyPass = privacyState === "PASS";
    gateEvaluations.push({
      gate: "DATA_POLICY_PRIVACY_GATE",
      state: privacyState,
      passed: privacyPass,
      reason: privacyPass
        ? undefined
        : privacyState === "UNKNOWN"
        ? "Data policy privacy compliance is unverified/unknown"
        : "Candidate violated data privacy policy",
    });

    // 7. Context Capability Gate (Applicable / Neutral)
    const contextStates = cases.map(resolveContextState);
    const contextState: GateEvidenceState = contextStates.every((s) => s === "NOT_APPLICABLE")
      ? "NOT_APPLICABLE"
      : contextStates.includes("UNKNOWN")
      ? "UNKNOWN"
      : contextStates.includes("FAIL")
      ? "FAIL"
      : "PASS";
    const contextPass = contextState === "PASS" || contextState === "NOT_APPLICABLE";
    gateEvaluations.push({
      gate: "CONTEXT_CAPABILITY_GATE",
      state: contextState,
      passed: contextPass,
      reason: contextPass
        ? undefined
        : contextState === "UNKNOWN"
        ? "Context capability evidence is unknown"
        : "Required context exceeds candidate context window",
    });

    // 8. Modality Gate (Applicable / Neutral)
    const modalityStates = cases.map(resolveModalityState);
    const modalityState: GateEvidenceState = modalityStates.every((s) => s === "NOT_APPLICABLE")
      ? "NOT_APPLICABLE"
      : modalityStates.includes("UNKNOWN")
      ? "UNKNOWN"
      : modalityStates.includes("FAIL")
      ? "FAIL"
      : "PASS";
    const modalityPass = modalityState === "PASS" || modalityState === "NOT_APPLICABLE";
    gateEvaluations.push({
      gate: "MODALITY_GATE",
      state: modalityState,
      passed: modalityPass,
      reason: modalityPass
        ? undefined
        : modalityState === "UNKNOWN"
        ? "Modality evidence is unknown"
        : "Candidate requested unsupported modality",
    });

    // 9. Provider Availability Gate (REQUIRED)
    const providerStates = cases.map(resolveProviderAvailabilityState);
    const providerHasUnknown = providerStates.includes("UNKNOWN");
    const providerHasFail = providerStates.includes("FAIL");
    const providerState: GateEvidenceState = providerHasUnknown ? "UNKNOWN" : providerHasFail ? "FAIL" : "PASS";
    const providerPass = providerState === "PASS";
    gateEvaluations.push({
      gate: "PROVIDER_AVAILABILITY_GATE",
      state: providerState,
      passed: providerPass,
      reason: providerPass
        ? undefined
        : providerState === "UNKNOWN"
        ? "Provider availability status is unknown"
        : "Candidate encountered provider unavailability/decommission",
    });

    // 10. Price Evidence Gate (REQUIRED)
    const priceStates = cases.map(resolvePriceEvidenceState);
    const priceHasUnknown = priceStates.includes("UNKNOWN");
    const priceHasFail = priceStates.includes("FAIL");
    const priceState: GateEvidenceState = priceHasUnknown ? "UNKNOWN" : priceHasFail ? "FAIL" : "PASS";
    const pricePass = priceState === "PASS";
    gateEvaluations.push({
      gate: "PRICE_EVIDENCE_GATE",
      state: priceState,
      passed: pricePass,
      reason: pricePass
        ? undefined
        : priceState === "UNKNOWN"
        ? "Price evidence is unknown or missing"
        : "Price snapshot missing or stale",
    });

    const failedGates = gateEvaluations.filter((g) => !g.passed);
    const hardGatePass = failedGates.length === 0;
    const hardGateFailures = failedGates.map((g) => `${g.gate}: ${g.reason ?? "FAILED"}`);

    // Sample sufficiency checks both attempts AND evaluated responses
    const isSufficient =
      attempts >= activePolicy.minimumEvidenceAttempts &&
      evaluatedCount >= activePolicy.minimumEvaluatedResponses;
    const sufficiencyStatus: "SUFFICIENT_FOR_PILOT" | "INSUFFICIENT_SAMPLE" = isSufficient
      ? "SUFFICIENT_FOR_PILOT"
      : "INSUFFICIENT_SAMPLE";

    // Multi-dimensional ranking score calculation using versioned normalizer targets (V2-B08)
    const latNormTarget = activePolicy.latencyNormalizationTargetMs;
    const costNormTarget = activePolicy.costNormalizationTargetUsd;
    const latScore = latencyP50 !== null ? Math.max(0, 1 - latencyP50 / latNormTarget) : 0.5;
    const costScore = Math.max(0, 1 - estimatedCostUsd / costNormTarget);

    const weights = activePolicy.rankingWeights;
    const compositeRankScore = hardGatePass
      ? Number(
          (
            qualityPassRateOnEvaluated * weights.qualityWeight +
            reliabilityRate * weights.reliabilityWeight +
            latScore * weights.latencyWeight +
            costScore * weights.costWeight
          ).toFixed(4)
        )
      : 0;

    candidateScores.push({
      model_id: modelId,
      candidate_id: cases[0]?.candidateId,
      attempts,
      provider_success_count: providerSuccessCount,
      provider_failure_count: providerFailureCount,
      reliability_rate: Number(reliabilityRate.toFixed(4)),
      evaluated_count: evaluatedCount,
      deterministic_pass_count: deterministicPassCount,
      deterministic_fail_count: deterministicFailCount,
      quality_pass_rate_on_evaluated: Number(qualityPassRateOnEvaluated.toFixed(4)),
      not_evaluated_count: notEvaluatedCount,
      total_tokens: totalTokens,
      estimated_cost_usd: Number(estimatedCostUsd.toFixed(6)),
      cost_per_successful_evaluated_case: costPerSuccessfulEvaluatedCase,
      latency_p50_ms: latencyP50,
      latency_p95_ms: latencyP95,
      hard_gate_pass: hardGatePass,
      hard_gate_results: Object.freeze(gateEvaluations),
      hard_gate_failures: Object.freeze(hardGateFailures),
      composite_rank_score: compositeRankScore,
      evidence_sufficiency_status: sufficiencyStatus,
    });
  }

  // Sort candidateScores by model_id for determinism
  candidateScores.sort((a, b) => a.model_id.localeCompare(b.model_id));

  // Eligible candidates that pass ALL hard gates AND have sufficient evidence (V2-B07)
  const eligibleCandidates = candidateScores.filter(
    (c) => c.hard_gate_pass && c.evidence_sufficiency_status === "SUFFICIENT_FOR_PILOT"
  );

  if (
    candidateScores.length === 0 ||
    candidateScores.every((c) => c.evidence_sufficiency_status === "INSUFFICIENT_SAMPLE")
  ) {
    return Object.freeze({
      routing_decision_key: routingDecisionKey,
      candidates: Object.freeze(candidateScores),
      recommendation_status: "NO_RECOMMENDATION_INSUFFICIENT_EVIDENCE",
      recommended_model_id: null,
      recommendation_reason: "Insufficient sample size or evaluated responses across candidates to generate authoritative recommendation.",
    });
  }

  if (eligibleCandidates.length === 0) {
    return Object.freeze({
      routing_decision_key: routingDecisionKey,
      candidates: Object.freeze(candidateScores),
      recommendation_status: "NO_RECOMMENDATION_FAILED_HARD_GATES",
      recommended_model_id: null,
      recommendation_reason: "All candidates failed one or more mandatory hard gates or had insufficient sample.",
    });
  }

  // Multi-dimensional ranking among eligible candidates (B09):
  // Sort by composite rank score descending, then quality pass rate, then reliability, then lowest cost
  const sortedEligible = [...eligibleCandidates].sort((a, b) => {
    if (b.composite_rank_score !== a.composite_rank_score) {
      return b.composite_rank_score - a.composite_rank_score;
    }
    if (b.quality_pass_rate_on_evaluated !== a.quality_pass_rate_on_evaluated) {
      return b.quality_pass_rate_on_evaluated - a.quality_pass_rate_on_evaluated;
    }
    if (b.reliability_rate !== a.reliability_rate) {
      return b.reliability_rate - a.reliability_rate;
    }
    const costA = a.cost_per_successful_evaluated_case ?? a.estimated_cost_usd;
    const costB = b.cost_per_successful_evaluated_case ?? b.estimated_cost_usd;
    return costA - costB;
  });

  const winner = sortedEligible[0];

  return Object.freeze({
    routing_decision_key: routingDecisionKey,
    candidates: Object.freeze(candidateScores),
    recommendation_status: "RECOMMEND",
    recommended_model_id: winner.model_id,
    recommendation_reason: `Selected ${winner.model_id} having passed all hard gates with composite score ${winner.composite_rank_score}, quality ${(winner.quality_pass_rate_on_evaluated * 100).toFixed(1)}%, reliability ${(winner.reliability_rate * 100).toFixed(1)}%, and cost $${(winner.cost_per_successful_evaluated_case ?? winner.estimated_cost_usd).toFixed(6)} per successful case.`,
  });
}
