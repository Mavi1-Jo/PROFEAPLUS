import {
  AiOperationRequest,
  AiOperationResult,
  AiOperationDryRunResult,
  AiSafeContextContract,
  AiUserTier,
  AiModelAlias,
  AiOperationMetadata,
} from "./types";
import { assertAiOperationRequest } from "./operation-contract";
import { runAiPipeline } from "./pipeline-runner";
import { isAiOperationKey } from "./operation-keys";
import { inspectOutputSafety } from "@/lib/ai-safety/output-safety-filter";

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
      readonly userTier?: AiUserTier;
      readonly prompt?: string;
      readonly systemInstruction?: string;
      readonly responseSchema?: unknown;
      readonly model?: string;
      readonly temperature?: number;
      readonly safeContext?: AiSafeContextContract;
      readonly teacherReviewRequired?: boolean;
      readonly metadata?: Record<string, unknown>;
      readonly dryRun?: boolean;
      readonly requestedMode?: "single" | "reviewed" | "validated" | "mock" | "adaptive";
      readonly requestedModelAlias?: AiModelAlias;
    };

export async function runAiOperation<TOutput = unknown>(
  input: AiOrchestrationRequest<TOutput>
): Promise<AiOperationResult<TOutput>> {
  const genericInput = input as Record<string, unknown>;
  let resolvedKey = (input.operationKey || genericInput.operation || "") as string;
  if (!isAiOperationKey(resolvedKey) && LEGACY_OP_TO_ORCHESTRATOR_KEY[resolvedKey]) {
    resolvedKey = LEGACY_OP_TO_ORCHESTRATOR_KEY[resolvedKey];
  }

  const promptText = (genericInput.prompt as string | undefined) || input.safeContext?.summary || `Operación de IA: ${resolvedKey}`;

  const safeContext: AiSafeContextContract = input.safeContext || {
    kind: "ai_safe_context",
    safetyVersion: "1.0",
    sourceModule: resolvedKey.split(".")[0] || "general",
    teacherReviewRequired: true,
    summary: promptText,
  };

  const normalizedRequest: AiOperationRequest<TOutput> = {
    operationKey: resolvedKey,
    userTier: input.userTier || "paid",
    safeContext,
    teacherReviewRequired: true,
    requestedMode: input.requestedMode || "single",
    requestedModelAlias: input.requestedModelAlias as AiModelAlias | undefined,
    dryRun: input.dryRun,
    metadata: {
      ...((input.metadata as Record<string, unknown> | undefined) || {}),
      prompt: promptText,
      systemInstruction: genericInput.systemInstruction,
      responseSchema: genericInput.responseSchema,
      model: genericInput.model,
    } as unknown as AiOperationMetadata,
  };

  assertAiOperationRequest(normalizedRequest);

  const isDryRun = normalizedRequest.dryRun === true || normalizedRequest.requestedMode === "mock";

  const pipelineResult = await runAiPipeline<TOutput>({
    request: {
      ...normalizedRequest,
      dryRun: isDryRun,
    },
  });

  if (!pipelineResult.ok) {
    console.log("PIPELINE FAILED:", {
      ok: false,
      operationKey: pipelineResult.operationKey,
      pipelineMode: pipelineResult.pipelineMode,
      decision: pipelineResult.decision,
      warnings: pipelineResult.warnings,
      blockers: pipelineResult.blockers,
      quality: pipelineResult.quality,
    });
  }

  if (isDryRun) {
    const dryRunResult: AiOperationDryRunResult<TOutput> = {
      ok: pipelineResult.ok,
      dryRun: true,
      operationKey: pipelineResult.operationKey,
      pipelineMode: pipelineResult.pipelineMode,
      output: pipelineResult.output,
      text: pipelineResult.outputText,
      trace: pipelineResult.trace,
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
        success: false,
        safety: {
          prechecked: pipelineResult.trace?.safety?.prechecked ?? true,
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
      safety: {
        prechecked: pipelineResult.trace?.safety?.prechecked ?? true,
        postchecked: true,
      },
    },
  };
}
