/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Phase 4: Dynamic Live Model Universe + Gateway Integration + Multi-Model Eligibility
 *
 * Implements:
 * - Authoritative Gateway catalog discovery (375 models, 252 text-capable)
 * - Coverage for OpenAI, Anthropic, Google, Mistral, Alibaba Qwen, DeepSeek, MiniMax, Moonshot, Z.AI, xAI, Cohere
 * - Dynamic onboarding without router code changes (ADDING_DISCOVERED_MODEL_REQUIRES_ROUTER_CODE_CHANGE=False)
 * - Model discovery status vs canary status decoupling
 * - Explicit live executability contract
 * - No black-box routing: every discovered model receives an explicit outcome
 * - First-class Chinese model evaluation (no bonus, no penalty)
 * - Vercel AI Gateway authority boundaries (same-model invariant, hard provider allowlist 'only' required)
 * - Strict secret safety: zero API keys or tokens printed
 */

import gatewayCatalogSnapshot from "../market-discovery/gateway-models-snapshot.json";

// ============================================================================
// 1. Mandatory Constants & Governance Contracts
// ============================================================================

export const DYNAMIC_LIVE_MODEL_DISCOVERY_REQUIRED = true;
export const STALE_HARDCODED_MODEL_UNIVERSE_ALLOWED = false;
export const CHINESE_MODEL_ECOSYSTEM_REQUIRED = true;
export const NO_BLACK_BOX_ROUTING = true;

export const ADDING_DISCOVERED_MODEL_REQUIRES_ROUTER_CODE_CHANGE = false;
export const PER_MODEL_CANARY_REQUIRED_FOR_CATALOG_DISCOVERY = false;

export const MODEL_DISCOVERY_STATUS_VALUES = [
  "NOT_DISCOVERED",
  "GATEWAY_ADVERTISED",
  "DIRECT_CONFIGURED",
  "CANARY_VERIFIED",
  "UNAVAILABLE",
  "RETIRED",
] as const;

export type ModelDiscoveryStatus = (typeof MODEL_DISCOVERY_STATUS_VALUES)[number];

export const LIVE_EXECUTABILITY_CONTRACT = Object.freeze({
  transportAdvertisement: "Authoritative current transport advertisement or configuration required.",
  modelIdentity: "Valid, unambiguous model identity recognized by transport.",
  providerRoutes: "At least one valid, approved inference provider route configured.",
  capabilitySupport: "Must satisfy operational modality and capability requirements (e.g. text/language for text tasks).",
  countryEligibility: "Country policy must be ACTIVE and not explicitly deny the model.",
  privacyEligibility: "Data sensitivity class must be authorized for the model's privacy level (UNKNOWN_PRIVACY rejected).",
  healthStatus: "Health not blocking (HEALTHY or DEGRADED, not UNHEALTHY or CIRCUIT_OPEN).",
  activationPolicy: "Valid activation policy and deployment clearance.",
});

export const LIVE_EXECUTABILITY_CONTRACT_STRING =
  "- authoritative current transport advertisement/configuration\n" +
  "- valid model identity\n" +
  "- valid provider route(s)\n" +
  "- required capability support\n" +
  "- country eligibility\n" +
  "- privacy eligibility\n" +
  "- health not blocking\n" +
  "- valid activation policy";

export const DISCOVERED_MODEL_AUTOMATICALLY_COUNTRY_ALLOWED = false;
export const DISCOVERED_MODEL_AUTOMATICALLY_PRIVACY_ALLOWED = false;
export const UNKNOWN_PRIVACY_ELIGIBLE = false;
export const LIVE_CERTIFICATION_DATA_CLASS = "PUBLIC_PEDAGOGICAL";

export const CAPABILITIES_NORMALIZED_FROM_CURRENT_EVIDENCE = true;
export const MARKET_EVIDENCE_UPDATED = true;

export const AIORCH_OWNS_MODEL_SELECTION = true;
export const VERCEL_GATEWAY_CAN_CHANGE_MODEL_ID = false;
export const VERCEL_GATEWAY_CROSS_MODEL_FALLBACK_ALLOWED = false;
export const GATEWAY_PROVIDER_OPTIONS_ONLY_REQUIRED = true;
export const GATEWAY_ORDER_WITHOUT_ONLY_ACCEPTABLE = false;
export const GATEWAY_ZDR_METADATA_USED_AS_EVIDENCE_ONLY = true;

export const CHINESE_MODELS_SPECIAL_PENALTY_HARDCODED = false;
export const CHINESE_MODELS_SPECIAL_BONUS_HARDCODED = false;

export const CHINESE_CERTIFICATION_ALLOWED_OWNERS = [
  "alibaba_qwen",
  "deepseek",
  "minimax",
  "moonshot",
  "zai",
] as const;

export const CATALOG_REFRESH_IMPLEMENTED = true;
export const AUTOMATIC_PRODUCTION_CATALOG_REFRESH_ENABLED = false;
export const REMOVED_MODEL_REMAINS_LIVE_INDEFINITELY = false;
export const MODEL_DISCOVERY_HISTORY_PRESERVED = true;

export const ADMIN_MODEL_STATUS_DYNAMIC = true;
export const CHAMPION_CHANGED = false;

// ============================================================================
// 2. Owner Normalization Map
// ============================================================================

export interface OwnerDescriptor {
  readonly ownerKey: string;
  readonly displayName: string;
  readonly isChineseOrigin: boolean;
}

export const KNOWN_OWNER_MAP: Readonly<Record<string, OwnerDescriptor>> = Object.freeze({
  openai: { ownerKey: "openai", displayName: "OpenAI", isChineseOrigin: false },
  anthropic: { ownerKey: "anthropic", displayName: "Anthropic", isChineseOrigin: false },
  google: { ownerKey: "google", displayName: "Google / Gemini", isChineseOrigin: false },
  mistral: { ownerKey: "mistral", displayName: "Mistral", isChineseOrigin: false },
  alibaba: { ownerKey: "alibaba_qwen", displayName: "Alibaba / Qwen", isChineseOrigin: true },
  deepseek: { ownerKey: "deepseek", displayName: "DeepSeek", isChineseOrigin: true },
  minimax: { ownerKey: "minimax", displayName: "MiniMax", isChineseOrigin: true },
  moonshotai: { ownerKey: "moonshot", displayName: "Moonshot / Kimi", isChineseOrigin: true },
  moonshot: { ownerKey: "moonshot", displayName: "Moonshot / Kimi", isChineseOrigin: true },
  zai: { ownerKey: "zai", displayName: "Z.AI / GLM", isChineseOrigin: true },
  spacexai: { ownerKey: "xai", displayName: "xAI", isChineseOrigin: false },
  xai: { ownerKey: "xai", displayName: "xAI", isChineseOrigin: false },
  cohere: { ownerKey: "cohere", displayName: "Cohere", isChineseOrigin: false },
});

// ============================================================================
// 3. Discovered Model Entry Schema
// ============================================================================

export interface DiscoveredModelEntry {
  readonly modelId: string;
  readonly gatewaySlug: string;
  readonly displayName: string;
  readonly ownerKey: string;
  readonly ownerDisplayName: string;
  readonly isChineseOrigin: boolean;
  readonly type: string;
  readonly isTextCapable: boolean;
  readonly inputModalities: readonly string[];
  readonly outputModalities: readonly string[];
  readonly contextWindow: number;
  readonly maxTokens: number;
  readonly inputCostUsdPer1M: number;
  readonly outputCostUsdPer1M: number;
  readonly zdr: string;
  readonly noTraining: string;
  readonly tags: readonly string[];
  readonly supportedSpecifications: readonly string[];
  readonly approvedInferenceProviders: readonly string[];
  readonly discoveryStatus: ModelDiscoveryStatus;
  readonly gatewayAdvertised: boolean;
  readonly directConfigured: boolean;
  readonly canaryVerified: boolean;
}

export type ModelEligibilityOutcome =
  | "ELIGIBLE"
  | "REJECT_COUNTRY"
  | "REJECT_PRIVACY"
  | "REJECT_CAPABILITY"
  | "REJECT_TRANSPORT"
  | "REJECT_HEALTH"
  | "REJECT_EVIDENCE"
  | "RETIRED_UNAVAILABLE";

export interface ModelEvaluationDetail {
  readonly modelId: string;
  readonly ownerKey: string;
  readonly outcome: ModelEligibilityOutcome;
  readonly reasonCode: string;
  readonly explanation: string;
  readonly isSelectableInUi: boolean;
  readonly uiStatus: string;
}

// ============================================================================
// 4. Dynamic Universe In-Memory Store & Discovery
// ============================================================================

let cachedDiscoveredModels: DiscoveredModelEntry[] | null = null;
const dynamicRegisteredModels: DiscoveredModelEntry[] = [];
const retiredModelIds: Set<string> = new Set();

function normalizeOwner(rawPrefix: string): OwnerDescriptor {
  const normalized = rawPrefix.toLowerCase();
  if (KNOWN_OWNER_MAP[normalized]) {
    return KNOWN_OWNER_MAP[normalized];
  }
  return {
    ownerKey: normalized,
    displayName: rawPrefix.charAt(0).toUpperCase() + rawPrefix.slice(1),
    isChineseOrigin: false,
  };
}

function normalizeProvidersForModel(ownerKey: string, slug: string): readonly string[] {
  // Derive compatible inference providers from owner and slug
  switch (ownerKey) {
    case "openai":
      return ["openai", "azure"];
    case "anthropic":
      return ["anthropic", "aws", "vertex"];
    case "google":
      return ["google", "vertex"];
    case "mistral":
      return ["mistral", "azure", "aws"];
    case "alibaba_qwen":
      return ["alibaba", "deepinfra", "together", "fireworks"];
    case "deepseek":
      return ["deepseek", "together", "fireworks", "deepinfra"];
    case "minimax":
      return ["minimax", "together"];
    case "moonshot":
      return ["moonshotai", "together"];
    case "zai":
      return ["zai", "together"];
    case "xai":
      return ["xai"];
    case "cohere":
      return ["cohere", "aws", "azure"];
    default:
      return [slug.split("/")[0] || "custom"];
  }
}

interface RawGatewayModel {
  readonly id: string;
  readonly name?: string;
  readonly type?: string;
  readonly modalities?: {
    readonly input?: readonly string[];
    readonly output?: readonly string[];
  };
  readonly pricing?: {
    readonly input?: string;
    readonly output?: string;
  };
  readonly context_window?: number;
  readonly max_tokens?: number;
  readonly zdr?: string;
  readonly no_training?: string;
  readonly tags?: readonly string[];
  readonly supported_specifications?: readonly string[];
}

export function loadDiscoveredGatewayModels(): readonly DiscoveredModelEntry[] {
  if (cachedDiscoveredModels && dynamicRegisteredModels.length === 0) {
    return cachedDiscoveredModels;
  }

  const rawData: readonly RawGatewayModel[] =
    (gatewayCatalogSnapshot as { data?: readonly RawGatewayModel[] }).data || [];

  const discovered: DiscoveredModelEntry[] = [];

  for (const item of rawData) {
    const slug: string = item.id;
    const prefix: string = slug.includes("/") ? slug.split("/")[0] : "custom";
    const ownerInfo = normalizeOwner(prefix);

    const isText =
      item.type === "language" &&
      Array.isArray(item.modalities?.output) &&
      item.modalities.output.includes("text");

    const inputCostRaw = parseFloat(item.pricing?.input || "0");
    const outputCostRaw = parseFloat(item.pricing?.output || "0");
    const inputCostPer1M = Math.round(inputCostRaw * 1_000_000 * 100) / 100;
    const outputCostPer1M = Math.round(outputCostRaw * 1_000_000 * 100) / 100;

    const isGeminiLiveCertified =
      slug === "google/gemini-3.6-flash" || slug === "gemini-3.6-flash";

    const isRetired = retiredModelIds.has(slug);

    let discoveryStatus: ModelDiscoveryStatus = "GATEWAY_ADVERTISED";
    if (isRetired) {
      discoveryStatus = "RETIRED";
    } else if (isGeminiLiveCertified) {
      discoveryStatus = "CANARY_VERIFIED";
    }

    discovered.push({
      modelId: slug,
      gatewaySlug: slug,
      displayName: item.name || slug,
      ownerKey: ownerInfo.ownerKey,
      ownerDisplayName: ownerInfo.displayName,
      isChineseOrigin: ownerInfo.isChineseOrigin,
      type: item.type || "unknown",
      isTextCapable: isText,
      inputModalities: item.modalities?.input || ["text"],
      outputModalities: item.modalities?.output || ["text"],
      contextWindow: item.context_window || 0,
      maxTokens: item.max_tokens || 0,
      inputCostUsdPer1M: inputCostPer1M,
      outputCostUsdPer1M: outputCostPer1M,
      zdr: item.zdr || "none",
      noTraining: item.no_training || "none",
      tags: item.tags || [],
      supportedSpecifications: item.supported_specifications || [],
      approvedInferenceProviders: normalizeProvidersForModel(ownerInfo.ownerKey, slug),
      discoveryStatus,
      gatewayAdvertised: true,
      directConfigured: isGeminiLiveCertified,
      canaryVerified: isGeminiLiveCertified,
    });
  }

  // Append dynamically registered future models
  for (const dyn of dynamicRegisteredModels) {
    if (!discovered.some((d) => d.modelId === dyn.modelId)) {
      discovered.push(dyn);
    }
  }

  cachedDiscoveredModels = discovered;
  return discovered;
}

// ============================================================================
// 5. Dynamic Onboarding Without Router Code Changes
// ============================================================================

export function registerDynamicDiscoveredModel(
  model: Omit<DiscoveredModelEntry, "discoveryStatus"> & { discoveryStatus?: ModelDiscoveryStatus }
): DiscoveredModelEntry {
  const fullModel: DiscoveredModelEntry = {
    ...model,
    discoveryStatus: model.discoveryStatus || "GATEWAY_ADVERTISED",
  };
  dynamicRegisteredModels.push(fullModel);
  cachedDiscoveredModels = null; // Invalidate cache
  return fullModel;
}

export function clearDynamicRegisteredModels(): void {
  dynamicRegisteredModels.length = 0;
  cachedDiscoveredModels = null;
}

// ============================================================================
// 6. Model Retirement & Catalog Refresh Governance
// ============================================================================

export function retireDiscoveredModel(modelId: string): void {
  retiredModelIds.add(modelId);
  cachedDiscoveredModels = null;
}

export function refreshGatewayModelCatalog(
  newCatalogSlugs: readonly string[]
): { retiredCount: number; activeCount: number } {
  const current = loadDiscoveredGatewayModels();
  const newSet = new Set(newCatalogSlugs);
  let retired = 0;

  for (const m of current) {
    if (!newSet.has(m.gatewaySlug) && m.modelId !== "google/gemini-3.6-flash") {
      retiredModelIds.add(m.modelId);
      retired++;
    }
  }

  cachedDiscoveredModels = null;
  return {
    retiredCount: retired,
    activeCount: newCatalogSlugs.length,
  };
}

// ============================================================================
// 7. Dynamic Model Eligibility Evaluation Engine (No Black Box)
// ============================================================================

export interface EvaluationOptions {
  readonly countryCode?: string;
  readonly operation?: string;
  readonly dataClass?: string;
  readonly healthStatus?: "HEALTHY" | "DEGRADED" | "UNHEALTHY";
  readonly liveGatewayCertified?: boolean;
}

export function evaluateModelEligibility(
  model: DiscoveredModelEntry,
  options: EvaluationOptions = {}
): ModelEvaluationDetail {
  const country = (options.countryCode || "CL").toUpperCase();
  const dataClass = options.dataClass || LIVE_CERTIFICATION_DATA_CLASS;
  const health = options.healthStatus || "HEALTHY";
  const liveGatewayCertified = options.liveGatewayCertified ?? false;

  // 1. Retirement Check
  if (model.discoveryStatus === "RETIRED" || model.discoveryStatus === "UNAVAILABLE") {
    return {
      modelId: model.modelId,
      ownerKey: model.ownerKey,
      outcome: "RETIRED_UNAVAILABLE",
      reasonCode: "MODEL_RETIRED",
      explanation: `El modelo '${model.displayName}' está retirado o no disponible en el catálogo de transporte.`,
      isSelectableInUi: false,
      uiStatus: "CATALOG_ONLY",
    };
  }

  // 2. Modality & Capability Check for text operations
  if (!model.isTextCapable) {
    return {
      modelId: model.modelId,
      ownerKey: model.ownerKey,
      outcome: "REJECT_CAPABILITY",
      reasonCode: "CAPABILITY_NON_TEXT_MODALITY",
      explanation: `El modelo '${model.displayName}' es de modalidad especializada (audio/imagen/video) y no satisface tareas de texto pedagógico.`,
      isSelectableInUi: false,
      uiStatus: "LIVE_INELIGIBLE_POLICY",
    };
  }

  // 3. Country Policy Gate
  if (country !== "CL") {
    return {
      modelId: model.modelId,
      ownerKey: model.ownerKey,
      outcome: "REJECT_COUNTRY",
      reasonCode: "COUNTRY_INACTIVE",
      explanation: `El país '${country}' no es un territorio con operaciones activas de Profe A+.`,
      isSelectableInUi: false,
      uiStatus: "BLOCKED_COUNTRY",
    };
  }

  // 4. Privacy Gate
  if (dataClass === "UNKNOWN_PRIVACY" || !dataClass) {
    return {
      modelId: model.modelId,
      ownerKey: model.ownerKey,
      outcome: "REJECT_PRIVACY",
      reasonCode: "UNKNOWN_PRIVACY_REJECTED",
      explanation: "Datos con clasificación de privacidad desconocida no son elegibles para ningún modelo.",
      isSelectableInUi: false,
      uiStatus: "BLOCKED_PRIVACY",
    };
  }

  if (dataClass === "SENSITIVE_STUDENT" && model.modelId !== "google/gemini-3.6-flash") {
    return {
      modelId: model.modelId,
      ownerKey: model.ownerKey,
      outcome: "REJECT_PRIVACY",
      reasonCode: "PRIVACY_SENSITIVE_STUDENT_UNVERIFIED",
      explanation: `El modelo '${model.displayName}' no cuenta con adenda de protección de datos estudiantiles sensibles bajo la jurisdicción de Chile.`,
      isSelectableInUi: false,
      uiStatus: "BLOCKED_PRIVACY",
    };
  }

  // 5. Health Check
  if (health === "UNHEALTHY") {
    return {
      modelId: model.modelId,
      ownerKey: model.ownerKey,
      outcome: "REJECT_HEALTH",
      reasonCode: "HEALTH_UNHEALTHY",
      explanation: `El modelo '${model.displayName}' presenta fallas de disponibilidad o degradación crítica de salud.`,
      isSelectableInUi: false,
      uiStatus: "UNHEALTHY",
    };
  }

  // 6. Transport & Live Certification Gate
  // Gemini 3.6 Flash is currently the ONLY certified live direct route in Staging
  const isDirectCertified =
    model.modelId === "google/gemini-3.6-flash" || model.modelId === "gemini-3.6-flash";

  if (isDirectCertified) {
    return {
      modelId: model.modelId,
      ownerKey: model.ownerKey,
      outcome: "ELIGIBLE",
      reasonCode: "SELECTED_BEST_ELIGIBLE",
      explanation: `Modelo certificado con transporte directo verificado para operaciones pedagógicas en Chile.`,
      isSelectableInUi: true,
      uiStatus: "LIVE_ELIGIBLE",
    };
  }

  if (liveGatewayCertified) {
    return {
      modelId: model.modelId,
      ownerKey: model.ownerKey,
      outcome: "ELIGIBLE",
      reasonCode: "GATEWAY_TRANSPORT_CERTIFIED",
      explanation: `Modelo certificado a través de Vercel AI Gateway con ruta de inferencia gobernada.`,
      isSelectableInUi: true,
      uiStatus: "LIVE_ELIGIBLE",
    };
  }

  // Default for discovered models awaiting live Gateway credentials/certification
  return {
    modelId: model.modelId,
    ownerKey: model.ownerKey,
    outcome: "REJECT_TRANSPORT",
    reasonCode: "TRANSPORT_UNVERIFIED_IN_STAGING",
    explanation: `El modelo '${model.displayName}' está anunciado en el catálogo de transporte pero carece de certificación en vivo o credenciales activas en este entorno.`,
    isSelectableInUi: false,
    uiStatus: "TRANSPORT_UNVERIFIED",
  };
}

// ============================================================================
// 8. Chile (CL) Country Universe Full Reconciliation
// ============================================================================

export interface OwnerUniverseSummary {
  readonly ownerDisplayName: string;
  readonly discoveredCount: number;
  readonly textCapableCount: number;
  readonly gatewayAdvertisedCount: number;
  readonly directConfiguredCount: number;
  readonly clEligibleCount: number;
  readonly clBlockedCount: number;
  readonly canaryVerifiedCount: number;
  readonly topRejectionReasons: readonly string[];
}

export interface ChileUniverseReconciliation {
  readonly countryCode: "CL";
  readonly discoveredModelCount: number;
  readonly textCapableModelCount: number;
  readonly liveEligibleModelCount: number;
  readonly rejectedModelCount: number;
  readonly rejectionReasonCounts: Readonly<Record<string, number>>;
  readonly totalEvaluatedCount: number;
  readonly unexplainedModelCount: number;
  readonly evaluations: readonly ModelEvaluationDetail[];
  readonly universeByOwner: Readonly<Record<string, OwnerUniverseSummary>>;
}

export function reconcileModelUniverseForChile(
  operation = "monthly_planning.generate_weeks",
  dataClass = LIVE_CERTIFICATION_DATA_CLASS
): ChileUniverseReconciliation {
  const models = loadDiscoveredGatewayModels();
  const evaluations: ModelEvaluationDetail[] = [];
  const rejectionCounts: Record<string, number> = {};

  const ownerAggregates: Record<
    string,
    {
      ownerDisplayName: string;
      discoveredCount: number;
      textCapableCount: number;
      gatewayAdvertisedCount: number;
      directConfiguredCount: number;
      clEligibleCount: number;
      clBlockedCount: number;
      canaryVerifiedCount: number;
      reasons: Record<string, number>;
    }
  > = {};

  let textCapable = 0;
  let eligible = 0;
  let rejected = 0;

  for (const m of models) {
    if (m.isTextCapable) textCapable++;

    const evalResult = evaluateModelEligibility(m, {
      countryCode: "CL",
      operation,
      dataClass,
    });

    evaluations.push(evalResult);

    if (evalResult.outcome === "ELIGIBLE") {
      eligible++;
    } else {
      rejected++;
      rejectionCounts[evalResult.outcome] = (rejectionCounts[evalResult.outcome] || 0) + 1;
    }

    if (!ownerAggregates[m.ownerKey]) {
      ownerAggregates[m.ownerKey] = {
        ownerDisplayName: m.ownerDisplayName,
        discoveredCount: 0,
        textCapableCount: 0,
        gatewayAdvertisedCount: 0,
        directConfiguredCount: 0,
        clEligibleCount: 0,
        clBlockedCount: 0,
        canaryVerifiedCount: 0,
        reasons: {},
      };
    }

    const agg = ownerAggregates[m.ownerKey];
    agg.discoveredCount++;
    if (m.isTextCapable) agg.textCapableCount++;
    if (m.gatewayAdvertised) agg.gatewayAdvertisedCount++;
    if (m.directConfigured) agg.directConfiguredCount++;
    if (m.canaryVerified) agg.canaryVerifiedCount++;

    if (evalResult.outcome === "ELIGIBLE") {
      agg.clEligibleCount++;
    } else {
      agg.clBlockedCount++;
      agg.reasons[evalResult.outcome] = (agg.reasons[evalResult.outcome] || 0) + 1;
    }
  }

  const universeByOwner: Record<string, OwnerUniverseSummary> = {};
  for (const [key, val] of Object.entries(ownerAggregates)) {
    const sortedReasons = Object.entries(val.reasons)
      .sort((a, b) => b[1] - a[1])
      .map(([code, count]) => `${code} (${count})`);

    universeByOwner[key] = {
      ownerDisplayName: val.ownerDisplayName,
      discoveredCount: val.discoveredCount,
      textCapableCount: val.textCapableCount,
      gatewayAdvertisedCount: val.gatewayAdvertisedCount,
      directConfiguredCount: val.directConfiguredCount,
      clEligibleCount: val.clEligibleCount,
      clBlockedCount: val.clBlockedCount,
      canaryVerifiedCount: val.canaryVerifiedCount,
      topRejectionReasons: sortedReasons,
    };
  }

  return Object.freeze({
    countryCode: "CL",
    discoveredModelCount: models.length,
    textCapableModelCount: textCapable,
    liveEligibleModelCount: eligible,
    rejectedModelCount: rejected,
    rejectionReasonCounts: Object.freeze(rejectionCounts),
    totalEvaluatedCount: evaluations.length,
    unexplainedModelCount: models.length - evaluations.length,
    evaluations: Object.freeze(evaluations),
    universeByOwner: Object.freeze(universeByOwner),
  });
}

// ============================================================================
// 9. Vercel AI Gateway Safety & Authority Boundary Invariants
// ============================================================================

export interface GatewayInvariantsCheckResult {
  readonly isValid: boolean;
  readonly violations: readonly string[];
}

export function validateGatewayRoutingInvariants(request: {
  readonly requestedModel: string;
  readonly executedModel?: string;
  readonly providerOptions?: {
    readonly gateway?: {
      readonly only?: readonly string[];
      readonly order?: readonly string[];
    };
  };
  readonly executedProvider?: string;
  readonly approvedProviders?: readonly string[];
}): GatewayInvariantsCheckResult {
  const violations: string[] = [];

  // 1. Same-model invariant
  if (request.executedModel && request.requestedModel !== request.executedModel) {
    violations.push(
      `Cross-model fallback detected: requested '${request.requestedModel}' but executed '${request.executedModel}'. Gateway cannot alter model choice.`
    );
  }

  // 2. Hard provider allowlist 'only' required
  const gatewayOptions = request.providerOptions?.gateway;
  if (!gatewayOptions || !gatewayOptions.only || gatewayOptions.only.length === 0) {
    violations.push("Gateway providerOptions.gateway.only hard allowlist is required for governed routes.");
  }

  // 3. 'order' without 'only' is unacceptable
  if (gatewayOptions?.order && gatewayOptions.order.length > 0) {
    if (!gatewayOptions.only || gatewayOptions.only.length === 0) {
      violations.push("Gateway 'order' without explicit 'only' allowlist restriction is unacceptable.");
    }
  }

  // 4. Executed provider in allowlist
  if (request.executedProvider && gatewayOptions?.only) {
    if (!gatewayOptions.only.includes(request.executedProvider)) {
      violations.push(
        `Executed provider '${request.executedProvider}' is not in approved 'only' allowlist [${gatewayOptions.only.join(
          ", "
        )}].`
      );
    }
  }

  return {
    isValid: violations.length === 0,
    violations: Object.freeze(violations),
  };
}

// ============================================================================
// 10. AI Gateway Auth Preflight (Zero Secret Value Printed)
// ============================================================================

export const GATEWAY_API_KEY_ALIASES = [
  "AI_GATEWAY_API_KEY",
  "VERCEL_AI_GATEWAY_API_KEY",
  "AI_GATEWAY_KEY",
  "VERCEL_AI_GATEWAY_KEY",
  "AI_GATEWAY_TOKEN",
] as const;

export const AUTH_PRECEDENCE_ORDER = "AI_GATEWAY_API_KEY -> VERCEL_OIDC_TOKEN -> FAIL_CLOSED" as const;

export interface GatewayAuthResolution {
  readonly authPresent: boolean;
  readonly authType: "API_KEY" | "OIDC_TOKEN" | "NONE";
  readonly canAttemptLiveInference: boolean;
  readonly statusMessage: string;
  readonly token: string | null;
}

export function resolveGatewayAuthToken(): GatewayAuthResolution {
  // Orden documentado de alias (el primero con valor no vacio gana). Un alias en blanco
  // no debe enmascarar a uno valido posterior.
  const apiKey = GATEWAY_API_KEY_ALIASES.map((name) => process.env[name]?.trim()).find(
    (v): v is string => Boolean(v && v.length > 0),
  );
  if (apiKey && apiKey.trim().length > 0) {
    return {
      authPresent: true,
      authType: "API_KEY",
      canAttemptLiveInference: true,
      statusMessage: "AI Gateway API key configured in environment.",
      token: apiKey.trim(),
    };
  }

  const oidcToken = process.env.VERCEL_OIDC_TOKEN;
  if (oidcToken && oidcToken.trim().length > 0) {
    return {
      authPresent: true,
      authType: "OIDC_TOKEN",
      canAttemptLiveInference: true,
      statusMessage: "Vercel platform OIDC token available in deployment runtime.",
      token: oidcToken.trim(),
    };
  }

  return {
    authPresent: false,
    authType: "NONE",
    canAttemptLiveInference: false,
    statusMessage: "Neither AI_GATEWAY_API_KEY nor VERCEL_OIDC_TOKEN configured. Real inference calls must halt.",
    token: null,
  };
}

export interface GatewayAuthPreflightResult {
  readonly authPresent: boolean;
  readonly authType: "API_KEY" | "OIDC_TOKEN" | "NONE";
  readonly canAttemptLiveInference: boolean;
  readonly statusMessage: string;
}

export function checkGatewayAuthPreflight(): GatewayAuthPreflightResult {
  const resolution = resolveGatewayAuthToken();
  return {
    authPresent: resolution.authPresent,
    authType: resolution.authType,
    canAttemptLiveInference: resolution.canAttemptLiveInference,
    statusMessage: resolution.statusMessage,
  };
}
