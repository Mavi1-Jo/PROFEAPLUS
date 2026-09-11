/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
 * MP03: Immutable Portfolio Authority, Effective Control State & Reason Taxonomy
 */

import { AiTransportId } from "@/lib/ai-orchestration/types";

export type PortfolioStatus =
  | "DRAFT"
  | "SEALED"
  | "APPROVED"
  | "SUPERSEDED"
  | "DEPRECATED";

export type PortfolioEnvironment = "local" | "staging" | "production";

/**
 * Permanent Portfolio Transition Reasons:
 * Applies ONLY when an approved persistent portfolio manifest changes active authority.
 * Temporary operational events (failover, recovery, override, safe mode) must NOT be recorded here.
 */
export const PERMANENT_PORTFOLIO_TRANSITION_REASONS = [
  "INITIAL_BOOTSTRAP",
  "NEW_WINNER",
  "QUALITY_ROLLBACK",
  "PRICE_OPTIMIZATION",
  "DEPRECATION_MIGRATION",
  "PRIVACY_BLOCK",
  "CAPABILITY_CHANGE",
  "MANUAL_PROMOTION",
  "MANUAL_ROLLBACK",
] as const;

export type PermanentPortfolioTransitionReason = (typeof PERMANENT_PORTFOLIO_TRANSITION_REASONS)[number];

export function isPermanentPortfolioTransitionReason(code: string): code is PermanentPortfolioTransitionReason {
  return (PERMANENT_PORTFOLIO_TRANSITION_REASONS as readonly string[]).includes(code);
}

/**
 * Operational Routing Event Reasons:
 * Temporary operational failovers, recoveries, manual overlays, and safe mode activations.
 * These do NOT mutate configured active portfolio authority or create new portfolio versions.
 */
export const OPERATIONAL_ROUTING_EVENT_REASONS = [
  "OUTAGE_FAILOVER",
  "OUTAGE_RECOVERY",
  "MANUAL_OVERRIDE",
  "SAFE_MODE_ENTER",
  "SAFE_MODE_EXIT",
] as const;

export type OperationalRoutingEventReason = (typeof OPERATIONAL_ROUTING_EVENT_REASONS)[number];

export function isOperationalRoutingEventReason(code: string): code is OperationalRoutingEventReason {
  return (OPERATIONAL_ROUTING_EVENT_REASONS as readonly string[]).includes(code);
}

/**
 * Weekly Portfolio Comparison Statuses:
 * Reporting classifications for weekly portfolio delta tracking.
 * UNCHANGED is a comparison status, NOT a portfolio transition.
 */
export const WEEKLY_PORTFOLIO_COMPARISON_STATUSES = [
  "UNCHANGED",
  "CHANGED",
] as const;

export type WeeklyPortfolioComparisonStatus = (typeof WEEKLY_PORTFOLIO_COMPARISON_STATUSES)[number];

export function isWeeklyPortfolioComparisonStatus(status: string): status is WeeklyPortfolioComparisonStatus {
  return (WEEKLY_PORTFOLIO_COMPARISON_STATUSES as readonly string[]).includes(status);
}

/**
 * Explicit Inference Provider Policy States:
 * Physically distinguished and constrained to eliminate NULL vs [] ambiguities.
 */
export const INFERENCE_PROVIDER_POLICY_STATES = [
  "NO_PROVIDER_APPROVED",
  "RESTRICTED_ALLOWLIST",
  "UNRESTRICTED_BY_AIORCH_POLICY",
] as const;

export type InferenceProviderPolicyState = (typeof INFERENCE_PROVIDER_POLICY_STATES)[number];

export const PORTFOLIO_TRANSITION_SOURCES = [
  "MANUAL_APPROVAL",
  "OPTIMIZER_PROMOTION",
  "QUALITY_ROLLBACK",
  "PRICE_OPTIMIZATION",
  "DEPRECATION_MIGRATION",
  "PRIVACY_BLOCK",
  "CAPABILITY_CHANGE",
] as const;

export type PortfolioTransitionSource = (typeof PORTFOLIO_TRANSITION_SOURCES)[number];

export const CANONICAL_LIFECYCLE_TIMESTAMP_MAP = {
  detected_at: "ai_model_candidates.created_at",
  recommended_at: "ai_model_recommendations.created_at",
  approved_at: "ai_model_portfolios.approved_at",
  activated_at: "ai_portfolio_transitions.activated_at",
  deactivated_at: "ai_portfolio_transitions.deactivated_at",
} as const;

export interface AiModelPortfolio {
  readonly portfolioId: string;
  readonly portfolioVersion: number;
  readonly manifestHash: string;
  readonly status: PortfolioStatus;
  readonly environment: PortfolioEnvironment;
  readonly sourceEvaluationGroupId?: string | null;
  readonly sourceRecommendationId?: string | null;
  readonly createdAt: string;
  readonly createdBy: string;
  readonly approvedAt?: string | null;
  readonly approvedBy?: string | null;
  readonly manifestSnapshot?: Record<string, unknown> | null;
}

export interface AiPortfolioRuntimeState {
  readonly environment: PortfolioEnvironment;
  readonly activePortfolioId: string;
  readonly lastKnownGoodPortfolioId?: string | null;
  readonly emergencyPortfolioId?: string | null;
  readonly safeModeEnabled: boolean;
  readonly optimizerFrozen: boolean;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

export interface AiPortfolioTransition {
  readonly transitionId: string;
  readonly environment: PortfolioEnvironment;
  readonly previousActivePortfolioId?: string | null;
  readonly newActivePortfolioId: string;
  readonly previousLkgPortfolioId?: string | null;
  readonly newLkgPortfolioId?: string | null;
  readonly reasonCode: PermanentPortfolioTransitionReason;
  readonly reasonDetail?: string | null;
  readonly transitionSource: PortfolioTransitionSource;
  readonly actorId: string;
  readonly incidentId?: string | null;
  readonly activatedAt: string;
  readonly deactivatedAt?: string | null;
  readonly createdAt: string;
}

/**
 * Configured Routing Authority:
 * The permanent approved portfolio authority currently active.
 */
export interface ConfiguredRoutingState {
  readonly environment: PortfolioEnvironment;
  readonly activePortfolio: AiModelPortfolio;
  readonly lastKnownGoodPortfolio?: AiModelPortfolio | null;
  readonly emergencyPortfolio?: AiModelPortfolio | null;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

/**
 * Effective Runtime Control State:
 * Distinct from configured authority. Combines configured active portfolio
 * with active temporary operational overlays (Safe Mode, active manual overrides).
 */
export interface EffectiveRoutingControlState {
  readonly environment: PortfolioEnvironment;
  readonly configuredActivePortfolio: AiModelPortfolio;
  readonly effectivePortfolio: AiModelPortfolio;
  readonly safeModeActive: boolean;
  readonly activeEmergencyOverrides: readonly AiRoutingEmergencyOverride[];
  readonly effectiveControlSource: "CONFIGURED_ACTIVE" | "SAFE_MODE_EMERGENCY" | "MANUAL_OVERLAY";
  readonly evaluatedAt: string;
}

export const EMERGENCY_OVERRIDE_SCOPE_TYPES = [
  "global",
  "operation",
  "ai_mode",
  "step_role",
  "provider",
  "model",
  "region",
  "inference_provider",
  "transport",
] as const;

export type EmergencyOverrideScopeType = (typeof EMERGENCY_OVERRIDE_SCOPE_TYPES)[number];

export const EMERGENCY_OVERRIDE_ACTIONS = [
  "disable_model",
  "disable_provider",
  "disable_region",
  "disable_inference_provider",
  "disable_transport",
  "force_approved_model",
  "force_approved_transport",
  "freeze_optimizer",
  "enable_safe_mode",
] as const;

export type EmergencyOverrideAction = (typeof EMERGENCY_OVERRIDE_ACTIONS)[number];

export type EmergencyOverrideStatus = "ACTIVE" | "EXPIRED" | "RELEASED";

export interface AiRoutingEmergencyOverride {
  readonly overrideId: string;
  readonly environment: PortfolioEnvironment;
  readonly scopeType: EmergencyOverrideScopeType;
  readonly scopeKey: string;
  readonly action: EmergencyOverrideAction;
  readonly forcedProviderId?: string | null;
  readonly forcedModelId?: string | null;
  readonly forcedModelVersion?: string | null;
  readonly forcedTransportId?: AiTransportId | null;
  readonly forcedInferenceProvider?: string | null;
  readonly reasonCode: OperationalRoutingEventReason | PermanentPortfolioTransitionReason;
  readonly reasonDetail?: string | null;
  readonly activatedAt: string;
  readonly activatedBy: string;
  readonly expiresAt: string;
  readonly releasedAt?: string | null;
  readonly releasedBy?: string | null;
  readonly incidentId?: string | null;
  readonly status: EmergencyOverrideStatus;
  readonly createdAt: string;
}

/**
 * Profe A+ Architectural Governance Guardrail:
 * Vercel AI Gateway external model rewrite rules are strictly prohibited.
 * Cross-model selection authority belongs exclusively to AIORCH.
 */
export const VERCEL_MODEL_REWRITE_RULES_AUTHORIZED = false;
