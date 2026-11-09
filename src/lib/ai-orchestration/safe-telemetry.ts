import { createHash } from "node:crypto";
import { AiSafeTelemetryEvent, AiTelemetryBuildInput } from "./types";
import { isAiOperationKey } from "./operation-keys";

export function createStableTelemetryHash(value: string): string {
  if (!value) return "";
  // We use sha256 to create a secure, stable, non-reversible hash
  return createHash("sha256").update(value).digest("hex");
}

export function sanitizeTelemetryMetadata(
  metadata?: Record<string, unknown>
): Record<string, string | number | boolean | null> {
  if (!metadata) return {};

  const safeMetadata: Record<string, string | number | boolean | null> = {};
  
  const forbiddenKeys = new Set([
    "prompt",
    "rawprompt",
    "output",
    "outputtext",
    "document",
    "documenttext",
    "basedocument",
    "basedocumentraw",
    "studentname",
    "studentid",
    "studentids",
    "rut",
    "email",
    "phone",
    "telefono",
    "guardianemail",
    "guardianphone",
    "diagnosis",
    "diagnostico",
    "medical",
    "health",
    "judicial",
    "familyprivate",
    "studentnotes",
    "notes",
    "address",
    "direccion"
  ]);

  for (const [key, value] of Object.entries(metadata)) {
    if (forbiddenKeys.has(key.toLowerCase())) {
      continue; // Block sensitive keys
    }

    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      value === null
    ) {
      // Truncate long strings to avoid accidental large payloads
      if (typeof value === "string" && value.length > 500) {
        safeMetadata[key] = value.substring(0, 500) + "...[TRUNCATED]";
      } else {
        safeMetadata[key] = value;
      }
    }
    // Objects, arrays, functions, undefined are skipped
  }

  return safeMetadata;
}

export function buildAiSafeTelemetryEvent(
  input: AiTelemetryBuildInput
): AiSafeTelemetryEvent {
  let promptHash: string | undefined;
  if (input.promptTextForHashOnly) {
    promptHash = createStableTelemetryHash(input.promptTextForHashOnly);
  }

  let outputHash: string | undefined;
  if (input.outputTextForHashOnly) {
    outputHash = createStableTelemetryHash(input.outputTextForHashOnly);
  }

  return {
    eventType: input.eventType,
    operationKey: input.operationKey,
    userTier: input.userTier,
    pipelineMode: input.pipelineMode,
    provider: input.provider,
    modelKey: input.modelKey,
    modelAlias: input.modelAlias,
    stepRole: input.stepRole,
    stepIndex: input.stepIndex,
    correlationId: input.correlationId,
    aiMode: input.aiMode,
    planAtExecution: input.planAtExecution,
    inputTokens: input.inputTokens,
    cachedInputTokens: input.cachedInputTokens,
    outputTokens: input.outputTokens,
    reasoningTokens: input.reasoningTokens,
    totalTokens: input.totalTokens,
    inputTokenSource: input.inputTokenSource,
    cachedTokenSource: input.cachedTokenSource,
    outputTokenSource: input.outputTokenSource,
    reasoningTokenSource: input.reasoningTokenSource,
    estimatedCostUsd: input.estimatedCostUsd,
    costEstimateStatus: input.costEstimateStatus,
    costBasisId: input.costBasisId,
    costBasisSource: input.costBasisSource,
    costBasisVersion: input.costBasisVersion,
    costBasisRateClass: input.costBasisRateClass,
    providerBilledCostUsd: input.providerBilledCostUsd ?? null,
    latencyMs: input.latencyMs,
    retryCount: input.retryCount ?? 0,
    fallbackCount: input.fallbackCount ?? 0,
    success: input.success,
    safetyBlocked: input.safetyBlocked ?? false,
    qualityScore: input.qualityScore,
    qualityDecision: input.qualityDecision,
    teacherAccepted: input.teacherAccepted,
    teacherRegenerated: input.teacherRegenerated,
    teacherEditedHeavily: input.teacherEditedHeavily,
    promptHash,
    outputHash,
    createdAt: new Date().toISOString(),
    metadata: sanitizeTelemetryMetadata(input.metadata)
  };
}

export function validateAiSafeTelemetryEvent(
  event: AiSafeTelemetryEvent
): readonly string[] {
  const errors: string[] = [];

  const validEventTypes = [
    "ai_operation_started",
    "ai_operation_step_completed",
    "ai_operation_completed",
    "ai_operation_blocked",
    "ai_operation_quality_evaluated"
  ];
  if (!validEventTypes.includes(event.eventType)) {
    errors.push(`Invalid eventType: ${event.eventType}`);
  }

  if (!isAiOperationKey(event.operationKey)) {
    errors.push(`Invalid operationKey: ${event.operationKey}`);
  }

  const validTiers = ["free_trial", "paid", "admin", "institutional", "institutional_strict"];
  if (!validTiers.includes(event.userTier)) {
    errors.push(`Invalid userTier: ${event.userTier}`);
  }

  const validModes = ["single", "reviewed", "validated", "batch", "adaptive", "mock"];
  if (!validModes.includes(event.pipelineMode)) {
    errors.push(`Invalid pipelineMode: ${event.pipelineMode}`);
  }

  if (event.inputTokens !== undefined && event.inputTokens < 0) {
    errors.push("inputTokens cannot be negative");
  }
  if (event.cachedInputTokens !== undefined && event.cachedInputTokens < 0) {
    errors.push("cachedInputTokens cannot be negative");
  }
  if (event.outputTokens !== undefined && event.outputTokens < 0) {
    errors.push("outputTokens cannot be negative");
  }
  if (event.reasoningTokens !== undefined && event.reasoningTokens < 0) {
    errors.push("reasoningTokens cannot be negative");
  }
  if (event.totalTokens !== undefined && event.totalTokens < 0) {
    errors.push("totalTokens cannot be negative");
  }
  if (event.estimatedCostUsd !== undefined && event.estimatedCostUsd < 0) {
    errors.push("estimatedCostUsd cannot be negative");
  }
  if (event.latencyMs !== undefined && event.latencyMs < 0) {
    errors.push("latencyMs cannot be negative");
  }
  if (event.retryCount !== undefined && event.retryCount < 0) {
    errors.push("retryCount cannot be negative");
  }
  if (event.fallbackCount !== undefined && event.fallbackCount < 0) {
    errors.push("fallbackCount cannot be negative");
  }
  
  if (event.qualityScore !== undefined && (event.qualityScore < 0 || event.qualityScore > 100)) {
    errors.push("qualityScore must be between 0 and 100");
  }

  if (isNaN(Date.parse(event.createdAt))) {
    errors.push("createdAt must be a valid ISO string");
  }

  if (event.promptHash && event.promptHash.length > 100) {
    errors.push("promptHash looks like original text (too long)");
  }
  if (event.outputHash && event.outputHash.length > 100) {
    errors.push("outputHash looks like original text (too long)");
  }

  // Ensure no sensitive keys snuck into metadata directly somehow
  const badKeys = ["prompt", "output", "rut", "email"];
  for (const key of Object.keys(event.metadata)) {
    const lowerKey = key.toLowerCase();
    if (badKeys.some(b => lowerKey.includes(b))) {
      errors.push(`Metadata contains forbidden key pattern: ${key}`);
    }
  }

  const evAsRecord = event as unknown as Record<string, unknown>;
  if (evAsRecord.promptTextForHashOnly || evAsRecord.outputTextForHashOnly || evAsRecord.prompt || evAsRecord.output) {
    errors.push("Event contains raw text properties");
  }

  return errors;
}


/**
 * Persist a safe operational telemetry event to public.ai_operational_telemetry.
 *
 * S18 + R04: Replaces recordAiTelemetryNoop with real persistence.
 *
 * Security guarantees:
 * - Uses service-role Supabase client (server-only credential isolation).
 * - Strict field allowlist: only operation-level metadata persisted.
 * - No prompts, outputs, student data, email, RUT, attachments, stack traces,
 *   raw error messages, signed URLs, or share tokens are persisted.
 * - Non-blocking: any insert error returns { recorded: false } without throwing.
 * - Telemetry table has no anon/authenticated grants; service_role only.
 */
export async function recordAiTelemetry(
  event: AiSafeTelemetryEvent
): Promise<
  | { readonly recorded: true; readonly id: string }
  | { readonly recorded: false; readonly reason: string }
> {
  const validation = validateAiSafeTelemetryEvent(event);
  if (validation.length > 0) {
    return { recorded: false, reason: "Telemetry event validation failed: " + validation.join("; ") };
  }

  try {
    // Dynamic import to keep server-only dependency out of client bundles.
    const { createServiceClient } = await import("@/lib/supabase/service");
    const supabase = createServiceClient();

    // Derive a safe error code from operational signals — never raw error text.
    const safeErrorCode: string | null = !event.success
      ? event.safetyBlocked
        ? "safety_blocked"
        : "operation_failed"
      : null;

    // Strict allowlist: only structurally necessary operational fields.
    const row = {
      operation_type: String(event.operationKey),
      pipeline_mode: String(event.pipelineMode),
      success: event.success,
      error_code: safeErrorCode,
      duration_ms: typeof event.latencyMs === "number" && event.latencyMs >= 0
        ? event.latencyMs
        : null,
      retry_count: 0,
      environment: process.env.VERCEL_ENV ?? "unknown",
      correlation_id: event.correlationId || (event.metadata?.correlationId as string) || null,
      owner_id_hash: null,
    };

    const { data, error } = await supabase
      .from("ai_operational_telemetry")
      .insert(row)
      .select("id")
      .single();

    if (error || !data) {
      // Non-blocking: never let telemetry failure surface to product users.
      return { recorded: false, reason: "insert_error" };
    }

    return { recorded: true, id: data.id };
  } catch {
    // Non-blocking: catch all errors.
    return { recorded: false, reason: "unexpected_error" };
  }
}

/**
 * @deprecated Use recordAiTelemetry() instead.
 * Kept for backward-compat during Stage09 transition; always returns recorded:false.
 */
export async function recordAiTelemetryNoop(
  _event: AiSafeTelemetryEvent
): Promise<{ readonly recorded: false; readonly reason: string }> {
  return { recorded: false, reason: "recordAiTelemetryNoop is deprecated; use recordAiTelemetry()" };
}
