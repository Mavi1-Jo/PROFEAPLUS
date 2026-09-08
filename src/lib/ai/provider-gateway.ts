import { GoogleGenAI, Type, type GenerateContentConfig, type SchemaUnion } from "@google/genai";
import {
  estimateAiRequestCostUsd,
  estimateTokensFromText,
  getAiCostProvenance,
  type TokenMeasurementSource,
  type CostEstimateStatus,
  type AiCostProvenance,
} from "./token-cost-estimator";
import { persistAiGatewayMetricsSafe } from "./ai-metrics-persistence";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import type { AiTrafficClass } from "@/lib/ai-orchestration/types";

export type { TokenMeasurementSource, CostEstimateStatus, AiCostProvenance, AiTrafficClass };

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

export type AiGatewayTextPart = {
  type: "text";
  text: string;
};

export type AiGatewayImagePart = {
  type: "image";
  mimeType: string;
  data: string;
};

export type AiGatewayContentPart = AiGatewayTextPart | AiGatewayImagePart;

export type AiGatewayJsonSchema =
  | {
      type: "object" | "OBJECT";
      description?: string;
      properties: Record<string, AiGatewayJsonSchema>;
      required?: string[];
    }
  | {
      type: "array" | "ARRAY";
      description?: string;
      items: AiGatewayJsonSchema;
    }
  | {
      type: "string" | "STRING";
      description?: string;
      enum?: string[];
    }
  | {
      type: "number" | "NUMBER";
      description?: string;
    }
  | {
      type: "integer" | "INTEGER";
      description?: string;
    }
  | {
      type: "boolean" | "BOOLEAN";
      description?: string;
    };

export interface AiGatewayRequest {
  provider?: AiProviderId;
  operation: AiOperationName;
  model?: string;
  systemInstruction?: string;
  prompt: string;
  content?: AiGatewayContentPart[];
  temperature?: number;
  maxOutputTokens?: number;
  responseSchema?: AiGatewayJsonSchema;
  safetyMetadata?: {
    safeContextApplied: boolean;
    dataSafetyCheckApplied: boolean;
    teacherReviewRequired: boolean;
    blockedBeforeProvider?: boolean;
  };
  userId?: string | null;
  persistMetrics?: boolean;
  correlationId?: string;
  aiMode?: "ahorro" | "standard" | "completo" | string;
  pipelineMode?: string;
  stepRole?: string;
  stepIndex?: number;
  planAtExecution?: "GRATIS" | "PROFE_PLUS" | "NONCOMMERCIAL_ADMIN" | string;
  trafficClass?: AiTrafficClass;
}

type ProviderTextPart = {
  text: string;
};

type ProviderImagePart = {
  inlineData: {
    mimeType: string;
    data: string;
  };
};

type ProviderPart = ProviderTextPart | ProviderImagePart;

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
  inputTokens?: number;
  cachedInputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  totalTokens?: number;
  inputTokenSource?: TokenMeasurementSource;
  cachedTokenSource?: TokenMeasurementSource;
  outputTokenSource?: TokenMeasurementSource;
  reasoningTokenSource?: TokenMeasurementSource;
  retryCount?: number;
  fallbackCount?: number;
  costEstimateStatus?: CostEstimateStatus;
  costBasisId?: string;
  costBasisSource?: string;
  costBasisVersion?: string;
  costBasisRateClass?: string;
  costBasisRetrievedAt?: string;
  costBasisEffectiveUntil?: string;
  currency?: string;
  providerBilledCostUsd?: number | null;
  correlationId?: string;
  aiMode?: string;
  pipelineMode?: string;
  stepRole?: string;
  stepIndex?: number;
  planAtExecution?: string;
  trafficClass?: AiTrafficClass;
}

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

function isValidBase64(str: string): boolean {
  if (!str || typeof str !== "string" || str.trim() === "") return false;
  if (str.startsWith("data:")) return false;
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(str)) return false;

  const noPadding = str.replace(/=/g, "");
  if (noPadding.length === 0) return false;
  if (noPadding.length % 4 === 1) return false;
  if (str.includes("=") && str.length % 4 !== 0) return false;

  return true;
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

export function buildProviderParts(request: AiGatewayRequest): ProviderPart[] {
  const parts: ProviderPart[] = [];

  if (!request.prompt || typeof request.prompt !== "string" || request.prompt.trim() === "") {
    throw new Error("Text prompt cannot be empty and must be a string.");
  }
  parts.push({ text: request.prompt });

  if (request.content && Array.isArray(request.content)) {
    for (const part of request.content) {
      if (!part || typeof part !== "object") {
        throw new Error("Content part must be an object.");
      }
      if (part.type === "text") {
        if (!part.text || typeof part.text !== "string" || part.text.trim() === "") {
          throw new Error("Text part cannot be empty.");
        }
        parts.push({ text: part.text });
      } else if (part.type === "image") {
        if (!part.mimeType || typeof part.mimeType !== "string" || !part.mimeType.startsWith("image/")) {
          throw new Error("Image part must include a valid mimeType.");
        }
        if (!isValidBase64(part.data)) {
          throw new Error("Image part must include valid base64 data.");
        }
        parts.push({
          inlineData: {
            mimeType: part.mimeType,
            data: part.data
          }
        });
      } else {
        throw new Error("Unknown content part type");
      }
    }
  }

  return parts;
}

function convertGatewaySchemaToProviderSchema(schema: AiGatewayJsonSchema): SchemaUnion {
  const type = schema.type.toLowerCase();
  if (type === "object" && "properties" in schema) {
    const properties: Record<string, SchemaUnion> = {};
    for (const [k, v] of Object.entries(schema.properties)) {
      properties[k] = convertGatewaySchemaToProviderSchema(v);
    }
    return {
      type: Type.OBJECT,
      description: schema.description,
      properties,
      required: schema.required
    };
  } else if (type === "array" && "items" in schema) {
    return {
      type: Type.ARRAY,
      description: schema.description,
      items: convertGatewaySchemaToProviderSchema(schema.items)
    };
  } else if (type === "string") {
    return {
      type: Type.STRING,
      description: schema.description,
      enum: "enum" in schema ? schema.enum : undefined
    };
  } else if (type === "number") {
    return { type: Type.NUMBER, description: schema.description };
  } else if (type === "integer") {
    return { type: Type.INTEGER, description: schema.description };
  } else if (type === "boolean") {
    return { type: Type.BOOLEAN, description: schema.description };
  }
  throw new Error("Unsupported schema type");
}

export async function runAiGateway(request: AiGatewayRequest): Promise<AiGatewayResponse> {
  validateAiGatewaySafetyMetadata(request);

  const provider = request.provider || "gemini";
  if (provider !== "gemini") {
    throw new Error(`Provider ${provider} is not currently supported by AI Gateway.`);
  }

  const model = request.model || "gemini-3.6-flash";
  const operation = request.operation;
  const parts = buildProviderParts(request);

  let fullInputText = request.systemInstruction || "";
  if ("prompt" in request && typeof request.prompt === "string" && request.prompt.trim() !== "") {
    fullInputText += "\n" + request.prompt;
  }
  if (request.content && Array.isArray(request.content)) {
    for (const part of request.content) {
      if (part.type === "text" && typeof part.text === "string") {
        fullInputText += "\n" + part.text;
      }
    }
  }
  const estimatedInputTokens = estimateTokensFromText(fullInputText);
  const startTime = Date.now();

  try {
    const ai = getGeminiClient();

    const config: GenerateContentConfig = {};

    if (request.temperature !== undefined) {
      config.temperature = request.temperature;
    }

    if (request.maxOutputTokens) {
      config.maxOutputTokens = request.maxOutputTokens;
    }

    if (request.systemInstruction) {
      config.systemInstruction = request.systemInstruction;
    }

    if (request.responseSchema) {
      config.responseMimeType = "application/json";
      config.responseSchema = convertGatewaySchemaToProviderSchema(request.responseSchema);
    }

    const aiResult = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts }],
      config,
    });

    const responseText = aiResult.text || "";
    const latencyMs = Date.now() - startTime;
    const estimatedOutputTokens = estimateTokensFromText(responseText);

    // Inspect @google/genai usageMetadata if provided
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const usageMeta = (aiResult as any)?.usageMetadata;

    const inputTokens = typeof usageMeta?.promptTokenCount === "number" && usageMeta.promptTokenCount >= 0
      ? usageMeta.promptTokenCount
      : estimatedInputTokens;
    const inputTokenSource: TokenMeasurementSource = typeof usageMeta?.promptTokenCount === "number"
      ? "PROVIDER_MEASURED"
      : "LOCALLY_ESTIMATED";

    const outputTokens = typeof usageMeta?.candidatesTokenCount === "number" && usageMeta.candidatesTokenCount >= 0
      ? usageMeta.candidatesTokenCount
      : estimatedOutputTokens;
    const outputTokenSource: TokenMeasurementSource = typeof usageMeta?.candidatesTokenCount === "number"
      ? "PROVIDER_MEASURED"
      : "LOCALLY_ESTIMATED";

    const cachedInputTokens = typeof usageMeta?.cachedContentTokenCount === "number" && usageMeta.cachedContentTokenCount >= 0
      ? usageMeta.cachedContentTokenCount
      : 0;
    const cachedTokenSource: TokenMeasurementSource = typeof usageMeta?.cachedContentTokenCount === "number"
      ? "PROVIDER_MEASURED"
      : "UNKNOWN";

    const reasoningTokens = typeof usageMeta?.thoughtsTokenCount === "number" && usageMeta.thoughtsTokenCount >= 0
      ? usageMeta.thoughtsTokenCount
      : (typeof usageMeta?.thinkingTokenCount === "number" && usageMeta.thinkingTokenCount >= 0
          ? usageMeta.thinkingTokenCount
          : 0);
    const reasoningTokenSource: TokenMeasurementSource = typeof usageMeta?.thoughtsTokenCount === "number" || typeof usageMeta?.thinkingTokenCount === "number"
      ? "PROVIDER_MEASURED"
      : "UNKNOWN";

    const totalTokens = typeof usageMeta?.totalTokenCount === "number" && usageMeta.totalTokenCount >= 0
      ? usageMeta.totalTokenCount
      : (inputTokens + outputTokens + reasoningTokens);

    const costProvenance = getAiCostProvenance(model);
    const estimatedCostUsd = estimateAiRequestCostUsd(inputTokens, outputTokens, {
      provider,
      model,
      operation,
      cachedInputTokens,
      reasoningTokens,
    });

    const metrics: AiGatewayMetrics = {
      estimatedInputTokens: inputTokens,
      estimatedOutputTokens: outputTokens,
      estimatedTotalTokens: totalTokens,
      estimatedCostUsd,
      latencyMs,
      blockedBeforeProvider: request.safetyMetadata?.blockedBeforeProvider || false,
      inputTokens,
      cachedInputTokens,
      outputTokens,
      reasoningTokens,
      totalTokens,
      inputTokenSource,
      cachedTokenSource,
      outputTokenSource,
      reasoningTokenSource,
      retryCount: 0,
      fallbackCount: 0,
      costEstimateStatus: costProvenance.costEstimateStatus,
      costBasisId: costProvenance.costBasisId,
      costBasisSource: costProvenance.costBasisSource,
      costBasisVersion: costProvenance.costBasisVersion,
      costBasisRateClass: costProvenance.costBasisRateClass,
      costBasisRetrievedAt: costProvenance.retrievedAt,
      costBasisEffectiveUntil: costProvenance.effectiveUntil,
      currency: costProvenance.currency || "USD",
      providerBilledCostUsd: null, // Gemini Developer API returns token counts, not billed dollar amounts in payload
      correlationId: request.correlationId,
      aiMode: request.aiMode,
      pipelineMode: request.pipelineMode,
      stepRole: request.stepRole,
      stepIndex: request.stepIndex ?? 0,
      planAtExecution: request.planAtExecution,
      trafficClass: request.trafficClass || "PRODUCT",
    };

    if (request.persistMetrics !== false) {
      const defaultSafetyMetadata = {
        safeContextApplied: false,
        dataSafetyCheckApplied: false,
        teacherReviewRequired: false
      };
      try {
        await persistAiGatewayMetricsSafe({
          userId: request.userId || null,
          operation,
          provider,
          model,
          metrics,
          safetyMetadata: request.safetyMetadata || defaultSafetyMetadata,
          success: true,
          correlationId: request.correlationId,
          aiMode: request.aiMode,
          pipelineMode: request.pipelineMode,
          stepRole: request.stepRole,
          stepIndex: request.stepIndex ?? 0,
          planAtExecution: request.planAtExecution,
          trafficClass: request.trafficClass || "PRODUCT",
        });
      } catch (metricsErr) {
        console.warn("[AI_GATEWAY_METRICS_PERSISTENCE_FAILED]", safeErrorInfo(metricsErr));
      }
    }

    return {
      text: responseText,
      provider,
      model,
      operation,
      metrics,
    };
  } catch (error) {
    if (request.persistMetrics !== false) {
      const latencyMs = Date.now() - startTime;
      const defaultSafetyMetadata = {
        safeContextApplied: false,
        dataSafetyCheckApplied: false,
        teacherReviewRequired: false
      };
      const costProvenance = getAiCostProvenance(model);
      try {
        await persistAiGatewayMetricsSafe({
          userId: request.userId || null,
          operation,
          provider,
          model,
          metrics: {
            estimatedInputTokens,
            estimatedOutputTokens: 0,
            estimatedTotalTokens: estimatedInputTokens,
            estimatedCostUsd: 0,
            latencyMs,
            blockedBeforeProvider: false,
            inputTokens: estimatedInputTokens,
            cachedInputTokens: 0,
            outputTokens: 0,
            reasoningTokens: 0,
            totalTokens: estimatedInputTokens,
            inputTokenSource: "LOCALLY_ESTIMATED",
            cachedTokenSource: "UNKNOWN",
            outputTokenSource: "UNKNOWN",
            reasoningTokenSource: "UNKNOWN",
            retryCount: 0,
            fallbackCount: 0,
            costEstimateStatus: costProvenance.costEstimateStatus,
            costBasisId: costProvenance.costBasisId,
            costBasisSource: costProvenance.costBasisSource,
            costBasisVersion: costProvenance.costBasisVersion,
            costBasisRateClass: costProvenance.costBasisRateClass,
            costBasisRetrievedAt: costProvenance.retrievedAt,
            costBasisEffectiveUntil: costProvenance.effectiveUntil,
            currency: costProvenance.currency || "USD",
            providerBilledCostUsd: null,
            correlationId: request.correlationId,
            aiMode: request.aiMode,
            pipelineMode: request.pipelineMode,
            stepRole: request.stepRole,
            stepIndex: request.stepIndex ?? 0,
            planAtExecution: request.planAtExecution,
            trafficClass: request.trafficClass || "PRODUCT",
          },
          safetyMetadata: request.safetyMetadata || defaultSafetyMetadata,
          success: false,
          correlationId: request.correlationId,
          aiMode: request.aiMode,
          pipelineMode: request.pipelineMode,
          stepRole: request.stepRole,
          stepIndex: request.stepIndex ?? 0,
          planAtExecution: request.planAtExecution,
          trafficClass: request.trafficClass || "PRODUCT",
        });
      } catch (metricsErr) {
        console.warn("[AI_GATEWAY_METRICS_PERSISTENCE_FAILED]", safeErrorInfo(metricsErr));
      }
    }
    console.error("[AI_GATEWAY_ERROR]", safeErrorInfo(error));
    throw error;
  }
}

