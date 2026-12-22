import {
  CanonicalModelId,
  GatewayModelSlug,
  InferenceProviderId,
  InferenceProviderAllowlistPolicy,
  GatewayPrivacyPolicyContract,
  AiSafeProviderMetadata,
  isInferenceProviderAllowed,
  RealAiProviderId,
  AiDataSensitivityClass,
} from "./types";
import { resolveGatewayAuthToken } from "./country-aware/dynamic-model-universe";
export { resolveGatewayAuthToken };

// ============================================================================
// Canonical Gateway Model Catalog & Inference Provider Authority
// ============================================================================

export interface CanonicalGatewayModelEntry {
  readonly canonicalModelId: CanonicalModelId;
  readonly gatewayModelSlug: GatewayModelSlug;
  readonly ownerProvider: RealAiProviderId;
  readonly approvedInferenceProviders: readonly InferenceProviderId[];
}

export const CANONICAL_GATEWAY_MODEL_CATALOG: Readonly<Record<string, CanonicalGatewayModelEntry>> = Object.freeze({
  "gemini-3.6-flash": {
    canonicalModelId: "gemini-3.6-flash",
    gatewayModelSlug: "google/gemini-3.6-flash",
    ownerProvider: "google_gemini",
    approvedInferenceProviders: ["google", "vertex"],
  },
  // Used by product code (report graph) and priced in token-cost-estimator; same owner and
  // approved inference providers as gemini-3.6-flash. Required for Gateway-only execution.
  "gemini-3.7-flash": {
    canonicalModelId: "gemini-3.7-flash",
    gatewayModelSlug: "google/gemini-3.7-flash",
    ownerProvider: "google_gemini",
    approvedInferenceProviders: ["google", "vertex"],
  },
  "gemini-2.5-flash": {
    canonicalModelId: "gemini-2.5-flash",
    gatewayModelSlug: "google/gemini-2.5-flash",
    ownerProvider: "google_gemini",
    approvedInferenceProviders: ["google", "vertex"],
  },
  "gemini-2.5-pro": {
    canonicalModelId: "gemini-2.5-pro",
    gatewayModelSlug: "google/gemini-2.5-pro",
    ownerProvider: "google_gemini",
    approvedInferenceProviders: ["google", "vertex"],
  },
  "gpt-4o": {
    canonicalModelId: "gpt-4o",
    gatewayModelSlug: "openai/gpt-4o",
    ownerProvider: "openai",
    approvedInferenceProviders: ["openai", "azure"],
  },
  "gpt-4o-mini": {
    canonicalModelId: "gpt-4o-mini",
    gatewayModelSlug: "openai/gpt-4o-mini",
    ownerProvider: "openai",
    approvedInferenceProviders: ["openai", "azure"],
  },
  "claude-3-5-sonnet": {
    canonicalModelId: "claude-3-5-sonnet",
    gatewayModelSlug: "anthropic/claude-3-5-sonnet",
    ownerProvider: "anthropic",
    approvedInferenceProviders: ["anthropic", "aws", "vertex"],
  },
  "claude-3-5-haiku": {
    canonicalModelId: "claude-3-5-haiku",
    gatewayModelSlug: "anthropic/claude-3-5-haiku",
    ownerProvider: "anthropic",
    approvedInferenceProviders: ["anthropic", "aws", "vertex"],
  },
  "deepseek-chat": {
    canonicalModelId: "deepseek-chat",
    gatewayModelSlug: "deepseek/deepseek-chat",
    ownerProvider: "deepseek",
    approvedInferenceProviders: ["deepseek"],
  },
  "deepseek-r1": {
    canonicalModelId: "deepseek-r1",
    gatewayModelSlug: "deepseek/deepseek-r1",
    ownerProvider: "deepseek",
    approvedInferenceProviders: ["deepseek"],
  },
});

export type VercelGatewayTransportErrorCode =
  | "UNKNOWN_GATEWAY_MODEL_SLUG"
  | "EMPTY_GATEWAY_ALLOWLIST"
  | "MISSING_GATEWAY_ALLOWLIST"
  | "ORDER_WITHOUT_ONLY_DISALLOWED"
  | "GATEWAY_PROVIDER_ESCAPE_DETECTED"
  | "CROSS_MODEL_FALLBACK_FORBIDDEN"
  | "PRIVACY_PROVIDER_INELIGIBLE"
  | "GATEWAY_EXECUTION_DEFERRED"
  | "GATEWAY_EXECUTION_FAILED"
  | "MISSING_GATEWAY_AUTH"
  | "GATEWAY_MODEL_MISMATCH";

/**
 * Tiempo maximo de espera por una llamada al Gateway (la respuesta no es en streaming).
 * 15 s abortaba generaciones largas (p. ej. el paquete semanal de planificacion mensual,
 * 3 materiales en una sola llamada). 55 s deja margen bajo el limite de 60 s de la funcion.
 */
export const VERCEL_GATEWAY_REQUEST_TIMEOUT_MS = 55_000;

export class VercelGatewayTransportError extends Error {
  readonly code: VercelGatewayTransportErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(code: VercelGatewayTransportErrorCode, message: string, details?: Record<string, unknown>) {
    super(`[${code}] ${message}`);
    this.name = "VercelGatewayTransportError";
    this.code = code;
    this.details = details;
  }
}

export function getGatewayModelSlugForCanonicalModel(canonicalModel: CanonicalModelId): GatewayModelSlug {
  const entry = CANONICAL_GATEWAY_MODEL_CATALOG[canonicalModel];
  if (!entry) {
    throw new VercelGatewayTransportError(
      "UNKNOWN_GATEWAY_MODEL_SLUG",
      `No canonical Gateway model slug registered for model '${canonicalModel}'. Unknown slug fails closed.`
    );
  }
  return entry.gatewayModelSlug;
}

export function getApprovedInferenceProvidersForCanonicalModel(canonicalModel: CanonicalModelId): readonly InferenceProviderId[] {
  const entry = CANONICAL_GATEWAY_MODEL_CATALOG[canonicalModel];
  if (!entry) {
    throw new VercelGatewayTransportError(
      "UNKNOWN_GATEWAY_MODEL_SLUG",
      `No canonical Gateway model entry found for model '${canonicalModel}'.`
    );
  }
  return entry.approvedInferenceProviders;
}

export function isApprovedInferenceProviderForCanonicalModel(
  canonicalModel: CanonicalModelId,
  provider: InferenceProviderId
): boolean {
  const entry = CANONICAL_GATEWAY_MODEL_CATALOG[canonicalModel];
  if (!entry) return false;
  return entry.approvedInferenceProviders.includes(provider);
}

export function filterInferenceProvidersByPrivacy(
  canonicalModelId: CanonicalModelId,
  candidateProviders: readonly InferenceProviderId[],
  dataClass: AiDataSensitivityClass
): readonly InferenceProviderId[] {
  if (dataClass === "blocked_sensitive_data") {
    return [];
  }
  const approved = CANONICAL_GATEWAY_MODEL_CATALOG[canonicalModelId]?.approvedInferenceProviders || [];
  return candidateProviders.filter((p) => approved.includes(p));
}

// ============================================================================
// Request Builder Contract
// ============================================================================

export interface VercelGatewayRequestBuilderInput {
  readonly canonicalModelId: CanonicalModelId;
  readonly gatewayModelSlug: GatewayModelSlug;
  readonly allowlistPolicy: InferenceProviderAllowlistPolicy;
  readonly providerOrder?: readonly InferenceProviderId[];
  readonly providerSort?: "price" | "latency" | "throughput";
  readonly privacyPolicy: GatewayPrivacyPolicyContract;
  readonly prompt: string;
  readonly systemInstruction?: string;
  readonly temperature?: number;
  readonly maxOutputTokens?: number;
  readonly tags?: Record<string, string>;
  readonly responseFormat?: { readonly type: "json_object" } | Record<string, unknown>;
  /** Ephemeral image inputs (base64). Sent inline to the Gateway; never persisted. */
  readonly images?: readonly GatewayImageInput[];
}

export interface VercelGatewayPreparedRequest {
  readonly canonicalModelId: CanonicalModelId;
  readonly gatewayModelSlug: GatewayModelSlug;
  readonly headers: Readonly<Record<string, string>>;
  readonly routingPolicy: {
    readonly only?: readonly string[];
    readonly allowedProviders?: readonly string[];
    readonly providerOrder?: readonly string[];
    readonly sort?: string;
  };
  readonly providerOptions: {
    readonly gateway: {
      readonly only: readonly string[];
      readonly order?: readonly string[];
      readonly sort?: string;
    };
  };
  readonly privacyEnforcement: {
    readonly zdr: boolean;
    readonly noTraining: boolean;
    readonly dataClass: string;
  };
  readonly metadataSafe: AiSafeProviderMetadata;
  readonly prompt?: string;
  readonly systemInstruction?: string;
  readonly temperature?: number;
  readonly maxOutputTokens?: number;
  readonly responseFormat?: { readonly type: "json_object" } | Record<string, unknown>;
  /** Ephemeral image inputs (base64). Sent inline to the Gateway; never persisted. */
  readonly images?: readonly GatewayImageInput[];
}

export interface GatewayImageInput {
  readonly mimeType: string;
  readonly data: string;
}

export function buildVercelGatewayRequest(
  input: VercelGatewayRequestBuilderInput
): VercelGatewayPreparedRequest {
  if (!input.gatewayModelSlug || typeof input.gatewayModelSlug !== "string" || input.gatewayModelSlug.trim() === "") {
    throw new Error("Invalid gatewayModelSlug: non-empty slug is required.");
  }

  // Missing allowlist policy fails closed
  if (!input.allowlistPolicy) {
    throw new VercelGatewayTransportError(
      "MISSING_GATEWAY_ALLOWLIST",
      "Missing inference provider allowlist fails closed. No inference providers are authorized."
    );
  }

  // Hard allowlist enforcement: empty allowlist fails closed.
  if (input.allowlistPolicy.type === "restricted") {
    if (!input.allowlistPolicy.allowedProviders || input.allowlistPolicy.allowedProviders.length === 0) {
      throw new VercelGatewayTransportError(
        "EMPTY_GATEWAY_ALLOWLIST",
        "Empty inference provider allowlist fails closed. No inference providers are authorized."
      );
    }
  }

  // Provider order without hard 'only' restriction fails closed
  if (input.providerOrder && input.providerOrder.length > 0) {
    if (input.allowlistPolicy.type !== "restricted") {
      throw new VercelGatewayTransportError(
        "ORDER_WITHOUT_ONLY_DISALLOWED",
        "Provider order without explicit 'only' allowlist restriction is non-executable and fails closed."
      );
    }
  }

  // Validate providerOrder against allowlist
  if (input.providerOrder && input.providerOrder.length > 0) {
    for (const provider of input.providerOrder) {
      if (!isInferenceProviderAllowed(input.allowlistPolicy, provider)) {
        throw new VercelGatewayTransportError(
          "GATEWAY_PROVIDER_ESCAPE_DETECTED",
          `Inference provider '${provider}' in providerOrder is not authorized by allowlistPolicy.`
        );
      }
    }
  }

  // Privacy gate: AIORCH privacy authority check
  if (input.privacyPolicy.dataClass === "blocked_sensitive_data") {
    throw new VercelGatewayTransportError(
      "PRIVACY_PROVIDER_INELIGIBLE",
      "Blocked sensitive data cannot be routed to AI Gateway."
    );
  }

  // Same-model provider validation against canonical catalog
  const catalogEntry = CANONICAL_GATEWAY_MODEL_CATALOG[input.canonicalModelId];
  if (catalogEntry && input.allowlistPolicy.allowedProviders) {
    for (const provider of input.allowlistPolicy.allowedProviders) {
      if (!catalogEntry.approvedInferenceProviders.includes(provider)) {
        throw new VercelGatewayTransportError(
          "CROSS_MODEL_FALLBACK_FORBIDDEN",
          `Inference provider '${provider}' is not authorized to serve canonical model '${input.canonicalModelId}'. Cross-model or unapproved provider routing fails closed.`
        );
      }
    }
  }

  const authResolution = resolveGatewayAuthToken();
  const headers: Record<string, string> = {
    "x-vercel-ai-gateway-zdr": input.privacyPolicy.zeroDataRetentionRequired ? "true" : "false",
    "x-vercel-ai-gateway-no-train": input.privacyPolicy.disallowPromptTrainingRequired ? "true" : "false",
  };

  if (authResolution.authPresent && authResolution.token) {
    headers["Authorization"] = `Bearer ${authResolution.token}`;
  }

  const allowedProviders =
    input.allowlistPolicy.type === "restricted"
      ? input.allowlistPolicy.allowedProviders
      : undefined;

  const metadataSafe: AiSafeProviderMetadata = Object.freeze({
    transportId: "vercel_ai_gateway",
    selectedInferenceProvider: input.providerOrder?.[0] || null,
    attemptedInferenceProviders:
      input.allowlistPolicy.type === "restricted"
        ? (input.allowlistPolicy.allowedProviders ?? []).join(",")
        : "unrestricted",
    zdrEnforced: input.privacyPolicy.zeroDataRetentionRequired,
    routingReason: authResolution.authPresent
      ? `gateway_request_prepared_${authResolution.authType.toLowerCase()}`
      : "gateway_request_prepared",
  });

  const providerOptions = Object.freeze({
    gateway: Object.freeze({
      only: allowedProviders ?? [],
      order: input.providerOrder,
      sort: input.providerSort,
    }),
  });

  return Object.freeze({
    canonicalModelId: input.canonicalModelId,
    gatewayModelSlug: input.gatewayModelSlug,
    headers: Object.freeze(headers),
    routingPolicy: Object.freeze({
      only: allowedProviders,
      allowedProviders,
      providerOrder: input.providerOrder,
      sort: input.providerSort,
    }),
    providerOptions,
    privacyEnforcement: Object.freeze({
      zdr: input.privacyPolicy.zeroDataRetentionRequired,
      noTraining: input.privacyPolicy.disallowPromptTrainingRequired,
      dataClass: input.privacyPolicy.dataClass,
    }),
    metadataSafe,
    prompt: input.prompt,
    systemInstruction: input.systemInstruction,
    temperature: input.temperature,
    maxOutputTokens: input.maxOutputTokens,
    responseFormat: input.responseFormat,
    images: input.images && input.images.length > 0 ? Object.freeze([...input.images]) : undefined,
  });
}

// ============================================================================
// Governed Gateway Transport Execution & Test Harness
// ============================================================================

export interface GatewayTransportHandlerResult {
  readonly text: string;
  readonly selectedInferenceProvider: string;
  readonly usageMetadata?: {
    readonly promptTokenCount?: number;
    readonly candidatesTokenCount?: number;
    readonly cachedContentTokenCount?: number;
    readonly thoughtsTokenCount?: number;
  };
}

export type GatewayTransportHandler = (
  preparedRequest: VercelGatewayPreparedRequest
) => Promise<GatewayTransportHandlerResult>;

let activeGatewayTestHandler: GatewayTransportHandler | null = null;

export function registerGatewayTestHandler(handler: GatewayTransportHandler): void {
  activeGatewayTestHandler = handler;
}

export function unregisterGatewayTestHandler(): void {
  activeGatewayTestHandler = null;
}

export function clearGatewayTestHandlers(): void {
  activeGatewayTestHandler = null;
}

export function hasGatewayTestHandler(): boolean {
  return activeGatewayTestHandler !== null;
}

export async function executeGovernedVercelGatewayTransport(
  request: VercelGatewayPreparedRequest
): Promise<GatewayTransportHandlerResult> {
  // 2. Governed Allowlist Verification
  const allowed = request.providerOptions.gateway.only;
  if (!allowed || allowed.length === 0) {
    throw new VercelGatewayTransportError(
      "EMPTY_GATEWAY_ALLOWLIST",
      "Cannot execute Gateway transport with empty provider allowlist."
    );
  }

  // 3. Local/Test Deterministic Handler Execution
  if (activeGatewayTestHandler) {
    let result: GatewayTransportHandlerResult;
    try {
      result = await activeGatewayTestHandler(request);
    } catch (err) {
      if (err instanceof VercelGatewayTransportError) {
        throw err;
      }
      throw new VercelGatewayTransportError(
        "GATEWAY_EXECUTION_FAILED",
        err instanceof Error ? err.message : String(err)
      );
    }

    // 4. Provider Escape Protection on returned selection
    if (!allowed.includes(result.selectedInferenceProvider)) {
      throw new VercelGatewayTransportError(
        "GATEWAY_PROVIDER_ESCAPE_DETECTED",
        `Gateway simulated execution selected provider '${result.selectedInferenceProvider}' which escapes authorized allowlist [${allowed.join(", ")}].`
      );
    }

    return result;
  }

  // 4. Gateway Authentication Firewall (fails closed before any network execution)
  const auth = resolveGatewayAuthToken();
  const authHeader =
    request.headers?.["Authorization"] ||
    (auth.authPresent && auth.token ? `Bearer ${auth.token}` : null);
  if (!authHeader) {
    throw new VercelGatewayTransportError(
      "MISSING_GATEWAY_AUTH",
      "Missing required Gateway authentication fails closed before network."
    );
  }

  // 5. Canonical Model & Provider Allowlist Verification before network
  const catalogEntry = CANONICAL_GATEWAY_MODEL_CATALOG[request.canonicalModelId];
  if (!catalogEntry) {
    throw new VercelGatewayTransportError(
      "UNKNOWN_GATEWAY_MODEL_SLUG",
      `Canonical model '${request.canonicalModelId}' is not in canonical catalog. Fails closed before network.`
    );
  }
  for (const provider of allowed) {
    if (!catalogEntry.approvedInferenceProviders.includes(provider)) {
      throw new VercelGatewayTransportError(
        "CROSS_MODEL_FALLBACK_FORBIDDEN",
        `Inference provider '${provider}' is not authorized to serve canonical model '${request.canonicalModelId}'.`
      );
    }
  }

  // 6. Network Invocation via fetch (with timeout / abort controller)
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), VERCEL_GATEWAY_REQUEST_TIMEOUT_MS);

  const endpointUrl =
    process.env.VERCEL_AI_GATEWAY_BASE_URL ||
    "https://ai-gateway.vercel.sh/v1/chat/completions";

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: authHeader,
    ...request.headers,
  };

  const messages: Array<{ role: string; content: string | Array<Record<string, unknown>> }> = [];
  if (request.systemInstruction) {
    messages.push({ role: "system", content: request.systemInstruction });
  }
  if (request.images && request.images.length > 0) {
    // OpenAI-compatible multimodal content parts (ephemeral inline data URIs)
    const userContent: Array<Record<string, unknown>> = [];
    if (request.prompt) userContent.push({ type: "text", text: request.prompt });
    for (const image of request.images) {
      userContent.push({
        type: "image_url",
        image_url: { url: `data:${image.mimeType};base64,${image.data}` },
      });
    }
    messages.push({ role: "user", content: userContent });
  } else if (request.prompt) {
    messages.push({ role: "user", content: request.prompt });
  }

  const payload: Record<string, unknown> = {
    model: request.gatewayModelSlug,
    messages,
    provider: {
      only: allowed,
      ...(request.providerOptions.gateway.order
        ? { order: request.providerOptions.gateway.order }
        : {}),
      ...(request.providerOptions.gateway.sort
        ? { sort: request.providerOptions.gateway.sort }
        : {}),
    },
  };

  if (request.temperature !== undefined) payload.temperature = request.temperature;
  if (request.maxOutputTokens !== undefined) payload.max_tokens = request.maxOutputTokens;
  if (request.responseFormat) payload.response_format = request.responseFormat;

  let response: Response;
  try {
    response = await fetch(endpointUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (networkErr) {
    clearTimeout(timer);
    throw new VercelGatewayTransportError(
      "GATEWAY_EXECUTION_FAILED",
      `Gateway transport network failure: ${networkErr instanceof Error ? networkErr.message : String(networkErr)}`
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let errorDetail = `HTTP ${response.status} ${response.statusText}`;
    try {
      const errJson = (await response.json()) as Record<string, unknown>;
      if (errJson && typeof errJson === "object" && "error" in errJson) {
        errorDetail += `: ${JSON.stringify(errJson.error)}`;
      }
    } catch {
      // Ignore json parse error on error response
    }
    throw new VercelGatewayTransportError(
      "GATEWAY_EXECUTION_FAILED",
      `Gateway execution returned error status: ${errorDetail}`
    );
  }

  let data: Record<string, unknown>;
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch (parseErr) {
    throw new VercelGatewayTransportError(
      "GATEWAY_EXECUTION_FAILED",
      `Failed to parse Gateway JSON response: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`
    );
  }

  if (!data || typeof data !== "object") {
    throw new VercelGatewayTransportError(
      "GATEWAY_EXECUTION_FAILED",
      "Gateway returned non-object response payload."
    );
  }

  const choices = data.choices as Array<{ message?: { content?: string } }> | undefined;
  if (
    !Array.isArray(choices) ||
    choices.length === 0 ||
    typeof choices[0]?.message?.content !== "string"
  ) {
    throw new VercelGatewayTransportError(
      "GATEWAY_EXECUTION_FAILED",
      "Gateway returned malformed completion response: missing choices[0].message.content."
    );
  }

  // 7. Same-model Response Invariant Validation
  const returnedModel = typeof data.model === "string" ? data.model : undefined;
  if (returnedModel) {
    const isModelMatch =
      returnedModel === request.canonicalModelId ||
      returnedModel === request.gatewayModelSlug ||
      returnedModel.endsWith(`/${request.canonicalModelId}`) ||
      returnedModel.includes(request.canonicalModelId);
    if (!isModelMatch) {
      throw new VercelGatewayTransportError(
        "GATEWAY_MODEL_MISMATCH",
        `Gateway response model '${returnedModel}' does not match requested model '${request.canonicalModelId}'. Model mismatch fails closed.`
      );
    }
  }

  // 8. Provider Escape Protection on returned response
  const rawReturnedProvider =
    (data.provider as string | undefined) ||
    response.headers.get("x-vercel-ai-gateway-provider") ||
    null;
  let selectedInferenceProvider: string = allowed[0];
  if (rawReturnedProvider) {
    if (!allowed.includes(rawReturnedProvider)) {
      throw new VercelGatewayTransportError(
        "GATEWAY_PROVIDER_ESCAPE_DETECTED",
        `Gateway returned provider '${rawReturnedProvider}' which escapes authorized allowlist [${allowed.join(", ")}].`
      );
    }
    selectedInferenceProvider = rawReturnedProvider;
  }

  // 9. Extract usage metadata
  const rawUsage = data.usage as
    | {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
        prompt_tokens_details?: { cached_tokens?: number };
        completion_tokens_details?: { reasoning_tokens?: number };
      }
    | undefined;
  const cachedTokens = rawUsage?.prompt_tokens_details?.cached_tokens;
  const reasoningTokens = rawUsage?.completion_tokens_details?.reasoning_tokens;
  const usageMetadata = rawUsage
    ? {
        promptTokenCount: rawUsage.prompt_tokens,
        candidatesTokenCount: rawUsage.completion_tokens,
        totalTokenCount: rawUsage.total_tokens,
        // Only reported when the Gateway provides them (OpenAI-compatible usage details)
        ...(typeof cachedTokens === "number" ? { cachedContentTokenCount: cachedTokens } : {}),
        ...(typeof reasoningTokens === "number" ? { thoughtsTokenCount: reasoningTokens } : {}),
      }
    : undefined;

  return {
    text: choices[0].message.content,
    selectedInferenceProvider,
    usageMetadata,
  };
}

/**
 * Governed Vercel AI Gateway transport implementation.
 * Enabled for authorized AIORCH runtime dispatch.
 */
export const GATEWAY_EXECUTION_IMPLEMENTATION_DEFERRED = false;

export async function executeVercelGatewayTransport(
  request?: VercelGatewayPreparedRequest
): Promise<GatewayTransportHandlerResult> {
  if (!request) {
    throw new VercelGatewayTransportError(
      "GATEWAY_EXECUTION_FAILED",
      "Vercel Gateway transport cannot execute without governed prepared request input."
    );
  }
  return executeGovernedVercelGatewayTransport(request);
}

