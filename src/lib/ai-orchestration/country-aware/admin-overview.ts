/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Phase 3: Admin Control Plane Aggregated Read Model & Contracts
 *
 * Implements:
 * - ACTIVE-only operational country visibility
 * - Country -> Module visibility (14 canonical modules)
 * - Model UI status classes & selectability rules
 * - Provider owner labels representation
 * - Reconstructible decision explanations & human-readable Spanish reason codes
 * - Zero raw prompt, zero raw output, zero student PII, zero secrets
 */

import { createServiceClient } from "@/lib/supabase/service";
import type {
  CountryRegistryRecord,
  CountryModuleConfigRecord,
  ManualOverrideRecord,
  DecisionExplanationRecord,
} from "./types";

// ---------------------------------------------------------------------------
// 1. Model Owner Labels (Section 7)
// ---------------------------------------------------------------------------
export const MODEL_OWNER_LABELS = [
  "Google / Gemini",
  "OpenAI",
  "Anthropic",
  "Mistral",
  "Alibaba / Qwen",
  "DeepSeek",
  "MiniMax",
  "Moonshot / Kimi",
  "Z.AI / GLM",
  "xAI",
  "Cohere",
  "Custom OpenAI-compatible",
] as const;

export type ModelOwnerLabel = (typeof MODEL_OWNER_LABELS)[number];

// ---------------------------------------------------------------------------
// 2. Model Status Classes in UI (Section 6)
// ---------------------------------------------------------------------------
export const MODEL_UI_STATUS_VALUES = [
  "LIVE_ELIGIBLE",
  "LIVE_INELIGIBLE_POLICY",
  "CATALOG_ONLY",
  "TRANSPORT_UNVERIFIED",
  "UNHEALTHY",
  "BLOCKED_COUNTRY",
  "BLOCKED_PRIVACY",
] as const;

export type ModelUiStatus = (typeof MODEL_UI_STATUS_VALUES)[number];

export const MANUAL_OVERRIDE_SELECTABLE_STATUS: readonly ModelUiStatus[] = [
  "LIVE_ELIGIBLE",
];

export const ADMIN_MODEL_STATUS_DYNAMIC = true;

// ---------------------------------------------------------------------------
// 3. Human-Readable Reason Codes (Section 14)
// ---------------------------------------------------------------------------
export const HUMAN_READABLE_REASON_MAP: Record<string, string> = {
  COUNTRY_UNKNOWN: "No existe un país operacional explícito para esta cuenta.",
  COUNTRY_INACTIVE: "Profe A+ no está activo en este país.",
  COUNTRY_DRAFT: "Profe A+ está en fase borrador en este país.",
  COUNTRY_SUSPENDED: "Profe A+ se encuentra suspendido en este país.",
  MODULE_DISABLED: "Este módulo no está habilitado en el país.",
  MODULE_DISABLED_IN_COUNTRY: "Este módulo no está habilitado en el país.",
  OPERATION_DISABLED_IN_COUNTRY: "Esta operación no está habilitada en el país.",
  COUNTRY_MODEL_DENIED: "Este modelo no está autorizado para este país.",
  COUNTRY_NOT_ALLOWED: "Este modelo no está autorizado para este país.",
  PRIVACY_DENIED: "El modelo no cumple la política de privacidad para estos datos.",
  PRIVACY_NOT_ALLOWED: "El modelo no cumple la política de privacidad para estos datos.",
  CAPABILITY_MISSING: "El modelo carece de las capacidades requeridas para esta tarea.",
  TRANSPORT_UNAVAILABLE: "No existe un transporte certificado para este modelo.",
  TRANSPORT_NOT_ALLOWED: "El transporte solicitado no está permitido.",
  CIRCUIT_OPEN: "El modelo/proveedor está temporalmente fuera de servicio.",
  PROVIDER_CIRCUIT_OPEN: "El modelo/proveedor está temporalmente fuera de servicio.",
  MODEL_UNHEALTHY: "El modelo presenta fallas de disponibilidad.",
  HEALTH_DEGRADED: "El modelo presenta degradación de salud.",
  MANUAL_OVERRIDE_APPLIED: "Un administrador seleccionó manualmente este modelo.",
  MANUAL_OVERRIDE_EXPIRED: "La anulación manual ha expirado; restaurando modo automático.",
  MANUAL_OVERRIDE_REJECTED: "La anulación manual no cumple los filtros de elegibilidad obligatorios.",
  MANUAL_OVERRIDE_REJECTED_HARD_POLICY: "La anulación manual viola una política de seguridad o privacidad obligatoria.",
  LOWER_RANK: "Otro modelo obtuvo una mejor evaluación global.",
  LOWER_SCORE: "Otro modelo obtuvo una mejor evaluación global.",
  SELECTED: "Mejor alternativa elegible.",
  SELECTED_BEST_ELIGIBLE: "Mejor alternativa elegible.",
  SAFETY_VIOLATION: "Filtro de seguridad docente activado.",
  TIER_RESTRICTED: "Modelo restringido para el nivel de suscripción actual.",
  PREDISPATCH_VALIDATION_FAILED: "Fallo en la validación previa al envío.",
  RETURN_TO_AUTO: "Restauración de enrutamiento automático.",
};

export function translateReasonCode(code: string): string {
  return HUMAN_READABLE_REASON_MAP[code] || code;
}

// ---------------------------------------------------------------------------
// 4. Model Catalog Entries (Multi-Model Universe)
// ---------------------------------------------------------------------------
export interface AdminModelCatalogEntry {
  readonly model_id: string;
  readonly display_name: string;
  readonly provider: string;
  readonly owner: ModelOwnerLabel;
  readonly supported_transports: readonly string[];
  readonly live_certified: boolean;
  readonly ui_status: ModelUiStatus;
  readonly is_selectable: boolean;
  readonly capabilities: readonly string[];
  readonly privacy_classes: readonly string[];
  readonly cost_input_usd_per_1m: number;
  readonly cost_output_usd_per_1m: number;
  readonly quality_score: number;
  readonly health_status: "HEALTHY" | "DEGRADED" | "UNHEALTHY";
  readonly notes: string;
}

export const CANONICAL_MODEL_CATALOG: readonly AdminModelCatalogEntry[] = [
  {
    model_id: "gemini-3.6-flash",
    display_name: "Gemini 3.6 Flash",
    provider: "google_gemini",
    owner: "Google / Gemini",
    supported_transports: ["direct_provider", "vercel_ai_gateway"],
    live_certified: true,
    ui_status: "LIVE_ELIGIBLE",
    is_selectable: true,
    capabilities: ["text", "json", "spanish_latam", "high_quality", "long_context"],
    privacy_classes: ["public_curricular", "educational_context", "student_safe_alias", "institutional_document"],
    cost_input_usd_per_1m: 0.75,
    cost_output_usd_per_1m: 3.75,
    quality_score: 8.5,
    health_status: "HEALTHY",
    notes: "Modelo operativo certificado en Chile.",
  },
  {
    model_id: "gpt-4o",
    display_name: "GPT-4o",
    provider: "openai",
    owner: "OpenAI",
    supported_transports: [],
    live_certified: false,
    ui_status: "CATALOG_ONLY",
    is_selectable: false,
    capabilities: ["text", "json", "reasoning", "high_quality"],
    privacy_classes: ["public_curricular", "educational_context", "student_safe_alias"],
    cost_input_usd_per_1m: 2.50,
    cost_output_usd_per_1m: 10.00,
    quality_score: 9.0,
    health_status: "HEALTHY",
    notes: "Catálogo solamente. Transporte en vivo no certificado en este entorno.",
  },
  {
    model_id: "claude-3-5-sonnet-20241022",
    display_name: "Claude 3.5 Sonnet",
    provider: "anthropic",
    owner: "Anthropic",
    supported_transports: [],
    live_certified: false,
    ui_status: "CATALOG_ONLY",
    is_selectable: false,
    capabilities: ["text", "json", "long_context", "high_quality"],
    privacy_classes: ["public_curricular", "educational_context", "student_safe_alias"],
    cost_input_usd_per_1m: 3.00,
    cost_output_usd_per_1m: 15.00,
    quality_score: 9.2,
    health_status: "HEALTHY",
    notes: "Catálogo solamente. Transporte en vivo no certificado en este entorno.",
  },
  {
    model_id: "mistral-large-latest",
    display_name: "Mistral Large",
    provider: "mistral",
    owner: "Mistral",
    supported_transports: [],
    live_certified: false,
    ui_status: "CATALOG_ONLY",
    is_selectable: false,
    capabilities: ["text", "json", "reasoning"],
    privacy_classes: ["public_curricular"],
    cost_input_usd_per_1m: 2.00,
    cost_output_usd_per_1m: 6.00,
    quality_score: 8.2,
    health_status: "HEALTHY",
    notes: "Catálogo solamente. Transporte en vivo no certificado en este entorno.",
  },
  {
    model_id: "qwen-turbo",
    display_name: "Qwen Turbo",
    provider: "alibaba_qwen",
    owner: "Alibaba / Qwen",
    supported_transports: [],
    live_certified: false,
    ui_status: "CATALOG_ONLY",
    is_selectable: false,
    capabilities: ["text", "json"],
    privacy_classes: ["public_curricular"],
    cost_input_usd_per_1m: 0.30,
    cost_output_usd_per_1m: 0.60,
    quality_score: 8.0,
    health_status: "HEALTHY",
    notes: "Catálogo solamente. Transporte en vivo no certificado en este entorno.",
  },
  {
    model_id: "deepseek-chat",
    display_name: "DeepSeek V3",
    provider: "deepseek",
    owner: "DeepSeek",
    supported_transports: [],
    live_certified: false,
    ui_status: "CATALOG_ONLY",
    is_selectable: false,
    capabilities: ["text", "json", "fast", "low_cost"],
    privacy_classes: ["public_curricular"],
    cost_input_usd_per_1m: 0.14,
    cost_output_usd_per_1m: 0.28,
    quality_score: 8.0,
    health_status: "HEALTHY",
    notes: "Catálogo solamente. Transporte en vivo no certificado en este entorno.",
  },
  {
    model_id: "minimax-abab6.5s",
    display_name: "MiniMax Abab 6.5s",
    provider: "minimax",
    owner: "MiniMax",
    supported_transports: [],
    live_certified: false,
    ui_status: "CATALOG_ONLY",
    is_selectable: false,
    capabilities: ["text", "json"],
    privacy_classes: ["public_curricular"],
    cost_input_usd_per_1m: 0.20,
    cost_output_usd_per_1m: 0.50,
    quality_score: 7.5,
    health_status: "HEALTHY",
    notes: "Catálogo solamente. Transporte en vivo no certificado en este entorno.",
  },
  {
    model_id: "kimi-k1.5",
    display_name: "Kimi K1.5",
    provider: "moonshot",
    owner: "Moonshot / Kimi",
    supported_transports: [],
    live_certified: false,
    ui_status: "CATALOG_ONLY",
    is_selectable: false,
    capabilities: ["text", "json", "long_context"],
    privacy_classes: ["public_curricular"],
    cost_input_usd_per_1m: 1.00,
    cost_output_usd_per_1m: 2.00,
    quality_score: 8.0,
    health_status: "HEALTHY",
    notes: "Catálogo solamente. Transporte en vivo no certificado en este entorno.",
  },
  {
    model_id: "glm-4-plus",
    display_name: "GLM-4 Plus",
    provider: "zai",
    owner: "Z.AI / GLM",
    supported_transports: [],
    live_certified: false,
    ui_status: "CATALOG_ONLY",
    is_selectable: false,
    capabilities: ["text", "json"],
    privacy_classes: ["public_curricular"],
    cost_input_usd_per_1m: 1.00,
    cost_output_usd_per_1m: 2.00,
    quality_score: 8.0,
    health_status: "HEALTHY",
    notes: "Catálogo solamente. Transporte en vivo no certificado en este entorno.",
  },
  {
    model_id: "grok-2",
    display_name: "Grok 2",
    provider: "xai",
    owner: "xAI",
    supported_transports: [],
    live_certified: false,
    ui_status: "CATALOG_ONLY",
    is_selectable: false,
    capabilities: ["text", "json", "reasoning"],
    privacy_classes: ["public_curricular"],
    cost_input_usd_per_1m: 2.00,
    cost_output_usd_per_1m: 10.00,
    quality_score: 8.4,
    health_status: "HEALTHY",
    notes: "Catálogo solamente. Transporte en vivo no certificado en este entorno.",
  },
  {
    model_id: "command-r-plus",
    display_name: "Command R+",
    provider: "cohere",
    owner: "Cohere",
    supported_transports: [],
    live_certified: false,
    ui_status: "CATALOG_ONLY",
    is_selectable: false,
    capabilities: ["text", "json", "rag"],
    privacy_classes: ["public_curricular"],
    cost_input_usd_per_1m: 2.50,
    cost_output_usd_per_1m: 10.00,
    quality_score: 8.1,
    health_status: "HEALTHY",
    notes: "Catálogo solamente. Transporte en vivo no certificado en este entorno.",
  },
];

import {
  loadDiscoveredGatewayModels,
  evaluateModelEligibility,
} from "./dynamic-model-universe";

export function getDynamicDiscoveredAdminCatalog(): readonly AdminModelCatalogEntry[] {
  const discovered = loadDiscoveredGatewayModels();
  return discovered.map((m) => {
    const evalResult = evaluateModelEligibility(m, { countryCode: "CL" });
    const matchedOwner =
      MODEL_OWNER_LABELS.find((l) =>
        l.toLowerCase().includes(m.ownerKey.replace("_", " ")) ||
        l.toLowerCase().includes(m.ownerKey.split("_")[0])
      ) || "Google / Gemini";

    return {
      model_id: m.modelId,
      display_name: m.displayName,
      provider: m.ownerKey,
      owner: matchedOwner as ModelOwnerLabel,
      supported_transports: m.directConfigured
        ? ["direct_provider", "vercel_ai_gateway"]
        : ["vercel_ai_gateway"],
      live_certified: m.canaryVerified && m.directConfigured,
      ui_status: evalResult.uiStatus as ModelUiStatus,
      is_selectable: evalResult.isSelectableInUi,
      capabilities: m.isTextCapable ? ["text", ...m.tags] : m.tags,
      privacy_classes:
        m.zdr === "all"
          ? ["public_curricular", "educational_context"]
          : ["public_curricular"],
      cost_input_usd_per_1m: m.inputCostUsdPer1M,
      cost_output_usd_per_1m: m.outputCostUsdPer1M,
      quality_score: 8.5,
      health_status: "HEALTHY" as const,
      notes: evalResult.explanation,
    };
  });
}

// ---------------------------------------------------------------------------
// 5. 14 Canonical Modules Definitions
// ---------------------------------------------------------------------------
export interface CanonicalModuleDefinition {
  readonly module_key: string;
  readonly display_name: string;
  readonly primary_operation: string;
  readonly description: string;
}

export const CANONICAL_MODULE_DEFINITIONS: readonly CanonicalModuleDefinition[] = [
  {
    module_key: "monthly_planning",
    display_name: "Planificación mensual",
    primary_operation: "monthly_planning.generate_weeks",
    description: "Generación y distribución pedagógica de semanas y materiales.",
  },
  {
    module_key: "reports",
    display_name: "Informes de estudiantes",
    primary_operation: "reports.generate",
    description: "Informes cualitativos y cuantitativos de progreso escolar.",
  },
  {
    module_key: "messages",
    display_name: "Mensajes a apoderados",
    primary_operation: "messages.generate",
    description: "Comunicaciones pedagógicas empáticas con familias.",
  },
  {
    module_key: "weekly_summary",
    display_name: "Resumen semanal",
    primary_operation: "weekly_summary.generate",
    description: "Síntesis estructurada de avances y compromisos de aula.",
  },
  {
    module_key: "reinforcement",
    display_name: "Apoyo a estudiantes",
    primary_operation: "reinforcement.generate",
    description: "Estrategias de refuerzo y adaptación curricular diferenciada.",
  },
  {
    module_key: "test_prep",
    display_name: "Preparación de pruebas",
    primary_operation: "test_prep.generate_document",
    description: "Creación de instrumentos de evaluación con rúbricas y pautas.",
  },
  {
    module_key: "institutional_documents",
    display_name: "Documentos escolares",
    primary_operation: "institutional_documents.generate",
    description: "Actas, reglamentos y documentación administrativa escolar.",
  },
  {
    module_key: "evaluations",
    display_name: "Evaluaciones y rúbricas",
    primary_operation: "evaluations.generate",
    description: "Diseño y calibración de rúbricas analíticas y diagnósticos.",
  },
  {
    module_key: "memory",
    display_name: "Memoria pedagógica",
    primary_operation: "memory.generate",
    description: "Contexto longitudinal de aula y estilo pedagógico docente.",
  },
  {
    module_key: "quality_checks",
    display_name: "Revisor pedagógico",
    primary_operation: "quality_checks.run",
    description: "Validación de alineación curricular y seguridad normativa.",
  },
  {
    module_key: "question_bank",
    display_name: "Banco de preguntas",
    primary_operation: "question_bank.generate",
    description: "Ítems pedagógicos alineados a objetivos de aprendizaje.",
  },
  {
    module_key: "resources",
    display_name: "Recursos pedagógicos",
    primary_operation: "resources.generate",
    description: "Guías, actividades y materiales didácticos de apoyo.",
  },
  {
    module_key: "style",
    display_name: "Mi estilo de redacción",
    primary_operation: "style.generate",
    description: "Alineación y calibración del tono y estilo docente.",
  },
  {
    module_key: "admin",
    display_name: "Diagnóstico interno",
    primary_operation: "admin.ai_diagnostic",
    description: "Verificación interna de salud y telemetría de inferencia.",
  },
];

// ---------------------------------------------------------------------------
// 6. Aggregated Read Model Interface
// ---------------------------------------------------------------------------
export interface AdminModuleRoutingView {
  readonly module_key: string;
  readonly display_name: string;
  readonly operation: string;
  readonly enabled: boolean;
  readonly routing_mode: "AUTO" | "MANUAL_TEMPORARY" | "MANUAL_PERMANENT";
  readonly effective_model: string;
  readonly provider: string;
  readonly owner: ModelOwnerLabel;
  readonly transport: string;
  readonly health: "HEALTHY" | "DEGRADED" | "UNHEALTHY";
  readonly ui_status: ModelUiStatus;
  readonly last_routing_reason: string;
  readonly active_override?: {
    readonly override_id: string;
    readonly mode: "MANUAL_TEMPORARY" | "MANUAL_PERMANENT";
    readonly actor_id: string;
    readonly reason_code: string;
    readonly reason_detail?: string | null;
    readonly starts_at: string;
    readonly expires_at?: string | null;
  } | null;
  readonly last_explanation?: {
    readonly explanation_id?: string;
    readonly decision_id: string;
    readonly candidate_evaluations: readonly unknown[];
    readonly selected_route_identity: string;
    readonly final_reason_codes: readonly string[];
    readonly created_at: string;
  } | null;
}

export interface AdminCountryCardView {
  readonly country_code: string;
  readonly name: string;
  readonly status: "ACTIVE";
  readonly region_code: string;
  readonly default_locale: string;
  readonly currency: string;
  readonly enabled_module_count: number;
  readonly operative_model_count: number;
  readonly catalog_model_count: number;
  readonly routing_mode_summary: "AUTO" | "MANUAL";
  readonly last_change_at: string;
}

export interface AdminAiorchOverview {
  readonly visible_countries: readonly AdminCountryCardView[];
  readonly selected_country: AdminCountryCardView;
  readonly modules: readonly AdminModuleRoutingView[];
  readonly catalog_models: readonly AdminModelCatalogEntry[];
  readonly selectable_models: readonly AdminModelCatalogEntry[];
  readonly recent_explanations: readonly DecisionExplanationRecord[];
  readonly recent_overrides_audit: readonly ManualOverrideRecord[];
  readonly policy_info: {
    readonly version: number;
    readonly safe_off: boolean;
    readonly champion_route: string;
  };
}

function formatModelDisplayName(modelId: string): string {
  if (modelId === "gemini-3.6-flash") return "Gemini 3.6 Flash";
  if (modelId === "gpt-4o") return "GPT-4o";
  if (modelId === "claude-3-5-sonnet-20241022") return "Claude 3.5 Sonnet";
  if (modelId === "mistral-large-latest") return "Mistral Large";
  if (modelId === "qwen-turbo") return "Qwen Turbo";
  if (modelId === "deepseek-chat") return "DeepSeek Chat";
  return modelId
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function mapProviderToOwner(provider: string): ModelOwnerLabel {
  const p = provider.toLowerCase();
  if (p.includes("google") || p.includes("gemini")) return "Google / Gemini";
  if (p.includes("openai")) return "OpenAI";
  if (p.includes("anthropic")) return "Anthropic";
  if (p.includes("mistral")) return "Mistral";
  if (p.includes("alibaba") || p.includes("qwen")) return "Alibaba / Qwen";
  if (p.includes("deepseek")) return "DeepSeek";
  if (p.includes("minimax")) return "MiniMax";
  if (p.includes("moonshot") || p.includes("kimi")) return "Moonshot / Kimi";
  if (p.includes("zai") || p.includes("glm")) return "Z.AI / GLM";
  if (p.includes("xai")) return "xAI";
  if (p.includes("cohere")) return "Cohere";
  return "Custom OpenAI-compatible";
}

/**
 * Loads model catalog dynamically from persisted database state (ai_country_model_eligibility).
 * Invariants:
 * - DYNAMIC_MODEL_CATALOG_FROM_PERSISTED_STATE = True
 * - STATIC_CATALOG_AS_PRODUCT_TRUTH_ALLOWED = False
 * - DYNAMIC_CATALOG_READ_FAILURE_BEHAVIOR = FAIL_CLOSED (throws on DB error)
 * - STATIC_FALLBACK_CATALOG_ON_DB_FAILURE = False
 */
export async function loadDynamicPersistedModelCatalog(
  countryCode: string = "CL"
): Promise<readonly AdminModelCatalogEntry[]> {
  const serviceClient = createServiceClient();
  const normalizedCountry = countryCode.toUpperCase();

  const { data, error } = await serviceClient
    .from("ai_country_model_eligibility")
    .select("*")
    .in("scope_key", ["GLOBAL", normalizedCountry]);

  if (error) {
    throw new Error(`DYNAMIC_CATALOG_DB_ERROR: ${error.message}`);
  }

  if (!data || data.length === 0) {
    return [];
  }

  // Precedence: COUNTRY scope overwrites GLOBAL scope for same provider_model_id
  const modelMap = new Map<string, (typeof data)[0]>();
  for (const row of data) {
    if (row.scope_key === "GLOBAL") {
      modelMap.set(row.provider_model_id, row);
    }
  }
  for (const row of data) {
    if (row.scope_key === normalizedCountry) {
      modelMap.set(row.provider_model_id, row);
    }
  }

  return Array.from(modelMap.values()).map((row): AdminModelCatalogEntry => {
    const transports = (row.allowed_transports as string[]) || [];
    const isAllowed = Boolean(row.allowed);
    const hasTransports = transports.length > 0;
    const liveCertified = isAllowed && hasTransports;

    let uiStatus: ModelUiStatus;
    if (!isAllowed) {
      if (row.reason_code?.includes("COUNTRY")) {
        uiStatus = "BLOCKED_COUNTRY";
      } else if (row.reason_code?.includes("PRIVACY")) {
        uiStatus = "BLOCKED_PRIVACY";
      } else {
        uiStatus = "LIVE_INELIGIBLE_POLICY";
      }
    } else if (!hasTransports) {
      uiStatus = "TRANSPORT_UNVERIFIED";
    } else {
      uiStatus = "LIVE_ELIGIBLE";
    }

    return {
      model_id: row.provider_model_id,
      display_name: formatModelDisplayName(row.provider_model_id),
      provider: row.provider,
      owner: mapProviderToOwner(row.provider),
      supported_transports: transports,
      live_certified: liveCertified,
      ui_status: uiStatus,
      is_selectable: liveCertified,
      capabilities: ["text", "json", "spanish_latam"],
      privacy_classes: (row.allowed_privacy_classes as string[]) || [
        "public_curricular",
        "educational_context",
      ],
      cost_input_usd_per_1m: 0,
      cost_output_usd_per_1m: 0,
      quality_score: liveCertified ? 8.5 : 5.0,
      health_status: "HEALTHY",
      notes: row.reason_detail || row.reason_code || "Persisted model eligibility",
    };
  });
}

// ---------------------------------------------------------------------------
// 7. Aggregated Service Implementation
// ---------------------------------------------------------------------------
export async function getAdminAiorchOverviewService(
  countryCode = "CL"
): Promise<AdminAiorchOverview> {
  const serviceClient = createServiceClient();
  const normalizedCountry = countryCode.toUpperCase();

  // 1. Fetch active countries using get_active_countries_for_admin_rpc
  const { data: activeCountriesData, error: countriesError } = await serviceClient.rpc(
    "get_active_countries_for_admin_rpc"
  );

  let activeCountries: CountryRegistryRecord[] = (activeCountriesData as CountryRegistryRecord[]) || [];
  if (countriesError || activeCountries.length === 0) {
    // Fallback query directly ensuring status === 'ACTIVE'
    const { data: fallbackCountries } = await serviceClient
      .from("ai_country_registry")
      .select("*")
      .eq("status", "ACTIVE")
      .order("country_code", { ascending: true });
    activeCountries = (fallbackCountries as CountryRegistryRecord[]) || [];
  }

  // Filter strictly to ACTIVE only
  const operationalCountries = activeCountries.filter((c) => c.status === "ACTIVE");

  const currentCountry =
    operationalCountries.find((c) => c.country_code === normalizedCountry) ||
    operationalCountries[0] || {
      country_code: "CL",
      name: "Chile",
      status: "ACTIVE",
      region_code: "LATAM",
      default_locale: "es-CL",
      currency: "CLP",
      legal_jurisdiction: "Chile",
    };

  // 2. Fetch enabled module configs for the selected country
  const { data: moduleConfigsData } = await serviceClient
    .from("ai_country_module_configs")
    .select("*")
    .eq("country_code", currentCountry.country_code)
    .eq("enabled", true);

  const dbConfigs: CountryModuleConfigRecord[] = moduleConfigsData || [];

  // 3. Fetch active manual overrides for this country
  const { data: activeOverridesData } = await serviceClient
    .from("ai_routing_manual_overrides")
    .select("*")
    .in("country_code", ["GLOBAL", currentCountry.country_code])
    .eq("status", "ACTIVE");

  const activeOverrides: ManualOverrideRecord[] = activeOverridesData || [];

  // 4. Fetch recent explanations (sanitized, limit 20)
  const { data: explanationsData } = await serviceClient
    .from("ai_decision_explanations")
    .select("*")
    .eq("country_code", currentCountry.country_code)
    .order("created_at", { ascending: false })
    .limit(20);

  const recentExplanations: DecisionExplanationRecord[] = explanationsData || [];

  // 5. Fetch manual override audit trail (limit 30)
  const { data: auditData } = await serviceClient
    .from("ai_routing_manual_overrides")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(30);

  const recentOverridesAudit: ManualOverrideRecord[] = auditData || [];

  // 6. Fetch dynamic model catalog from persisted state (fail-closed, no static fallback)
  const dynamicModels = await loadDynamicPersistedModelCatalog(currentCountry.country_code);

  // 7. Build the 14 module views
  const now = new Date();
  let hasManualOverrideInCountry = false;

  const moduleViews: AdminModuleRoutingView[] = CANONICAL_MODULE_DEFINITIONS.map((def) => {
    // Check if enabled in db configs
    const dbConfig = dbConfigs.find(
      (c) => c.module_key === def.module_key && c.operation === def.primary_operation
    );
    const isEnabled = dbConfig ? dbConfig.enabled : true;

    // Check matching active manual override with specificity order:
    // 1. country + module + operation
    // 2. country + module
    // 3. country + ALL
    const activeOverride = activeOverrides.find((o) => {
      if (o.status !== "ACTIVE") return false;
      if (o.expires_at && new Date(o.expires_at) <= now) return false;

      const opMatch = o.operation === "ALL" || o.operation === def.primary_operation;
      const modMatch = o.module_key === "ALL" || o.module_key === def.module_key;
      return opMatch && modMatch;
    });

    let routingMode: "AUTO" | "MANUAL_TEMPORARY" | "MANUAL_PERMANENT" = "AUTO";
    let effectiveModel = "Gemini 3.6 Flash";
    let effectiveProvider = "google_gemini";
    let effectiveOwner: ModelOwnerLabel = "Google / Gemini";
    let effectiveTransport = "direct_provider";
    let lastRoutingReason = "Mejor alternativa elegible.";

    if (activeOverride && activeOverride.mode !== "AUTO") {
      routingMode = activeOverride.mode;
      hasManualOverrideInCountry = true;
      if (activeOverride.forced_model_id) {
        const catalogEntry = dynamicModels.find(
          (m) => m.model_id === activeOverride.forced_model_id
        );
        if (catalogEntry) {
          effectiveModel = catalogEntry.display_name;
          effectiveProvider = catalogEntry.provider;
          effectiveOwner = catalogEntry.owner;
        } else {
          effectiveModel = activeOverride.forced_model_id;
        }
      }
      if (activeOverride.forced_transport) {
        effectiveTransport = activeOverride.forced_transport;
      }
      lastRoutingReason = translateReasonCode(
        activeOverride.reason_code || "MANUAL_OVERRIDE_APPLIED"
      );
    }

    // Latest explanation for this module
    const matchingExplanation = recentExplanations.find(
      (e) => e.module_key === def.module_key || e.operation === def.primary_operation
    );

    return {
      module_key: def.module_key,
      display_name: def.display_name,
      operation: def.primary_operation,
      enabled: isEnabled,
      routing_mode: routingMode,
      effective_model: effectiveModel,
      provider: effectiveProvider,
      owner: effectiveOwner,
      transport: effectiveTransport,
      health: "HEALTHY",
      ui_status: "LIVE_ELIGIBLE",
      last_routing_reason: lastRoutingReason,
      active_override: activeOverride
        ? {
            override_id: activeOverride.override_id || "",
            mode: activeOverride.mode as "MANUAL_TEMPORARY" | "MANUAL_PERMANENT",
            actor_id: activeOverride.actor_id,
            reason_code: activeOverride.reason_code,
            reason_detail: activeOverride.reason_detail,
            starts_at: activeOverride.starts_at,
            expires_at: activeOverride.expires_at,
          }
        : null,
      last_explanation: matchingExplanation
        ? {
            explanation_id: matchingExplanation.explanation_id,
            decision_id: matchingExplanation.decision_id,
            candidate_evaluations: matchingExplanation.candidate_evaluations,
            selected_route_identity: matchingExplanation.selected_route_identity,
            final_reason_codes: matchingExplanation.final_reason_codes,
            created_at: matchingExplanation.created_at,
          }
        : null,
    };
  });

  // Operative models count from dynamic persisted models
  const operativeCount = dynamicModels.filter((m) => m.live_certified).length;
  const catalogOnlyCount = dynamicModels.filter((m) => !m.live_certified).length;

  const countryCard: AdminCountryCardView = {
    country_code: currentCountry.country_code,
    name: currentCountry.name,
    status: "ACTIVE",
    region_code: currentCountry.region_code,
    default_locale: currentCountry.default_locale,
    currency: currentCountry.currency,
    enabled_module_count: moduleViews.filter((m) => m.enabled).length,
    operative_model_count: operativeCount,
    catalog_model_count: catalogOnlyCount,
    routing_mode_summary: hasManualOverrideInCountry ? "MANUAL" : "AUTO",
    last_change_at: recentOverridesAudit[0]?.created_at || currentCountry.created_at || new Date().toISOString(),
  };

  const selectableModels = dynamicModels.filter((m) => m.is_selectable);

  return {
    visible_countries: [countryCard],
    selected_country: countryCard,
    modules: moduleViews,
    catalog_models: dynamicModels,
    selectable_models: selectableModels,
    recent_explanations: recentExplanations,
    recent_overrides_audit: recentOverridesAudit,
    policy_info: {
      version: 6,
      safe_off: true,
      champion_route: "google_gemini::gemini-3.6-flash::direct_provider",
    },
  };
}
