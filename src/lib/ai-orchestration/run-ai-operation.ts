import { AiOperationRequest, AiOperationResult, AiOperationDryRunResult } from "./types";
import { assertAiOperationRequest, AiOperationNotImplementedError } from "./operation-contract";

export async function runAiOperation<TOutput = unknown>(
  request: AiOperationRequest<TOutput>
): Promise<AiOperationResult<TOutput>> {
  assertAiOperationRequest(request);

  if (request.dryRun === true) {
    const dryRunResult: AiOperationDryRunResult<TOutput> = {
      ok: true,
      dryRun: true,
      operationKey: request.operationKey,
      pipelineMode: request.requestedMode ?? "adaptive",
      output: null,
      trace: {
        operationKey: request.operationKey,
        userTier: request.userTier,
        requestedMode: request.requestedMode,
        executedSteps: [],
        safety: { prechecked: true, postchecked: false },
        estimatedCostUsd: 0,
        estimatedInputTokens: 0,
        estimatedOutputTokens: 0,
      }
    };
    return dryRunResult;
  }

  throw new AiOperationNotImplementedError("AI Orchestrator execution is not implemented yet. Use dryRun=true until Pipeline Runner is implemented.");
}
