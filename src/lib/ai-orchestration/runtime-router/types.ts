/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-MP10)
 * Runtime Router Decision-Shadow Types & Request/Response Envelopes
 *
 * Strictly typed contracts for shadow-mode route evaluation and parity analysis.
 * Zero raw prompts, zero raw output, zero student PII, zero secrets.
 */

import type { AiTransportId, RealAiProviderId } from "@/lib/ai-orchestration/types";
import type { DataClassKey } from "@/lib/ai-orchestration/market-discovery/types";

export type { DataClassKey };

export type RoutingEnvironment = "local" | "staging" | "production";

export type ModalityType = "text" | "multimodal_image";

export type ContextSizeClass = "small" | "medium" | "large";

export type RouteProvenance =
  | "CONFIGURED_PRIMARY"
  | "HOT_BACKUP"
  | "MANUAL_FORCE_OVERRIDE"
  | "SAFE_MODE_EMERGENCY"
  | "CONFIGURATION_RECOVERY_LKG"
  | "SAFE_TERMINAL"
  | "SHADOW_UNRESOLVED";

/**
 * Section 5: Typed Request Envelope for AIORCH Route Decision.
 * Invariant: ROUTER_REQUIRES_RAW_PROMPT_FOR_DECISION = False.
 * Raw prompt, output, and attachments are strictly excluded.
 */
export interface RouteDecisionInputEnvelope {
  readonly operation_id: string;
  readonly environment: RoutingEnvironment;
  readonly execution_mode: string;
  readonly logical_role: string;
  readonly required_capabilities: readonly string[];
  readonly data_class: DataClassKey | "UNKNOWN";
  readonly modality: ModalityType;
  readonly structured_output_required: boolean;
  readonly context_size_class: ContextSizeClass;
  readonly latency_reliability_requirement?: string;
  readonly correlation_id?: string | null;
  readonly account_country?: string;
}

export interface RouteEndpointSummary {
  readonly model: string;
  readonly provider: string;
  readonly transport: AiTransportId;
  readonly inferenceProvider?: string | null;
  readonly providerRegion?: string | null;
}

/**
 * Section 6: Typed Route Decision Result.
 * Distinguishes CONFIGURED_ROUTE from EFFECTIVE_ROUTE.
 * Invariant: SHADOW_DECISION_INCLUDES_ROUTE_PROVENANCE = True.
 */
export interface RouteDecisionResult {
  readonly canonical_model: string;
  readonly model_registry_version_identity: string;
  readonly owner_provider: string;
  readonly inference_provider_policy: string;
  readonly transport: AiTransportId;
  readonly deployment_region: string | null;
  readonly portfolio_routing_decision_key: string;
  readonly configured_champion: RouteEndpointSummary;
  readonly effective_route: RouteEndpointSummary;
  readonly route_provenance: RouteProvenance;
  readonly would_block_at_cutover: boolean;
  readonly block_reason: string | null;
  readonly evaluated_at: string;
  readonly snapshot_generation?: number | null;
  readonly snapshot_loaded_at?: string | null;
  readonly snapshot_freshness?: string | null;
  readonly source_authority_versions?: Record<string, unknown> | null;
}

/**
 * Section 17: Legacy Actual Route Capture Metadata.
 * Captured for parity comparison without raw prompts/PII.
 */
export interface LegacyActualRouteCapture {
  readonly canonical_model: string;
  readonly owner_provider: RealAiProviderId | string;
  readonly transport: AiTransportId;
  readonly operation: string;
}

/**
 * Section 16: Parity Classification Outcomes.
 */
export const PARITY_CLASSIFICATION_VALUES = [
  "EXACT_MATCH",
  "MODEL_MATCH_PROVIDER_POLICY_DIFF",
  "MODEL_DIFF",
  "TRANSPORT_DIFF",
  "SHADOW_INELIGIBLE",
  "SHADOW_UNRESOLVED",
] as const;

export type ParityClassification = (typeof PARITY_CLASSIFICATION_VALUES)[number];

/**
 * Section 18: Safe Shadow Telemetry Event.
 * Guaranteed: NO raw prompt, output, PII, attachments, or secrets.
 */
export interface ShadowTelemetryEvent {
  readonly operation_id: string;
  readonly routing_decision_key: string;
  readonly environment: RoutingEnvironment | string;
  readonly configured_route_id: string;
  readonly effective_route_id: string;
  readonly legacy_actual_route_id: string;
  readonly parity_class: ParityClassification;
  readonly reason_codes: readonly string[];
  readonly decision_duration_ms: number;
  readonly privacy_class_id: string;
  readonly capability_eligibility_result: boolean;
  readonly safe_correlation_id: string | null;
  readonly would_block_at_cutover: boolean;
  readonly block_reason: string | null;
  readonly snapshot_generation?: number | null;
  readonly snapshot_loaded_at?: string | null;
  readonly runtime_authority_mode?: string;
  readonly selected_route_id?: string;
  readonly executed_route_id?: string;
  readonly execution_status?: string;
  readonly timestamp: string;
}
