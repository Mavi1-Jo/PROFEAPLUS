/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Benchmark Gateway Execution Adapter
 *
 * Server-authoritative execution adapter bridging the P2 benchmark runner
 * to the canonical Provider Gateway.
 *
 * - Injects trafficClass: 'BENCHMARK' explicitly.
 * - Uses unique correlationId per case execution attempt.
 * - Dispatches exact provider/model identity without live model fallback.
 * - Preserves transport failures for reliability recording without fabricating
 *   pedagogical quality failures.
 * - Zero direct provider SDK imports.
 */

import { randomUUID } from "node:crypto";
import { runAiGateway, type AiGatewayRequest, type AiOperationName } from "@/lib/ai/provider-gateway";
import { checkProhibitedKeys } from "@/lib/ai-orchestration/operation-contract";
import { resolveCanonicalAiOperation, isOperationSensitive } from "./operation-mapping";
import type {
  BenchmarkCase,
  BenchmarkModelExecutionIdentity,
  BenchmarkGenerationParameters,
  BenchmarkExecutionOutput,
  BenchmarkExecutionAdapter,
} from "./types";

export interface ExecuteBenchmarkCaseOptions {
  readonly caseItem: BenchmarkCase;
  readonly candidate: BenchmarkModelExecutionIdentity;
  readonly generationParams: BenchmarkGenerationParameters;
  readonly caseExecutionId?: string;
  readonly operationOverride?: AiOperationName;
}

export class BenchmarkGatewayAdapter implements BenchmarkExecutionAdapter {
  /**
   * Executes a benchmark case through the canonical Provider Gateway.
   */
  async executeCase(input: {
    readonly caseItem: BenchmarkCase;
    readonly candidate: BenchmarkModelExecutionIdentity;
    readonly generationParams: BenchmarkGenerationParameters;
    readonly caseExecutionId?: string;
  }): Promise<BenchmarkExecutionOutput> {
    const caseExecutionId = input.caseExecutionId ?? randomUUID();
    const startTime = Date.now();

    // 1. Strict Provider Validation (V2-B03 & Section 18: Provider Neutrality)
    if (input.candidate.provider !== "google_gemini" && (input.candidate.provider as string) !== "gemini") {
      return Object.freeze({
        outputText: "",
        rawParsedJson: undefined,
        latencyMs: Date.now() - startTime,
        inputTokens: 0,
        outputTokens: 0,
        estimatedCostUsd: 0,
        transportFailure: true,
        failureCategory: "PROVIDER_TRANSPORT_FAILURE",
        failureReason: `UNSUPPORTED_PROVIDER: Provider '${input.candidate.provider}' is unsupported.`,
      });
    }

    // 2. Map operation name using canonical resolver (fails closed on unknown)
    const operationName = resolveCanonicalAiOperation(input.caseItem.routingDecisionKey);

    // 3. Derive safety metadata from canonical operation contract and case properties
    const isSensitive = isOperationSensitive(operationName);
    const teacherReviewRequired = isSensitive || input.caseItem.isCriticalSafetyCase === true;

    // 4. Physical Data Safety & Safe Context Verification (V2-B03)
    let safeContextApplied = false;
    let dataSafetyCheckApplied = false;

    // Check prompt non-emptiness and absence of prohibited keys in fixture context
    const hasValidPrompt = typeof input.caseItem.inputFixture.prompt === "string" && input.caseItem.inputFixture.prompt.trim().length > 0;
    const prohibitedInContext = input.caseItem.inputFixture.contextPayload
      ? checkProhibitedKeys(input.caseItem.inputFixture.contextPayload)
      : null;

    if (!hasValidPrompt || prohibitedInContext) {
      return Object.freeze({
        outputText: "",
        rawParsedJson: undefined,
        latencyMs: Date.now() - startTime,
        inputTokens: 0,
        outputTokens: 0,
        estimatedCostUsd: 0,
        transportFailure: true,
        failureCategory: "BENCHMARK_RUNNER_FAILURE",
        failureReason: prohibitedInContext
          ? `DATA_SAFETY_VIOLATION: Prohibited key '${prohibitedInContext}' found in benchmark fixture.`
          : "INVALID_PROMPT: Benchmark fixture prompt cannot be empty.",
      });
    }

    // Physical verification passed
    safeContextApplied = true;
    dataSafetyCheckApplied = true;

    // Build gateway request with verified safety metadata
    const gatewayRequest: AiGatewayRequest = {
      provider: "gemini",
      model: input.candidate.providerRevision
        ? `${input.candidate.providerModelId}@${input.candidate.providerRevision}`
        : input.candidate.providerModelId,
      operation: operationName,
      prompt: input.caseItem.inputFixture.prompt,
      systemInstruction: input.caseItem.inputFixture.systemInstruction,
      temperature: input.generationParams.temperature ?? undefined,
      maxOutputTokens: input.generationParams.maxOutputTokens,
      trafficClass: "BENCHMARK",
      correlationId: caseExecutionId,
      persistMetrics: true,
      safetyMetadata: {
        safeContextApplied,
        dataSafetyCheckApplied,
        teacherReviewRequired,
      },
    };

    try {
      const response = await runAiGateway(gatewayRequest);
      const latencyMs = Date.now() - startTime;

      let parsedJson: unknown = undefined;
      const text = response.text.trim();
      if (text.startsWith("{") || text.startsWith("[")) {
        try {
          parsedJson = JSON.parse(text);
        } catch {
          // Leave as undefined if not valid JSON
        }
      }

      const inputTokens = response.metrics.inputTokens ?? response.metrics.estimatedInputTokens ?? 0;
      const outputTokens = response.metrics.outputTokens ?? response.metrics.estimatedOutputTokens ?? 0;
      const estimatedCostUsd = response.metrics.estimatedCostUsd ?? 0;

      return Object.freeze({
        outputText: response.text,
        rawParsedJson: parsedJson,
        latencyMs,
        inputTokens,
        outputTokens,
        estimatedCostUsd,
        transportFailure: false,
      });
    } catch (error: unknown) {
      const latencyMs = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : "Transport or gateway failure";

      return Object.freeze({
        outputText: "",
        rawParsedJson: undefined,
        latencyMs,
        inputTokens: 0,
        outputTokens: 0,
        estimatedCostUsd: 0,
        transportFailure: true,
        failureReason: errorMessage,
      });
    }
  }
}


