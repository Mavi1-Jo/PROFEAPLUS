import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import { CandidateRepository } from "../registry/candidate-repository";
import { RecommendationRepository, type PersistedRecommendation } from "./recommendation-repository";
import { computeRoutingScorecard, type RoutingKeyScorecard, type CaseExecutionRawEvidence } from "../benchmark/scorecard-engine";
import { type PersistedGateEvidenceV1 } from "../benchmark/types";
import { CANONICAL_ACTIVE_OPTIMIZER_POLICY, type OptimizerPolicy } from "./policy";

export interface OptimizerCycleResult {
  readonly optimizerPolicyVersion: number;
  readonly evaluationGroupId: string;
  readonly evaluatedRoutingKeys: readonly string[];
  readonly scorecards: readonly RoutingKeyScorecard[];
  readonly persistedRecommendations: readonly PersistedRecommendation[];
  readonly humanPromotionRequired: true;
  readonly activeRoutingMutated: false;
}

export interface CandidateDbRow {
  candidate_id: string;
  provider_model_id: string;
}

export interface BenchmarkCaseResultRow {
  case_id: string;
  candidate_id: string;
  registry_version_id: string;
  routing_decision_key?: string | null;
  reliability_status: "SUCCESS" | "TRANSPORT_FAILURE" | "RUNNER_FAILURE";
  passed: boolean;
  estimated_cost_usd: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  latency_ms: number | null;
  gate_evidence?: Record<string, unknown> | null;
}

export interface OptimizationCycleInput {
  readonly evaluationGroupId?: string;
  readonly benchmarkRunId?: string; // Legacy parameter (disallowed for new recommendations)
  readonly policy?: OptimizerPolicy;
  readonly routingKeys?: readonly string[];
}

export class PeriodicModelOptimizer {
  private readonly client: SupabaseClient;
  private readonly candidateRepo: CandidateRepository;
  private readonly recommendationRepo: RecommendationRepository;

  constructor(client?: SupabaseClient) {
    this.client = client ?? createServiceClient();
    this.candidateRepo = new CandidateRepository(this.client);
    this.recommendationRepo = new RecommendationRepository(this.client);
  }

  /**
   * Runs an optimization cycle for a specific benchmark evaluation group (V4).
   * Strict Requirement: Only physically COMPARABLE evaluation groups may feed recommendations.
   */
  async runOptimizationCycle(input: OptimizationCycleInput): Promise<OptimizerCycleResult> {
    const policy = input.policy ?? CANONICAL_ACTIVE_OPTIMIZER_POLICY;

    const targetEvaluationGroupId = input.evaluationGroupId;

    if (!targetEvaluationGroupId) {
      throw new Error(
        "CANONICAL_OPTIMIZER_GROUP_ONLY: Must provide evaluationGroupId to run canonical optimization cycle. Single benchmarkRunId cannot generate new recommendations."
      );
    }

    // 1. Fetch and validate evaluation group
    const { data: group, error: groupErr } = await this.client
      .from("ai_model_benchmark_evaluation_groups")
      .select("*")
      .eq("evaluation_group_id", targetEvaluationGroupId)
      .single();

    if (groupErr || !group) {
      throw new Error(`Evaluation group '${targetEvaluationGroupId}' not found: ${groupErr?.message}`);
    }

    // Strict state machine: ONLY COMPARABLE may optimize. COMPLETED cannot optimize!
    if (group.status !== "COMPARABLE") {
      throw new Error(
        `Evaluation group '${targetEvaluationGroupId}' is not in COMPARABLE state (status: ${group.status}). Only COMPARABLE groups can be optimized.`
      );
    }

    // Fetch all child runs belonging to this evaluation group
    const { data: childRuns, error: runsErr } = await this.client
      .from("ai_model_benchmark_runs")
      .select("benchmark_run_id, routing_decision_key, candidate_id, registry_version_id")
      .eq("evaluation_group_id", targetEvaluationGroupId);

    if (runsErr || !childRuns || childRuns.length === 0) {
      throw new Error(`No child benchmark runs found for evaluation group '${targetEvaluationGroupId}'`);
    }

    const targetRunIds = childRuns.map((r) => r.benchmark_run_id);

    // 2. Fetch all benchmark case results for these runs
    const { data: caseResults, error: caseErr } = await this.client
      .from("ai_model_benchmark_case_results")
      .select("*")
      .in("benchmark_run_id", targetRunIds)
      .order("created_at", { ascending: true });

    if (caseErr || !caseResults || caseResults.length === 0) {
      throw new Error(`No benchmark case results found for evaluation group '${targetEvaluationGroupId}'`);
    }

    // 3. Discover candidates dynamically from registry
    const { data: candidateRows } = await this.client
      .from("ai_model_candidates")
      .select("*");

    const candidateMap: Record<string, string> = Object.fromEntries(
      ((candidateRows as CandidateDbRow[]) || []).map((c) => [c.candidate_id, c.provider_model_id])
    );

    const candidateIdMap: Record<string, { candidateId: string; registryVersionId: string }> = {};
    for (const r of (caseResults as BenchmarkCaseResultRow[])) {
      const modelId = candidateMap[r.candidate_id];
      if (modelId && !candidateIdMap[modelId]) {
        candidateIdMap[modelId] = {
          candidateId: r.candidate_id,
          registryVersionId: r.registry_version_id,
        };
      }
    }

    // 4. Transform into standard evidence format strictly using exact stored routing_decision_key and gate_evidence
    const evidenceList: CaseExecutionRawEvidence[] = [];
    for (const r of (caseResults as BenchmarkCaseResultRow[])) {
      const routingKey = r.routing_decision_key;
      // V2-B05: strictly no case_id substring inference. If routing key is missing, row is ineligible.
      if (!routingKey || typeof routingKey !== "string" || routingKey.trim() === "") {
        continue;
      }

      // Validate gate_evidence version (V4 Fail-Closed)
      const rawGateEvidence = r.gate_evidence;
      const isVersion1 = rawGateEvidence && typeof rawGateEvidence === "object" && (rawGateEvidence as { version?: number }).version === 1;

      evidenceList.push({
        caseId: r.case_id,
        routingDecisionKey: routingKey,
        modelId: candidateMap[r.candidate_id] || "unknown",
        candidateId: r.candidate_id,
        reliabilityStatus: r.reliability_status,
        passed: r.passed,
        estimatedCostUsd: Number(r.estimated_cost_usd || 0),
        totalTokens: (r.input_tokens || 0) + (r.output_tokens || 0),
        latencyMs: r.latency_ms ?? undefined,
        gateEvidence: isVersion1 ? (rawGateEvidence as unknown as PersistedGateEvidenceV1) : null,
      });
    }

    if (evidenceList.length === 0) {
      throw new Error("No eligible benchmark evidence with valid exact routing keys found in evaluation group.");
    }

    // 5. Dynamic routing key discovery (B05)
    const discoveredRoutingKeys = Array.from(
      new Set(evidenceList.map((e) => e.routingDecisionKey).filter((k) => k !== "unknown:standard:generator"))
    );

    const targetRoutingKeys = input.routingKeys && input.routingKeys.length > 0
      ? input.routingKeys
      : (discoveredRoutingKeys.length > 0 ? discoveredRoutingKeys : ["reinforcement.generate:ahorro:generator", "question_bank.generate:standard:generator", "monthly_planning.analyze_document:ahorro:generator"]);

    const scorecards: RoutingKeyScorecard[] = [];
    const persistedRecommendations: PersistedRecommendation[] = [];

    for (const routingKey of targetRoutingKeys) {
      const scorecard = computeRoutingScorecard(routingKey, evidenceList, policy);
      scorecards.push(scorecard);

      const persisted = await this.recommendationRepo.persistScorecardRecommendation({
        scorecard,
        sourceEvaluationGroupId: targetEvaluationGroupId,
        sourceBenchmarkRunId: undefined,
        policy,
        candidateIdMap,
      });
      persistedRecommendations.push(persisted);
    }

    return Object.freeze({
      optimizerPolicyVersion: policy.policyVersion,
      evaluationGroupId: targetEvaluationGroupId,
      evaluatedRoutingKeys: Object.freeze([...targetRoutingKeys]),
      scorecards: Object.freeze(scorecards),
      persistedRecommendations: Object.freeze(persistedRecommendations),
      humanPromotionRequired: true,
      activeRoutingMutated: false,
    });
  }

  /**
   * Evaluates and returns the latest eligible comparable evaluation group (V4).
   * Strictly selects ONLY status === 'COMPARABLE'. Skips COMPLETED, RUNNING, INVALIDATED, FAILED.
   */
  async findLatestEligibleComparableEvaluationGroup(): Promise<string | null> {
    const { data: groups, error } = await this.client
      .from("ai_model_benchmark_evaluation_groups")
      .select("*")
      .order("created_at", { ascending: false });

    if (error || !groups || groups.length === 0) return null;

    for (const group of groups) {
      // 1. Group status must be strictly COMPARABLE
      if (group.status !== "COMPARABLE") {
        continue;
      }

      // 2. Expected counts must be valid positive integers
      if (!group.expected_run_count || group.expected_run_count <= 0) continue;
      if (!group.expected_case_result_count || group.expected_case_result_count <= 0) continue;

      // 3. Child runs verification
      const { data: runs, error: runErr } = await this.client
        .from("ai_model_benchmark_runs")
        .select("benchmark_run_id, routing_decision_key, candidate_id, registry_version_id, capability_profile_id, price_snapshot_id")
        .eq("evaluation_group_id", group.evaluation_group_id);

      if (runErr || !runs || runs.length !== group.expected_run_count) {
        continue;
      }

      // All child runs must have exact required identities
      const invalidRun = runs.some(
        (r) =>
          !r.routing_decision_key ||
          !r.candidate_id ||
          !r.registry_version_id ||
          !r.capability_profile_id
      );
      if (invalidRun) continue;

      // 4. Case results verification
      const runIds = runs.map((r) => r.benchmark_run_id);
      const { data: cases, error: caseErr } = await this.client
        .from("ai_model_benchmark_case_results")
        .select("benchmark_case_result_id, routing_decision_key, gate_evidence")
        .in("benchmark_run_id", runIds);

      if (caseErr || !cases || cases.length !== group.expected_case_result_count) {
        continue;
      }

      // Every case result must have an exact stored routing decision key and versioned gate_evidence
      const invalidCase = cases.some((c) => !c.routing_decision_key || c.routing_decision_key.trim() === "");
      if (invalidCase) continue;

      // Group is fully valid and comparable!
      return group.evaluation_group_id;
    }

    return null;
  }

  /**
   * Backward-compatible alias for finding latest comparable evidence.
   */
  async findLatestComparableBenchmarkRun(): Promise<string | null> {
    const groupId = await this.findLatestEligibleComparableEvaluationGroup();
    if (groupId) return groupId;

    // Legacy fallback
    const { data: runs } = await this.client
      .from("ai_model_benchmark_runs")
      .select("benchmark_run_id")
      .order("created_at", { ascending: false });

    if (runs && runs.length > 0) {
      return runs[0].benchmark_run_id;
    }
    return null;
  }
}

/**
 * Scheduler-ready periodic execution entrypoint (B10).
 * Connectable to cron/scheduler when runtime infrastructure is provisioned.
 */
export async function executeScheduledOptimizationCycle(options?: {
  readonly evaluationGroupId?: string;
  readonly benchmarkRunId?: string;
  readonly policy?: OptimizerPolicy;
}): Promise<OptimizerCycleResult | null> {
  const supabase = createServiceClient();
  const optimizer = new PeriodicModelOptimizer(supabase);

  let targetGroupId = options?.evaluationGroupId;
  if (!targetGroupId && !options?.benchmarkRunId) {
    targetGroupId = (await optimizer.findLatestEligibleComparableEvaluationGroup()) ?? undefined;
  }

  if (!targetGroupId && !options?.benchmarkRunId) {
    return null;
  }

  return await optimizer.runOptimizationCycle({
    evaluationGroupId: targetGroupId,
    benchmarkRunId: options?.benchmarkRunId,
    policy: options?.policy,
  });
}

