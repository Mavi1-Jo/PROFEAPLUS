import { GoogleGenAI, Type } from "@google/genai";
import { estimateAiRequestCostUsd, estimateTokensFromText } from "./token-cost-estimator";
import { persistAiGatewayMetricsSafe } from "./ai-metrics-persistence";

export type AiProviderId = "gemini";

export type AiOperationName =
  | "reinforcement_generate"
  | "message_generate"
  | "report_generate"
  | "weekly_summary_generate"
  | "monthly_planning_analyze"
  | "monthly_planning_generate_materials"
  | "monthly_planning_adjust_material"
  | "institutional_document_generate"
  | "test_prep_suggest_blueprint"
  | "test_prep_generate_document"
  | "test_prep_adjust_document"
  | "test_prep_regenerate_section"
  | "test_prep_rebuild_answers"
  | "grading_feedback"
  | "quality_check"
  | "question_bank_generate"
  | "resource_generate"
  | "style_generate"
  | "admin_diagnostic"
  | "memory_generate"
  | "general";

const SENSITIVE_AI_OPERATIONS = new Set<AiOperationName>([
  "reinforcement_generate",
  "message_generate",
  "report_generate",
  "weekly_summary_generate",
  "monthly_planning_analyze",
  "monthly_planning_generate_materials",
  "monthly_planning_adjust_material",
  "institutional_document_generate",
  "test_prep_suggest_blueprint",
  "test_prep_generate_document",
  "test_prep_adjust_document",
  "test_prep_regenerate_section",
  "test_prep_rebuild_answers",
  "grading_feedback",
  "memory_generate",
]);

export interface AiGatewayRequest {
  provider?: AiProviderId;
  operation: AiOperationName;
  model?: string;
  systemInstruction?: string;
  prompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  responseSchema?: any; // Simple type for now, can be narrowed later
  safetyMetadata?: {
    safeContextApplied: boolean;
    dataSafetyCheckApplied: boolean;
    teacherReviewRequired: boolean;
    blockedBeforeProvider?: boolean;
  };
  userId?: string | null;
  persistMetrics?: boolean;
}

export interface AiGatewayResponse {
  text: string;
  provider: AiProviderId;
  model?: string;
  operation: AiOperationName;
  metrics: AiGatewayMetrics;
}

export interface AiGatewayMetrics {
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  estimatedTotalTokens: number;
  estimatedCostUsd: number;
  latencyMs: number;
  blockedBeforeProvider: boolean;
}

// Ensure the GoogleGenAI instance is shared to avoid excessive instantiations
let _aiInstance: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!_aiInstance) {
    if (!process.env.GEMINI_API_KEY) {
      console.warn("[AI_GATEWAY] GEMINI_API_KEY is missing. Calls will fail.");
    }
    _aiInstance = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return _aiInstance;
}

export function validateAiGatewaySafetyMetadata(request: AiGatewayRequest) {
  if (SENSITIVE_AI_OPERATIONS.has(request.operation)) {
    if (
      !request.safetyMetadata?.safeContextApplied ||
      !request.safetyMetadata?.dataSafetyCheckApplied ||
      !request.safetyMetadata?.teacherReviewRequired
    ) {
      throw new Error(`AI safety metadata is required for sensitive operation: ${request.operation}`);
    }
  }
}

export async function runAiGateway(request: AiGatewayRequest): Promise<AiGatewayResponse> {
  validateAiGatewaySafetyMetadata(request);

  const provider = request.provider || "gemini";
  if (provider !== "gemini") {
    throw new Error(`Provider ${provider} is not currently supported by AI Gateway.`);
  }

  const model = request.model || "gemini-2.5-flash";
  const operation = request.operation;

  // Calculate input tokens
  const fullInputText = (request.systemInstruction || "") + "\n" + request.prompt;
  const estimatedInputTokens = estimateTokensFromText(fullInputText);

  const startTime = Date.now();

  try {
    const ai = getGeminiClient();
    
    // Construct request config
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const config: any = {
      temperature: request.temperature ?? 0.7,
    };
    
    if (request.maxOutputTokens) {
      config.maxOutputTokens = request.maxOutputTokens;
    }
    
    if (request.systemInstruction) {
      config.systemInstruction = request.systemInstruction;
    }
    
    if (request.responseSchema) {
      config.responseMimeType = "application/json";
      config.responseSchema = request.responseSchema;
    }

    const aiResult = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts: [{ text: request.prompt }] }],
      config,
    });

    const latencyMs = Date.now() - startTime;
    const outputText = aiResult.text || "";
    const estimatedOutputTokens = estimateTokensFromText(outputText);
    const estimatedTotalTokens = estimatedInputTokens + estimatedOutputTokens;
    const estimatedCostUsd = estimateAiRequestCostUsd(estimatedInputTokens, estimatedOutputTokens, { provider, model, operation });

    const metrics: AiGatewayMetrics = {
      estimatedInputTokens,
      estimatedOutputTokens,
      estimatedTotalTokens,
      estimatedCostUsd,
      latencyMs,
      blockedBeforeProvider: request.safetyMetadata?.blockedBeforeProvider || false,
    };

    const shouldPersist = request.persistMetrics ?? !!request.userId;
    if (shouldPersist) {
      const defaultSafetyMetadata = {
        safeContextApplied: false,
        dataSafetyCheckApplied: false,
        teacherReviewRequired: false
      };
      
      // Best-effort, do not await if we don't want to block, but we can await safely because it catches errors
      await persistAiGatewayMetricsSafe({
        userId: request.userId,
        operation,
        provider,
        model,
        metrics,
        safetyMetadata: request.safetyMetadata || defaultSafetyMetadata,
        success: true
      });
    }

    return {
      text: outputText,
      provider,
      model,
      operation,
      metrics,
    };
  } catch (error: unknown) {
    console.error("[AI_GATEWAY_ERROR]", error);
    
    const shouldPersist = request.persistMetrics ?? !!request.userId;
    if (shouldPersist) {
      const defaultSafetyMetadata = {
        safeContextApplied: false,
        dataSafetyCheckApplied: false,
        teacherReviewRequired: false
      };
      const latencyMs = Date.now() - startTime;
      
      const errCode = (error as { code?: string })?.code || (error as { status?: string })?.status || "provider_error";
      
      await persistAiGatewayMetricsSafe({
        userId: request.userId,
        operation: request.operation,
        provider: request.provider || "gemini",
        model: request.model || "gemini-2.5-flash",
        metrics: {
          estimatedInputTokens,
          estimatedOutputTokens: 0,
          estimatedTotalTokens: estimatedInputTokens,
          estimatedCostUsd: 0, // Hard to estimate on failure without output
          latencyMs,
          blockedBeforeProvider: request.safetyMetadata?.blockedBeforeProvider || false,
        },
        safetyMetadata: request.safetyMetadata || defaultSafetyMetadata,
        success: false,
        errorCode: errCode
      });
    }

    throw error;
  }
}
