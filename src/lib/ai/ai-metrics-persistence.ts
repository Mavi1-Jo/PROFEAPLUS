import { createServiceClient } from "@/lib/supabase/service";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import type { AiProviderId, AiOperationName, AiGatewayMetrics, AiTrafficClass } from "./provider-gateway";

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
  correlationId?: string | null;
  aiMode?: string | null;
  pipelineMode?: string | null;
  stepRole?: string | null;
  stepIndex?: number | null;
  planAtExecution?: string | null;
  trafficClass?: AiTrafficClass;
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

    const supabase = createServiceClient();
    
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
      error_code: input.errorCode,
      cached_input_tokens: Math.max(0, input.metrics.cachedInputTokens || 0),
      reasoning_tokens: Math.max(0, input.metrics.reasoningTokens || 0),
      input_token_source: input.metrics.inputTokenSource || null,
      cached_token_source: input.metrics.cachedTokenSource || null,
      output_token_source: input.metrics.outputTokenSource || null,
      reasoning_token_source: input.metrics.reasoningTokenSource || null,
      retry_count: Math.max(0, input.metrics.retryCount || 0),
      fallback_count: Math.max(0, input.metrics.fallbackCount || 0),
      cost_estimate_status: input.metrics.costEstimateStatus || null,
      cost_basis_id: input.metrics.costBasisId || null,
      cost_basis_source: input.metrics.costBasisSource || null,
      cost_basis_version: input.metrics.costBasisVersion || null,
      cost_basis_rate_class: input.metrics.costBasisRateClass || "standard_paid",
      cost_basis_retrieved_at: input.metrics.costBasisRetrievedAt || null,
      cost_basis_effective_until: input.metrics.costBasisEffectiveUntil || null,
      currency: input.metrics.currency || "USD",
      provider_billed_cost_usd: input.metrics.providerBilledCostUsd ?? null,
      correlation_id: input.correlationId || input.metrics.correlationId || null,
      ai_mode: input.aiMode || input.metrics.aiMode || null,
      pipeline_mode: input.pipelineMode || input.metrics.pipelineMode || null,
      step_role: input.stepRole || input.metrics.stepRole || null,
      step_index: input.stepIndex ?? input.metrics.stepIndex ?? 0,
      plan_at_execution: input.planAtExecution || input.metrics.planAtExecution || null,
      traffic_class: input.trafficClass || input.metrics.trafficClass || "PRODUCT",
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
