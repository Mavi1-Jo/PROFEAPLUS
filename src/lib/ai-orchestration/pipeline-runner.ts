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
import { AiOperationKey, isSensitiveAiOperation } from "./operation-keys";
import { evaluateAiTierPolicy } from "./tier-policy";
import { resolveAiModelAliasWithTrace } from "./model-alias-resolver";
import { evaluateAiOutputQuality } from "./quality-evaluator";
import { getAiQualityRubric } from "./quality-rubrics";
import { estimateAiPipelineCost } from "./cost-estimator";
import { buildAiSafeTelemetryEvent } from "./safe-telemetry";
import { executeAiProviderAdapter } from "./provider-adapter-registry";
import { AiSafeTelemetryEvent } from "./types";
import { runGuardedAiGateway } from "./aulaguard";
import type { AiOperationName, AiGatewayJsonSchema } from "@/lib/ai/provider-gateway";

const OPERATION_KEY_TO_GATEWAY_NAME: Record<string, AiOperationName> = {
  "monthly_planning.analyze_document": "monthly_planning_analyze",
  "monthly_planning.generate_weeks": "monthly_planning_generate_materials",
  "monthly_planning.generate_materials": "monthly_planning_generate_materials",
  "monthly_planning.adjust_material": "monthly_planning_adjust_material",
  "reports.generate": "report_generate",
  "messages.generate": "message_generate",
  "weekly_summary.generate": "weekly_summary_generate",
  "reinforcement.generate": "reinforcement_generate",
  "test_prep.suggest_blueprint": "test_prep_suggest_blueprint",
  "test_prep.generate_document": "test_prep_generate_document",
  "test_prep.adjust_document": "test_prep_adjust_document",
  "test_prep.regenerate_section": "test_prep_regenerate_section",
  "test_prep.rebuild_answers": "test_prep_rebuild_answers",
  "institutional_documents.generate": "institutional_document_generate",
  "evaluations.generate": "grading_feedback",
  "evaluations.analyze_results": "grading_feedback",
  "memory.generate": "memory_generate",
  "quality_checks.run": "quality_check",
  "question_bank.generate": "question_bank_generate",
  "resources.generate": "resource_generate",
  "style.generate": "style_generate",
  "admin.ai_diagnostic": "admin_diagnostic",
};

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
    requestedModelAlias: request.requestedModelAlias,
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
      prechecked: Boolean(request.safeContext),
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
  const telemetryEvents: AiSafeTelemetryEvent[] = [];
  
  let currentOutputText = "";
  let pipelineFailed = false;
  const pipelineBlockers: string[] = [];

  const meta = request.metadata as Record<string, unknown> | undefined;
  const correlationId = (meta?.correlationId as string) || undefined;
  const aiMode = (meta?.aiMode as "ahorro" | "standard" | "completo") || "standard";
  const planAtExecution = (meta?.planAtExecution as "GRATIS" | "PROFE_PLUS" | "NONCOMMERCIAL_ADMIN") || "PROFE_PLUS";

  telemetryEvents.push(buildAiSafeTelemetryEvent({
    eventType: "ai_operation_started",
    operationKey: request.operationKey as AiOperationKey,
    userTier: request.userTier,
    pipelineMode: effectiveMode,
    correlationId,
    aiMode,
    planAtExecution,
    success: true
  }));

  for (let stepIndex = 0; stepIndex < plan.steps.length; stepIndex++) {
    const step = plan.steps[stepIndex];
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

    // Adapter integration for dry-run
    const simulatedLatencyMs = 500;
    let stepMockInputTokens = 100;
    let stepMockOutputTokens = 150;
    
    if (!request.dryRun) {
      try {
        const opKey = request.operationKey as AiOperationKey;
        const gatewayOp = OPERATION_KEY_TO_GATEWAY_NAME[opKey] || "general";
        const initialPrompt = (meta?.prompt as string) || request.safeContext?.summary || `Operación de IA: ${request.operationKey}`;

        let stepPrompt = initialPrompt;
        if (step.role === "reviewer" && currentOutputText) {
          stepPrompt = `Revisa, pule y optimiza el siguiente borrador pedagógico previamente generado:\n\n${currentOutputText}\n\nContexto original: ${initialPrompt}`;
        } else if (step.role === "finalizer" && currentOutputText) {
          stepPrompt = `Finaliza y valida con máxima calidad pedagógica el siguiente contenido revisado:\n\n${currentOutputText}\n\nContexto original: ${initialPrompt}`;
        }

        // Invariant (MP10/MP11): AIORCH planner-selected / alias-selected model must not become
        // the executed Product model under LEGACY_OR_SHADOW.
        // - Preserve explicit caller legacy model if provided in metadata.model (e.g. messages, test_prep).
        // - Otherwise leave model undefined so the authoritative legacy gateway default (gemini-3.6-flash) executes.
        // - aliasRes.selectedModel is preserved for planner/shadow evidence and telemetry.
        const legacyRequestedModel =
          typeof meta?.model === "string" && meta.model.trim() !== ""
            ? meta.model.trim()
            : undefined;

        // Fail-safe invariant: mock/test-only model IDs must never be dispatched to a real provider in live execution
        if (legacyRequestedModel && (legacyRequestedModel.startsWith("mock-") || legacyRequestedModel.startsWith("mock."))) {
          throw new Error(`[AI_PIPELINE_FIREWALL] Mock model '${legacyRequestedModel}' cannot be dispatched to live provider gateway in non-dryRun mode.`);
        }

        const persistMetrics =
          meta?.persistMetrics !== undefined
            ? Boolean(meta.persistMetrics)
            : opKey === "reports.generate"
              ? false
              : true;

          const isSensitive = isSensitiveAiOperation(opKey);
          const safeContextApplied = Boolean(request.safeContext);
          const dataSafetyCheckApplied = Boolean(request.safeContext);
          const teacherReviewRequired = isSensitive || Boolean(request.safeContext?.teacherReviewRequired);

          const gatewayRes = await runGuardedAiGateway({
            userId: (meta?.userId as string) || "11111111-1111-4111-a111-111111111111",
            operation: gatewayOp,
            prompt: stepPrompt,
            model: legacyRequestedModel,
            systemInstruction: meta?.systemInstruction as string | undefined,
            responseSchema: meta?.responseSchema as AiGatewayJsonSchema | undefined,
            persistMetrics,
            correlationId,
            aiMode,
            pipelineMode: effectiveMode,
            stepRole: step.role,
            stepIndex,
            planAtExecution,
            safetyMetadata: {
              safeContextApplied,
              dataSafetyCheckApplied,
              teacherReviewRequired,
            },
          });

        currentOutputText = gatewayRes.text;
        stepMockInputTokens = gatewayRes.metrics?.estimatedInputTokens || 100;
        stepMockOutputTokens = gatewayRes.metrics?.estimatedOutputTokens || 150;
      } catch (err: unknown) {
        stepResults.push({
          stepId: step.stepId,
          role: step.role,
          modelAlias: step.modelAlias,
          selectedModelKey: aliasRes.selectedModel.key,
          status: "blocked",
          inputSummary: `Guarded AI Gateway call failed`,
          outputText: "",
          warnings: [],
          errorCode: err instanceof Error ? err.name : "Unknown error",
        });
        pipelineFailed = true;
        pipelineBlockers.push(err instanceof Error ? err.message : "Provider failure");
        break;
      }
    } else if (aliasRes.selectedModel.provider === "google_gemini" && request.dryRun) {
      const adapterRes = await executeAiProviderAdapter({
        provider: "google_gemini",
        modelKey: aliasRes.selectedModel.key,
        modelAlias: step.modelAlias,
        operationKey: request.operationKey as AiOperationKey,
        role: step.role,
        pipelineMode: effectiveMode,
        executionMode: "dry_run",
        dryRun: true,
        promptSummary: `Pipeline request for ${step.role}`,
        metadata: request.metadata as Record<string, string | number | boolean | null> | undefined
      });

      if (!adapterRes.ok) {
        stepResults.push({
          stepId: step.stepId,
          role: step.role,
          modelAlias: step.modelAlias,
          selectedModelKey: aliasRes.selectedModel.key,
          status: "blocked",
          inputSummary: `Adapter blocked execution`,
          outputText: "",
          warnings: adapterRes.warnings,
          errorCode: adapterRes.errorCode || adapterRes.errorMessage || "Unknown error"
        });
        pipelineFailed = true;
        pipelineBlockers.push(adapterRes.errorMessage || "Adapter error");
        break;
      }

      currentOutputText = adapterRes.output?.outputText || "";
      stepMockInputTokens = adapterRes.output?.estimatedInputTokens || stepMockInputTokens;
      stepMockOutputTokens = adapterRes.output?.estimatedOutputTokens || stepMockOutputTokens;
    } else {
      // Mock execution for other providers
      currentOutputText = buildMockPipelineStepOutput({
        role: step.role,
        operationKey: request.operationKey as AiOperationKey,
        previousOutputText: currentOutputText,
        forceMockOutputText: input.forceMockOutputText
      });
    }

    // Estimate step cost
    const stepCostEst = estimateAiPipelineCost({
      operationKey: request.operationKey as AiOperationKey,
      pipelineMode: effectiveMode,
      userTier: request.userTier,
      steps: [{
        stepId: step.stepId,
        role: step.role,
        modelAlias: step.modelAlias,
        selectedModelKey: aliasRes.selectedModel.key,
        estimatedInputTokens: stepMockInputTokens,
        estimatedOutputTokens: stepMockOutputTokens
      }]
    });

    const stepTotalCost = stepCostEst.estimatedCostUsd;
    
    // Telemetry for step complete
    telemetryEvents.push(buildAiSafeTelemetryEvent({
      eventType: "ai_operation_step_completed",
      operationKey: request.operationKey as AiOperationKey,
      userTier: request.userTier,
      pipelineMode: effectiveMode,
      provider: aliasRes.selectedModel.provider,
      modelKey: aliasRes.selectedModel.key,
      modelAlias: step.modelAlias,
      stepRole: step.role,
      stepIndex,
      correlationId,
      aiMode,
      planAtExecution,
      costBasisRateClass: "standard_paid",
      inputTokens: stepMockInputTokens,
      outputTokens: stepMockOutputTokens,
      estimatedCostUsd: stepTotalCost,
      latencyMs: simulatedLatencyMs,
      success: true,
      outputTextForHashOnly: currentOutputText
    }));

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
      tokensIn: stepMockInputTokens,
      tokensOut: stepMockOutputTokens,
      estimatedCostUsd: stepTotalCost
    });
  }

  // Calculate full pipeline cost
  const fullCostEst = estimateAiPipelineCost({
    operationKey: request.operationKey as AiOperationKey,
    pipelineMode: effectiveMode,
    userTier: request.userTier,
    steps: stepTraces.map(t => ({
      stepId: t.stepId,
      role: t.role,
      modelAlias: t.modelAlias,
      selectedModelKey: t.modelAlias, // Mock just passes alias here or actual if we had it mapped
      estimatedInputTokens: t.tokensIn,
      estimatedOutputTokens: t.tokensOut
    }))
  });

  if (pipelineFailed) {
    telemetryEvents.push(buildAiSafeTelemetryEvent({
      eventType: "ai_operation_blocked",
      operationKey: request.operationKey as AiOperationKey,
      userTier: request.userTier,
      pipelineMode: effectiveMode,
      correlationId,
      aiMode,
      planAtExecution,
      success: false,
      safetyBlocked: true
    }));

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
      warnings: fullCostEst.warnings,
      blockers: pipelineBlockers,
      trace: {
        ...baseTrace,
        effectiveMode,
        executedSteps: stepTraces,
        estimatedCostUsd: fullCostEst.estimatedCostUsd,
        estimatedInputTokens: fullCostEst.estimatedInputTokens,
        estimatedOutputTokens: fullCostEst.estimatedOutputTokens,
        telemetryEvents
      }
    };
  }

  const qualityRes = evaluateAiOutputQuality({
    operationKey: request.operationKey as AiOperationKey,
    outputText: currentOutputText,
    pipelineMode: effectiveMode,
    userTier: request.userTier,
    estimatedCostUsd: fullCostEst.estimatedCostUsd,
    latencyMs: 1500
  });

  telemetryEvents.push(buildAiSafeTelemetryEvent({
    eventType: "ai_operation_quality_evaluated",
    operationKey: request.operationKey as AiOperationKey,
    userTier: request.userTier,
    pipelineMode: effectiveMode,
    correlationId,
    aiMode,
    planAtExecution,
    qualityScore: qualityRes.finalQualityScore,
    qualityDecision: qualityRes.decision,
    success: qualityRes.decision === "accept" || qualityRes.decision === "accept_with_warnings"
  }));

  const finalDecision = mapQualityDecisionToPipelineDecision(qualityRes.decision);
  const isOk = finalDecision === "completed" || finalDecision === "completed_with_warnings";
  const finalBlockers = [...qualityRes.blockers];

  const finalTrace: AiOperationTrace = {
    ...baseTrace,
    effectiveMode,
    executedSteps: stepTraces,
    safety: {
      prechecked: Boolean(request.safeContext),
      postchecked: true
    },
    estimatedCostUsd: fullCostEst.estimatedCostUsd,
    estimatedInputTokens: fullCostEst.estimatedInputTokens,
    estimatedOutputTokens: fullCostEst.estimatedOutputTokens,
    qualityScore: qualityRes.finalQualityScore,
    success: isOk,
    modelAlias: stepResults.length > 0 ? stepResults[stepResults.length - 1].modelAlias : undefined,
    selectedModelKey: stepResults.length > 0 ? stepResults[stepResults.length - 1].selectedModelKey : undefined,
    telemetryEvents
  };

  telemetryEvents.push(buildAiSafeTelemetryEvent({
    eventType: "ai_operation_completed",
    operationKey: request.operationKey as AiOperationKey,
    userTier: request.userTier,
    pipelineMode: effectiveMode,
    correlationId,
    aiMode,
    planAtExecution,
    success: isOk,
    estimatedCostUsd: fullCostEst.estimatedCostUsd,
    inputTokens: fullCostEst.estimatedInputTokens,
    outputTokens: fullCostEst.estimatedOutputTokens,
    qualityScore: qualityRes.finalQualityScore,
    qualityDecision: qualityRes.decision,
    outputTextForHashOnly: currentOutputText
  }));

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
    warnings: [...qualityRes.warnings, ...fullCostEst.warnings],
    blockers: finalBlockers,
    trace: finalTrace
  };
}
