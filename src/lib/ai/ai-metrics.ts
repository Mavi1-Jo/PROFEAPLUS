import type { AiGatewayMetrics, AiProviderId, AiOperationName } from "./provider-gateway";

export interface NormalizedAiMetrics extends AiGatewayMetrics {
  provider: AiProviderId;
  model: string;
  operation: AiOperationName;
  safeContextApplied: boolean;
  dataSafetyCheckApplied: boolean;
  teacherReviewRequired: boolean;
  createdAt: string;
}

/**
 * Helper to normalize metrics returned from the AI Gateway.
 * These metrics are safe to log or persist for telemetry as they do not contain
 * PII, prompts, or generated content.
 */
export function normalizeAiMetrics(
  provider: AiProviderId,
  model: string,
  operation: AiOperationName,
  metrics: AiGatewayMetrics,
  safety: {
    safeContextApplied: boolean;
    dataSafetyCheckApplied: boolean;
    teacherReviewRequired: boolean;
  }
): NormalizedAiMetrics {
  return {
    ...metrics,
    provider,
    model,
    operation,
    ...safety,
    createdAt: new Date().toISOString(),
  };
}
