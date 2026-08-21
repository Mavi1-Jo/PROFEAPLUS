import { createClient } from "@/lib/supabase/server";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import type { AiProviderId, AiOperationName, AiGatewayMetrics } from "./provider-gateway";

export interface PersistAiGatewayMetricsInput {
  userId?: string | null;
  operation: AiOperationName;
  provider: AiProviderId;
  model?: string | null;
  metrics: AiGatewayMetrics;
  safetyMetadata: {
    safeContextApplied: boolean;
    dataSafetyCheckApplied: boolean;
    teacherReviewRequired: boolean;
    blockedBeforeProvider?: boolean;
  };
  success: boolean;
  errorCode?: string | null;
}

export async function persistAiGatewayMetricsSafe(
  input: PersistAiGatewayMetricsInput
): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    const estimatedInputTokens = Math.max(0, input.metrics.estimatedInputTokens || 0);
    const estimatedOutputTokens = Math.max(0, input.metrics.estimatedOutputTokens || 0);
    const estimatedTotalTokens = Math.max(0, input.metrics.estimatedTotalTokens || 0);
    const latencyMs = Math.max(0, input.metrics.latencyMs || 0);
    const estimatedCostUsd = Math.max(0, input.metrics.estimatedCostUsd || 0);

    const supabase = await createClient();
    
    // Si no hay userId válido, no persistimos. Es best-effort.
    if (!input.userId) {
      return { ok: false, reason: "No userId provided for metrics persistence" };
    }

    const { error } = await supabase.from("ai_gateway_metrics").insert({
      user_id: input.userId,
      operation: input.operation,
      provider: input.provider,
      model: input.model,
      estimated_input_tokens: estimatedInputTokens,
      estimated_output_tokens: estimatedOutputTokens,
      estimated_total_tokens: estimatedTotalTokens,
      estimated_cost_usd: Number(estimatedCostUsd.toFixed(8)),
      latency_ms: latencyMs,
      safe_context_applied: input.safetyMetadata.safeContextApplied,
      data_safety_check_applied: input.safetyMetadata.dataSafetyCheckApplied,
      teacher_review_required: input.safetyMetadata.teacherReviewRequired,
      blocked_before_provider: input.safetyMetadata.blockedBeforeProvider || false,
      success: input.success,
      error_code: input.errorCode
    });

    if (error) {
      console.warn("[ai-metrics-persistence] Supabase insert failed", safeErrorInfo(error));
      return { ok: false, reason: "DB_ERROR" };
    }

    return { ok: true };
  } catch (error: unknown) {
    console.warn("[ai-metrics-persistence] Unexpected error during persistence", safeErrorInfo(error));
    return { ok: false, reason: "UNKNOWN_ERROR" };
  }
}
