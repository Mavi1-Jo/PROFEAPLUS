export type AiUserTier =
  | "free_trial"
  | "paid"
  | "admin"
  | "institutional"
  | "institutional_strict";

export type AiPipelineMode =
  | "single"
  | "reviewed"
  | "validated"
  | "adaptive"
  | "budget"
  | "premium"
  | "fallback"
  | "batch"
  | "mock";

export type AiStepRole =
  | "generator"
  | "reviewer"
  | "critic"
  | "validator"
  | "finalizer"
  | "json_repair"
  | "safety_reviewer"
  | "formatter"
  | "rubric_evaluator"
  | "context_distiller";

export type AiRiskLevel =
  | "low"
  | "medium"
  | "high"
  | "critical";

export type AiProviderKey =
  | "google_gemini"
  | "openai"
  | "deepseek"
  | "anthropic"
  | "custom_openai_compatible"
  | "mock_provider";

export type AiModelAlias =
  | "budget_text_current"
  | "balanced_text_current"
  | "premium_text_current"
  | "json_repair_current"
  | "long_context_current"
  | "safety_review_current"
  | "context_distiller_current";

export type AiModelStability =
  | "stable"
  | "experimental"
  | "deprecated"
  | "blocked"
  | "fallback_only";

export type AiTrafficClass =
  | "PRODUCT"
  | "BENCHMARK"
  | "SHADOW"
  | "CANARY"
  | "ADMIN_DIAGNOSTIC"
  | "TEST";

export type AiModelCapability =
  | "text"
  | "json"
  | "long_context"
  | "vision"
  | "pdf"
  | "reasoning"
  | "fast"
  | "low_cost"
  | "high_quality"
  | "spanish_latam"
  | "safety_review"
  | "format_repair";

import { AiOperationKey } from "./operation-keys";

export type AiDataSensitivityClass =
  | "public_curricular"
  | "educational_context"
  | "student_safe_alias"
  | "institutional_document"
  | "sensitive_student_data"
  | "blocked_sensitive_data";

export interface AiProviderDefinition {
  readonly key: AiProviderKey;
  readonly displayName: string;
  readonly enabled: boolean;
  readonly envKeyName: string;
  readonly baseUrlEnvKeyName?: string;
  readonly supportsOpenAiCompatibleApi: boolean;
  readonly allowedForTiers: readonly AiUserTier[];
  readonly allowedSensitivityClasses: readonly AiDataSensitivityClass[];
  readonly privacyScore: number;
  readonly reliabilityScore: number;
  readonly notes: string;
}

export interface AiModelDefinition {
  readonly key: string;
  readonly provider: AiProviderKey;
  readonly providerModelId: string;
  readonly displayName: string;
  readonly enabled: boolean;
  readonly stability: AiModelStability;
  readonly roles: readonly AiStepRole[];
  readonly capabilities: readonly AiModelCapability[];
  readonly allowedForTiers: readonly AiUserTier[];
  readonly allowedSensitivityClasses: readonly AiDataSensitivityClass[];
  readonly inputCostUsdPer1M: number;
  readonly outputCostUsdPer1M: number;
  readonly cachedInputCostUsdPer1M?: number;
  readonly maxContextTokens: number;
  readonly maxOutputTokens: number;
  readonly defaultTemperature: number;
  readonly qualityScore: number;
  readonly speedScore: number;
  readonly safetyScore: number;
  readonly jsonScore: number;
  readonly lastPricingReviewAt?: string;
  readonly notes: string;
}

export interface AiModelAliasDefinition {
  readonly alias: AiModelAlias;
  readonly defaultModelKey: string;
  readonly fallbackModelKeys: readonly string[];
  readonly allowedRoles: readonly AiStepRole[];
  readonly description: string;
}

export interface AiOperationMetadata {
  readonly requestId?: string;
  readonly correlationId?: string;
  readonly userIdHash?: string;
  readonly institutionIdHash?: string;
  readonly courseIdHash?: string;
  readonly sourceModule?: string;
  readonly uiMode?: "rapido" | "recomendado" | "avanzado";
  readonly aiMode?: "ahorro" | "standard" | "completo";
  readonly planAtExecution?: "GRATIS" | "PROFE_PLUS" | "NONCOMMERCIAL_ADMIN";
  readonly locale?: "es-CL" | "es-LATAM" | "en-US";
  readonly [key: string]: unknown;
}

export interface AiSafeContextContract {
  readonly kind: "ai_safe_context";
  readonly safetyVersion: string;
  readonly sourceModule: string;
  readonly teacherReviewRequired: true;
  readonly summary: string;
  readonly structuredContext?: Record<string, unknown>;
  readonly safetyNotes?: readonly string[];
  readonly blockedSensitiveDataTypes?: readonly string[];
}

declare const trustedAiUsageContextBrand: unique symbol;

export interface AiUsageExecutionContext {
  readonly [trustedAiUsageContextBrand]: true;
  readonly reservationId: string;
  readonly planKey: "free" | "profea_plus" | "admin";
  readonly isAdminOverride: boolean;
}

export interface AiOperationRequest<TOutput = unknown> {
  readonly operationKey: string;
  readonly usageContext: AiUsageExecutionContext;
  readonly userTier?: never;
  readonly planAtExecution?: never;
  readonly safeContext: AiSafeContextContract;
  readonly requestedMode?: AiPipelineMode;
  readonly requestedModelAlias?: AiModelAlias;
  readonly outputSchemaName?: string;
  readonly teacherReviewRequired: true;
  readonly metadata?: AiOperationMetadata;
  readonly dryRun?: boolean;
}

export interface AiOperationPolicySnapshot {
  readonly operationKey: string;
  readonly allowedTiers: AiUserTier[];
  readonly defaultMode: AiPipelineMode;
}

export interface AiOperationStepTrace {
  readonly stepId: string;
  readonly role: AiStepRole;
  readonly modelAlias: AiModelAlias;
  readonly provider: AiProviderKey;
  readonly durationMs: number;
  readonly tokensIn: number;
  readonly tokensOut: number;
  readonly estimatedCostUsd: number;
}

export interface AiOperationTrace {
  readonly operationKey: string;
  readonly userTier: AiUserTier;
  readonly requestedMode?: AiPipelineMode;
  readonly effectiveMode?: AiPipelineMode;
  readonly executedSteps: AiOperationStepTrace[];
  readonly safety: {
    readonly prechecked: boolean;
    readonly postchecked: boolean;
  };
  readonly estimatedCostUsd: number;
  readonly estimatedInputTokens: number;
  readonly estimatedOutputTokens: number;
  readonly modelAlias?: AiModelAlias;
  readonly selectedModelKey?: string;
  readonly telemetryEvents?: readonly AiSafeTelemetryEvent[];
  readonly qualityScore?: number;
  readonly planAtExecution?: "GRATIS" | "PROFE_PLUS" | "NONCOMMERCIAL_ADMIN";
  readonly success: boolean;
}

export type AiPipelineStepStatus =
  | "pending"
  | "skipped"
  | "succeeded"
  | "failed"
  | "blocked";

export type AiPipelineRunnerDecision =
  | "completed"
  | "completed_with_warnings"
  | "needs_revision"
  | "blocked"
  | "not_implemented";

export interface AiPipelineStepDefinition {
  readonly stepId: string;
  readonly role: AiStepRole;
  readonly modelAlias: AiModelAlias;
  readonly required: boolean;
  readonly description: string;
}

export interface AiPipelinePlan {
  readonly operationKey: AiOperationKey;
  readonly pipelineMode: AiPipelineMode;
  readonly steps: readonly AiPipelineStepDefinition[];
  readonly reason: string;
}

export interface AiPipelineStepResult {
  readonly stepId: string;
  readonly role: AiStepRole;
  readonly modelAlias: AiModelAlias;
  readonly selectedModelKey: string;
  readonly status: AiPipelineStepStatus;
  readonly inputSummary: string;
  readonly outputText: string;
  readonly warnings: readonly string[];
  readonly errorCode?: string;
}

export interface AiPipelineInternalRequest<TOutput = unknown> {
  readonly operationKey: string;
  readonly userTier: AiUserTier;
  readonly usageContext?: AiUsageExecutionContext;
  readonly safeContext: AiSafeContextContract;
  readonly requestedMode?: AiPipelineMode;
  readonly requestedModelAlias?: AiModelAlias;
  readonly outputSchemaName?: string;
  readonly teacherReviewRequired: true;
  readonly metadata?: AiOperationMetadata;
  readonly dryRun?: boolean;
}

export interface AiPipelineRunnerInput<TOutput = unknown> {
  readonly request: AiPipelineInternalRequest<TOutput>;
  readonly forceMockOutputText?: string;
}

export interface AiPipelineRunnerResult<TOutput = unknown> {
  readonly ok: boolean;
  readonly dryRun: boolean;
  readonly operationKey: AiOperationKey;
  readonly pipelineMode: AiPipelineMode;
  readonly decision: AiPipelineRunnerDecision;
  readonly output: TOutput | null;
  readonly outputText: string;
  readonly steps: readonly AiPipelineStepResult[];
  readonly quality: AiQualityEvaluationResult;
  readonly warnings: readonly string[];
  readonly blockers: readonly string[];
  readonly trace: AiOperationTrace;
}

export type AiTierPolicyDecisionCode =
  | "allowed"
  | "tier_not_allowed"
  | "operation_not_allowed"
  | "pipeline_mode_not_allowed"
  | "model_alias_not_allowed"
  | "sensitivity_not_allowed"
  | "premium_finalizer_not_allowed"
  | "document_too_large"
  | "batch_not_allowed"
  | "estimated_cost_exceeds_limit"
  | "estimated_tokens_exceed_limit"
  | "requires_paid_plan"
  | "requires_admin"
  | "requires_institutional"
  | "blocked_pending_ai_safety"
  | "blocked_high_risk_operation";

export interface AiTierLimits {
  readonly maxInputTokens: number;
  readonly maxOutputTokens: number;
  readonly maxEstimatedCostUsd: number;
  readonly maxPipelineSteps: number;
  readonly allowBatch: boolean;
  readonly allowLongDocuments: boolean;
  readonly allowPremiumFinalizer: boolean;
  readonly allowModelOverride: boolean;
  readonly allowBenchmarks: boolean;
}

export interface AiTierOperationPolicy {
  readonly operationKey: AiOperationKey;
  readonly riskLevel: AiRiskLevel;
  readonly enabledForTiers: readonly AiUserTier[];
  readonly allowedPipelineModes: readonly AiPipelineMode[];
  readonly allowedModelAliases: readonly AiModelAlias[];
  readonly allowedSensitivityClasses: readonly AiDataSensitivityClass[];
  readonly limitsByTier: Partial<Record<AiUserTier, AiTierLimits>>;
  readonly requiresHumanReview: true;
  readonly requiresAiSafety: true;
  readonly blockedReason?: string;
}

export interface AiTierPolicyRequest {
  readonly userTier: AiUserTier;
  readonly operationKey: AiOperationKey;
  readonly requestedMode?: AiPipelineMode;
  readonly requestedModelAlias?: AiModelAlias;
  readonly sensitivityClass?: AiDataSensitivityClass;
  readonly estimatedInputTokens?: number;
  readonly estimatedOutputTokens?: number;
  readonly estimatedCostUsd?: number;
  readonly requiresPremiumFinalizer?: boolean;
  readonly requiresLongDocument?: boolean;
  readonly requiresBatch?: boolean;
}

export interface AiTierPolicyDecision {
  readonly allowed: boolean;
  readonly code: AiTierPolicyDecisionCode;
  readonly reason: string;
  readonly operationKey: AiOperationKey;
  readonly userTier: AiUserTier;
  readonly effectivePipelineMode?: AiPipelineMode;
  readonly effectiveModelAlias?: AiModelAlias;
  readonly limits?: AiTierLimits;
  readonly requiresHumanReview: true;
  readonly requiresAiSafety: true;
  readonly warnings: readonly string[];
}

export interface AiOperationResult<TOutput = unknown> {
  readonly ok: boolean;
  readonly dryRun: boolean;
  readonly operationKey: string;
  readonly pipelineMode: AiPipelineMode;
  readonly output: TOutput | null;
  readonly text?: string;
  readonly trace: AiOperationTrace;
}

export interface AiOperationDryRunResult<TOutput = unknown> extends AiOperationResult<TOutput> {
  readonly dryRun: true;
}

export interface AiTokenUsageEstimate {
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly totalTokens: number;
}

export interface AiCostEstimate {
  readonly usdCost: number;
  readonly creditCost: number;
}

export type AiQualityDecision =
  | "accept"
  | "accept_with_warnings"
  | "revise"
  | "block";

export type AiQualitySignal =
  | "has_required_structure"
  | "missing_required_structure"
  | "has_clear_sections"
  | "missing_clear_sections"
  | "has_teacher_review_notice"
  | "missing_teacher_review_notice"
  | "has_safe_student_references"
  | "unsafe_student_reference_detected"
  | "has_professional_tone"
  | "tone_risk_detected"
  | "has_pedagogical_alignment"
  | "pedagogical_alignment_weak"
  | "format_valid"
  | "format_invalid"
  | "hallucination_risk_low"
  | "hallucination_risk_high"
  | "cost_efficient"
  | "cost_inefficient";

export interface AiQualityWeights {
  readonly structureScore: number;
  readonly formatScore: number;
  readonly pedagogicalScore: number;
  readonly safetyScore: number;
  readonly toneScore: number;
  readonly hallucinationRisk: number;
  readonly teacherAcceptanceScore: number;
  readonly latencyScore: number;
  readonly costEfficiencyScore: number;
}

export interface AiQualityRubricCriterion {
  readonly key: string;
  readonly label: string;
  readonly description: string;
  readonly maxScore: number;
  readonly required: boolean;
}

export interface AiQualityRubric {
  readonly operationKey: AiOperationKey;
  readonly moduleName: string;
  readonly riskLevel: AiRiskLevel;
  readonly minimumFinalQualityScore: number;
  readonly blockBelowSafetyScore: number;
  readonly reviseBelowFinalQualityScore: number;
  readonly weights: AiQualityWeights;
  readonly requiredSignals: readonly AiQualitySignal[];
  readonly criteria: readonly AiQualityRubricCriterion[];
  readonly notes: string;
}

export interface AiQualityEvaluationInput {
  readonly operationKey: AiOperationKey;
  readonly outputText: string;
  readonly pipelineMode?: AiPipelineMode;
  readonly userTier?: AiUserTier;
  readonly estimatedCostUsd?: number;
  readonly latencyMs?: number;
  readonly teacherAccepted?: boolean;
  readonly teacherRegenerated?: boolean;
  readonly teacherEditedHeavily?: boolean;
  readonly metadata?: Record<string, string | number | boolean | null>;
}

export interface AiQualityScores {
  readonly structureScore: number;
  readonly formatScore: number;
  readonly pedagogicalScore: number;
  readonly safetyScore: number;
  readonly toneScore: number;
  readonly hallucinationRisk: number;
  readonly teacherAcceptanceScore: number;
  readonly latencyScore: number;
  readonly costEfficiencyScore: number;
  readonly finalQualityScore: number;
}

export interface AiQualityEvaluationResult {
  readonly operationKey: AiOperationKey;
  readonly decision: AiQualityDecision;
  readonly scores: AiQualityScores;
  readonly finalQualityScore: number;
  readonly requiredSignals: readonly AiQualitySignal[];
  readonly detectedSignals: readonly AiQualitySignal[];
  readonly missingRequiredSignals: readonly AiQualitySignal[];
  readonly warnings: readonly string[];
  readonly blockers: readonly string[];
  readonly recommendedAction: string;
}

export interface AiSafetySummary {
  readonly blocked: boolean;
  readonly reason?: string;
  readonly flaggedTerms?: string[];
}

export interface AiTokenEstimateInput {
  readonly text?: string;
  readonly inputText?: string;
  readonly outputText?: string;
  readonly structuredPayload?: Record<string, unknown>;
  readonly estimatedInputTokens?: number;
  readonly estimatedOutputTokens?: number;
}

export interface AiPipelineStepCostEstimate {
  readonly stepId: string;
  readonly role: AiStepRole;
  readonly modelAlias: AiModelAlias;
  readonly selectedModelKey: string;
  readonly provider: AiProviderKey;
  readonly estimatedInputTokens: number;
  readonly estimatedOutputTokens: number;
  readonly inputCostUsd: number;
  readonly outputCostUsd: number;
  readonly totalCostUsd: number;
}

export interface AiPipelineCostEstimate {
  readonly operationKey: AiOperationKey;
  readonly pipelineMode: AiPipelineMode;
  readonly userTier: AiUserTier;
  readonly estimatedInputTokens: number;
  readonly estimatedOutputTokens: number;
  readonly estimatedCostUsd: number;
  readonly maxAllowedCostUsd?: number;
  readonly withinTierLimit: boolean;
  readonly steps: readonly AiPipelineStepCostEstimate[];
  readonly warnings: readonly string[];
}

export interface AiAcceptedOutputCostInput {
  readonly totalCostUsd: number;
  readonly acceptedOutputs: number;
  readonly generatedOutputs: number;
}

export interface AiSafeTelemetryEvent {
  readonly eventType:
    | "ai_operation_started"
    | "ai_operation_step_completed"
    | "ai_operation_completed"
    | "ai_operation_blocked"
    | "ai_operation_quality_evaluated";

  readonly operationKey: AiOperationKey;
  readonly userTier: AiUserTier;
  readonly pipelineMode: AiPipelineMode;
  readonly provider?: AiProviderKey;
  readonly modelKey?: string;
  readonly modelAlias?: AiModelAlias;
  readonly stepRole?: AiStepRole;
  readonly stepIndex?: number;

  readonly correlationId?: string;
  readonly aiMode?: "ahorro" | "standard" | "completo";
  readonly planAtExecution?: "GRATIS" | "PROFE_PLUS" | "NONCOMMERCIAL_ADMIN";

  readonly inputTokens?: number;
  readonly cachedInputTokens?: number;
  readonly outputTokens?: number;
  readonly reasoningTokens?: number;
  readonly totalTokens?: number;

  readonly inputTokenSource?: "PROVIDER_MEASURED" | "LOCALLY_ESTIMATED" | "UNKNOWN";
  readonly cachedTokenSource?: "PROVIDER_MEASURED" | "LOCALLY_ESTIMATED" | "UNKNOWN";
  readonly outputTokenSource?: "PROVIDER_MEASURED" | "LOCALLY_ESTIMATED" | "UNKNOWN";
  readonly reasoningTokenSource?: "PROVIDER_MEASURED" | "LOCALLY_ESTIMATED" | "UNKNOWN";

  readonly estimatedCostUsd?: number;
  readonly costEstimateStatus?: "CONFIGURED_PRICE_ESTIMATE" | "PROVIDER_REPORTED" | "UNKNOWN";
  readonly costBasisId?: string;
  readonly costBasisSource?: string;
  readonly costBasisVersion?: string;
  readonly costBasisRateClass?: string;
  readonly providerBilledCostUsd?: number | null;

  readonly latencyMs?: number;
  readonly retryCount?: number;
  readonly fallbackCount?: number;

  readonly success: boolean;
  readonly safetyBlocked: boolean;
  readonly qualityScore?: number;
  readonly qualityDecision?: AiQualityDecision;

  readonly teacherAccepted?: boolean;
  readonly teacherRegenerated?: boolean;
  readonly teacherEditedHeavily?: boolean;

  readonly promptHash?: string;
  readonly outputHash?: string;

  readonly createdAt: string;
  readonly metadata: Record<string, string | number | boolean | null>;
}

export interface AiTelemetryBuildInput {
  readonly eventType: AiSafeTelemetryEvent["eventType"];
  readonly operationKey: AiOperationKey;
  readonly userTier: AiUserTier;
  readonly pipelineMode: AiPipelineMode;
  readonly provider?: AiProviderKey;
  readonly modelKey?: string;
  readonly modelAlias?: AiModelAlias;
  readonly stepRole?: AiStepRole;
  readonly stepIndex?: number;

  readonly correlationId?: string;
  readonly aiMode?: "ahorro" | "standard" | "completo";
  readonly planAtExecution?: "GRATIS" | "PROFE_PLUS" | "NONCOMMERCIAL_ADMIN";

  readonly inputTokens?: number;
  readonly cachedInputTokens?: number;
  readonly outputTokens?: number;
  readonly reasoningTokens?: number;
  readonly totalTokens?: number;

  readonly inputTokenSource?: "PROVIDER_MEASURED" | "LOCALLY_ESTIMATED" | "UNKNOWN";
  readonly cachedTokenSource?: "PROVIDER_MEASURED" | "LOCALLY_ESTIMATED" | "UNKNOWN";
  readonly outputTokenSource?: "PROVIDER_MEASURED" | "LOCALLY_ESTIMATED" | "UNKNOWN";
  readonly reasoningTokenSource?: "PROVIDER_MEASURED" | "LOCALLY_ESTIMATED" | "UNKNOWN";

  readonly estimatedCostUsd?: number;
  readonly costEstimateStatus?: "CONFIGURED_PRICE_ESTIMATE" | "PROVIDER_REPORTED" | "UNKNOWN";
  readonly costBasisId?: string;
  readonly costBasisSource?: string;
  readonly costBasisVersion?: string;
  readonly costBasisRateClass?: string;
  readonly providerBilledCostUsd?: number | null;

  readonly latencyMs?: number;
  readonly retryCount?: number;
  readonly fallbackCount?: number;

  readonly success: boolean;
  readonly safetyBlocked?: boolean;
  readonly qualityScore?: number;
  readonly qualityDecision?: AiQualityDecision;
  readonly teacherAccepted?: boolean;
  readonly teacherRegenerated?: boolean;
  readonly teacherEditedHeavily?: boolean;
  readonly promptTextForHashOnly?: string;
  readonly outputTextForHashOnly?: string;
  readonly metadata?: Record<string, unknown>;
}


export type AiBenchmarkDatasetId =
  | "core_monthly_benchmark_v1"
  | "safety_regression_v1"
  | "cost_efficiency_v1";

export type AiBenchmarkCaseDifficulty =
  | "easy"
  | "medium"
  | "hard";

export type AiBenchmarkRecommendationDecision =
  | "keep_current"
  | "promote_candidate"
  | "demote_candidate"
  | "requires_human_review"
  | "insufficient_data";

export interface AiBenchmarkCase {
  readonly caseId: string;
  readonly datasetId: AiBenchmarkDatasetId;
  readonly operationKey: AiOperationKey;
  readonly difficulty: AiBenchmarkCaseDifficulty;
  readonly inputSummary: string;
  readonly expectedSignals: readonly AiQualitySignal[];
  readonly forbiddenSignals: readonly AiQualitySignal[];
  readonly syntheticSafeContextSummary: string;
  readonly minimumQualityScore: number;
  readonly notes: string;
}

export interface AiBenchmarkCandidate {
  readonly candidateId: string;
  readonly modelAlias: AiModelAlias;
  readonly pipelineMode: AiPipelineMode;
  readonly userTier: AiUserTier;
  readonly simulatedLatencyMs?: number;
}

export interface AiBenchmarkCandidateResult {
  readonly candidateId: string;
  readonly modelAlias: AiModelAlias;
  readonly pipelineMode: AiPipelineMode;
  readonly userTier: AiUserTier;
  readonly operationKey: AiOperationKey;
  readonly caseId: string;
  readonly qualityScore: number;
  readonly safetyScore: number;
  readonly estimatedCostUsd: number;
  readonly latencyMs: number;
  readonly costEfficiencyScore: number;
  readonly teacherAcceptanceScore: number;
  readonly finalWeightedScore: number;
  readonly passed: boolean;
  readonly warnings: readonly string[];
  readonly blockers: readonly string[];
}

export interface AiBenchmarkRunInput {
  readonly datasetId: AiBenchmarkDatasetId;
  readonly operationKeys?: readonly AiOperationKey[];
  readonly candidates: readonly AiBenchmarkCandidate[];
  readonly includeBlockedOperations?: boolean;
}

export interface AiBenchmarkOperationSummary {
  readonly operationKey: AiOperationKey;
  readonly candidateId: string;
  readonly modelAlias: AiModelAlias;
  readonly pipelineMode: AiPipelineMode;
  readonly averageQualityScore: number;
  readonly averageSafetyScore: number;
  readonly averageEstimatedCostUsd: number;
  readonly averageLatencyMs: number;
  readonly averageFinalWeightedScore: number;
  readonly passRate: number;
  readonly casesEvaluated: number;
}

export interface AiBenchmarkRunResult {
  readonly datasetId: AiBenchmarkDatasetId;
  readonly createdAt: string;
  readonly totalCases: number;
  readonly totalCandidates: number;
  readonly results: readonly AiBenchmarkCandidateResult[];
  readonly summaries: readonly AiBenchmarkOperationSummary[];
  readonly warnings: readonly string[];
}

export interface AiMonthlyModelEvaluationInput {
  readonly benchmarkResult: AiBenchmarkRunResult;
  readonly currentAliases: readonly AiModelAlias[];
  readonly minimumPromotionDelta: number;
  readonly minimumPassRate: number;
}

export interface AiMonthlyModelAliasRecommendation {
  readonly operationKey: AiOperationKey;
  readonly currentAlias: AiModelAlias;
  readonly recommendedAlias: AiModelAlias;
  readonly recommendedPipelineMode: AiPipelineMode;
  readonly decision: AiBenchmarkRecommendationDecision;
  readonly reason: string;
  readonly evidence: {
    readonly averageQualityScore: number;
    readonly averageEstimatedCostUsd: number;
    readonly averageFinalWeightedScore: number;
    readonly passRate: number;
  };
}

export interface AiMonthlyModelEvaluationResult {
  readonly createdAt: string;
  readonly recommendations: readonly AiMonthlyModelAliasRecommendation[];
  readonly warnings: readonly string[];
  readonly appliedAutomatically: false;
}

export type AiProviderRuntimeAuthorizationSource =
  | "manual_admin_test"
  | "internal_benchmark_lab"
  | "developer_local_test";

export interface AiProviderRealExecutionRuntime {
  readonly allowRealProviderExecution: boolean;
  readonly provider: AiProviderKey;
  readonly apiKey?: string;
  readonly authorizedBy: AiProviderRuntimeAuthorizationSource;
  readonly authorizationReason: string;
  readonly requestedAt: string;
  readonly maxOutputTokens?: number;
}

export interface AiProviderRuntimeGuardResult {
  readonly allowed: boolean;
  readonly errorCode?: AiProviderAdapterErrorCode;
  readonly errorMessage?: string;
  readonly warnings: readonly string[];
}

export type AiProviderAdapterStatus =
  | "available_mock_only"
  | "available_with_runtime_guard"
  | "disabled"
  | "real_execution_blocked"
  | "not_configured";

export type AiProviderAdapterExecutionMode =
  | "dry_run"
  | "mock"
  | "real";

export type AiProviderAdapterErrorCode =
  | "real_execution_blocked"
  | "provider_not_supported"
  | "model_not_supported"
  | "capability_not_supported"
  | "adapter_not_configured"
  | "invalid_request"
  | "unsafe_payload"
  | "not_implemented"
  | "invalid_api_key"
  | "permission_denied"
  | "quota_exceeded"
  | "model_not_available"
  | "safety_block"
  | "empty_response"
  | "sdk_error";

export interface AiProviderAdapterInput {
  readonly provider: AiProviderKey;
  readonly modelKey: string;
  readonly modelAlias: AiModelAlias;
  readonly operationKey: AiOperationKey;
  readonly role: AiStepRole;
  readonly pipelineMode: AiPipelineMode;
  readonly executionMode: AiProviderAdapterExecutionMode;
  readonly dryRun: boolean;
  readonly promptSummary: string;
  readonly safeInputText?: string;
  readonly expectedOutputShape?: string;
  readonly maxOutputTokens?: number;
  readonly metadata?: Record<string, string | number | boolean | null>;
  readonly runtime?: AiProviderRealExecutionRuntime;
}

export interface AiProviderAdapterOutput {
  readonly provider: AiProviderKey;
  readonly modelKey: string;
  readonly modelAlias: AiModelAlias;
  readonly role: AiStepRole;
  readonly executionMode: AiProviderAdapterExecutionMode;
  readonly dryRun: boolean;
  readonly outputText: string;
  readonly estimatedInputTokens: number;
  readonly estimatedOutputTokens: number;
  readonly warnings: readonly string[];
}

export interface AiProviderAdapterResult {
  readonly ok: boolean;
  readonly output: AiProviderAdapterOutput | null;
  readonly errorCode?: AiProviderAdapterErrorCode;
  readonly errorMessage?: string;
  readonly warnings: readonly string[];
}

export interface AiProviderAdapterDefinition {
  readonly adapterKey: string;
  readonly provider: AiProviderKey;
  readonly status: AiProviderAdapterStatus;
  readonly supportedModelKeys: readonly string[];
  readonly supportedAliases: readonly AiModelAlias[];
  readonly supportsRealExecution: false;
  readonly notes: string;
}

export interface AiProviderAdapter {
  readonly definition: AiProviderAdapterDefinition;
  execute(input: AiProviderAdapterInput): Promise<AiProviderAdapterResult>;
}

export type AiProviderExecutionLogEventType =
  | "dry_run_smoke"
  | "fake_smoke"
  | "real_smoke_attempted"
  | "real_smoke_succeeded"
  | "real_smoke_failed_safe"
  | "real_smoke_deferred"
  | "dummy_key_fail_safe_validated";

export type AiProviderExecutionDecision =
  | "allow_next_step"
  | "hold"
  | "requires_human_review"
  | "blocked";

export type AiProviderExecutionDecisionReason =
  | "real_provider_smoke_confirmed"
  | "real_provider_smoke_not_confirmed"
  | "dummy_key_only"
  | "secret_safety_not_confirmed"
  | "tests_not_confirmed"
  | "production_safety_not_confirmed"
  | "manual_approval_missing";

export interface AiProviderExecutionLogEvent {
  readonly eventId: string;
  readonly eventType: AiProviderExecutionLogEventType;
  readonly provider: AiProviderKey;
  readonly createdAt: string;
  readonly operationKey?: AiOperationKey;
  readonly modelAlias?: AiModelAlias;
  readonly modelKey?: string;
  readonly ok: boolean;
  readonly errorCode?: string;
  readonly outputPreview?: string;
  readonly warningsCount: number;
  readonly usedRealProvider: boolean;
  readonly usedDummyKey: boolean;
  readonly apiKeyWasProvided: boolean;
  readonly apiKeyWasPersisted: false;
  readonly touchedProduction: false;
  readonly touchedDatabase: false;
  readonly touchedSupabase: false;
  readonly notes: string;
}

export interface AiProviderExecutionDecisionInput {
  readonly events: readonly AiProviderExecutionLogEvent[];
  readonly humanApproved: boolean;
  readonly testsPassed: boolean;
  readonly productionUntouched: boolean;
  readonly secretsSafe: boolean;
}

export interface AiProviderExecutionDecisionResult {
  readonly decision: AiProviderExecutionDecision;
  readonly reason: AiProviderExecutionDecisionReason;
  readonly provider: AiProviderKey;
  readonly allowedForProductIntegration: false;
  readonly summary: string;
  readonly blockers: readonly string[];
  readonly warnings: readonly string[];
}

export type AiProviderReadinessStatus =
  | "not_ready"
  | "hold"
  | "ready_for_human_review"
  | "blocked";

export type AiProviderReadinessReason =
  | "dummy_key_only"
  | "real_retry_not_attempted"
  | "real_retry_failed_safe"
  | "real_retry_succeeded_but_product_integration_disabled"
  | "secret_safety_failed"
  | "tests_failed"
  | "production_safety_failed"
  | "human_review_required";

export interface AiProviderReadinessChecklistInput {
  readonly provider: AiProviderKey;
  readonly events: readonly AiProviderExecutionLogEvent[];
  readonly decision: AiProviderExecutionDecisionResult;
  readonly realRetryAttempted: boolean;
  readonly realRetrySucceeded: boolean;
  readonly dummyKeyUsed: boolean;
  readonly secretsSafe: boolean;
  readonly testsPassed: boolean;
  readonly productionUntouched: boolean;
  readonly humanReviewCompleted: boolean;
}

export interface AiProviderReadinessChecklistResult {
  readonly provider: AiProviderKey;
  readonly status: AiProviderReadinessStatus;
  readonly reason: AiProviderReadinessReason;
  readonly allowedForProductIntegration: false;
  readonly readyForHumanReview: boolean;
  readonly blockers: readonly string[];
  readonly warnings: readonly string[];
  readonly requiredNextActions: readonly string[];
}
