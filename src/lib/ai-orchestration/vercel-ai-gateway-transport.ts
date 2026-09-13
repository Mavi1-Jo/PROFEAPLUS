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
  | "GATEWAY_FIREWALL_VIOLATION"
  | "GATEWAY_EXECUTION_DEFERRED"
  | "GATEWAY_EXECUTION_FAILED";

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

export function isProductionOrStagingGatewayEnvironment(): boolean {
  const nodeEnv = (process.env.NODE_ENV || "").toLowerCase();
  const vercelEnv = (process.env.VERCEL_ENV || "").toLowerCase();
  const appEnv = (process.env.NEXT_PUBLIC_APP_ENV || process.env.APP_ENV || "").toLowerCase();

  if (nodeEnv === "production" || vercelEnv === "production" || vercelEnv === "staging" || vercelEnv === "preview") {
    return true;
  }
  if (appEnv === "production" || appEnv === "staging") {
    return true;
  }
  return false;
}

export async function executeGovernedVercelGatewayTransport(
  request: VercelGatewayPreparedRequest
): Promise<GatewayTransportHandlerResult> {
  // 1. Absolute Production/Staging Firewall
  if (isProductionOrStagingGatewayEnvironment()) {
    throw new VercelGatewayTransportError(
      "GATEWAY_FIREWALL_VIOLATION",
      "Vercel AI Gateway execution is strictly disabled in production and staging environments."
    );
  }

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

  // 5. Fail-closed: Real network calls are forbidden in MP12
  throw new VercelGatewayTransportError(
    "GATEWAY_EXECUTION_DEFERRED",
    "Vercel AI Gateway real network execution is disabled. In local test environments, register a Gateway test handler."
  );
}

/**
 * In MP02G, Vercel AI Gateway execution was deferred.
 * Preserved for backward compatibility.
 */
export const GATEWAY_EXECUTION_IMPLEMENTATION_DEFERRED = true;

export async function executeVercelGatewayTransport(
  _request?: VercelGatewayPreparedRequest
): Promise<never> {
  void _request;
  throw new Error(
    "Vercel AI Gateway transport execution is deferred and not enabled for live Product execution. Current live product transport is direct_provider with google_gemini."
  );
}

