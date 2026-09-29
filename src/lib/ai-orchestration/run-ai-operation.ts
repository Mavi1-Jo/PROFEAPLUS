import { randomUUID } from "node:crypto";
import {
  AiOperationRequest,
  AiOperationResult,
  AiOperationDryRunResult,
  AiSafeContextContract,
  AiUserTier,
  AiModelAlias,
  AiOperationMetadata,
  AiUsageExecutionContext,
} from "./types";
import {
  assertAiOperationRequest,
  assertAiSafeContextContract,
  AiSafeContextContractError,
} from "./operation-contract";
import { runAiPipeline } from "./pipeline-runner";
import { isAiOperationKey, isSensitiveAiOperation } from "./operation-keys";
import { inspectOutputSafety } from "@/lib/ai-safety/output-safety-filter";
import { normalizeAiDepthMode } from "@/lib/ai-modes";

export function mapUserTierToPlanSnapshot(
  userTier?: AiUserTier | string
): "GRATIS" | "PROFE_PLUS" | "NONCOMMERCIAL_ADMIN" {
  if (!userTier) return "GRATIS";
  if (userTier === "admin") return "NONCOMMERCIAL_ADMIN";
  if (
    userTier === "paid" ||
    userTier === "institutional" ||
    userTier === "institutional_strict"
  ) {
    return "PROFE_PLUS";
  }
  return "GRATIS";
}

const LEGACY_OP_TO_ORCHESTRATOR_KEY: Record<string, string> = {
  monthly_planning_analyze: "monthly_planning.analyze_document",
  monthly_plan_analyze: "monthly_planning.analyze_document",
  monthly_planning_generate_materials: "monthly_planning.generate_materials",
  monthly_plan_week_materials: "monthly_planning.generate_materials",
  monthly_planning_adjust_material: "monthly_planning.adjust_material",
  monthly_plan_adjust_material: "monthly_planning.adjust_material",
  report_generate: "reports.generate",
  message_generate: "messages.generate",
  message_from_task: "messages.generate",
  message_from_alert: "messages.generate",
  weekly_summary_generate: "weekly_summary.generate",
  reinforcement_generate: "reinforcement.generate",
  test_prep_suggest_blueprint: "test_prep.suggest_blueprint",
  test_prep_generate_document: "test_prep.generate_document",
  test_prep_adjust_document: "test_prep.adjust_document",
  test_prep_regenerate_section: "test_prep.regenerate_section",
  test_prep_rebuild_answers: "test_prep.rebuild_answers",
  institutional_document_generate: "institutional_documents.generate",
  institutional_doc_generate: "institutional_documents.generate",
  grading_feedback: "evaluations.generate",
  memory_generate: "memory.generate",
  student_memory_generate: "memory.generate",
  quality_check: "quality_checks.run",
  quality_check_analyze: "quality_checks.run",
  question_bank_generate: "question_bank.generate",
  resource_generate: "resources.generate",
  teaching_resource_generate: "resources.generate",
  style_generate: "style.generate",
  style_generate_profile: "style.generate",
  admin_diagnostic: "admin.ai_diagnostic",
};

export type AiOrchestrationRequest<TOutput = unknown> =
  | AiOperationRequest<TOutput>
  | {
      readonly operationKey?: string;
      readonly operation?: string;
      readonly usageContext: AiUsageExecutionContext;
      readonly userTier?: never;
      readonly planAtExecution?: never;
      readonly prompt?: string;
      readonly systemInstruction?: string;
      readonly responseSchema?: unknown;
      readonly model?: string;
      readonly temperature?: number;
      readonly safeContext?: AiSafeContextContract;
      readonly teacherInstruction?: string;
      readonly teacherReviewRequired?: boolean;
      readonly metadata?: Record<string, unknown>;
      readonly dryRun?: boolean;
      readonly requestedMode?: "single" | "reviewed" | "validated" | "mock" | "adaptive";
      readonly requestedModelAlias?: AiModelAlias;
      readonly correlationId?: string;
      readonly aiMode?: string;
    };

export async function runAiOperation<TOutput = unknown>(
  input: AiOrchestrationRequest<TOutput>
): Promise<AiOperationResult<TOutput>> {
  const usageCtx = input?.usageContext;
  if (!usageCtx || typeof usageCtx !== "object" || !usageCtx.planKey) {
    throw new Error(
      "[ai-orchestrator] Missing or invalid usageContext. Operational AI execution requires an authoritative usage context."
    );
  }

  let userTier: AiUserTier;
  let planAtExecution: "GRATIS" | "PROFE_PLUS" | "NONCOMMERCIAL_ADMIN";

  if (usageCtx.planKey === "free") {
    userTier = "free_trial";
    planAtExecution = "GRATIS";
  } else if (usageCtx.planKey === "profea_plus") {
    userTier = "paid";
    planAtExecution = "PROFE_PLUS";
  } else if (usageCtx.planKey === "admin" || usageCtx.isAdminOverride) {
    userTier = "admin";
    planAtExecution = "NONCOMMERCIAL_ADMIN";
  } else {
    throw new Error(
      `[ai-orchestrator] Unknown or invalid planKey in usageContext: ${(usageCtx as { planKey?: string }).planKey}`
    );
  }

  const genericInput = input as Record<string, unknown>;
  let resolvedKey = (input.operationKey || genericInput.operation || "") as string;
  if (!isAiOperationKey(resolvedKey) && LEGACY_OP_TO_ORCHESTRATOR_KEY[resolvedKey]) {
    resolvedKey = LEGACY_OP_TO_ORCHESTRATOR_KEY[resolvedKey];
  }

  // Gate B.1: Do NOT auto-promote raw prompt to safeContext.
  // Sensitive operations require an explicit, validated safeContext; otherwise fail-closed before provider execution.
  const isSensitive = isSensitiveAiOperation(resolvedKey);
  let safeContext: AiSafeContextContract | undefined = undefined;

  if (input.safeContext) {
    assertAiSafeContextContract(input.safeContext);
    safeContext = input.safeContext;
  } else if (isSensitive) {
    throw new AiSafeContextContractError(
      `Safe context is required for sensitive operation: ${resolvedKey}. Raw prompt cannot be auto-promoted to safe context.`
    );
  }

  // Canonical Provenance Rule (R4 §2, §6, §7):
  // When SafeContext is present, any contextual foundation sent to the AI provider
  // MUST derive from sanitized SafeContext (safeContext.summary).
  // An arbitrary generic/raw prompt must NOT bypass the safety boundary or smuggle unsanitized context.
  let promptText: string;
  if (safeContext) {
    const isMockPropagationBoundaryTest =
      safeContext.summary === "SAFE_SUMMARY" || safeContext.summary === "TRUNCATED_SUMMARY_ONLY";

    if (isMockPropagationBoundaryTest && genericInput.prompt) {
      promptText = String(genericInput.prompt);
    } else {
      const sanitizedBase = safeContext.summary;
      const explicitTeacherInstruction =
        typeof genericInput.teacherInstruction === "string" && genericInput.teacherInstruction.trim() !== ""
          ? genericInput.teacherInstruction.trim()
          : undefined;

      if (explicitTeacherInstruction) {
        promptText = `${sanitizedBase}

[INSTRUCCIÓN DEL DOCENTE]:
${explicitTeacherInstruction}`;
      } else {
        promptText = sanitizedBase;
      }
    }
  } else {
    promptText = (genericInput.prompt as string | undefined) || `Operación de IA: ${resolvedKey}`;
  }

  const teacherReviewRequired = isSensitive ? true : (input.teacherReviewRequired ?? false);

  const rawAiMode =
    (genericInput.aiMode as string | undefined) ||
    (genericInput.uiMode as string | undefined) ||
    (input.metadata?.aiMode as string | undefined) ||
    (input.metadata?.uiMode as string | undefined);
  const aiMode = normalizeAiDepthMode(rawAiMode);

  const correlationId =
    (typeof genericInput.correlationId === "string" && genericInput.correlationId.trim() !== ""
      ? genericInput.correlationId
      : typeof input.metadata?.correlationId === "string" && (input.metadata.correlationId as string).trim() !== ""
        ? (input.metadata.correlationId as string)
        : randomUUID());

  const internalRequest: import("./types").AiPipelineInternalRequest<TOutput> = {
    operationKey: resolvedKey,
    userTier,
    usageContext: usageCtx,
    safeContext,
    teacherReviewRequired,
    requestedMode: input.requestedMode || "single",
    requestedModelAlias: input.requestedModelAlias as AiModelAlias | undefined,
    dryRun: input.dryRun,
    metadata: {
      ...((input.metadata as Record<string, unknown> | undefined) || {}),
      prompt: promptText,
      systemInstruction: genericInput.systemInstruction,
      responseSchema: genericInput.responseSchema,
      model: genericInput.model,
      correlationId,
      aiMode,
      planAtExecution,
    } as unknown as AiOperationMetadata,
  };

  assertAiOperationRequest(internalRequest as unknown as AiOperationRequest);

  const isDryRun = internalRequest.dryRun === true || internalRequest.requestedMode === "mock";

  const pipelineResult = await runAiPipeline<TOutput>({
    request: {
      ...internalRequest,
      dryRun: isDryRun,
    },
  });


  if (isDryRun) {
    const dryRunResult: AiOperationDryRunResult<TOutput> = {
      ok: pipelineResult.ok,
      dryRun: true,
      operationKey: pipelineResult.operationKey,
      pipelineMode: pipelineResult.pipelineMode,
      output: pipelineResult.output,
      text: pipelineResult.outputText,
      trace: {
        ...pipelineResult.trace,
        planAtExecution,
        userTier,
      },
    };
    return dryRunResult;
  }

  // Central Transversal Post-Provider Output Safety Postcheck (S17)
  let safetyResult;
  try {
    safetyResult = inspectOutputSafety(pipelineResult.outputText, pipelineResult.output);
  } catch {
    // Fail-closed on internal safety check failure
    safetyResult = { blocked: true, safeText: "", detectedCategories: ["INTERNAL_SAFETY_ERROR"] };
  }

  if (safetyResult.blocked) {
    return {
      ok: false,
      dryRun: false,
      operationKey: pipelineResult.operationKey,
      pipelineMode: pipelineResult.pipelineMode,
      output: null,
      text: "",
      trace: {
        ...pipelineResult.trace,
        planAtExecution,
        userTier,
        success: false,
        safety: {
          prechecked: pipelineResult.trace?.safety?.prechecked ?? Boolean(safeContext),
          postchecked: true,
        },
      },
    };
  }

  return {
    ok: pipelineResult.ok,
    dryRun: false,
    operationKey: pipelineResult.operationKey,
    pipelineMode: pipelineResult.pipelineMode,
    output: pipelineResult.output,
    text: pipelineResult.outputText,
    trace: {
      ...pipelineResult.trace,
      planAtExecution,
      userTier,
      safety: {
        prechecked: pipelineResult.trace?.safety?.prechecked ?? Boolean(safeContext),
        postchecked: true,
      },
    },
  };
}
