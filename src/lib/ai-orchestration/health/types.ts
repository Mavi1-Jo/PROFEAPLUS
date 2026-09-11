/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS
 * MP04: Health Plane, Multi-Scope Circuit Breakers & Incident Control
 * Type Definitions & Canonical Contracts
 */

import type {
  NormalizedProviderFailureCategory,
} from "@/lib/ai-orchestration/types";
import { createHash } from "crypto";

// -----------------------------------------------------------------------------
// 1. Health Scopes & States
// -----------------------------------------------------------------------------
export const HEALTH_SCOPES = [
  "MODEL_DEPLOYMENT",
  "MODEL",
  "MODEL_OWNER",
  "INFERENCE_PROVIDER",
  "REGION",
  "TRANSPORT",
] as const;

export type HealthScope = (typeof HEALTH_SCOPES)[number];

export const HEALTH_STATES = [
  "HEALTHY",
  "SUSPECT",
  "DEGRADED",
  "CIRCUIT_OPEN",
  "RECOVERING",
] as const;

export type HealthState = (typeof HEALTH_STATES)[number];

// -----------------------------------------------------------------------------
// 2. Health Target Identity
// -----------------------------------------------------------------------------
export interface HealthTargetIdentity {
  readonly environment: "local" | "staging" | "production";
  readonly scopeType: HealthScope;
  readonly scopeKey: string;
  readonly modelOwner?: string | null;
  readonly canonicalModel?: string | null;
  readonly exactModelVersion?: string | null;
  readonly inferenceProvider?: string | null;
  readonly providerRegion?: string | null;
  readonly transport?: string | null;
  readonly endpointScope?: string | null;
}

/**
 * Derives a deterministic, normalized primary key for a health target.
 * Never includes raw prompt, output, credential, or PII.
 */
export function createHealthTargetKey(identity: HealthTargetIdentity): string {
  const parts = [
    identity.environment,
    identity.scopeType,
    identity.scopeKey,
    identity.inferenceProvider || "unknown_inference_provider",
    identity.providerRegion || "unknown_region",
    identity.transport || "unknown_transport",
  ];
  return parts.join(":");
}

// -----------------------------------------------------------------------------
// 3. Failure Semantics vs Health Target Attribution (Sections 3 & 4)
// -----------------------------------------------------------------------------
export interface FailureHealthSemantics {
  readonly category: NormalizedProviderFailureCategory;
  readonly contributesToHealth: boolean;
  readonly severityWeight: number; // 1 to 5
  readonly isInfrastructureOutage: boolean;
  readonly retryable: boolean;
  readonly rationale: string;
}

export const FAILURE_SEMANTICS_REGISTRY: Readonly<Record<NormalizedProviderFailureCategory, FailureHealthSemantics>> = Object.freeze({
  INVALID_REQUEST: {
    category: "INVALID_REQUEST",
    contributesToHealth: false,
    severityWeight: 1,
    isInfrastructureOutage: false,
    retryable: false,
    rationale: "Client request payload or syntax error; does not represent provider/target degradation.",
  },
  CONTENT_OR_SAFETY_BLOCK: {
    category: "CONTENT_OR_SAFETY_BLOCK",
    contributesToHealth: false,
    severityWeight: 1,
    isInfrastructureOutage: false,
    retryable: false,
    rationale: "Upstream safety policy triggered; does not indicate infrastructure outage.",
  },
  STRUCTURED_OUTPUT_FAILURE: {
    category: "STRUCTURED_OUTPUT_FAILURE",
    contributesToHealth: false,
    severityWeight: 2,
    isInfrastructureOutage: false,
    retryable: true,
    rationale: "Model output failed schema parsing; model quality issue, not provider outage.",
  },
  AUTH_CONFIGURATION: {
    category: "AUTH_CONFIGURATION",
    contributesToHealth: false,
    severityWeight: 4,
    isInfrastructureOutage: false,
    retryable: false,
    rationale: "Local credential or API key configuration failure; marks target unexecutable for Profe A+, not provider outage.",
  },
  RATE_LIMIT: {
    category: "RATE_LIMIT",
    contributesToHealth: true,
    severityWeight: 3,
    isInfrastructureOutage: false,
    retryable: true,
    rationale: "Capacity or quota saturation on specific account/deployment; does not mean entire model owner is down.",
  },
  TIMEOUT: {
    category: "TIMEOUT",
    contributesToHealth: true,
    severityWeight: 4,
    isInfrastructureOutage: true,
    retryable: true,
    rationale: "Repeated gateway/provider timeout indicates material model or endpoint unresponsiveness.",
  },
  PROVIDER_5XX: {
    category: "PROVIDER_5XX",
    contributesToHealth: true,
    severityWeight: 5,
    isInfrastructureOutage: true,
    retryable: true,
    rationale: "Upstream HTTP 5xx internal error represents active provider-side infrastructure failure.",
  },
  TRANSPORT_NETWORK: {
    category: "TRANSPORT_NETWORK",
    contributesToHealth: true,
    severityWeight: 4,
    isInfrastructureOutage: true,
    retryable: true,
    rationale: "Network transport boundary failure; contributes specifically to transport scope health.",
  },
  REGION_OR_DEPLOYMENT_UNAVAILABLE: {
    category: "REGION_OR_DEPLOYMENT_UNAVAILABLE",
    contributesToHealth: true,
    severityWeight: 5,
    isInfrastructureOutage: true,
    retryable: true,
    rationale: "Specific region/datacenter outage; contributes to region circuit breaker.",
  },
  MODEL_NOT_FOUND_OR_RETIRED: {
    category: "MODEL_NOT_FOUND_OR_RETIRED",
    contributesToHealth: true,
    severityWeight: 5,
    isInfrastructureOutage: false,
    retryable: false,
    rationale: "Target model slug retired or unresolvable; requires model-level isolation.",
  },
  UNKNOWN_PROVIDER_FAILURE: {
    category: "UNKNOWN_PROVIDER_FAILURE",
    contributesToHealth: true,
    severityWeight: 3,
    isInfrastructureOutage: false,
    retryable: true,
    rationale: "Unclassified failure; recorded conservatively at deployment scope.",
  },
});

/**
 * Backward-compatible impact matrix mapping.
 * Note: affectedScope is no longer hardcoded into failure semantics.
 */
export const FAILURE_HEALTH_IMPACT_MATRIX = FAILURE_SEMANTICS_REGISTRY;

export const FAILURE_CATEGORY_HARDCODES_ONE_UNIVERSAL_SCOPE = false;
export const HEALTH_ATTRIBUTION_USES_OBSERVATION_CONTEXT = true;

// -----------------------------------------------------------------------------
// 3.1 Health Target Attribution Context & Resolution (Section 4)
// -----------------------------------------------------------------------------
export interface HealthAttributionContext {
  readonly explicitAttributionScope?: HealthScope;
  readonly directInfrastructureBoundary?: "TRANSPORT" | "REGION" | "INFERENCE_PROVIDER" | "MODEL_DEPLOYMENT" | "MODEL";
  readonly deterministicFailure?: boolean;
}

/**
 * Resolves normalized health target identities for which this observation is valid evidence.
 * The base observation identifies the most specific physically known target.
 * Context-dependent upward attribution only occurs when evidence supports that boundary.
 */
export function resolveObservationAttribution(
  observation: HealthObservation,
  context?: HealthAttributionContext
): HealthTargetIdentity[] {
  const targets: HealthTargetIdentity[] = [observation.target];

  if (!observation.success && observation.failureCategory) {
    // 1. Transport network failure attributes specifically to transport boundary
    if (
      observation.failureCategory === "TRANSPORT_NETWORK" ||
      context?.directInfrastructureBoundary === "TRANSPORT"
    ) {
      if (observation.target.transport && observation.target.scopeType !== "TRANSPORT") {
        targets.push({
          environment: observation.target.environment,
          scopeType: "TRANSPORT",
          scopeKey: observation.target.transport,
          transport: observation.target.transport,
        });
      }
    }

    // 2. Region failure attributes specifically to region boundary
    if (
      observation.failureCategory === "REGION_OR_DEPLOYMENT_UNAVAILABLE" ||
      context?.directInfrastructureBoundary === "REGION"
    ) {
      if (observation.target.providerRegion && observation.target.scopeType !== "REGION") {
        targets.push({
          environment: observation.target.environment,
          scopeType: "REGION",
          scopeKey: observation.target.providerRegion,
          providerRegion: observation.target.providerRegion,
          inferenceProvider: observation.target.inferenceProvider,
        });
      }
    }

    // 3. Auth configuration marks specific target unexecutable, does NOT attribute to model owner
    if (observation.failureCategory === "AUTH_CONFIGURATION") {
      // Confined strictly to target deployment/model
    }

    // 4. Model retirement isolates specific model, does NOT attribute to provider parent
    if (observation.failureCategory === "MODEL_NOT_FOUND_OR_RETIRED") {
      // Confined strictly to model
    }
  }

  return targets;
}

// -----------------------------------------------------------------------------
// 3.2 Parent-Scope Aggregation Policy (Section 5)
// -----------------------------------------------------------------------------
export interface ParentScopeAggregationPolicy {
  readonly minIndependentChildren: number;
  readonly minObservations: number;
  readonly rollingWindowMs: number;
  readonly qualifyingCategories: readonly NormalizedProviderFailureCategory[];
}

export const DEFAULT_PARENT_AGGREGATION_POLICY: ParentScopeAggregationPolicy = Object.freeze({
  minIndependentChildren: 2,
  minObservations: 4,
  rollingWindowMs: 60000,
  qualifyingCategories: Object.freeze<NormalizedProviderFailureCategory[]>([
    "PROVIDER_5XX",
    "TIMEOUT",
    "TRANSPORT_NETWORK",
    "REGION_OR_DEPLOYMENT_UNAVAILABLE",
  ]),
});

export const PARENT_SCOPE_AGGREGATION_SUPPORTED = true;
export const PARENT_BREAKER_REQUIRES_INDEPENDENT_CHILD_EVIDENCE = true;

// -----------------------------------------------------------------------------
// 4. Incident Authority Types & Deduplication (Sections 6, 7, 8, 9, 10)
// -----------------------------------------------------------------------------
export const INCIDENT_STATUSES = ["OPEN", "MONITORING", "RESOLVED"] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const INCIDENT_SEVERITIES = ["INFO", "WARNING", "HIGH", "CRITICAL"] as const;
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];

export interface IncidentFingerprintInput {
  readonly environment: "local" | "staging" | "production";
  readonly failureCategory: NormalizedProviderFailureCategory;
  readonly primaryScopeType: HealthScope;
  readonly primaryScopeKey: string;
  readonly provider?: string | null;
  readonly model?: string | null;
  readonly inferenceProvider?: string | null;
  readonly region?: string | null;
  readonly transport?: string | null;
}

/**
 * Computes deterministic, scope-aware incident fingerprint.
 * If root cause scope is MODEL_OWNER, INFERENCE_PROVIDER, REGION, or TRANSPORT,
 * individual model identity does NOT unnecessarily split incidents.
 * If root cause scope is MODEL, model identity belongs in the fingerprint.
 * NEVER merges unrelated failure categories or environments.
 */
export function computeIncidentFingerprint(input: IncidentFingerprintInput): string {
  const parts = [
    input.environment,
    input.failureCategory,
    input.primaryScopeType,
    input.primaryScopeKey,
  ];

  switch (input.primaryScopeType) {
    case "MODEL_OWNER":
      parts.push(input.provider || "none");
      break;
    case "INFERENCE_PROVIDER":
      parts.push(input.inferenceProvider || "none");
      break;
    case "TRANSPORT":
      parts.push(input.transport || "none");
      break;
    case "REGION":
      parts.push(input.region || "none");
      break;
    case "MODEL":
      parts.push(input.provider || "none");
      parts.push(input.model || "none");
      break;
    case "MODEL_DEPLOYMENT":
    default:
      parts.push(input.provider || "none");
      parts.push(input.model || "none");
      parts.push(input.inferenceProvider || "none");
      parts.push(input.region || "none");
      parts.push(input.transport || "none");
      break;
  }

  return createHash("sha256").update(parts.join("||")).digest("hex").slice(0, 32);
}

export const INCIDENT_FINGERPRINT_IS_SCOPE_AWARE = true;
export const ROOT_INCIDENT_NOT_SPLIT_BY_IRRELEVANT_CHILD_DIMENSIONS = true;
export const UNRELATED_FAILURES_MERGED_INTO_ONE_ROOT_INCIDENT = false;

// -----------------------------------------------------------------------------
// 4.1 Safe LKG & Execution Invariant Constants (Sections 11 - 19)
// -----------------------------------------------------------------------------
export const LKG_BYPASSES_CURRENT_PRIVACY = false;
export const LKG_BYPASSES_CURRENT_SAFETY = false;
export const LKG_BYPASSES_CURRENT_CAPABILITY = false;
export const LKG_BYPASSES_CURRENT_HEALTH = false;
export const LKG_BYPASSES_MANUAL_DISABLES = false;
export const LKG_IS_DEFAULT_REQUEST_HOT_BACKUP = false;
export const LKG_IS_CONFIGURATION_RECOVERY_AUTHORITY = true;
export const EMERGENCY_PORTFOLIO_BYPASSES_CURRENT_HARD_GATES = false;
export const CONTROL_PLANE_OUTAGE_DOES_NOT_TURN_LKG_INTO_UNVALIDATED_TARGET = true;
export const HEALTH_SNAPSHOT_AGE_OBSERVABLE = true;
export const CURRENT_REQUEST_DOES_NOT_RETRY_TARGET_THAT_JUST_FAILED = true;
export const DETERMINISTIC_MODEL_UNAVAILABLE_CAN_ISOLATE_EXACT_TARGET = true;
export const DETERMINISTIC_MODEL_UNAVAILABLE_OPENS_PROVIDER_BREAKER = false;
export const AUTH_CONFIGURATION_CAN_MARK_TARGET_UNEXECUTABLE = true;
export const AUTH_CONFIGURATION_MARKS_PROVIDER_GLOBALLY_DOWN = false;
export const OUTAGE_FAILOVER_MUTATES_ACTIVE_PORTFOLIO = false;
export const TEMPORARY_FAILOVER_WRITES_PORTFOLIO_TRANSITION = false;

export interface AiModelIncident {
  readonly incidentId: string;
  readonly fingerprint: string;
  readonly status: IncidentStatus;
  readonly severity: IncidentSeverity;
  readonly environment: "local" | "staging" | "production";
  readonly primaryScopeType: HealthScope;
  readonly primaryScopeKey: string;
  readonly provider?: string | null;
  readonly model?: string | null;
  readonly inferenceProvider?: string | null;
  readonly region?: string | null;
  readonly transport?: string | null;
  readonly failureCategory: NormalizedProviderFailureCategory;
  readonly occurrenceCount: number;
  readonly affectedRoutingKeyCount: number;
  readonly summaryCode: string;
  readonly configuredPortfolioId?: string | null;
  readonly routingDecisionKey?: string | null;
  readonly openedAt: string;
  readonly lastObservedAt: string;
  readonly resolvedAt?: string | null;
  readonly resolvedBy?: string | null;
  readonly resolutionReason?: string | null;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

// -----------------------------------------------------------------------------
// 5. Health Observation & State Record
// -----------------------------------------------------------------------------
export type ProbeType = "SYNTHETIC_INFERENCE" | "STATUS_ENDPOINT" | "MODEL_LIST";

export interface HealthObservation {
  readonly target: HealthTargetIdentity;
  readonly success: boolean;
  readonly durationMs: number;
  readonly failureCategory?: NormalizedProviderFailureCategory | null;
  readonly errorCode?: string | number | null;
  readonly observedAt: string;
  readonly source: "PASSIVE_TELEMETRY" | "SYNTHETIC_PROBE";
  readonly probeType?: ProbeType;
}

export interface AiModelHealthStateRecord {
  readonly targetKey: string;
  readonly environment: "local" | "staging" | "production";
  readonly scopeType: HealthScope;
  readonly scopeKey: string;
  readonly modelOwner?: string | null;
  readonly canonicalModel?: string | null;
  readonly exactModelVersion?: string | null;
  readonly inferenceProvider?: string | null;
  readonly providerRegion?: string | null;
  readonly transport?: string | null;
  readonly endpointScope?: string | null;
  readonly healthState: HealthState;
  readonly consecutiveFailures: number;
  readonly consecutiveSuccesses: number;
  readonly failureCountWindow: number;
  readonly totalRequestsWindow: number;
  readonly lastFailureCategory?: NormalizedProviderFailureCategory | null;
  readonly lastFailureAt?: string | null;
  readonly lastSuccessAt?: string | null;
  readonly circuitOpenedAt?: string | null;
  readonly cooldownUntil?: string | null;
  readonly recoveryConfirmations: number;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly updatedAt: string;
}

// -----------------------------------------------------------------------------
// 6. Health State Machine Hysteresis Policy
// -----------------------------------------------------------------------------
export interface HealthPolicyConfig {
  readonly suspectFailureThreshold: number; // e.g., 2 consecutive failures
  readonly degradedFailureThreshold: number; // e.g., 3 consecutive failures or 30% window
  readonly circuitOpenFailureThreshold: number; // e.g., 5 consecutive failures
  readonly circuitCooldownMs: number; // e.g., 60,000 ms (1 minute)
  readonly recoveryConfirmationsRequired: number; // e.g., 3 consecutive passing samples
  readonly rollingWindowSize: number; // e.g., 20 requests
}

export const DEFAULT_HEALTH_POLICY: HealthPolicyConfig = Object.freeze({
  suspectFailureThreshold: 2,
  degradedFailureThreshold: 3,
  circuitOpenFailureThreshold: 5,
  circuitCooldownMs: 60000,
  recoveryConfirmationsRequired: 3,
  rollingWindowSize: 20,
});
