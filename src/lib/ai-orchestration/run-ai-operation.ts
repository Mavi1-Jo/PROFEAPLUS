import { AiOperationRequest, AiOperationResult, AiOperationDryRunResult } from "./types";
import { assertAiOperationRequest, AiOperationNotImplementedError } from "./operation-contract";
import { runAiPipeline } from "./pipeline-runner";

export async function runAiOperation<TOutput = unknown>(
  request: AiOperationRequest<TOutput>
): Promise<AiOperationResult<TOutput>> {
  assertAiOperationRequest(request);

  if (request.dryRun === true || request.requestedMode === "mock") {
    const pipelineResult = await runAiPipeline<TOutput>({
      request: {
        ...request,
        dryRun: true // force dryRun internally to avoid real execution risks
      }
    });

    if (!pipelineResult.ok) console.log("PIPELINE FAILED:", JSON.stringify(pipelineResult, null, 2));

    const dryRunResult: AiOperationDryRunResult<TOutput> = {
      ok: pipelineResult.ok,
      dryRun: true,
      operationKey: pipelineResult.operationKey,
      pipelineMode: pipelineResult.pipelineMode,
      output: pipelineResult.output,
      trace: pipelineResult.trace
    };
    return dryRunResult;
  }

  throw new AiOperationNotImplementedError("AI Orchestrator execution is not implemented yet. Use dryRun=true until real provider adapters and Pipeline Runner runtime are implemented.");
}
