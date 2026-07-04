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

export interface AiOperationMetadata {
  readonly requestId?: string;
  readonly userIdHash?: string;
  readonly institutionIdHash?: string;
  readonly courseIdHash?: string;
  readonly sourceModule?: string;
  readonly uiMode?: "rapido" | "recomendado" | "avanzado";
  readonly locale?: "es-CL" | "es-LATAM" | "en-US";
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

export interface AiOperationRequest<TOutput = unknown> {
  readonly operationKey: string;
  readonly userTier: AiUserTier;
  readonly safeContext: AiSafeContextContract;
  readonly requestedMode?: AiPipelineMode;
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
  readonly executedSteps: AiOperationStepTrace[];
  readonly safety: {
    readonly prechecked: boolean;
    readonly postchecked: boolean;
  };
  readonly estimatedCostUsd: number;
  readonly estimatedInputTokens: number;
  readonly estimatedOutputTokens: number;
}

export interface AiOperationResult<TOutput = unknown> {
  readonly ok: boolean;
  readonly dryRun: boolean;
  readonly operationKey: string;
  readonly pipelineMode: AiPipelineMode;
  readonly output: TOutput | null;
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

export interface AiQualityScores {
  readonly structureScore?: number;
  readonly formatScore?: number;
  readonly pedagogicalScore?: number;
  readonly safetyScore?: number;
  readonly toneScore?: number;
  readonly hallucinationRisk?: number;
  readonly teacherAcceptanceScore?: number;
}

export interface AiSafetySummary {
  readonly blocked: boolean;
  readonly reason?: string;
  readonly flaggedTerms?: string[];
}
