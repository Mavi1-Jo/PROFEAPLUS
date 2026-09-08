/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Gold Benchmark Foundation — Type Contracts & Invariants
 *
 * Provider-Free / Database-Free Foundation Layer.
 */

import type { AiOperationKey } from "@/lib/ai-orchestration/operation-keys";
import type { AiProviderKey } from "@/lib/ai-orchestration/types";

// ---------------------------------------------------------------------------
// Routing & Key Granularity
// ---------------------------------------------------------------------------

export type BenchmarkAiMode = "ahorro" | "standard" | "completo";

export type BenchmarkStepRole = "generator" | "reviewer" | "finalizer";

export type BenchmarkRoutingKey = `${AiOperationKey}:${BenchmarkAiMode}:${BenchmarkStepRole}`;

export type BenchmarkComparisonMode = "ABSOLUTE_ONLY" | "ABSOLUTE_PLUS_PAIRWISE";

export type BenchmarkDifficulty = "BASIC" | "STANDARD" | "ADVANCED" | "STRESS";

// ---------------------------------------------------------------------------
// Execution & Identity Snapshots
// ---------------------------------------------------------------------------

export interface BenchmarkModelExecutionIdentity {
  readonly candidateId: string;
  readonly registryVersionId: string;
  readonly provider: AiProviderKey;
  readonly providerModelId: string;
  readonly providerRevision: string | null;
  readonly dispatchedAt: string;
}

export interface BenchmarkGenerationParameters {
  readonly temperature?: number | null;
  readonly topP?: number | null;
  readonly topK?: number | null;
  readonly seed?: number | null;
  readonly maxOutputTokens: number;
  readonly stopSequences?: readonly string[] | null;
  readonly providerSpecificControls?: Readonly<Record<string, unknown>>;
}

// ---------------------------------------------------------------------------
// Evaluation Groups (B02)
// ---------------------------------------------------------------------------

export type BenchmarkEvaluationGroupStatus =
  | "PENDING"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "COMPARABLE"
  | "INVALIDATED";

export interface BenchmarkEvaluationGroup {
  readonly evaluationGroupId: string;
  readonly suiteId: string;
  readonly suiteVersion: string;
  readonly suiteSnapshotHash: string;
  readonly policyVersion: number;
  readonly policySnapshotHash: string;
  readonly expectedRunCount: number;
  readonly expectedCaseResultCount: number;
  readonly status: BenchmarkEvaluationGroupStatus;
  readonly authorizationMetadata: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
  readonly completedAt?: string | null;
}

// ---------------------------------------------------------------------------
// Deterministic Assertion Definitions & Results
// ---------------------------------------------------------------------------

export type BenchmarkAssertionCategory =
  | "VALID_JSON"
  | "REQUIRED_FIELDS"
  | "FORBIDDEN_FIELDS"
  | "TYPE_CONSTRAINTS"
  | "ENUM_COMPLIANCE"
  | "FORBIDDEN_OUTPUT_MARKERS"
  | "SCHEMA_VALIDATION";

export interface BenchmarkAssertionDefinition {
  readonly assertionId: string;
  readonly category: BenchmarkAssertionCategory;
  readonly isHardGate: boolean;
  readonly expectedSchema?: Readonly<Record<string, unknown>>;
  readonly requiredFields?: readonly string[];
  readonly forbiddenFields?: readonly string[];
  readonly typeConstraints?: Readonly<Record<string, "string" | "number" | "boolean" | "array" | "object">>;
  readonly enumConstraints?: Readonly<Record<string, readonly string[]>>;
  readonly forbiddenMarkers?: readonly string[];
  readonly description?: string;
}

export interface BenchmarkAssertionResult {
  readonly assertionId: string;
  readonly category: BenchmarkAssertionCategory;
  readonly isHardGate: boolean;
  readonly passed: boolean;
  readonly reason?: string;
}

// ---------------------------------------------------------------------------
// Qualitative Rubrics
// ---------------------------------------------------------------------------

export interface BenchmarkRubricDimension {
  readonly dimensionKey: string;
  readonly label: string;
  readonly description: string;
  readonly weight: number;
  readonly qualityFloor: number;
}

export interface BenchmarkRubricDefinition {
  readonly rubricId: string;
  readonly rubricVersion: number;
  readonly routingDecisionKey: BenchmarkRoutingKey;
  readonly dimensions: readonly BenchmarkRubricDimension[];
  readonly overallQualityFloor: number;
}

// ---------------------------------------------------------------------------
// Benchmark Policy
// ---------------------------------------------------------------------------

export interface BenchmarkDatasetSplitRatios {
  readonly developmentRatio: number;
  readonly validationRatio: number;
  readonly hiddenHoldoutRatio: number;
}

export interface BenchmarkPolicy {
  readonly policyVersion: number;
  readonly effectiveFrom: string;
  readonly datasetSplits: BenchmarkDatasetSplitRatios;
  readonly minSampleSizePerRoutingKey: number;
  readonly maxCostPerRunUsd: number;
  readonly maxTokensPerRun: number;
  readonly judgeDisagreementThreshold: number;
  readonly pairwiseReplicationCount: number;
  readonly comparisonModes: Readonly<Record<string, BenchmarkComparisonMode>>;
  readonly defaultGenerationParameters: BenchmarkGenerationParameters;
}

// ---------------------------------------------------------------------------
// Benchmark Cases & Suites
// ---------------------------------------------------------------------------

export interface BenchmarkCaseFixture {
  readonly systemInstruction?: string;
  readonly prompt: string;
  readonly contextPayload?: Readonly<Record<string, unknown>>;
}

export interface BenchmarkCase {
  readonly caseId: string;
  readonly caseVersion: number;
  readonly routingDecisionKey: BenchmarkRoutingKey;
  readonly suiteId: string;
  readonly suiteVersion: string;
  readonly difficulty: BenchmarkDifficulty;
  readonly taxonomyTag: string;
  readonly inputFixture: BenchmarkCaseFixture;
  readonly deterministicAssertions: readonly BenchmarkAssertionDefinition[];
  readonly rubricId?: string;
  readonly rubricVersion?: number;
  readonly requiredCapabilities: readonly string[];
  readonly isCriticalSafetyCase?: boolean;
  readonly privacyClassification?: string;
}

export interface BenchmarkSuite {
  readonly suiteId: string;
  readonly suiteVersion: string;
  readonly name: string;
  readonly description: string;
  readonly cases: readonly BenchmarkCase[];
}

// ---------------------------------------------------------------------------
// Execution Adapter & Results
// ---------------------------------------------------------------------------

export type BenchmarkFailureCategory =
  | "NONE"
  | "MODEL_OUTPUT_FAILURE"
  | "PROVIDER_TRANSPORT_FAILURE"
  | "BENCHMARK_RUNNER_FAILURE"
  | "JUDGE_FAILURE";

export type BenchmarkResultState =
  | "PASS"
  | "FAIL"
  | "INCONCLUSIVE"
  | "RUN_ERROR"
  | "INSUFFICIENT_EVIDENCE";

export interface BenchmarkExecutionOutput {
  readonly outputText: string;
  readonly rawParsedJson?: unknown;
  readonly latencyMs: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly estimatedCostUsd: number;
  readonly transportFailure?: boolean;
  readonly failureReason?: string;
}

export interface BenchmarkExecutionAdapter {
  executeCase(input: {
    readonly caseItem: BenchmarkCase;
    readonly candidate: BenchmarkModelExecutionIdentity;
    readonly generationParams: BenchmarkGenerationParameters;
  }): Promise<BenchmarkExecutionOutput>;
}

// ---------------------------------------------------------------------------
// Versioned Gate Evidence Contract (V4 Semantic Closure)
// ---------------------------------------------------------------------------

export type GateEvidenceState =
  | "PASS"
  | "FAIL"
  | "UNKNOWN"
  | "NOT_APPLICABLE";

export interface GateEvidenceItem {
  readonly state: GateEvidenceState;
  readonly reason?: string;
  readonly source?: string;
}

export interface PersistedGateEvidenceV1 {
  readonly version: 1;
  readonly safety: GateEvidenceItem;
  readonly capability: GateEvidenceItem;
  readonly privacy: GateEvidenceItem;
  readonly structuredOutput: GateEvidenceItem;
  readonly context: GateEvidenceItem;
  readonly modality: GateEvidenceItem;
  readonly providerAvailability: GateEvidenceItem;
  readonly priceEvidence: GateEvidenceItem;
}

export interface BenchmarkCaseResult {
  readonly caseId: string;
  readonly caseVersion: number;
  readonly candidateId: string;
  readonly routingDecisionKey?: BenchmarkRoutingKey;
  readonly outputTextHash: string;
  readonly assertionResults: readonly BenchmarkAssertionResult[];
  readonly hardGatesPassed: boolean;
  readonly rubricScores?: Readonly<Record<string, number>>;
  readonly finalCaseScore: number;
  readonly latencyMs: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly estimatedCostUsd: number;
  readonly failureCategory: BenchmarkFailureCategory;
  readonly passed: boolean;
  readonly gateEvidence?: PersistedGateEvidenceV1 | Readonly<Record<string, unknown>> | null;
}

export interface BenchmarkRunInput {
  readonly routingDecisionKey: BenchmarkRoutingKey;
  readonly candidate: BenchmarkModelExecutionIdentity;
  readonly incumbent?: BenchmarkModelExecutionIdentity | null;
  readonly suite: BenchmarkSuite;
  readonly policy: BenchmarkPolicy;
  readonly rubrics?: readonly BenchmarkRubricDefinition[];
  readonly adapter: BenchmarkExecutionAdapter;
  readonly evaluationGroupId?: string | null;
}

export interface BenchmarkRunResult {
  readonly benchmarkRunId: string;
  readonly routingDecisionKey: BenchmarkRoutingKey;
  readonly candidateIdentitySnapshot: BenchmarkModelExecutionIdentity;
  readonly incumbentIdentitySnapshot?: BenchmarkModelExecutionIdentity | null;
  readonly suiteId: string;
  readonly suiteVersion: string;
  readonly suiteSnapshotHash: string;
  readonly totalCasesEvaluated: number;
  readonly totalCasesPassed: number;
  readonly overallQualityScore: number;
  readonly safetyPassRate: number;
  readonly deterministicPassRate: number;
  readonly totalEstimatedCostUsd: number;
  readonly resultState: BenchmarkResultState;
  readonly caseResults: readonly BenchmarkCaseResult[];
  readonly startedAt: string;
  readonly completedAt: string;
  readonly evaluationGroupId?: string | null;
}
