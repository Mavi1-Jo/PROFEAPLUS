import {
  AiPipelineMode,
  AiUserTier,
  AiModelAlias,
  AiPipelinePlan,
  AiPipelineRunnerInput,
  AiPipelineRunnerResult,
  AiPipelineStepDefinition,
  AiPipelineStepResult,
  AiQualityDecision,
  AiPipelineRunnerDecision,
  AiStepRole,
  AiOperationTrace,
  AiOperationStepTrace
} from "./types";
import { AiOperationKey } from "./operation-keys";
import { evaluateAiTierPolicy } from "./tier-policy";
import { resolveAiModelAliasWithTrace } from "./model-alias-resolver";
import { evaluateAiOutputQuality } from "./quality-evaluator";
import { getAiQualityRubric } from "./quality-rubrics";

export function mapQualityDecisionToPipelineDecision(
  decision: AiQualityDecision
): AiPipelineRunnerDecision {
  switch (decision) {
    case "accept":
      return "completed";
    case "accept_with_warnings":
      return "completed_with_warnings";
    case "revise":
      return "needs_revision";
    case "block":
      return "blocked";
    default:
      return "blocked";
  }
}

export function buildMockPipelineStepOutput(input: {
  readonly role: AiStepRole;
  readonly operationKey: AiOperationKey;
  readonly previousOutputText?: string;
  readonly forceMockOutputText?: string;
}): string {
  if (input.forceMockOutputText) {
    return input.forceMockOutputText;
  }

  if (input.role === "generator") {
    return `Borrador para revisión docente antes de uso.\nObjetivo: propuesta inicial segura para ${input.operationKey}.\nSecciones:\n- Contexto resumido seguro.\n- Actividad o respuesta sugerida.\n- Revisión docente requerida.`;
  } else if (input.role === "reviewer") {
    return `${input.previousOutputText || ""}\n\nRevisión interna simulada:\n- Mantener tono profesional.\n- Confirmar alineación pedagógica.\n- Verificar que no existan datos sensibles.`;
  } else if (input.role === "finalizer") {
    return `Versión final simulada para revisión docente:\n${input.previousOutputText || ""}`;
  }
  return `Output simulado genérico para rol ${input.role}`;
}

export function planAiPipeline(input: {
  readonly operationKey: AiOperationKey;
  readonly requestedMode?: AiPipelineMode;
  readonly userTier: AiUserTier;
  readonly requestedModelAlias?: AiModelAlias;
}): AiPipelinePlan {
  const rubric = getAiQualityRubric(input.operationKey);
  let effectiveMode = input.requestedMode || "single";

  if (input.requestedMode === "adaptive") {
    if (rubric.riskLevel === "critical" || rubric.riskLevel === "high") {
      effectiveMode = input.userTier === "free_trial" ? "reviewed" : "validated";
    } else if (rubric.riskLevel === "medium") {
      effectiveMode = "reviewed";
    } else {
      effectiveMode = "single";
    }
  }

  const steps: AiPipelineStepDefinition[] = [];

  if (effectiveMode === "mock") {
    steps.push({
      stepId: "mock_gen",
      role: "generator",
      modelAlias: "budget_text_current", // using a valid alias instead of mock_model
      required: true,
      description: "Mock generator"
    });
  } else if (effectiveMode === "single") {
    steps.push({
      stepId: "single_gen",
      role: "generator",
      modelAlias: input.requestedModelAlias || "budget_text_current",
      required: true,
      description: "Single generator pass"
    });
  } else if (effectiveMode === "reviewed") {
    steps.push({
      stepId: "rev_gen",
      role: "generator",
      modelAlias: input.requestedModelAlias || "budget_text_current",
      required: true,
      description: "Initial generation"
    });
    steps.push({
      stepId: "rev_rev",
      role: "reviewer",
      modelAlias: "balanced_text_current",
      required: true,
      description: "Review pass"
    });
  } else if (effectiveMode === "validated") {
    steps.push({
      stepId: "val_gen",
      role: "generator",
      modelAlias: "budget_text_current",
      required: true,
      description: "Initial generation"
    });
    steps.push({
      stepId: "val_rev",
      role: "reviewer",
      modelAlias: "balanced_text_current",
      required: true,
      description: "Review pass"
    });
    steps.push({
      stepId: "val_fin",
      role: "finalizer",
      modelAlias: "premium_text_current",
      required: true,
      description: "Premium finalizer"
    });
  } else {
    // fallback or batch etc are not fully supported, map to single
    steps.push({
      stepId: "fallback_gen",
      role: "generator",
      modelAlias: input.requestedModelAlias || "budget_text_current",
      required: true,
      description: "Fallback generator"
    });
  }

  return {
    operationKey: input.operationKey,
    pipelineMode: effectiveMode,
    steps,
    reason: `Planned for mode ${effectiveMode}`
  };
}

export async function runAiPipeline<TOutput = unknown>(
  input: AiPipelineRunnerInput<TOutput>
): Promise<AiPipelineRunnerResult<TOutput>> {
  const { request } = input;
  
  const requiresPremiumFinalizer = request.requestedMode === "validated" || request.requestedMode === "premium";
  
  const policyResult = evaluateAiTierPolicy({
    userTier: request.userTier,
    operationKey: request.operationKey as AiOperationKey,
    requestedMode: request.requestedMode,
    requestedModelAlias: undefined,
    sensitivityClass: "educational_context", // from safeContext normally, simplified for mock
    requiresPremiumFinalizer
  });

  const baseTrace: AiOperationTrace = {
    operationKey: request.operationKey,
    userTier: request.userTier,
    requestedMode: request.requestedMode,
    effectiveMode: request.requestedMode || "single", // updated below
    executedSteps: [],
    safety: {
      prechecked: true,
      postchecked: false
    },
    estimatedCostUsd: 0,
    estimatedInputTokens: 0,
    estimatedOutputTokens: 0,
    success: false
  };

  if (!policyResult.allowed) {
    return {
      ok: false,
      dryRun: request.dryRun ?? false,
      operationKey: request.operationKey as AiOperationKey,
      pipelineMode: request.requestedMode || "single",
      decision: "blocked",
      output: null,
      outputText: "",
      steps: [],
      quality: {
        operationKey: request.operationKey as AiOperationKey,
        decision: "block",
        scores: {
          structureScore: 0, formatScore: 0, pedagogicalScore: 0, safetyScore: 0, toneScore: 0,
          hallucinationRisk: 0, teacherAcceptanceScore: 0, latencyScore: 0, costEfficiencyScore: 0,
          finalQualityScore: 0
        },
        finalQualityScore: 0,
        requiredSignals: [],
        detectedSignals: [],
        missingRequiredSignals: [],
        warnings: [],
        blockers: [policyResult.reason],
        recommendedAction: "Blocked by tier policy"
      },
      warnings: policyResult.warnings,
      blockers: [policyResult.reason],
      trace: baseTrace
    };
  }

  const plan = planAiPipeline({
    operationKey: request.operationKey as AiOperationKey,
    requestedMode: policyResult.effectivePipelineMode,
    userTier: request.userTier
  });
  
  const effectiveMode = plan.pipelineMode;

  const stepResults: AiPipelineStepResult[] = [];
  const stepTraces: AiOperationStepTrace[] = [];
  
  let currentOutputText = "";
  let pipelineFailed = false;
  const pipelineBlockers: string[] = [];

  for (const step of plan.steps) {
    let aliasRes;
    try {
      aliasRes = resolveAiModelAliasWithTrace(
        step.modelAlias,
        {
          userTier: request.userTier,
          requiredRole: step.role,
          sensitivityClass: "educational_context",
          allowFallback: true
        }
      );
    } catch (e: unknown) {
      stepResults.push({
        stepId: step.stepId,
        role: step.role,
        modelAlias: step.modelAlias,
        selectedModelKey: "",
        status: "blocked",
        inputSummary: `Alias resolution failed`,
        outputText: "",
        warnings: [],
        errorCode: (e as Error).message
      });
      pipelineFailed = true;
      pipelineBlockers.push((e as Error).message);
      break;
    }

    // Mock execution
    const simulatedLatencyMs = 500;
    
    currentOutputText = buildMockPipelineStepOutput({
      role: step.role,
      operationKey: request.operationKey as AiOperationKey,
      previousOutputText: currentOutputText,
      forceMockOutputText: input.forceMockOutputText
    });

    stepResults.push({
      stepId: step.stepId,
      role: step.role,
      modelAlias: step.modelAlias,
      selectedModelKey: aliasRes.selectedModel.key,
      status: "succeeded",
      inputSummary: `Mock input for ${step.role}`,
      outputText: currentOutputText,
      warnings: []
    });

    stepTraces.push({
      stepId: step.stepId,
      role: step.role,
      modelAlias: step.modelAlias,
      provider: aliasRes.selectedModel.provider,
      durationMs: simulatedLatencyMs,
      tokensIn: 100,
      tokensOut: 150,
      estimatedCostUsd: 0
    });
  }

  if (pipelineFailed) {
    return {
      ok: false,
      dryRun: request.dryRun ?? false,
      operationKey: request.operationKey as AiOperationKey,
      pipelineMode: effectiveMode,
      decision: "blocked",
      output: null,
      outputText: currentOutputText,
      steps: stepResults,
      quality: {
        operationKey: request.operationKey as AiOperationKey,
        decision: "block",
        scores: {
          structureScore: 0, formatScore: 0, pedagogicalScore: 0, safetyScore: 0, toneScore: 0,
          hallucinationRisk: 0, teacherAcceptanceScore: 0, latencyScore: 0, costEfficiencyScore: 0,
          finalQualityScore: 0
        },
        finalQualityScore: 0,
        requiredSignals: [],
        detectedSignals: [],
        missingRequiredSignals: [],
        warnings: [],
        blockers: pipelineBlockers,
        recommendedAction: "Blocked during pipeline steps"
      },
      warnings: [],
      blockers: pipelineBlockers,
      trace: {
        ...baseTrace,
        effectiveMode,
        executedSteps: stepTraces
      }
    };
  }

  const qualityRes = evaluateAiOutputQuality({
    operationKey: request.operationKey as AiOperationKey,
    outputText: currentOutputText,
    pipelineMode: effectiveMode,
    userTier: request.userTier,
    estimatedCostUsd: 0,
    latencyMs: 1500
  });

  const finalDecision = mapQualityDecisionToPipelineDecision(qualityRes.decision);
  const isOk = finalDecision === "completed" || finalDecision === "completed_with_warnings";
  const finalBlockers = [...qualityRes.blockers];

  const finalTrace: AiOperationTrace = {
    ...baseTrace,
    effectiveMode,
    executedSteps: stepTraces,
    safety: {
      prechecked: true,
      postchecked: true
    },
    qualityScore: qualityRes.finalQualityScore,
    success: isOk,
    modelAlias: stepResults.length > 0 ? stepResults[stepResults.length - 1].modelAlias : undefined,
    selectedModelKey: stepResults.length > 0 ? stepResults[stepResults.length - 1].selectedModelKey : undefined
  };

  return {
    ok: isOk,
    dryRun: request.dryRun ?? false,
    operationKey: request.operationKey as AiOperationKey,
    pipelineMode: effectiveMode,
    decision: finalDecision,
    output: null,
    outputText: currentOutputText,
    steps: stepResults,
    quality: qualityRes,
    warnings: qualityRes.warnings,
    blockers: finalBlockers,
    trace: finalTrace
  };
}
