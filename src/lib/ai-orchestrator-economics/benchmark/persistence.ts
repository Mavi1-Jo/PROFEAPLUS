/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Server-Authoritative Benchmark Persistence Repository
 *
 * Append-only data access for benchmark evaluation groups, run authorizations,
 * lifecycle events, and per-case execution results.
 *
 * Invariants:
 * - Evaluation groups group multiple single-candidate x single-routing-key child runs (B02).
 * - Each child run represents exactly ONE routing key, candidate, and registry version.
 * - Exact routing_decision_key is persisted on every case result and matches child run authority (B06).
 * - No routing key is ever inferred from case_id substrings or names.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import { createBenchmarkCanonicalHash } from "./hashing";
import type {
  BenchmarkRoutingKey,
  BenchmarkModelExecutionIdentity,
  BenchmarkGenerationParameters,
  BenchmarkPolicy,
  BenchmarkAssertionResult,
  BenchmarkFailureCategory,
  BenchmarkEvaluationGroupStatus,
  BenchmarkEvaluationGroup,
  PersistedGateEvidenceV1,
} from "./types";

export type BenchmarkRunEventType =
  | "AUTHORIZED"
  | "STARTED"
  | "CASE_COMPLETED"
  | "TRANSPORT_FAILURE"
  | "BUDGET_EXHAUSTED"
  | "RUNNER_FAILURE"
  | "COMPLETED"
  | "RUN_ERROR";

export type PedagogicalEvaluationStatus =
  | "EVALUATED_PASS"
  | "EVALUATED_FAIL"
  | "NOT_EVALUATED_OR_UNKNOWN";

export type ReliabilityStatus =
  | "SUCCESS"
  | "TRANSPORT_FAILURE"
  | "RUNNER_FAILURE";

export interface CreateBenchmarkEvaluationGroupInput {
  readonly evaluationGroupId?: string;
  readonly suiteId: string;
  readonly suiteVersion: string;
  readonly suiteSnapshotHash: string;
  readonly policyVersion: number;
  readonly policySnapshotHash: string;
  readonly expectedRunCount: number;
  readonly expectedCaseResultCount: number;
  readonly authorizationMetadata?: Readonly<Record<string, unknown>>;
}

export interface CreateBenchmarkRunAuthorizationInput {
  benchmarkRunId?: string;
  evaluationGroupId?: string | null;
  routingDecisionKey: BenchmarkRoutingKey;
  candidateIdentity: BenchmarkModelExecutionIdentity;
  capabilityProfileId: string;
  capabilityProfileHash: string;
  priceSnapshotId?: string | null;
  suiteId: string;
  suiteVersion: string;
  suiteSnapshotHash: string;
  policy: BenchmarkPolicy;
  generationParameters: BenchmarkGenerationParameters;
  budgetAuthorization: {
    maxCostPerRunUsd: number;
    maxTokensPerRun: number;
    authorizedSpendLimitUsd?: number;
    authorizedByAdmin: string;
  };
  authorizedBy: string;
  authorizedAt?: string;
}

export interface AiModelBenchmarkRun {
  readonly benchmarkRunId: string;
  readonly evaluationGroupId: string | null;
  readonly routingDecisionKey: BenchmarkRoutingKey;
  readonly candidateId: string;
  readonly registryVersionId: string;
  readonly provider: string;
  readonly providerModelId: string;
  readonly providerRevision: string | null;
  readonly capabilityProfileId: string;
  readonly capabilityProfileHash: string;
  readonly priceSnapshotId: string | null;
  readonly suiteId: string;
  readonly suiteVersion: string;
  readonly suiteSnapshotHash: string;
  readonly benchmarkPolicyVersion: number;
  readonly benchmarkPolicySnapshot: Readonly<Record<string, unknown>>;
  readonly generationParametersSnapshot: Readonly<Record<string, unknown>>;
  readonly generationParametersHash: string;
  readonly budgetAuthorizationSnapshot: Readonly<Record<string, unknown>>;
  readonly authorizedBy: string;
  readonly authorizedAt: string;
  readonly createdAt: string;
}

export interface AppendBenchmarkRunEventInput {
  benchmarkRunId: string;
  benchmarkCaseExecutionId?: string | null;
  eventType: BenchmarkRunEventType;
  eventPayload?: Record<string, unknown>;
}

export interface AiModelBenchmarkRunEvent {
  readonly eventId: string;
  readonly benchmarkRunId: string;
  readonly benchmarkCaseExecutionId: string | null;
  readonly eventType: BenchmarkRunEventType;
  readonly eventPayload: Readonly<Record<string, unknown>>;
  readonly eventHash: string;
  readonly createdAt: string;
}

export interface AppendBenchmarkCaseResultInput {
  benchmarkCaseResultId?: string;
  benchmarkCaseExecutionId: string;
  benchmarkRunId: string;
  caseId: string;
  caseVersion: number;
  caseSnapshotHash: string;
  candidateId: string;
  registryVersionId: string;
  routingDecisionKey?: BenchmarkRoutingKey | string;
  correlationId: string;
  attemptIndex?: number;
  outputTextHash?: string | null;
  assertionResults?: readonly BenchmarkAssertionResult[];
  rubricScores?: Readonly<Record<string, number>> | null;
  hardGatesPassed: boolean;
  pedagogicalEvaluationStatus: PedagogicalEvaluationStatus;
  pedagogicalScore?: number | null;
  reliabilityStatus: ReliabilityStatus;
  latencyMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  estimatedCostUsd?: number | null;
  failureCategory: BenchmarkFailureCategory;
  passed: boolean;
  gateEvidence?: PersistedGateEvidenceV1 | Record<string, unknown> | null;
  generationParametersSnapshot?: Record<string, unknown>;
}

export interface AiModelBenchmarkCaseResult {
  readonly benchmarkCaseResultId: string;
  readonly benchmarkCaseExecutionId: string;
  readonly benchmarkRunId: string;
  readonly caseId: string;
  readonly caseVersion: number;
  readonly caseSnapshotHash: string;
  readonly candidateId: string;
  readonly registryVersionId: string;
  readonly routingDecisionKey: string;
  readonly correlationId: string;
  readonly attemptIndex: number;
  readonly outputTextHash: string | null;
  readonly assertionResults: readonly BenchmarkAssertionResult[];
  readonly rubricScores: Readonly<Record<string, number>> | null;
  readonly hardGatesPassed: boolean;
  readonly pedagogicalEvaluationStatus: PedagogicalEvaluationStatus;
  readonly pedagogicalScore: number | null;
  readonly reliabilityStatus: ReliabilityStatus;
  readonly latencyMs: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly estimatedCostUsd: number | null;
  readonly failureCategory: BenchmarkFailureCategory;
  readonly passed: boolean;
  readonly gateEvidence?: PersistedGateEvidenceV1 | Readonly<Record<string, unknown>> | null;
  readonly generationParametersSnapshot: Readonly<Record<string, unknown>>;
  readonly generationParametersHash: string;
  readonly createdAt: string;
}

export class BenchmarkPersistenceRepository {
  private readonly client: SupabaseClient;

  constructor(client?: SupabaseClient) {
    this.client = client ?? createServiceClient();
  }

  /**
   * Creates a canonical benchmark evaluation group header (B02).
   */
  async createEvaluationGroup(
    input: CreateBenchmarkEvaluationGroupInput
  ): Promise<BenchmarkEvaluationGroup> {
    const insertPayload: Record<string, unknown> = {
      suite_id: input.suiteId,
      suite_version: input.suiteVersion,
      suite_snapshot_hash: input.suiteSnapshotHash,
      policy_version: input.policyVersion,
      policy_snapshot_hash: input.policySnapshotHash,
      expected_run_count: input.expectedRunCount,
      expected_case_result_count: input.expectedCaseResultCount,
      status: "RUNNING",
      authorization_metadata: input.authorizationMetadata ?? {},
    };

    if (input.evaluationGroupId) {
      insertPayload.evaluation_group_id = input.evaluationGroupId;
    }

    const { data, error } = await this.client
      .from("ai_model_benchmark_evaluation_groups")
      .insert(insertPayload)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to create benchmark evaluation group: ${error?.message}`);
    }

    return Object.freeze({
      evaluationGroupId: data.evaluation_group_id,
      suiteId: data.suite_id,
      suiteVersion: data.suite_version,
      suiteSnapshotHash: data.suite_snapshot_hash,
      policyVersion: data.policy_version,
      policySnapshotHash: data.policy_snapshot_hash,
      expectedRunCount: data.expected_run_count,
      expectedCaseResultCount: data.expected_case_result_count,
      status: data.status as BenchmarkEvaluationGroupStatus,
      authorizationMetadata: Object.freeze(data.authorization_metadata ?? {}),
      createdAt: data.created_at,
      completedAt: data.completed_at ?? null,
    });
  }

  /**
   * Completes an evaluation group with terminal status (COMPLETED, COMPARABLE, FAILED, INVALIDATED).
   */
  async completeEvaluationGroup(
    evaluationGroupId: string,
    status: BenchmarkEvaluationGroupStatus
  ): Promise<BenchmarkEvaluationGroup> {
    const { data, error } = await this.client
      .from("ai_model_benchmark_evaluation_groups")
      .update({
        status,
        completed_at: new Date().toISOString(),
      })
      .eq("evaluation_group_id", evaluationGroupId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to complete evaluation group: ${error?.message}`);
    }

    return Object.freeze({
      evaluationGroupId: data.evaluation_group_id,
      suiteId: data.suite_id,
      suiteVersion: data.suite_version,
      suiteSnapshotHash: data.suite_snapshot_hash,
      policyVersion: data.policy_version,
      policySnapshotHash: data.policy_snapshot_hash,
      expectedRunCount: data.expected_run_count,
      expectedCaseResultCount: data.expected_case_result_count,
      status: data.status as BenchmarkEvaluationGroupStatus,
      authorizationMetadata: Object.freeze(data.authorization_metadata ?? {}),
      createdAt: data.created_at,
      completedAt: data.completed_at ?? null,
    });
  }

  /**
   * Retrieves an evaluation group by ID.
   */
  async getEvaluationGroup(
    evaluationGroupId: string
  ): Promise<BenchmarkEvaluationGroup | null> {
    const { data, error } = await this.client
      .from("ai_model_benchmark_evaluation_groups")
      .select()
      .eq("evaluation_group_id", evaluationGroupId)
      .maybeSingle();

    if (error || !data) return null;

    return Object.freeze({
      evaluationGroupId: data.evaluation_group_id,
      suiteId: data.suite_id,
      suiteVersion: data.suite_version,
      suiteSnapshotHash: data.suite_snapshot_hash,
      policyVersion: data.policy_version,
      policySnapshotHash: data.policy_snapshot_hash,
      expectedRunCount: data.expected_run_count,
      expectedCaseResultCount: data.expected_case_result_count,
      status: data.status as BenchmarkEvaluationGroupStatus,
      authorizationMetadata: Object.freeze(data.authorization_metadata ?? {}),
      createdAt: data.created_at,
      completedAt: data.completed_at ?? null,
    });
  }

  /**
   * Persists an immutable benchmark run authorization/header BEFORE provider execution starts.
   * Links child run to evaluation_group_id when executing within a group (B02).
   */
  async createBenchmarkRunAuthorization(
    input: CreateBenchmarkRunAuthorizationInput
  ): Promise<AiModelBenchmarkRun> {
    const generationParamsHash = createBenchmarkCanonicalHash(input.generationParameters);
    const authorizedAt = input.authorizedAt ?? new Date().toISOString();

    const insertPayload: Record<string, unknown> = {
      evaluation_group_id: input.evaluationGroupId ?? null,
      routing_decision_key: input.routingDecisionKey,
      candidate_id: input.candidateIdentity.candidateId,
      registry_version_id: input.candidateIdentity.registryVersionId,
      provider: input.candidateIdentity.provider,
      provider_model_id: input.candidateIdentity.providerModelId,
      provider_revision: input.candidateIdentity.providerRevision,
      capability_profile_id: input.capabilityProfileId,
      capability_profile_hash: input.capabilityProfileHash,
      price_snapshot_id: input.priceSnapshotId ?? null,
      suite_id: input.suiteId,
      suite_version: input.suiteVersion,
      suite_snapshot_hash: input.suiteSnapshotHash,
      benchmark_policy_version: input.policy.policyVersion,
      benchmark_policy_snapshot: input.policy,
      generation_parameters_snapshot: input.generationParameters,
      generation_parameters_hash: generationParamsHash,
      budget_authorization_snapshot: input.budgetAuthorization,
      authorized_by: input.authorizedBy,
      authorized_at: authorizedAt,
    };

    if (input.benchmarkRunId) {
      insertPayload.benchmark_run_id = input.benchmarkRunId;
    }

    const { data, error } = await this.client
      .from("ai_model_benchmark_runs")
      .insert(insertPayload)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to persist benchmark run authorization: ${error?.message}`);
    }

    return Object.freeze({
      benchmarkRunId: data.benchmark_run_id,
      evaluationGroupId: data.evaluation_group_id ?? null,
      routingDecisionKey: data.routing_decision_key,
      candidateId: data.candidate_id,
      registryVersionId: data.registry_version_id,
      provider: data.provider,
      providerModelId: data.provider_model_id,
      providerRevision: data.provider_revision,
      capabilityProfileId: data.capability_profile_id,
      capabilityProfileHash: data.capability_profile_hash,
      priceSnapshotId: data.price_snapshot_id,
      suiteId: data.suite_id,
      suiteVersion: data.suite_version,
      suiteSnapshotHash: data.suite_snapshot_hash,
      benchmarkPolicyVersion: data.benchmark_policy_version,
      benchmarkPolicySnapshot: Object.freeze(data.benchmark_policy_snapshot ?? {}),
      generationParametersSnapshot: Object.freeze(data.generation_parameters_snapshot ?? {}),
      generationParametersHash: data.generation_parameters_hash,
      budgetAuthorizationSnapshot: Object.freeze(data.budget_authorization_snapshot ?? {}),
      authorizedBy: data.authorized_by,
      authorizedAt: data.authorized_at,
      createdAt: data.created_at,
    });
  }

  /**
   * Appends an immutable benchmark run lifecycle event.
   */
  async appendBenchmarkRunEvent(
    input: AppendBenchmarkRunEventInput
  ): Promise<AiModelBenchmarkRunEvent> {
    const payload = input.eventPayload ?? {};
    const eventHash = createBenchmarkCanonicalHash({
      benchmarkRunId: input.benchmarkRunId,
      benchmarkCaseExecutionId: input.benchmarkCaseExecutionId ?? null,
      eventType: input.eventType,
      payload,
    });

    const { data, error } = await this.client
      .from("ai_model_benchmark_run_events")
      .insert({
        benchmark_run_id: input.benchmarkRunId,
        benchmark_case_execution_id: input.benchmarkCaseExecutionId ?? null,
        event_type: input.eventType,
        event_payload: payload,
        event_hash: eventHash,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to append benchmark run event: ${error?.message}`);
    }

    return Object.freeze({
      eventId: data.event_id,
      benchmarkRunId: data.benchmark_run_id,
      benchmarkCaseExecutionId: data.benchmark_case_execution_id,
      eventType: data.event_type,
      eventPayload: Object.freeze(data.event_payload ?? {}),
      eventHash: data.event_hash,
      createdAt: data.created_at,
    });
  }

  /**
   * Appends an immutable per-case execution result with exact routing_decision_key (B06).
   */
  async appendBenchmarkCaseResult(
    input: AppendBenchmarkCaseResultInput
  ): Promise<AiModelBenchmarkCaseResult> {
    const genParams = input.generationParametersSnapshot ?? {};
    const genParamsHash = createBenchmarkCanonicalHash(genParams);

    // Fetch the run header to verify and bind the exact authorized routing_decision_key
    const { data: run, error: runError } = await this.client
      .from("ai_model_benchmark_runs")
      .select("routing_decision_key")
      .eq("benchmark_run_id", input.benchmarkRunId)
      .single();

    if (runError || !run) {
      throw new Error(`Cannot append case result: Benchmark run ${input.benchmarkRunId} not found (fail-closed)`);
    }

    const runRoutingKey = run.routing_decision_key;

    // If input.routingDecisionKey is passed, verify it strictly matches run's routing_decision_key
    if (input.routingDecisionKey && input.routingDecisionKey !== runRoutingKey) {
      throw new Error(
        `MISMATCHED_CASE_ROUTING_KEY: Case routing key "${input.routingDecisionKey}" does not match authorized run routing key "${runRoutingKey}" (fail-closed)`
      );
    }

    const resolvedRoutingKey = runRoutingKey;
    if (!resolvedRoutingKey) {
      throw new Error(`MISSING_ROUTING_KEY: Run ${input.benchmarkRunId} has no valid routing_decision_key`);
    }

    const insertPayload: Record<string, unknown> = {
      benchmark_case_execution_id: input.benchmarkCaseExecutionId,
      benchmark_run_id: input.benchmarkRunId,
      routing_decision_key: resolvedRoutingKey,
      case_id: input.caseId,
      case_version: input.caseVersion,
      case_snapshot_hash: input.caseSnapshotHash,
      candidate_id: input.candidateId,
      registry_version_id: input.registryVersionId,
      correlation_id: input.correlationId,
      attempt_index: input.attemptIndex ?? 0,
      output_text_hash: input.outputTextHash ?? null,
      assertion_results: input.assertionResults ?? [],
      rubric_scores: input.rubricScores ?? null,
      hard_gates_passed: input.hardGatesPassed,
      pedagogical_evaluation_status: input.pedagogicalEvaluationStatus,
      pedagogical_score: input.pedagogicalScore !== undefined && input.pedagogicalScore !== null
        ? Number(input.pedagogicalScore)
        : null,
      reliability_status: input.reliabilityStatus,
      latency_ms: input.latencyMs ?? 0,
      input_tokens: input.inputTokens ?? 0,
      output_tokens: input.outputTokens ?? 0,
      estimated_cost_usd: input.estimatedCostUsd !== undefined && input.estimatedCostUsd !== null
        ? Number(input.estimatedCostUsd)
        : null,
      failure_category: input.failureCategory,
      passed: input.passed,
      gate_evidence: input.gateEvidence ?? null,
      generation_parameters_snapshot: genParams,
      generation_parameters_hash: genParamsHash,
    };

    if (input.benchmarkCaseResultId) {
      insertPayload.benchmark_case_result_id = input.benchmarkCaseResultId;
    }

    const { data, error } = await this.client
      .from("ai_model_benchmark_case_results")
      .insert(insertPayload)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to append benchmark case result: ${error?.message}`);
    }

    return Object.freeze({
      benchmarkCaseResultId: data.benchmark_case_result_id,
      benchmarkCaseExecutionId: data.benchmark_case_execution_id,
      benchmarkRunId: data.benchmark_run_id,
      caseId: data.case_id,
      caseVersion: data.case_version,
      caseSnapshotHash: data.case_snapshot_hash,
      candidateId: data.candidate_id,
      registryVersionId: data.registry_version_id,
      routingDecisionKey: data.routing_decision_key,
      correlationId: data.correlation_id,
      attemptIndex: data.attempt_index,
      outputTextHash: data.output_text_hash,
      assertionResults: Object.freeze(data.assertion_results ?? []),
      rubricScores: data.rubric_scores ? Object.freeze(data.rubric_scores) : null,
      hardGatesPassed: data.hard_gates_passed,
      pedagogicalEvaluationStatus: data.pedagogical_evaluation_status,
      pedagogicalScore: data.pedagogical_score !== null ? Number(data.pedagogical_score) : null,
      reliabilityStatus: data.reliability_status,
      latencyMs: data.latency_ms,
      inputTokens: data.input_tokens,
      outputTokens: data.output_tokens,
      estimatedCostUsd: data.estimated_cost_usd !== null ? Number(data.estimated_cost_usd) : null,
      failureCategory: data.failure_category,
      passed: data.passed,
      gateEvidence: data.gate_evidence ?? null,
      generationParametersSnapshot: Object.freeze(data.generation_parameters_snapshot ?? {}),
      generationParametersHash: data.generation_parameters_hash,
      createdAt: data.created_at,
    });
  }

  /**
   * Retrieves a benchmark run by ID.
   */
  async getBenchmarkRunById(benchmarkRunId: string): Promise<AiModelBenchmarkRun | null> {
    const { data, error } = await this.client
      .from("ai_model_benchmark_runs")
      .select()
      .eq("benchmark_run_id", benchmarkRunId)
      .maybeSingle();

    if (error || !data) return null;

    return Object.freeze({
      benchmarkRunId: data.benchmark_run_id,
      evaluationGroupId: data.evaluation_group_id ?? null,
      routingDecisionKey: data.routing_decision_key,
      candidateId: data.candidate_id,
      registryVersionId: data.registry_version_id,
      provider: data.provider,
      providerModelId: data.provider_model_id,
      providerRevision: data.provider_revision,
      capabilityProfileId: data.capability_profile_id,
      capabilityProfileHash: data.capability_profile_hash,
      priceSnapshotId: data.price_snapshot_id,
      suiteId: data.suite_id,
      suiteVersion: data.suite_version,
      suiteSnapshotHash: data.suite_snapshot_hash,
      benchmarkPolicyVersion: data.benchmark_policy_version,
      benchmarkPolicySnapshot: Object.freeze(data.benchmark_policy_snapshot ?? {}),
      generationParametersSnapshot: Object.freeze(data.generation_parameters_snapshot ?? {}),
      generationParametersHash: data.generation_parameters_hash,
      budgetAuthorizationSnapshot: Object.freeze(data.budget_authorization_snapshot ?? {}),
      authorizedBy: data.authorized_by,
      authorizedAt: data.authorized_at,
      createdAt: data.created_at,
    });
  }

  /**
   * Retrieves all lifecycle events for a benchmark run.
   */
  async getBenchmarkRunEvents(benchmarkRunId: string): Promise<AiModelBenchmarkRunEvent[]> {
    const { data, error } = await this.client
      .from("ai_model_benchmark_run_events")
      .select()
      .eq("benchmark_run_id", benchmarkRunId)
      .order("created_at", { ascending: true });

    if (error || !data) return [];

    return data.map((d) =>
      Object.freeze({
        eventId: d.event_id,
        benchmarkRunId: d.benchmark_run_id,
        benchmarkCaseExecutionId: d.benchmark_case_execution_id,
        eventType: d.event_type,
        eventPayload: Object.freeze(d.event_payload ?? {}),
        eventHash: d.event_hash,
        createdAt: d.created_at,
      })
    );
  }

  /**
   * Retrieves all case results for a benchmark run.
   */
  async getBenchmarkCaseResults(benchmarkRunId: string): Promise<AiModelBenchmarkCaseResult[]> {
    const { data, error } = await this.client
      .from("ai_model_benchmark_case_results")
      .select()
      .eq("benchmark_run_id", benchmarkRunId)
      .order("created_at", { ascending: true });

    if (error || !data) return [];

    return data.map((d) =>
      Object.freeze({
        benchmarkCaseResultId: d.benchmark_case_result_id,
        benchmarkCaseExecutionId: d.benchmark_case_execution_id,
        benchmarkRunId: d.benchmark_run_id,
        caseId: d.case_id,
        caseVersion: d.case_version,
        caseSnapshotHash: d.case_snapshot_hash,
        candidateId: d.candidate_id,
        registryVersionId: d.registry_version_id,
        routingDecisionKey: d.routing_decision_key,
        correlationId: d.correlation_id,
        attemptIndex: d.attempt_index,
        outputTextHash: d.output_text_hash,
        assertionResults: Object.freeze(d.assertion_results ?? []),
        rubricScores: d.rubric_scores ? Object.freeze(d.rubric_scores) : null,
        hardGatesPassed: d.hard_gates_passed,
        pedagogicalEvaluationStatus: d.pedagogical_evaluation_status,
        pedagogicalScore: d.pedagogical_score !== null ? Number(d.pedagogical_score) : null,
        reliabilityStatus: d.reliability_status,
        latencyMs: d.latency_ms,
        inputTokens: d.input_tokens,
        outputTokens: d.output_tokens,
        estimatedCostUsd: d.estimated_cost_usd !== null ? Number(d.estimated_cost_usd) : null,
        failureCategory: d.failure_category,
        passed: d.passed,
        gateEvidence: d.gate_evidence ?? null,
        generationParametersSnapshot: Object.freeze(d.generation_parameters_snapshot ?? {}),
        generationParametersHash: d.generation_parameters_hash,
        createdAt: d.created_at,
      })
    );
  }
}

