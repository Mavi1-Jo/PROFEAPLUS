/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Phase 1: Model Universe + Country Eligibility + Explainability Foundation
 *
 * Strictly typed contracts for global multi-model and country-aware routing.
 * Zero raw prompts, zero raw output, zero student PII, zero secrets.
 */

import type { AiTransportId, AiStepRole } from "@/lib/ai-orchestration/types";
import type { DataClassKey } from "@/lib/ai-orchestration/market-discovery/types";

// ---------------------------------------------------------------------------
// 1. Country & Market Lifecycle
// ---------------------------------------------------------------------------

export const COUNTRY_LIFECYCLE_VALUES = [
  "DRAFT",
  "PILOT",
  "ACTIVE",
  "SUSPENDED",
] as const;

export type CountryLifecycleStatus = (typeof COUNTRY_LIFECYCLE_VALUES)[number];

export interface CountryRegistryRecord {
  readonly country_code: string; // ISO 3166-1 alpha-2 (e.g. "CL")
  readonly name: string;
  readonly status: CountryLifecycleStatus;
  readonly region_code: string; // e.g. "LATAM", "NAM", "EMEA", "APAC", "GLOBAL"
  readonly default_locale: string; // e.g. "es-CL"
  readonly currency: string; // e.g. "CLP", "USD"
  readonly legal_jurisdiction: string;
  readonly metadata?: Record<string, unknown>;
  readonly created_at?: string;
  readonly updated_at?: string;
}

// ---------------------------------------------------------------------------
// 2. Module & Operation Availability by Country
// ---------------------------------------------------------------------------

export const MODULE_VISIBILITY_VALUES = ["VISIBLE", "HIDDEN", "PILOT_ONLY"] as const;
export type ModuleVisibility = (typeof MODULE_VISIBILITY_VALUES)[number];

export interface CountryModuleConfigRecord {
  readonly config_id?: string;
  readonly country_code: string;
  readonly module_key: string;
  readonly operation: string;
  readonly enabled: boolean;
  readonly visibility: ModuleVisibility;
  readonly policy_version: number;
  readonly created_by?: string;
  readonly created_at?: string;
  readonly updated_at?: string;
}

// ---------------------------------------------------------------------------
// 3. Country Model Eligibility & Hierarchy
// ---------------------------------------------------------------------------

export const HIERARCHY_LEVELS = ["GLOBAL", "REGION", "COUNTRY", "OPERATION"] as const;
export type HierarchyLevel = (typeof HIERARCHY_LEVELS)[number];

export interface CountryModelEligibilityRecord {
  readonly eligibility_id?: string;
  readonly hierarchy_level: HierarchyLevel;
  readonly scope_key: string; // "GLOBAL", region_code ("LATAM"), country_code ("CL"), or "CL::operation"
  readonly provider: string;
  readonly provider_model_id: string;
  readonly allowed: boolean;
  readonly reason_code: DecisionReasonCode | string;
  readonly reason_detail?: string | null;
  readonly allowed_privacy_classes: readonly (DataClassKey | string)[];
  readonly allowed_transports: readonly (AiTransportId | string)[];
  readonly effective_from?: string;
  readonly effective_until?: string | null;
  readonly evidence_source?: string;
  readonly evidence_verified_at?: string;
  readonly created_by?: string;
  readonly updated_by?: string | null;
  readonly created_at?: string;
  readonly updated_at?: string;
}

export const DECISION_REASON_CODES = [
  "COUNTRY_NOT_ALLOWED",
  "COUNTRY_POLICY_INHERITED",
  "COUNTRY_INACTIVE",
  "COUNTRY_UNKNOWN",
  "COUNTRY_DRAFT",
  "COUNTRY_SUSPENDED",
  "MODULE_DISABLED",
  "MODULE_DISABLED_IN_COUNTRY",
  "OPERATION_DISABLED_IN_COUNTRY",
  "COUNTRY_MODEL_DENIED",
  "PRIVACY_NOT_ALLOWED",
  "PRIVACY_DENIED",
  "CAPABILITY_MISSING",
  "MODEL_UNHEALTHY",
  "HEALTH_DEGRADED",
  "PROVIDER_CIRCUIT_OPEN",
  "CIRCUIT_OPEN",
  "TRANSPORT_NOT_ALLOWED",
  "TRANSPORT_UNAVAILABLE",
  "MANUAL_OVERRIDE_APPLIED",
  "MANUAL_OVERRIDE_EXPIRED",
  "MANUAL_OVERRIDE_REJECTED",
  "MANUAL_OVERRIDE_REJECTED_HARD_POLICY",
  "LOWER_SCORE",
  "LOWER_RANK",
  "SELECTED",
  "SELECTED_BEST_ELIGIBLE",
  "SAFETY_VIOLATION",
  "TIER_RESTRICTED",
  "PREDISPATCH_VALIDATION_FAILED",
] as const;

export type DecisionReasonCode = (typeof DECISION_REASON_CODES)[number];

export const CANONICAL_COUNTRY_SOURCES = [
  "TENANT_CONFIGURATION",
  "EXPLICIT_REQUEST_PAYLOAD",
  "ACCOUNT_PROFILE",
  "PLATFORM_DEFAULT_CONFIG",
  "UNKNOWN",
] as const;

export type CanonicalCountrySource = (typeof CANONICAL_COUNTRY_SOURCES)[number];

export interface CanonicalCountryResolution {
  readonly country_code: string; // ISO 3166-1 alpha-2, or "UNKNOWN"
  readonly source: CanonicalCountrySource;
  readonly confidence: number;
  readonly country_status: CountryLifecycleStatus | "UNKNOWN";
  readonly policy_version: number;
}

export interface InheritanceTraceStep {
  readonly hierarchy_level: HierarchyLevel;
  readonly scope_key: string;
  readonly rule_found: boolean;
  readonly allowed?: boolean;
  readonly reason_code?: DecisionReasonCode | string;
}

// ---------------------------------------------------------------------------
// 5. Dynamic Model Candidate Representation
// ---------------------------------------------------------------------------

export interface DynamicModelCandidate {
  readonly candidate_id: string;
  readonly provider: string;
  readonly provider_model_id: string;
  readonly owner: string;
  readonly supported_transports: readonly AiTransportId[];
  readonly capabilities: readonly string[];
  readonly context_window_tokens?: number;
  readonly structured_output_supported: boolean;
  readonly tool_support?: boolean;
  readonly modalities: readonly string[];
  readonly allowed_privacy_classes: readonly (DataClassKey | string)[];
  readonly active: boolean;
  readonly health_status?: "HEALTHY" | "DEGRADED" | "UNHEALTHY";
  readonly estimated_cost_usd_per_1m_input?: number;
  readonly estimated_cost_usd_per_1m_output?: number;
  readonly quality_benchmark_score?: number;
}

// ---------------------------------------------------------------------------
// 6. Manual Override Contracts
// ---------------------------------------------------------------------------

export const MANUAL_OVERRIDE_MODES = [
  "AUTO",
  "MANUAL_TEMPORARY",
  "MANUAL_PERMANENT",
] as const;

export type ManualOverrideMode = (typeof MANUAL_OVERRIDE_MODES)[number];

export interface ManualOverrideRecord {
  readonly override_id?: string;
  readonly environment: "local" | "staging" | "production";
  readonly mode: ManualOverrideMode;
  readonly country_code: string; // "GLOBAL" or country code
  readonly module_key: string; // "ALL" or module_key
  readonly operation: string; // "ALL" or operation
  readonly forced_provider?: string | null;
  readonly forced_model_id?: string | null;
  readonly forced_transport?: AiTransportId | null;
  readonly reason_code: DecisionReasonCode | string;
  readonly reason_detail?: string | null;
  readonly actor_id: string;
  readonly starts_at: string;
  readonly expires_at?: string | null;
  readonly status: "ACTIVE" | "EXPIRED" | "REVOKED";
  readonly created_at?: string;
  readonly updated_at?: string;
}

export interface ManualOverrideEvaluation {
  readonly present: boolean;
  readonly mode: ManualOverrideMode;
  readonly actor_id?: string;
  readonly reason_code?: string;
  readonly applied: boolean;
  readonly rejection_reason?: DecisionReasonCode | null;
}

// ---------------------------------------------------------------------------
// 7. Reconstructible Decision Explanation Envelope (No Black Box)
// ---------------------------------------------------------------------------

export interface CandidateEvaluationTrace {
  readonly candidate_id: string;
  readonly provider: string;
  readonly model_id: string;
  readonly owner: string;
  readonly transports_considered: readonly AiTransportId[];
  readonly eligible: boolean;
  readonly rejection_reasons: readonly DecisionReasonCode[];
  readonly health_status: string;
  readonly evidence_state: "SUFFICIENT" | "ESTIMATED" | "UNKNOWN";
  readonly quality_signal?: number;
  readonly latency_signal_ms?: number;
  readonly cost_signal_usd_per_1m?: number;
  readonly final_score?: number;
}

export interface DecisionExplanationRecord {
  readonly explanation_id?: string;
  readonly decision_id: string;
  readonly environment: "local" | "staging" | "production";
  readonly country_code: string;
  readonly region_code: string;
  readonly country_policy_version: number;
  readonly module_key: string;
  readonly operation: string;
  readonly task_class: string;
  readonly step_role: AiStepRole | string;
  readonly privacy_class: DataClassKey | string;
  readonly required_capabilities: readonly string[];
  readonly candidates_before_filter_count: number;
  readonly candidate_evaluations: readonly CandidateEvaluationTrace[];
  readonly manual_override_evaluation?: ManualOverrideEvaluation;
  readonly selected_candidate_id: string | null;
  readonly selected_model: string;
  readonly selected_provider: string;
  readonly selected_transport: AiTransportId;
  readonly selected_route_identity: string;
  readonly backup_routes: readonly {
    readonly provider: string;
    readonly model: string;
    readonly transport: AiTransportId;
    readonly route_identity: string;
  }[];
  readonly final_reason_codes: readonly DecisionReasonCode[];
  readonly policy_version: number;
  readonly portfolio_version?: string | null;
  readonly created_at: string;
}
