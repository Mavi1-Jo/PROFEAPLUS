/**
 * @file types.ts
 * @description Provider-neutral AIORCH operational scheduler & control-plane foundation types,
 *              invariants, job classes, cadence policies, and status models.
 */

// -----------------------------------------------------------------------------
// Governance Invariants
// -----------------------------------------------------------------------------
export const ONE_CANONICAL_CONTROL_PLANE_SCHEDULER = true;
export const CONTROL_PLANE_NOT_IN_REQUEST_CRITICAL_PATH = true;
export const MARKET_DISCOVERY_NOT_IN_REQUEST_PATH = true;
export const PRODUCT_MODULE_SPECIFIC_SCHEDULERS_ALLOWED = false;
export const AIORCH_OPERATIONAL_SCHEDULER_DEFAULT_ENABLED = false;
export const MP08_PRODUCTION_SCHEDULER_ENABLED = false;
export const MP08_STAGING_SCHEDULER_ENABLED = false;
export const CONTROL_PLANE_CADENCE_SINGLE_AUTHORITY = true;
export const DISTRIBUTED_JOB_LEASES = true;
export const JOB_LEASE_ACQUIRE_ATOMIC = true;
export const SAME_JOB_CONCURRENT_OWNERS_ALLOWED = false;
export const LEASE_FENCING_TOKEN_REQUIRED = true;
export const STALE_WORKER_CAN_COMMIT_AFTER_LEASE_REACQUIRE = false;
export const CONTROL_PLANE_LOGICAL_RUN_AT_MOST_ONCE = true;
export const DUPLICATE_TICK_DUPLICATE_RUN_ALLOWED = false;
export const CONTROL_PLANE_RETRY_BOUNDED = true;
export const NON_RETRYABLE_POLICY_FAILURE_RETRIED = false;
export const SAFE_MODE_STOPS_HEALTH_SCHEDULING = false;
export const SAFE_MODE_STOPS_PERMANENT_PROMOTION_WORK = true;
export const AIORCH_BUDGET_CHECK_BEFORE_EXTERNAL_WORK = true;
export const BUDGET_EXHAUSTED_EXTERNAL_WORK_ALLOWED = false;
export const CONCURRENT_BUDGET_RESERVATION_OVERRUN_ALLOWED = false;
export const ZERO_EXTERNAL_COST_JOB_BLOCKED_BY_PROVIDER_BUDGET = false;
export const CHANGE_IMPACT_AUTHORITY_REMAINS_MP07 = true;
export const CHANGE_IMPACT_WINDOW_AT_MOST_ONCE = true;
export const MISSED_CHANGE_IMPACT_WINDOW_SILENTLY_DROPPED = false;
export const CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK = false;
export const CONTROL_PLANE_TIME_TESTABLE_DETERMINISTIC = true;
export const LEASE_EXPIRY_USES_DATABASE_TIME = true;
export const MP08_CONCURRENCY_TESTS_ARE_TRUE_IN_FLIGHT_RACES = true;
export const SECRET_VALUE_PRINTED_IN_MP08_EVIDENCE = false;

// Product Safety & Firewall
export const REAL_PROVIDER_CALLS_DEFAULT = false;
export const HEALTH_SCHEDULER_DEFAULT = false;
export const MARKET_SCHEDULER_DEFAULT = false;
export const BENCHMARK_SCHEDULER_DEFAULT = false;
export const SHADOW_TRAFFIC_DEFAULT = false;
export const AUTO_PROMOTION_DEFAULT = false;
export const REAL_PROVIDER_CALLS_EXECUTED = 0;
export const REAL_MARKET_DISCOVERY_EXECUTED = false;
export const REAL_HEALTH_PROVIDER_PROBES_EXECUTED = 0;
export const REAL_BENCHMARK_CALLS_EXECUTED = 0;
export const REAL_CANARY_TRAFFIC_EXECUTED = 0;
export const VERCEL_GATEWAY_REAL_REQUESTS_EXECUTED = 0;
export const ESTIMATED_PROVIDER_COST_USD = 0;

export const CURRENT_PRODUCT_TRANSPORT = "direct_provider";
export const CURRENT_PRODUCT_PROVIDER = "google_gemini";
export const CURRENT_PRODUCT_MODEL = "gemini-3.6-flash";
export const VERCEL_GATEWAY_PRODUCT_ENABLED = false;
export const LIVE_MULTI_PROVIDER_ROUTING = false;
export const PRODUCT_ROUTING_CHANGED = false;
export const STAGING_CHANGED = false;
export const TRUE_PRODUCTION_RESOURCE_TOUCHED = false;

// Telemetry & Privacy Guards
export const RAW_PROMPT_IN_TELEMETRY = false;
export const RAW_OUTPUT_IN_TELEMETRY = false;
export const RAW_ATTACHMENT_IN_TELEMETRY = false;
export const STUDENT_PII_IN_TELEMETRY = false;
export const SECRETS_IN_TELEMETRY = false;

// -----------------------------------------------------------------------------
// Job Classes & Status Models
// -----------------------------------------------------------------------------
export type ControlPlaneJobClass =
  | "HEALTH_PRIMARY_PROBE"
  | "HEALTH_BACKUP_PROBE"
  | "HEALTH_SUSPECT_PROBE"
  | "MARKET_METADATA_REFRESH"
  | "BENCHMARK_MICRO_EVENT"
  | "BENCHMARK_WEEKLY_CHALLENGER"
  | "BENCHMARK_FULL_GOLD"
  | "CHANGE_IMPACT_15M"
  | "CHANGE_IMPACT_1H"
  | "CHANGE_IMPACT_6H"
  | "CHANGE_IMPACT_24H"
  | "CHANGE_IMPACT_7D";

export const CONTROL_PLANE_JOB_CLASSES: readonly ControlPlaneJobClass[] = Object.freeze([
  "HEALTH_PRIMARY_PROBE",
  "HEALTH_BACKUP_PROBE",
  "HEALTH_SUSPECT_PROBE",
  "MARKET_METADATA_REFRESH",
  "BENCHMARK_MICRO_EVENT",
  "BENCHMARK_WEEKLY_CHALLENGER",
  "BENCHMARK_FULL_GOLD",
  "CHANGE_IMPACT_15M",
  "CHANGE_IMPACT_1H",
  "CHANGE_IMPACT_6H",
  "CHANGE_IMPACT_24H",
  "CHANGE_IMPACT_7D",
]);

export type ControlPlaneRunStatus =
  | "SCHEDULED"
  | "DUE"
  | "CLAIMED"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED_RETRYABLE"
  | "FAILED_TERMINAL"
  | "SKIPPED_DISABLED"
  | "SKIPPED_BUDGET"
  | "SKIPPED_SAFE_MODE"
  | "SKIPPED_NOT_DUE"
  | "STALE_LEASE";

export type ControlPlaneSkipReason =
  | "SCHEDULER_DISABLED"
  | "JOB_CLASS_DISABLED"
  | "SAFE_MODE_ACTIVE"
  | "OPTIMIZER_FROZEN"
  | "BUDGET_EXHAUSTED"
  | "NOT_YET_DUE"
  | "ALREADY_COMPLETED"
  | "LEASE_HELD_BY_ANOTHER";

export type ControlPlaneFailureReason =
  | "NETWORK_TIMEOUT"
  | "DATABASE_ERROR"
  | "TRANSIENT_5XX"
  | "TRANSIENT_429"
  | "STALE_FENCING_TOKEN"
  | "LEASE_EXPIRED"
  | "POLICY_REJECTION"
  | "MALFORMED_JOB"
  | "UNKNOWN_ERROR";

export type ControlPlaneReservationStatus =
  | "RESERVED"
  | "DISPATCHED"
  | "SETTLED"
  | "COMMITTED"
  | "RELEASED";

// -----------------------------------------------------------------------------
// Job Cadence & Configuration Policy
// -----------------------------------------------------------------------------
export interface JobClassPolicy {
  readonly jobClass: ControlPlaneJobClass;
  readonly cadenceSeconds: number; // 0 for event-driven
  readonly leaseDurationSeconds: number;
  readonly maxAttempts: number;
  readonly isCostBearing: boolean;
  readonly estimatedCostUsd: number;
  readonly permitsSafeModeExecution: boolean;
}

export interface ControlPlaneJobDefinition {
  readonly environment: string;
  readonly jobClass: ControlPlaneJobClass;
  readonly jobKey: string;
  readonly scheduledFor: string;
  readonly eligibleAt: string;
  readonly idempotencyKey: string;
  readonly policyVersion: number;
  readonly estimatedCostUsd: number;
  readonly payload?: Record<string, unknown>;
}

export interface ControlPlaneJobRun {
  readonly runId: string;
  readonly environment: string;
  readonly jobClass: ControlPlaneJobClass;
  readonly jobKey: string;
  readonly idempotencyKey: string;
  readonly policyVersion: number;
  readonly scheduledFor: string;
  readonly eligibleAt: string;
  readonly claimedAt: string | null;
  readonly startedAt: string | null;
  readonly completedAt: string | null;
  readonly status: ControlPlaneRunStatus;
  readonly attempt: number;
  readonly maxAttempts: number;
  readonly workerId: string | null;
  readonly fencingToken: number | null;
  readonly skipReasonCode: ControlPlaneSkipReason | null;
  readonly failureReasonCode: ControlPlaneFailureReason | null;
  readonly errorMessage: string | null;
  readonly resultMetadata: Record<string, unknown>;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ControlPlaneJobLease {
  readonly leaseId: string;
  readonly environment: string;
  readonly jobClass: ControlPlaneJobClass;
  readonly jobKey: string;
  readonly workerId: string;
  readonly fencingToken: number;
  readonly leasedAt: string;
  readonly leaseExpiresAt: string;
  readonly currentRunId: string | null;
  readonly updatedAt: string;
}

export interface ControlPlaneCycleOptions {
  readonly environment?: string;
  readonly workerId: string;
  readonly now?: Date;
  readonly allowedJobClasses?: readonly ControlPlaneJobClass[];
  readonly dryRun?: boolean;
}

export interface ControlPlaneCycleResult {
  readonly environment: string;
  readonly workerId: string;
  readonly cycleTimestamp: string;
  readonly dueJobsCount: number;
  readonly claimedJobsCount: number;
  readonly skippedJobsCount: number;
  readonly completedJobsCount: number;
  readonly failedJobsCount: number;
  readonly nextEligibleAt: string | null;
  readonly processedRuns: readonly ControlPlaneJobRun[];
}
