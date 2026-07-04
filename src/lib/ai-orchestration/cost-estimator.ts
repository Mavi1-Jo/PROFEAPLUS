import {
  AiModelAlias,
  AiPipelineMode,
  AiProviderKey,
  AiStepRole,
  AiUserTier,
  AiPipelineStepCostEstimate,
  AiPipelineCostEstimate,
  AiAcceptedOutputCostInput
} from "./types";
import { AiOperationKey } from "./operation-keys";
import { getAiModelDefinition } from "./model-registry";
import { getAiTierLimits } from "./tier-policy";

export function estimateTokensFromText(text: string): number {
  if (!text || text.trim() === "") return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export function estimateTokensFromPayload(payload: Record<string, unknown>): number {
  try {
    const serialized = JSON.stringify(payload, (key, value) => {
      // Exclude functions or non-serializable elements safely
      if (typeof value === "function") return undefined;
      return value;
    });
    return estimateTokensFromText(serialized);
  } catch {
    return 0; // Return 0 gracefully if serialization fails to avoid crashing
  }
}

export function estimateAiStepCost(input: {
  readonly stepId: string;
  readonly role: AiStepRole;
  readonly modelAlias: AiModelAlias;
  readonly selectedModelKey: string;
  readonly estimatedInputTokens: number;
  readonly estimatedOutputTokens: number;
}): AiPipelineStepCostEstimate {
  let inputCostUsd = 0;
  let outputCostUsd = 0;
  let provider: AiProviderKey = "mock_provider" as AiProviderKey; // safe fallback

  try {
    const modelDef = getAiModelDefinition(input.selectedModelKey);
    provider = modelDef.provider;
    
    // Formula: tokens / 1_000_000 * costPer1M
    inputCostUsd = (input.estimatedInputTokens / 1_000_000) * modelDef.inputCostUsdPer1M;
    outputCostUsd = (input.estimatedOutputTokens / 1_000_000) * modelDef.outputCostUsdPer1M;
  } catch {
    // If model is not found, default to 0 cost.
  }

  const totalCostUsd = inputCostUsd + outputCostUsd;

  return {
    stepId: input.stepId,
    role: input.role,
    modelAlias: input.modelAlias,
    selectedModelKey: input.selectedModelKey,
    provider,
    estimatedInputTokens: input.estimatedInputTokens,
    estimatedOutputTokens: input.estimatedOutputTokens,
    inputCostUsd,
    outputCostUsd,
    totalCostUsd
  };
}

export function estimateAiPipelineCost(input: {
  readonly operationKey: AiOperationKey;
  readonly pipelineMode: AiPipelineMode;
  readonly userTier: AiUserTier;
  readonly steps: readonly {
    readonly stepId: string;
    readonly role: AiStepRole;
    readonly modelAlias: AiModelAlias;
    readonly selectedModelKey: string;
    readonly inputText?: string;
    readonly outputText?: string;
    readonly estimatedInputTokens?: number;
    readonly estimatedOutputTokens?: number;
  }[];
}): AiPipelineCostEstimate {
  const stepEstimates: AiPipelineStepCostEstimate[] = [];
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalPipelineCostUsd = 0;

  for (const step of input.steps) {
    const estInput = step.estimatedInputTokens ?? estimateTokensFromText(step.inputText || "");
    const estOutput = step.estimatedOutputTokens ?? estimateTokensFromText(step.outputText || "");

    const stepEst = estimateAiStepCost({
      stepId: step.stepId,
      role: step.role,
      modelAlias: step.modelAlias,
      selectedModelKey: step.selectedModelKey,
      estimatedInputTokens: estInput,
      estimatedOutputTokens: estOutput
    });

    stepEstimates.push(stepEst);
    totalInputTokens += estInput;
    totalOutputTokens += estOutput;
    totalPipelineCostUsd += stepEst.totalCostUsd;
  }

  let withinTierLimit = true;
  let maxAllowedCostUsd: number | undefined;
  const warnings: string[] = [];

  try {
    const limits = getAiTierLimits(input.userTier);
    maxAllowedCostUsd = limits.maxEstimatedCostUsd;
    
    if (totalPipelineCostUsd > limits.maxEstimatedCostUsd) {
      withinTierLimit = false;
      warnings.push(`Estimated cost (${totalPipelineCostUsd.toFixed(6)} USD) exceeds tier limit (${limits.maxEstimatedCostUsd} USD)`);
    }
  } catch {
    // If getting limits fails, assume it is fine to not crash the estimator
  }

  return {
    operationKey: input.operationKey,
    pipelineMode: input.pipelineMode,
    userTier: input.userTier,
    estimatedInputTokens: totalInputTokens,
    estimatedOutputTokens: totalOutputTokens,
    estimatedCostUsd: totalPipelineCostUsd,
    maxAllowedCostUsd,
    withinTierLimit,
    steps: stepEstimates,
    warnings
  };
}

export function calculateCostPerAcceptedOutput(
  input: AiAcceptedOutputCostInput
): number {
  if (input.acceptedOutputs > 0) {
    return Math.max(0, input.totalCostUsd / input.acceptedOutputs);
  }
  
  if (input.acceptedOutputs === 0 && input.generatedOutputs > 0) {
    return Math.max(0, input.totalCostUsd);
  }
  
  return 0;
}
