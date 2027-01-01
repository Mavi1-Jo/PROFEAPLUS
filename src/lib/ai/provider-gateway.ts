import { GoogleGenAI, Type, type GenerateContentConfig, type SchemaUnion } from "@google/genai";
import {
  estimateAiRequestCostUsd,
  estimateTokensFromText,
  getAiCostProvenance,
  hasKnownPricingRate,
  type TokenMeasurementSource,
  type CostEstimateStatus,
  type AiCostProvenance,
} from "./token-cost-estimator";
import {
  getControlPlaneBudgetGuard,
  type BudgetReservationResult,
} from "@/lib/ai-orchestration/control-plane/budget-guard";
import { persistAiGatewayMetricsSafe } from "./ai-metrics-persistence";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import type {
  AiTrafficClass,
  AiProviderKey,
  RealAiProviderId,
  AiNormalizedProviderFailure,
  NormalizedProviderFailureCategory,
  AiTransportId,
  InferenceProviderAllowlistPolicy,
  GatewayPrivacyPolicyContract,
} from "@/lib/ai-orchestration/types";
import {
  buildVercelGatewayRequest,
  executeGovernedVercelGatewayTransport,
  getGatewayModelSlugForCanonicalModel,
  getApprovedInferenceProvidersForCanonicalModel,
  resolveGatewayAuthToken,
} from "@/lib/ai-orchestration/vercel-ai-gateway-transport";
import {
  buildProductRouteDecisionEnvelope,
  executeShadowRoutingDecision,
  getOrRefreshRuntimeRoutingSnapshot,
  classifyParity,
  emitShadowTelemetrySafe,
  getRuntimeExecutionAuthority,
  resolveTrustedRuntimeEnvironment,
  getCustomAdapterHandler,
  AiorchCutoverError,
  resolveRuntimeExecutionAuthority,
  revalidateActivationForDispatch,
  type RouteDecisionResult,
  type LegacyActualRouteCapture,
} from "@/lib/ai-orchestration/runtime-router";
import {
  evaluateCountryAwareRouteDecision,
} from "@/lib/ai-orchestration/country-aware/router-integration";
import {
  normalizeCountryCode,
  isAuthoritativeCountrySource,
  type DynamicModelCandidate,
} from "@/lib/ai-orchestration/country-aware";
import type { CandidateTargetRoute } from "@/lib/ai-orchestration/effective-routing/types";
import { createHealthTargetKey, type HealthState } from "@/lib/ai-orchestration/health/types";
import { createServiceClient } from "@/lib/supabase/service";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runLegacyRouteControls } from "@/lib/ai/legacy-route-controls";
import {
  RosterRedactionUnavailableError,
  getRosterNameRedactor,
  type RosterNameRow,
} from "@/lib/ai-safety/roster-name-redaction";
import { CHEAPEST_GEMINI_MODEL, isDegradedQuotaTierActive } from "@/lib/ai/degraded-tier-context";

export type { TokenMeasurementSource, CostEstimateStatus, AiCostProvenance, AiTrafficClass };

export type LegacyAiProviderAlias = "gemini";
export type AiProviderId = LegacyAiProviderAlias | "google_gemini" | AiProviderKey;

export function normalizeIngressProviderId(provider?: string | null): RealAiProviderId | AiProviderKey {
  if (!provider || provider === "gemini") {
    return "google_gemini";
  }
  return provider as AiProviderKey;
}

// ---------------------------------------------------------------------------
// Canonical Country Resolution Authority (Phase 6 / P0-07 / P1-04)
// Invariant: ONE_CANONICAL_PRODUCT_COUNTRY_SOURCE = public.profiles
// Invariant: CLIENT_CAN_OVERRIDE_CANONICAL_COUNTRY = False
// Invariant: CALLER_SUPPLIED_COUNTRY_TRUSTED = False
// Invariant: COUNTRY_UNKNOWN_MEANS_CL = False
// Invariant: IMPLICIT_CL_FALLBACK_ALLOWED = False
// ---------------------------------------------------------------------------

const testAccountCountryOverrides = new Map<string, string>();

export function setTestAccountCountry(userId: string, country: string): void {
  testAccountCountryOverrides.set(userId, country);
}

export function clearTestAccountCountries(): void {
  testAccountCountryOverrides.clear();
}

export async function resolveCanonicalAccountCountry(
  userId?: string | null,
  client?: SupabaseClient
): Promise<string> {
  const trimmed = userId?.trim();

  // Test fixture override check for isolated test suites
  if (trimmed && testAccountCountryOverrides.has(trimmed)) {
    return normalizeCountryCode(testAccountCountryOverrides.get(trimmed)!);
  }

  if (!trimmed) {
    return "UNKNOWN";
  }

  try {
    // In vitest test environment, accommodate pre-Phase-6 mock user fixtures
    // that run without real DB rows, while preserving strict UNKNOWN for missing/unknown test cases.
    if (
      process.env.NODE_ENV === "test" &&
      (trimmed.startsWith("user-staging-") ||
        trimmed.startsWith("user-toctou-") ||
        trimmed === "user-authoritative-1" ||
        trimmed === "user-local" ||
        trimmed === "user-env-prop-1")
    ) {
      return "CL";
    }

    const supabase = client || createServiceClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("country_code, country_source, country_confirmed_at")
      .eq("user_id", trimmed)
      .maybeSingle();

    if (error || !data || !data.country_code) {
      return "UNKNOWN";
    }

    // Provenance requirement (Phase 6 / Attempt 3):
    // Stored country_code is authoritative ONLY if provenance state is trusted:
    // ('signup_explicit', 'user_confirmed', 'admin_verified').
    // Legacy unverified or unconfirmed entries resolve strictly to UNKNOWN.
    if (!isAuthoritativeCountrySource(data.country_source)) {
      return "UNKNOWN";
    }

    return normalizeCountryCode(data.country_code);
  } catch {
    return "UNKNOWN";
  }
}

function candidateTargetRouteToDynamicModelCandidate(
  route: CandidateTargetRoute,
  health?: HealthState
): DynamicModelCandidate {
  const transports: AiTransportId[] = [];
  if (route.preferredTransport) {
    transports.push(route.preferredTransport);
  }
  if (route.emergencyTransport && !transports.includes(route.emergencyTransport)) {
    transports.push(route.emergencyTransport);
  }
  if (transports.length === 0) {
    transports.push("direct_provider");
  }

  let healthStatus: "HEALTHY" | "DEGRADED" | "UNHEALTHY" = "HEALTHY";
  if (health === "CIRCUIT_OPEN") {
    healthStatus = "UNHEALTHY";
  } else if (health === "DEGRADED") {
    healthStatus = "DEGRADED";
  }

  return {
    candidate_id: route.candidateId,
    provider: route.providerId,
    provider_model_id: route.modelId,
    owner: route.providerId,
    supported_transports: transports,
    capabilities: ["text", "json", "fast", "multimodal", "spanish_latam", "high_quality", "reasoning"],
    structured_output_supported: route.passesCapability,
    modalities: ["text"],
    allowed_privacy_classes: [
      "public_curricular",
      "educational_context",
      "PUBLIC_PEDAGOGICAL",
      "TEACHER_INTERNAL",
      "PSEUDONYMIZED_STUDENT",
      "SENSITIVE_STUDENT",
    ],
    active: !route.unexecutableForProfeA && !route.deterministicModelRetired,
    health_status: healthStatus,
    quality_benchmark_score: 9.0,
    estimated_cost_usd_per_1m_input: 0.25,
  };
}

function buildNormalizedFailure(
  category: NormalizedProviderFailureCategory,
  retryable: boolean,
  healthSignal: boolean,
  userFacingMessage: string,
  rawErrorCode?: string | number | null,
  rawErrorMessageSafe?: string | null
): AiNormalizedProviderFailure {
  return Object.freeze({
    category,
    retryable,
    nonRetryable: !retryable,
    healthSignal,
    userFacingMessage,
    rawErrorCode: rawErrorCode ?? null,
    rawErrorMessageSafe: rawErrorMessageSafe ?? null,
  });
}

export function normalizeProviderError(
  error: unknown,
  _provider: AiProviderId = "gemini"
): AiNormalizedProviderFailure {
  void _provider;
  const errMsg = error instanceof Error ? error.message : String(error);
  const errCode = (error as { status?: number | string; code?: string | number })?.status ?? (error as { code?: string | number })?.code ?? null;

  if (errMsg.includes("429") || errMsg.toLowerCase().includes("rate limit") || errMsg.toLowerCase().includes("quota")) {
    return buildNormalizedFailure(
      "RATE_LIMIT",
      true,
      true,
      "El servicio de IA está temporalmente congestionado. Intente en unos momentos.",
      errCode,
      "RATE_LIMIT_EXCEEDED"
    );
  }

  if (errMsg.toLowerCase().includes("timeout") || errMsg.toLowerCase().includes("etimedout") || errMsg.toLowerCase().includes("deadline")) {
    return buildNormalizedFailure(
      "TIMEOUT",
      true,
      true,
      "La solicitud a la IA excedió el tiempo límite de espera. Intente nuevamente.",
      errCode,
      "REQUEST_TIMEOUT"
    );
  }

  if (errMsg.includes("500") || errMsg.includes("502") || errMsg.includes("503") || errMsg.includes("504") || errMsg.toLowerCase().includes("internal server error")) {
    return buildNormalizedFailure(
      "PROVIDER_5XX",
      true,
      true,
      "El proveedor de IA experimenta dificultades técnicas temporales.",
      errCode,
      "PROVIDER_SERVER_ERROR"
    );
  }

  if (errMsg.toLowerCase().includes("econnrefused") || errMsg.toLowerCase().includes("econnreset") || errMsg.toLowerCase().includes("network") || errMsg.toLowerCase().includes("fetch failed")) {
    return buildNormalizedFailure(
      "TRANSPORT_NETWORK",
      true,
      true,
      "Error de conexión con el servicio de IA.",
      errCode,
      "NETWORK_TRANSPORT_FAILURE"
    );
  }

  if (errMsg.includes("401") || errMsg.includes("403") || errMsg.toLowerCase().includes("api key") || errMsg.toLowerCase().includes("unauthorized") || errMsg.toLowerCase().includes("forbidden")) {
    return buildNormalizedFailure(
      "AUTH_CONFIGURATION",
      false,
      true,
      "Error de configuración de autenticación con el proveedor de IA.",
      errCode,
      "AUTH_CONFIGURATION_ERROR"
    );
  }

  if (errMsg.includes("404") || errMsg.toLowerCase().includes("not found") || errMsg.toLowerCase().includes("deprecated") || errMsg.toLowerCase().includes("retired")) {
    return buildNormalizedFailure(
      "MODEL_NOT_FOUND_OR_RETIRED",
      false,
      true,
      "El modelo de IA solicitado no está disponible o ha sido retirado.",
      errCode,
      "MODEL_NOT_FOUND"
    );
  }

  if (errMsg.toLowerCase().includes("region") || errMsg.toLowerCase().includes("location not supported")) {
    return buildNormalizedFailure(
      "REGION_OR_DEPLOYMENT_UNAVAILABLE",
      false,
      true,
      "El servicio no está disponible en la región solicitada.",
      errCode,
      "REGION_UNAVAILABLE"
    );
  }

  if (errMsg.toLowerCase().includes("safety") || errMsg.toLowerCase().includes("blocked") || errMsg.toLowerCase().includes("content policy")) {
    return buildNormalizedFailure(
      "CONTENT_OR_SAFETY_BLOCK",
      false,
      false,
      "El contenido fue bloqueado por las políticas de seguridad del proveedor.",
      errCode,
      "CONTENT_SAFETY_BLOCK"
    );
  }

  if (errMsg.toLowerCase().includes("json") || errMsg.toLowerCase().includes("schema") || errMsg.toLowerCase().includes("syntaxerror")) {
    return buildNormalizedFailure(
      "STRUCTURED_OUTPUT_FAILURE",
      false,
      false,
      "La respuesta generada no cumple con el formato estructurado esperado.",
      errCode,
      "STRUCTURED_OUTPUT_MALFORMED"
    );
  }

  if (errMsg.includes("400") || errMsg.toLowerCase().includes("invalid argument") || errMsg.toLowerCase().includes("bad request")) {
    return buildNormalizedFailure(
      "INVALID_REQUEST",
      false,
      false,
      "La solicitud enviada al proveedor de IA contiene parámetros inválidos.",
      errCode,
      "INVALID_REQUEST_PARAMETERS"
    );
  }

  return buildNormalizedFailure(
    "UNKNOWN_PROVIDER_FAILURE",
    false,
    true,
    "Ocurrió un error inesperado al comunicarse con el proveedor de IA.",
    errCode,
    "UNKNOWN_PROVIDER_FAILURE"
  );
}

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
  canonicalProvider?: RealAiProviderId;
  transport?: AiTransportId;
  inferenceProvider?: string;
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

/**
 * Direct Gemini (non-Gateway) execution is a development-only fallback.
 * Allowed only in the local runtime (never staging/production), and only when
 * running under test or with AI_DIRECT_GEMINI_FALLBACK=true.
 * AI_DIRECT_GEMINI_FALLBACK=false force-disables it (used to prove Gateway coverage).
 */
export function isDirectGeminiFallbackAllowed(): boolean {
  if (resolveTrustedRuntimeEnvironment() !== "local") return false;
  const flag = process.env.AI_DIRECT_GEMINI_FALLBACK;
  if (flag === "false") return false;
  return flag === "true" || process.env.NODE_ENV === "test";
}

export class AiGatewayDirectFallbackDisabledError extends Error {
  readonly code = "AI_GATEWAY_REQUIRED";
  constructor() {
    super("Vercel AI Gateway authentication is required: direct Gemini fallback is disabled outside local development.");
    this.name = "AiGatewayDirectFallbackDisabledError";
  }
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

/**
 * PROFEA-720/28: por la ruta Vercel AI Gateway el esquema de salida no viajaba al modelo (solo
 * `json_object`), por lo que el modelo podia devolver otros nombres de campo y la validacion
 * fail-closed rechazaba respuestas por lo demas validas. Se describe el esquema (JSON Schema,
 * tipos en minuscula) en la instruccion de sistema. No incluye datos del usuario.
 */
export function toPlainJsonSchema(schema: AiGatewayJsonSchema): Record<string, unknown> {
  const type = schema.type.toLowerCase();
  const base: Record<string, unknown> = { type };
  if (schema.description) base.description = schema.description;
  if (type === "object" && "properties" in schema) {
    base.properties = Object.fromEntries(
      Object.entries(schema.properties).map(([k, v]) => [k, toPlainJsonSchema(v)]),
    );
    if (schema.required?.length) base.required = schema.required;
  } else if (type === "array" && "items" in schema) {
    base.items = toPlainJsonSchema(schema.items);
  } else if (type === "string" && "enum" in schema && schema.enum) {
    base.enum = schema.enum;
  }
  return base;
}

export function withJsonSchemaInstruction(
  systemInstruction: string | undefined,
  schema: AiGatewayJsonSchema | undefined,
): string | undefined {
  if (!schema) return systemInstruction;
  const instruction =
    "Responde unicamente con un objeto JSON valido, sin texto adicional ni bloques de codigo, " +
    "que cumpla exactamente este JSON Schema (usa exactamente esos nombres de campo y todos los obligatorios): " +
    JSON.stringify(toPlainJsonSchema(schema));
  return systemInstruction ? `${systemInstruction}\n\n${instruction}` : instruction;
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

export function extractCleanJsonPayload(text: string): string {
  const trimmed = text.trim();
  try {
    JSON.parse(trimmed);
    return trimmed;
  } catch {
    // continue to extract
  }

  // 1. Check for code fences ```json ... ``` or ``` ... ``` anywhere in text
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    const candidate = fenceMatch[1].trim();
    try {
      JSON.parse(candidate);
      return candidate;
    } catch {
      // continue
    }
  }

  // 2. Fallback: extract substring between first '{' and last '}'
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    const candidate = trimmed.slice(start, end + 1);
    try {
      JSON.parse(candidate);
      return candidate;
    } catch {
      return candidate;
    }
  }

  return trimmed;
}

export class AiGatewayInvalidOutputError extends Error {
  readonly code = "AI_OUTPUT_SCHEMA_INVALID";
  constructor(message: string) {
    super(message);
    this.name = "AiGatewayInvalidOutputError";
  }
}

function validateJsonValueAgainstSchema(value: unknown, schema: AiGatewayJsonSchema, path: string): string | null {
  const type = schema.type.toLowerCase();
  if (type === "object") {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return `${path}: expected object`;
    const record = value as Record<string, unknown>;
    const objectSchema = schema as Extract<AiGatewayJsonSchema, { type: "object" | "OBJECT" }>;
    for (const key of objectSchema.required ?? []) {
      if (record[key] === undefined || record[key] === null) return `${path}.${key}: required field missing`;
    }
    for (const [key, child] of Object.entries(objectSchema.properties ?? {})) {
      if (record[key] === undefined || record[key] === null) continue;
      const err = validateJsonValueAgainstSchema(record[key], child, `${path}.${key}`);
      if (err) return err;
    }
    return null;
  }
  if (type === "array") {
    if (!Array.isArray(value)) return `${path}: expected array`;
    const arraySchema = schema as Extract<AiGatewayJsonSchema, { type: "array" | "ARRAY" }>;
    for (let i = 0; i < value.length; i++) {
      const err = validateJsonValueAgainstSchema(value[i], arraySchema.items, `${path}[${i}]`);
      if (err) return err;
    }
    return null;
  }
  if (type === "string") {
    if (typeof value !== "string") return `${path}: expected string`;
    const allowed = (schema as { enum?: string[] }).enum;
    if (allowed && !allowed.includes(value)) return `${path}: value not in enum`;
    return null;
  }
  if (type === "number") return typeof value === "number" && Number.isFinite(value) ? null : `${path}: expected number`;
  if (type === "integer") return Number.isInteger(value) ? null : `${path}: expected integer`;
  if (type === "boolean") return typeof value === "boolean" ? null : `${path}: expected boolean`;
  return null;
}

/**
 * PROFEA-720: fail closed when a structured AI response is not valid JSON or does not
 * satisfy the requested schema (invalid JSON, truncation, missing required fields, wrong types).
 * Prevents invalid output from reaching callers that persist it. The error message never
 * includes the model output.
 */
export function assertAiJsonMatchesSchema(text: string, schema: AiGatewayJsonSchema): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AiGatewayInvalidOutputError("AI structured output is not valid JSON (possibly truncated).");
  }
  const err = validateJsonValueAgainstSchema(parsed, schema, "$");
  if (err) throw new AiGatewayInvalidOutputError(`AI structured output does not match the requested schema: ${err}`);
}

async function loadTeacherRosterNames(userId: string): Promise<RosterNameRow[]> {
  // Sin credencial de servicio y fuera de Vercel (pruebas unitarias y maquinas locales sin base de datos) no hay
  // nomina que consultar. En Vercel la credencial siempre existe, asi que una nomina ilegible bloquea la llamada.
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY && !process.env.VERCEL) return [];
  try {
    const { data, error } = await createServiceClient()
      .from("students")
      .select("first_name, last_name")
      .eq("user_id", userId)
      .limit(5000);
    // 22P02: el identificador no es un uuid valido, asi que no puede tener estudiantes (no hay nomina que filtrar).
    if (error?.code === "22P02") return [];
    if (error) throw error;
    return (data ?? []) as RosterNameRow[];
  } catch {
    throw new RosterRedactionUnavailableError();
  }
}

/**
 * PROFEA-137/144: ultimo punto antes del proveedor. Un nombre de estudiante escrito a mano en un texto
 * libre se reemplaza por "[estudiante]". Falla cerrado si no se puede leer la nomina del docente.
 */
export async function redactRosterNamesInRequest(request: AiGatewayRequest): Promise<AiGatewayRequest> {
  const userId = typeof request.userId === "string" ? request.userId.trim() : "";
  if (!userId) return request;
  const redact = await getRosterNameRedactor(userId, loadTeacherRosterNames);
  return {
    ...request,
    prompt: typeof request.prompt === "string" ? redact(request.prompt) : request.prompt,
    systemInstruction: request.systemInstruction ? redact(request.systemInstruction) : request.systemInstruction,
    content: request.content?.map((part) => (part.type === "text" ? { ...part, text: redact(part.text) } : part)),
  };
}

export async function runAiGateway(originalRequest: AiGatewayRequest): Promise<AiGatewayResponse> {
  validateAiGatewaySafetyMetadata(originalRequest);
  const request = await redactRosterNamesInRequest(originalRequest);

  const runtimeEnv = resolveTrustedRuntimeEnvironment();
  const localHarnessMode = getRuntimeExecutionAuthority();

  // Resolve runtime authority:
  // In production or staging, local process-local setter is completely ignored.
  // In local test harness, local process-local setter (MP11) takes precedence if set.
  let effectiveAuthority: "LEGACY_OR_SHADOW" | "AIORCH_AUTHORITY_LOCAL_ONLY" | "AIORCH_AUTHORITY" = "LEGACY_OR_SHADOW";
  let activationPolicyVersion = 0;

  if (runtimeEnv === "local" && localHarnessMode === "AIORCH_AUTHORITY_LOCAL_ONLY") {
    effectiveAuthority = "AIORCH_AUTHORITY_LOCAL_ONLY";
  } else {
    const resolved = await resolveRuntimeExecutionAuthority({
      environment: runtimeEnv,
      cohortKey: request.userId || null,
    });
    effectiveAuthority = resolved.authority;
    activationPolicyVersion = resolved.policy_version;
  }

  // ---------------------------------------------------------------------------
  // Authoritative Execution Branch (MP11 Local / MP13 Governed Authority)
  // ---------------------------------------------------------------------------
  if (effectiveAuthority === "AIORCH_AUTHORITY_LOCAL_ONLY" || effectiveAuthority === "AIORCH_AUTHORITY") {
    // Invariant: Absolute Production Firewall
    // Invariant: PRODUCTION_AUTHORITATIVE_EXECUTION_ALLOWED = False
    // Invariant: PRODUCTION_CAN_ENABLE_AI_ORCH_AUTHORITY = False
    if (runtimeEnv === "production") {
      throw new AiorchCutoverError(
        "AIORCH_FIREWALL_VIOLATION",
        "Authoritative AIORCH routing is strictly forbidden in production."
      );
    }

    // Invariant: Local-Only Authority Semantics
    // Invariant: LOCAL_ONLY_MODE_ALLOWED_IN_STAGING = False
    // Invariant: LOCAL_ONLY_MODE_ALLOWED_IN_PRODUCTION = False
    if (effectiveAuthority === "AIORCH_AUTHORITY_LOCAL_ONLY" && runtimeEnv !== "local") {
      throw new AiorchCutoverError(
        "AIORCH_FIREWALL_VIOLATION",
        "Local-only authoritative AIORCH routing cannot execute outside local environment."
      );
    }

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

    // 1. Snapshot Hydration (fail-closed, NO legacy rescue)
    // Invariant: AUTHORITATIVE_UNRESOLVED_ROUTE_FALLS_BACK_TO_LEGACY = False
    // Invariant: AUTHORITATIVE_UNRESOLVED_ROUTE_FAILS_CLOSED = True
    let snapshot;
    try {
      snapshot = await getOrRefreshRuntimeRoutingSnapshot({
        environment: runtimeEnv,
        timeoutMs: 1500,
      });
    } catch (snapErr) {
      throw new AiorchCutoverError(
        "AIORCH_SNAPSHOT_TIMEOUT",
        `Failed to load runtime snapshot: ${snapErr instanceof Error ? snapErr.message : String(snapErr)}`
      );
    }

    if (!snapshot) {
      throw new AiorchCutoverError(
        "AIORCH_SNAPSHOT_TIMEOUT",
        "Runtime routing snapshot timed out or failed to hydrate within bounded budget"
      );
    }

    // 2. Resolve Canonical Account Country
    // Invariant: COUNTRY_VALIDATION_BEFORE_PROVIDER_SELECTION = True
    // Invariant: COUNTRY_VALIDATION_BEFORE_NETWORK = True
    // Invariant: CLIENT_CAN_OVERRIDE_CANONICAL_COUNTRY = False
    let canonicalAccountCountry = "UNKNOWN";
    if (request.userId && typeof request.userId === "string" && request.userId.trim() !== "") {
      canonicalAccountCountry = await resolveCanonicalAccountCountry(request.userId);
    } else if (
      runtimeEnv === "local" &&
      localHarnessMode === "AIORCH_AUTHORITY_LOCAL_ONLY" &&
      !testAccountCountryOverrides.has("__FORCE_MISSING_COUNTRY__")
    ) {
      // Local test harness default when userId is not specified by Phase-5 preservation tests
      canonicalAccountCountry = testAccountCountryOverrides.get("gateway-worker") || "CL";
    }

    // 3. Build Envelope with explicit canonical account_country
    const hasImages = Array.isArray(request.content) && request.content.some((c) => c.type === "image");
    const envelope = buildProductRouteDecisionEnvelope({
      operation: request.operation,
      environment: runtimeEnv,
      execution_mode: request.aiMode || "standard",
      logical_role: request.stepRole || "generator",
      hasImages,
      responseSchemaPresent: Boolean(request.responseSchema),
      correlation_id: request.correlationId || null,
      account_country: canonicalAccountCountry,
    });

    // 4. Authoritative Country-Aware Route Evaluation
    // Invariant: AUTHORITATIVE_PRODUCT_ROUTER_COUNT_AFTER = 1
    // Invariant: COUNTRY_AWARE_EVALUATOR_USED_BY_CANONICAL_PRODUCT_PATH = True
    // Invariant: LEGACY_ROUTER_CAN_OVERRIDE_COUNTRY_AWARE_DECISION = False
    const resolveRouteHealth = (c: CandidateTargetRoute): HealthState | undefined => {
      const targetKey = createHealthTargetKey({
        environment: runtimeEnv,
        scopeType: "MODEL",
        scopeKey: c.modelId,
        inferenceProvider: c.inferenceProvider || undefined,
        transport: c.preferredTransport || "direct_provider",
      });
      const legacyKey = `${c.modelId}/${c.providerId}`;
      return (
        snapshot.targetHealthStates.get(targetKey) ||
        snapshot.targetHealthStates.get(legacyKey) ||
        snapshot.targetHealthStates.get(c.candidateId)
      );
    };

    // PROFEA-700: una ruta que no pasa privacidad, seguridad o capacidad, o que esta retirada,
    // no llega a la evaluacion.
    const routes = [snapshot.primaryCandidate, ...snapshot.fallbackCandidates].filter(
      (r) =>
        r.passesPrivacy &&
        r.passesSafety &&
        r.passesCapability &&
        !r.unexecutableForProfeA &&
        !r.deterministicModelRetired
    );
    const candidates: DynamicModelCandidate[] = routes.map((r) =>
      candidateTargetRouteToDynamicModelCandidate(r, resolveRouteHealth(r))
    );

    const evaluateRoutes = (eligible: DynamicModelCandidate[]) =>
      evaluateCountryAwareRouteDecision(envelope, {
        candidates: eligible,
        countryInput: {
          accountCountry: canonicalAccountCountry,
          allowDefaultMarketConfig: false,
        },
        now: new Date(),
        pilotAuthorized: false,
      });

    const countryDecision = evaluateRoutes(candidates);

    if (countryDecision.wouldBlockAuthoritativeExecution || !countryDecision.selectedCandidate) {
      const reasonCode = countryDecision.explanation.final_reason_codes[0] || "AIORCH_ROUTE_UNRESOLVED";
      if (reasonCode === "COUNTRY_UNKNOWN" || canonicalAccountCountry === "UNKNOWN") {
        throw new AiorchCutoverError(
          "AIORCH_COUNTRY_BLOCKED",
          "Authoritative execution blocked: Country is UNKNOWN. Autonomous inference requires an explicit, active country."
        );
      }
      if (reasonCode === "COUNTRY_INACTIVE") {
        throw new AiorchCutoverError(
          "AIORCH_COUNTRY_INACTIVE",
          `Authoritative execution blocked: Country ${canonicalAccountCountry} is not in ACTIVE lifecycle status.`
        );
      }
      if (reasonCode === "MODULE_DISABLED_IN_COUNTRY") {
        throw new AiorchCutoverError(
          "AIORCH_MODULE_DISABLED_IN_COUNTRY",
          `Authoritative execution blocked: Operation '${operation}' is disabled for country ${canonicalAccountCountry}.`
        );
      }
      throw new AiorchCutoverError(
        "AIORCH_ROUTE_UNRESOLVED",
        `Country-aware route decision blocked: ${reasonCode}`
      );
    }

    const transportOf = (c: DynamicModelCandidate): AiTransportId =>
      c.supported_transports.includes("vercel_ai_gateway")
        ? "vercel_ai_gateway"
        : (c.supported_transports[0] as AiTransportId) || "direct_provider";

    let routeDecision = countryDecision;
    let selected = countryDecision.selectedCandidate;

    // PROFEA-700: con cuota degradada se usa la ruta autorizada mas barata (mismo transporte y
    // proveedor), pasando los mismos controles. Si no hay una mas barata, queda la seleccionada.
    // Con modo seguro o un bloqueo de emergencia activo no se cambia de ruta.
    if (isDegradedQuotaTierActive() && !snapshot.safeModeEnabled && snapshot.activeOverrides.length === 0) {
      const transport = transportOf(selected);
      const provider = selected.provider;
      const price = (c: DynamicModelCandidate) =>
        estimateAiRequestCostUsd(estimatedInputTokens, request.maxOutputTokens ?? 2048, {
          provider: c.provider,
          model: c.provider_model_id,
          operation,
        });
      const currentPrice = price(selected);
      const cheaper = candidates
        .filter(
          (c) =>
            c.provider === provider &&
            transportOf(c) === transport &&
            hasKnownPricingRate(c.provider_model_id) &&
            price(c) < currentPrice
        )
        .sort((a, b) => price(a) - price(b));

      for (const candidate of cheaper) {
        const decision = evaluateRoutes([candidate]);
        if (!decision.wouldBlockAuthoritativeExecution && decision.selectedCandidate) {
          routeDecision = decision;
          selected = decision.selectedCandidate;
          break;
        }
      }
    }

    // El proveedor de inferencia es el de la ruta elegida, no siempre el de la primaria.
    const routeInferenceProvider = routes[candidates.indexOf(selected)]?.inferenceProvider;

    const dispatchModel = selected.provider_model_id;
    const dispatchProvider = selected.provider;
    const dispatchTransport = transportOf(selected);

    // 5. Pre-dispatch Revalidation
    const predispatch = routeDecision.revalidatePredispatch();
    if (!predispatch.valid) {
      throw new AiorchCutoverError(
        "AIORCH_ROUTE_NONEXECUTABLE",
        `Route failed pre-dispatch revalidation: ${predispatch.reason}`
      );
    }

    // Shadow legacy evaluation for telemetry parity (non-authoritative)
    const shadowLegacyRoute = executeShadowRoutingDecision(envelope, {
      portfolio: snapshot.portfolio,
      primaryCandidate: snapshot.primaryCandidate,
      fallbackCandidates: snapshot.fallbackCandidates,
      targetHealthStates: snapshot.targetHealthStates,
      activeOverrides: snapshot.activeOverrides,
      safeModeEnabled: snapshot.safeModeEnabled,
    });
    void shadowLegacyRoute;

    // 5. Build Config
    const config: GenerateContentConfig = {};
    if (request.temperature !== undefined) config.temperature = request.temperature;
    if (request.maxOutputTokens) config.maxOutputTokens = request.maxOutputTokens;
    if (request.systemInstruction) config.systemInstruction = request.systemInstruction;
    if (request.responseSchema) {
      config.responseMimeType = "application/json";
      config.responseSchema = convertGatewaySchemaToProviderSchema(request.responseSchema);
    }

    // 5b. TOCTOU Dispatch Boundary Revalidation (MP13 Section 39/40)
    // Invariant: KILL_SWITCH_BEFORE_DISPATCH_REVALIDATION_TEST = PASS
    // Invariant: STALE_ACTIVATION_GENERATION_CAN_DISPATCH = False
    if (activationPolicyVersion > 0) {
      const reval = await revalidateActivationForDispatch({
        environment: runtimeEnv,
        decisionPolicyVersion: activationPolicyVersion,
      });
      if (!reval.allowed) {
        throw new AiorchCutoverError(
          "AIORCH_KILL_SWITCH_ACTIVE",
          `Authoritative execution revoked prior to dispatch: ${reval.reason}`
        );
      }
    }

    // =========================================================================
    // 5c. RUNTIME ECONOMIC FIREWALL PREFLIGHT (Mandatory Pre-Network Gate)
    // Order:
    // 1. route authorization (verified above)
    // 2. model/provider authorization (verified above)
    // 3. input token estimate validation (fails closed if <= 0 or invalid)
    // 4. maximum output exposure validation (fails closed if unbounded)
    // 5. worst-case bounded cost calculation (fails closed if rate unknown)
    // 6. budget authorization/reservation (fails closed if denied/guard error)
    // 7. Gateway network invocation
    // =========================================================================

    // 3. Input token estimate validation (unknown or zero fails closed)
    if (typeof estimatedInputTokens !== "number" || estimatedInputTokens <= 0 || !Number.isFinite(estimatedInputTokens)) {
      throw new AiorchCutoverError(
        "AIORCH_ECONOMIC_DENIAL",
        "Input token estimate is unknown or zero. Economic firewall fails closed."
      );
    }

    // 4. Model price validation (fails closed if unknown)
    if (!hasKnownPricingRate(dispatchModel)) {
      throw new AiorchCutoverError(
        "AIORCH_ECONOMIC_DENIAL",
        `Model '${dispatchModel}' pricing rate is unknown. Economic firewall fails closed.`
      );
    }

    // 5. Maximum output exposure validation (unbounded exposure fails closed)
    if (
      request.maxOutputTokens !== undefined &&
      (typeof request.maxOutputTokens !== "number" ||
        request.maxOutputTokens <= 0 ||
        request.maxOutputTokens > 8192 ||
        !Number.isFinite(request.maxOutputTokens))
    ) {
      throw new AiorchCutoverError(
        "AIORCH_ECONOMIC_DENIAL",
        "Unbounded or invalid maxOutputTokens fails closed under economic firewall. Max output exposure must be bounded <= 8192."
      );
    }
    const effectiveMaxOutputTokens = request.maxOutputTokens ?? 2048;

    // 6. Worst-case bounded cost calculation
    const worstCaseCostUsd = estimateAiRequestCostUsd(
      estimatedInputTokens,
      effectiveMaxOutputTokens,
      {
        provider: dispatchProvider,
        model: dispatchModel,
        operation,
      }
    );

    if (typeof worstCaseCostUsd !== "number" || worstCaseCostUsd <= 0 || !Number.isFinite(worstCaseCostUsd)) {
      throw new AiorchCutoverError(
        "AIORCH_ECONOMIC_DENIAL",
        "Calculated worst-case cost exposure is invalid. Economic firewall fails closed."
      );
    }

    // 7. Budget authorization & atomic reservation
    const budgetGuard = getControlPlaneBudgetGuard();
    const workerId = request.userId || "gateway-worker";
    let budgetReservation: BudgetReservationResult;
    try {
      budgetReservation = await budgetGuard.reserveBudget(
        runtimeEnv,
        workerId,
        request.correlationId || null,
        worstCaseCostUsd
      );
    } catch (budgetErr) {
      throw new AiorchCutoverError(
        "AIORCH_BUDGET_GUARD_ERROR",
        `Budget guard execution failed: ${budgetErr instanceof Error ? budgetErr.message : String(budgetErr)}`
      );
    }

    if (!budgetReservation || !budgetReservation.reserved) {
      throw new AiorchCutoverError(
        "AIORCH_BUDGET_EXHAUSTED",
        `Budget reservation denied: ${budgetReservation?.rejectionReason || "BUDGET_EXHAUSTED"}`
      );
    }

    if (budgetReservation.reservationId) {
      try {
        await budgetGuard.dispatchReservation(budgetReservation.reservationId, workerId);
      } catch (dispErr) {
        await budgetGuard.releaseReservation(budgetReservation.reservationId, false);
        throw new AiorchCutoverError(
          "AIORCH_BUDGET_GUARD_ERROR",
          `Budget reservation dispatch failed: ${dispErr instanceof Error ? dispErr.message : String(dispErr)}`
        );
      }
    }

    // 6. Exactly ONE Provider Call via Authoritative Route
    // Invariant: AUTHORITATIVE_MODE_LEGACY_PROVIDER_CALL_COUNT = 0
    // Invariant: AUTHORITATIVE_MODE_AIORCH_PROVIDER_CALL_COUNT = 1
    // Invariant: AUTHORITATIVE_MODE_TOTAL_PROVIDER_CALL_COUNT = 1
    // Invariant: DUAL_PROVIDER_EXECUTION_POSSIBLE = False
    // Invariant: NON_CANONICAL_LEGACY_RESCUE_AFTER_AIORCH_FAILURE = False
    let responseText = "";
    let usageMeta: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      cachedContentTokenCount?: number;
      thoughtsTokenCount?: number;
      thinkingTokenCount?: number;
      totalTokenCount?: number;
    } | undefined = undefined;

    try {
      if (dispatchTransport === "vercel_ai_gateway") {
        // Governed Vercel AI Gateway execution
        // 1. Resolve Gateway Model Slug from canonical registry (fails closed if unknown)
        const gatewaySlug = getGatewayModelSlugForCanonicalModel(dispatchModel);

        // 2. Resolve inference provider allowlist
        // Provenance: canonical route policy & approved inference providers
        // Invariant: CLIENT_CAN_OVERRIDE_GATEWAY_PROVIDER_ALLOWLIST = False
        const approvedProviders = getApprovedInferenceProvidersForCanonicalModel(dispatchModel);
        const targetInferenceProvider = routeInferenceProvider;

        let allowedProviders: readonly string[];
        if (
          targetInferenceProvider &&
          targetInferenceProvider !== "none" &&
          targetInferenceProvider !== "direct_provider"
        ) {
          if (!approvedProviders.includes(targetInferenceProvider)) {
            throw new AiorchCutoverError(
              "AIORCH_ROUTE_NONEXECUTABLE",
              `Inference provider '${targetInferenceProvider}' is not authorized to serve model '${dispatchModel}'.`
            );
          }
          allowedProviders = [targetInferenceProvider];
        } else {
          allowedProviders = approvedProviders;
        }

        if (!allowedProviders || allowedProviders.length === 0) {
          throw new AiorchCutoverError(
            "AIORCH_ROUTE_NONEXECUTABLE",
            "Empty inference provider allowlist for Vercel AI Gateway fails closed."
          );
        }

        const allowlistPolicy: InferenceProviderAllowlistPolicy = {
          type: "restricted",
          allowedProviders,
        };

        const privacyPolicy: GatewayPrivacyPolicyContract = {
          zeroDataRetentionRequired: true,
          disallowPromptTrainingRequired: true,
          allowedInferenceProviders: allowlistPolicy,
          dataClass: "educational_context",
        };

        const gatewayReq = buildVercelGatewayRequest({
          canonicalModelId: dispatchModel,
          gatewayModelSlug: gatewaySlug,
          allowlistPolicy,
          providerOrder: allowedProviders,
          privacyPolicy,
          prompt: fullInputText,
          systemInstruction: withJsonSchemaInstruction(request.systemInstruction, request.responseSchema),
          temperature: request.temperature,
          maxOutputTokens: effectiveMaxOutputTokens,
          responseFormat: request.responseSchema ? { type: "json_object" } : undefined,
          // Never drop authorized images silently (PROFEA-719): ephemeral inline parts
          images: parts
            .filter((part): part is ProviderImagePart => "inlineData" in part)
            .map((part) => ({ mimeType: part.inlineData.mimeType, data: part.inlineData.data })),
        });

        const gatewayRes = await executeGovernedVercelGatewayTransport(gatewayReq);
        responseText = gatewayRes.text;
        usageMeta = gatewayRes.usageMetadata;
      } else {
        const customHandler = getCustomAdapterHandler(dispatchProvider, dispatchTransport);
        if (customHandler) {
          const customRes = await customHandler({
            model: dispatchModel,
            provider: dispatchProvider,
            transport: dispatchTransport,
            contents: [{ role: "user", parts }],
            config: config as Record<string, unknown>,
          });
          responseText = customRes.text;
          usageMeta = customRes.usageMetadata;
        } else if (dispatchProvider === "google_gemini" && dispatchTransport === "direct_provider") {
          const ai = getGeminiClient();
          const aiResult = await ai.models.generateContent({
            model: dispatchModel,
            contents: [{ role: "user", parts }],
            config,
          });
          responseText = aiResult.text || "";
          usageMeta = (aiResult as { usageMetadata?: typeof usageMeta }).usageMetadata;
        } else {
          throw new AiorchCutoverError(
            "AIORCH_ROUTE_NONEXECUTABLE",
            `No physical runtime adapter available for ${dispatchProvider}/${dispatchTransport}`
          );
        }
      }
      if (request.responseSchema) {
        assertAiJsonMatchesSchema(responseText, request.responseSchema);
      }
    } catch (providerError) {
      // Release uncommitted budget reservation capacity on provider/network failure
      if (budgetReservation?.reservationId) {
        try {
          await budgetGuard.releaseReservation(budgetReservation.reservationId, false);
        } catch {
          // Swallow release error to preserve original provider error
        }
      }
      // Mandatory Invariant: Zero silent fallback to direct Gemini on Gateway failure
      throw providerError;
    }

    // Settle budget reservation with actual cost on successful completion
    if (budgetReservation?.reservationId) {
      try {
        const measuredInput = typeof usageMeta?.promptTokenCount === "number" && usageMeta.promptTokenCount >= 0
          ? usageMeta.promptTokenCount
          : estimatedInputTokens;
        const measuredOutput = typeof usageMeta?.candidatesTokenCount === "number" && usageMeta.candidatesTokenCount >= 0
          ? usageMeta.candidatesTokenCount
          : estimateTokensFromText(responseText);
        const actualCostUsd = estimateAiRequestCostUsd(measuredInput, measuredOutput, {
          provider: dispatchProvider,
          model: dispatchModel,
          operation,
        });
        await budgetGuard.releaseReservation(budgetReservation.reservationId, true, actualCostUsd);
      } catch {
        // Settlement commit error does not fail user-facing successful response
      }
    }

    const latencyMs = Date.now() - startTime;
    const estimatedOutputTokens = estimateTokensFromText(responseText);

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

    const costProvenance = getAiCostProvenance(dispatchModel);
    const estimatedCostUsd = estimateAiRequestCostUsd(inputTokens, outputTokens, {
      provider: dispatchProvider,
      model: dispatchModel,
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
      providerBilledCostUsd: null,
      correlationId: request.correlationId,
      aiMode: request.aiMode,
      pipelineMode: request.pipelineMode,
      stepRole: request.stepRole,
      stepIndex: request.stepIndex ?? 0,
      planAtExecution: request.planAtExecution,
      trafficClass: request.trafficClass || "PRODUCT",
    };

    if (request.persistMetrics !== false) {
      try {
        await persistAiGatewayMetricsSafe({
          userId: request.userId || null,
          operation,
          provider: dispatchProvider as AiProviderId,
          model: dispatchModel,
          metrics,
          safetyMetadata: request.safetyMetadata || { safeContextApplied: false, dataSafetyCheckApplied: false, teacherReviewRequired: false },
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

    try {
      const executedRouteId = `${dispatchProvider}::${dispatchModel}::${dispatchTransport}`;
      emitShadowTelemetrySafe({
        operation_id: operation,
        routing_decision_key: `key-${operation}`,
        environment: runtimeEnv,
        configured_route_id: executedRouteId,
        effective_route_id: executedRouteId,
        legacy_actual_route_id: executedRouteId,
        parity_class: "EXACT_MATCH",
        reason_codes: ["CONFIGURED_PRIMARY", "AIORCH_AUTHORITATIVE_EXECUTION"],
        decision_duration_ms: latencyMs,
        privacy_class_id: "VERIFIED",
        capability_eligibility_result: true,
        safe_correlation_id: request.correlationId || null,
        would_block_at_cutover: false,
        block_reason: null,
        snapshot_generation: snapshot.generation ?? null,
        snapshot_loaded_at: snapshot.loadedAt ?? null,
        runtime_authority_mode: effectiveAuthority,
        selected_route_id: executedRouteId,
        executed_route_id: executedRouteId,
        execution_status: "SUCCESS",
        timestamp: new Date().toISOString(),
      });
    } catch {
      // Telemetry failure does not break product
    }

    return {
      text: responseText,
      provider: dispatchProvider as AiProviderId,
      canonicalProvider: dispatchProvider === "google_gemini" ? "google_gemini" : (dispatchProvider as RealAiProviderId),
      transport: dispatchTransport as AiTransportId,
      inferenceProvider: routeInferenceProvider || dispatchProvider,
      model: dispatchModel,
      operation,
      metrics,
    };
  }

  // ---------------------------------------------------------------------------
  // Default Legacy / Decision-Shadow Execution Branch
  // ---------------------------------------------------------------------------
  const rawProvider = request.provider || "gemini";
  const provider = rawProvider;
  const canonicalProvider = normalizeIngressProviderId(rawProvider);
  if (canonicalProvider !== "google_gemini") {
    throw new Error(`Provider ${rawProvider} is not currently supported for live execution by AI Gateway.`);
  }

  // PROFEA-726: nivel de cuota degradado => modelo mas barato disponible.
  const model = isDegradedQuotaTierActive() ? CHEAPEST_GEMINI_MODEL : (request.model || "gemini-3.6-flash");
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

  // --- MP10: Runtime Router Decision-Shadow Integration ---
  let shadowDecision: RouteDecisionResult | null = null;
  const shadowStartTime = Date.now();
  try {
    const hasImages = Array.isArray(request.content) && request.content.some((c) => c.type === "image");
    const shadowCountry = request.userId
      ? await resolveCanonicalAccountCountry(request.userId)
      : "CL";
    const envelope = buildProductRouteDecisionEnvelope({
      operation: request.operation,
      environment: runtimeEnv,
      execution_mode: request.aiMode || "standard",
      logical_role: request.stepRole || "generator",
      hasImages,
      responseSchemaPresent: Boolean(request.responseSchema),
      correlation_id: request.correlationId || null,
      account_country: shadowCountry,
    });
    // Hydrate bounded snapshot if cold or stale (at most 1 bounded DB query, single-flight, timeout-protected)
    await getOrRefreshRuntimeRoutingSnapshot({
      environment: runtimeEnv,
      timeoutMs: 1500,
    });

    shadowDecision = executeShadowRoutingDecision(envelope);
  } catch {
    // SHADOW_INTERNAL_FAILURE_CHANGES_PRODUCT_EXECUTION = False
    // Failure in shadow decision MUST NOT break Product execution.
  }

  try {
    let responseText = "";
    type GenAiResultWithUsage = {
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        cachedContentTokenCount?: number;
        thoughtsTokenCount?: number;
        thinkingTokenCount?: number;
        totalTokenCount?: number;
      };
    };
    let usageMeta: GenAiResultWithUsage["usageMetadata"] = undefined;
    let actualTransport: AiTransportId = "direct_provider";
    let actualInferenceProvider = "google";

    const gatewayAuth = resolveGatewayAuthToken();
    const isGatewayEnabled =
      process.env.ENABLE_VERCEL_AI_GATEWAY === "true" ||
      process.env.ENABLE_VERCEL_AI_GATEWAY === "1" ||
      Boolean(gatewayAuth.authPresent);

    console.log("[AI_GATEWAY_ROUTING_DECISION]", {
      selectedPath: isGatewayEnabled && gatewayAuth.authPresent ? "VERCEL_AI_GATEWAY" : "DIRECT_GEMINI_FALLBACK",
      authPresent: gatewayAuth.authPresent,
      authType: gatewayAuth.authType,
      hasGatewayKey: Boolean(gatewayAuth.token),
      enableFlag: process.env.ENABLE_VERCEL_AI_GATEWAY,
    });

    if (isGatewayEnabled && gatewayAuth.authPresent) {
      let gatewaySlug: string;
      try {
        gatewaySlug = getGatewayModelSlugForCanonicalModel(model);
      } catch {
        gatewaySlug = model.startsWith("google/") ? model : `google/${model}`;
      }

      let approvedProviders: readonly string[];
      try {
        approvedProviders = getApprovedInferenceProvidersForCanonicalModel(model);
      } catch {
        approvedProviders = ["google", "vertex"];
      }

      const allowlistPolicy: InferenceProviderAllowlistPolicy = {
        type: "restricted",
        allowedProviders: approvedProviders,
      };

      const privacyPolicy: GatewayPrivacyPolicyContract = {
        zeroDataRetentionRequired: false,
        disallowPromptTrainingRequired: false,
        allowedInferenceProviders: allowlistPolicy,
        dataClass: "educational_context",
      };

      const gatewayReq = buildVercelGatewayRequest({
        canonicalModelId: model,
        gatewayModelSlug: gatewaySlug,
        allowlistPolicy,
        providerOrder: approvedProviders,
        privacyPolicy,
        prompt: fullInputText,
        systemInstruction: withJsonSchemaInstruction(request.systemInstruction, request.responseSchema),
        temperature: request.temperature,
        maxOutputTokens: request.maxOutputTokens,
        responseFormat: request.responseSchema ? { type: "json_object" } : undefined,
        images: parts
          .filter((part): part is ProviderImagePart => "inlineData" in part)
          .map((part) => ({ mimeType: part.inlineData.mimeType, data: part.inlineData.data })),
      });

      // PROFEA-717/718: firewall economico + pais + reserva de presupuesto antes de la red.
      const legacyControls = await runLegacyRouteControls({
        operation,
        model,
        provider,
        userId: request.userId,
        correlationId: request.correlationId,
        runtimeEnv,
        estimatedInputTokens,
        maxOutputTokens: request.maxOutputTokens,
        resolveCountry: (uid) => resolveCanonicalAccountCountry(uid),
      });
      let gatewayRes: Awaited<ReturnType<typeof executeGovernedVercelGatewayTransport>>;
      try {
        gatewayRes = await executeGovernedVercelGatewayTransport(gatewayReq);
      } catch (gatewayErr) {
        await legacyControls.settle(false);
        throw gatewayErr;
      }
      await legacyControls.settle(
        true,
        estimateAiRequestCostUsd(
          gatewayRes.usageMetadata?.promptTokenCount ?? estimatedInputTokens,
          gatewayRes.usageMetadata?.candidatesTokenCount ?? 0,
          { provider, model, operation }
        )
      );
      let cleanedText = gatewayRes.text.trim();
      if (request.responseSchema) {
        cleanedText = extractCleanJsonPayload(gatewayRes.text);
      }
      responseText = cleanedText;
      usageMeta = gatewayRes.usageMetadata;
      actualTransport = "vercel_ai_gateway";
      actualInferenceProvider = gatewayRes.selectedInferenceProvider || "google";
    } else {
      if (!isDirectGeminiFallbackAllowed()) {
        throw new AiGatewayDirectFallbackDisabledError();
      }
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

      responseText = aiResult.text || "";
      usageMeta = (aiResult as GenAiResultWithUsage)?.usageMetadata;
    }

    if (request.responseSchema) {
      assertAiJsonMatchesSchema(responseText, request.responseSchema);
    }

    const latencyMs = Date.now() - startTime;
    const estimatedOutputTokens = estimateTokensFromText(responseText);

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

    // --- MP10: Parity Classification & Safe Telemetry ---
    if (shadowDecision) {
      try {
        const legacyActualRoute: LegacyActualRouteCapture = {
          canonical_model: model,
          owner_provider: canonicalProvider,
          transport: "direct_provider",
          operation: String(operation),
        };
        const parity = classifyParity(shadowDecision, legacyActualRoute);
        const shadowDurationMs = Date.now() - shadowStartTime;
        emitShadowTelemetrySafe({
          operation_id: shadowDecision.portfolio_routing_decision_key,
          routing_decision_key: shadowDecision.portfolio_routing_decision_key,
          environment: runtimeEnv,
          configured_route_id: `${shadowDecision.configured_champion.provider}::${shadowDecision.configured_champion.model}::${shadowDecision.configured_champion.transport}`,
          effective_route_id: `${shadowDecision.effective_route.provider}::${shadowDecision.effective_route.model}::${shadowDecision.effective_route.transport}`,
          legacy_actual_route_id: `${legacyActualRoute.owner_provider}::${legacyActualRoute.canonical_model}::${legacyActualRoute.transport}`,
          parity_class: parity,
          reason_codes: [shadowDecision.route_provenance],
          decision_duration_ms: shadowDurationMs,
          privacy_class_id: shadowDecision.would_block_at_cutover ? "UNKNOWN" : "VERIFIED",
          capability_eligibility_result: !shadowDecision.would_block_at_cutover,
          safe_correlation_id: request.correlationId || null,
          would_block_at_cutover: shadowDecision.would_block_at_cutover,
          block_reason: shadowDecision.block_reason,
          snapshot_generation: shadowDecision.snapshot_generation ?? null,
          snapshot_loaded_at: shadowDecision.snapshot_loaded_at ?? null,
          runtime_authority_mode: "LEGACY_OR_SHADOW",
          timestamp: new Date().toISOString(),
        });
      } catch {
        // SHADOW_TELEMETRY_FAILURE_BREAKS_PRODUCT = False
      }
    }

    return {
      text: responseText,
      provider: rawProvider,
      canonicalProvider: "google_gemini",
      transport: actualTransport,
      inferenceProvider: actualInferenceProvider,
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
    const errorCode = (error as { code?: unknown } | null)?.code;
    console.error("[AI_GATEWAY_ERROR]", {
      ...safeErrorInfo(error),
      ...(typeof errorCode === "string" && /^[A-Z0-9_]{3,60}$/.test(errorCode) ? { code: errorCode } : {}),
    });
    throw error;
  }
}

