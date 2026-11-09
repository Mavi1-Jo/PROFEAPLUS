/**
 * @file cadence-authority.ts
 * @description Single canonical authority for AIORCH control-plane cadences, lease timeouts,
 *              cost definitions, retry backoff calculation, and due-time determination.
 */

import {
  type ControlPlaneJobClass,
  type JobClassPolicy,
  CONTROL_PLANE_CADENCE_SINGLE_AUTHORITY,
} from "./types";

export const CANONICAL_JOB_POLICIES: Readonly<Record<ControlPlaneJobClass, JobClassPolicy>> = Object.freeze({
  // Health probes: primary ~5m (300s), backup ~15m (900s), suspect ~90s
  HEALTH_PRIMARY_PROBE: Object.freeze({
    jobClass: "HEALTH_PRIMARY_PROBE",
    cadenceSeconds: 300,
    leaseDurationSeconds: 60,
    maxAttempts: 3,
    isCostBearing: false, // In MP08 all probes are synthetic
    estimatedCostUsd: 0,
    permitsSafeModeExecution: true,
  }),
  HEALTH_BACKUP_PROBE: Object.freeze({
    jobClass: "HEALTH_BACKUP_PROBE",
    cadenceSeconds: 900,
    leaseDurationSeconds: 60,
    maxAttempts: 3,
    isCostBearing: false,
    estimatedCostUsd: 0,
    permitsSafeModeExecution: true,
  }),
  HEALTH_SUSPECT_PROBE: Object.freeze({
    jobClass: "HEALTH_SUSPECT_PROBE",
    cadenceSeconds: 90,
    leaseDurationSeconds: 45,
    maxAttempts: 3,
    isCostBearing: false,
    estimatedCostUsd: 0,
    permitsSafeModeExecution: true,
  }),

  // Market metadata: daily (86400s)
  MARKET_METADATA_REFRESH: Object.freeze({
    jobClass: "MARKET_METADATA_REFRESH",
    cadenceSeconds: 86400,
    leaseDurationSeconds: 180,
    maxAttempts: 3,
    isCostBearing: true,
    estimatedCostUsd: 0.05,
    permitsSafeModeExecution: false, // Frozen under safe mode
  }),

  // Benchmarks: micro (event), challenger (weekly 604800s), full gold (monthly 2592000s)
  BENCHMARK_MICRO_EVENT: Object.freeze({
    jobClass: "BENCHMARK_MICRO_EVENT",
    cadenceSeconds: 0, // Event-triggered
    leaseDurationSeconds: 120,
    maxAttempts: 3,
    isCostBearing: true,
    estimatedCostUsd: 0.10,
    permitsSafeModeExecution: false,
  }),
  BENCHMARK_WEEKLY_CHALLENGER: Object.freeze({
    jobClass: "BENCHMARK_WEEKLY_CHALLENGER",
    cadenceSeconds: 604800,
    leaseDurationSeconds: 300,
    maxAttempts: 3,
    isCostBearing: true,
    estimatedCostUsd: 0.50,
    permitsSafeModeExecution: false,
  }),
  BENCHMARK_FULL_GOLD: Object.freeze({
    jobClass: "BENCHMARK_FULL_GOLD",
    cadenceSeconds: 2592000,
    leaseDurationSeconds: 600,
    maxAttempts: 3,
    isCostBearing: true,
    estimatedCostUsd: 1.00,
    permitsSafeModeExecution: false,
  }),

  // Change Impact Windows: +15m, +1h, +6h, +24h, +7d (Purely local DB observation, zero external cost)
  CHANGE_IMPACT_15M: Object.freeze({
    jobClass: "CHANGE_IMPACT_15M",
    cadenceSeconds: 900,
    leaseDurationSeconds: 120,
    maxAttempts: 3,
    isCostBearing: false,
    estimatedCostUsd: 0,
    permitsSafeModeExecution: true,
  }),
  CHANGE_IMPACT_1H: Object.freeze({
    jobClass: "CHANGE_IMPACT_1H",
    cadenceSeconds: 3600,
    leaseDurationSeconds: 120,
    maxAttempts: 3,
    isCostBearing: false,
    estimatedCostUsd: 0,
    permitsSafeModeExecution: true,
  }),
  CHANGE_IMPACT_6H: Object.freeze({
    jobClass: "CHANGE_IMPACT_6H",
    cadenceSeconds: 21600,
    leaseDurationSeconds: 180,
    maxAttempts: 3,
    isCostBearing: false,
    estimatedCostUsd: 0,
    permitsSafeModeExecution: true,
  }),
  CHANGE_IMPACT_24H: Object.freeze({
    jobClass: "CHANGE_IMPACT_24H",
    cadenceSeconds: 86400,
    leaseDurationSeconds: 180,
    maxAttempts: 3,
    isCostBearing: false,
    estimatedCostUsd: 0,
    permitsSafeModeExecution: true,
  }),
  CHANGE_IMPACT_7D: Object.freeze({
    jobClass: "CHANGE_IMPACT_7D",
    cadenceSeconds: 604800,
    leaseDurationSeconds: 240,
    maxAttempts: 3,
    isCostBearing: false,
    estimatedCostUsd: 0,
    permitsSafeModeExecution: true,
  }),
});

export class CadenceAuthority {
  static getPolicy(jobClass: ControlPlaneJobClass): JobClassPolicy {
    const policy = CANONICAL_JOB_POLICIES[jobClass];
    if (!policy) {
      throw new Error(`UNKNOWN_JOB_CLASS: No policy registered for job class ${jobClass}`);
    }
    return policy;
  }

  /**
   * Evaluates if a job is due given its scheduled timestamp and reference time.
   */
  static isJobDue(scheduledFor: string | Date, now: Date = new Date()): boolean {
    const scheduledTime = typeof scheduledFor === "string" ? new Date(scheduledFor).getTime() : scheduledFor.getTime();
    return now.getTime() >= scheduledTime;
  }

  /**
   * Calculates the next scheduled timestamp after a successful run.
   */
  static computeNextScheduledTime(jobClass: ControlPlaneJobClass, fromTime: Date = new Date()): Date {
    const policy = this.getPolicy(jobClass);
    if (policy.cadenceSeconds <= 0) {
      // Event-driven: no automatic periodic repetition
      return fromTime;
    }
    return new Date(fromTime.getTime() + policy.cadenceSeconds * 1000);
  }

  /**
   * Bounded exponential backoff calculation for retryable transient failures.
   * backoffSeconds = min(maxBackoff, baseInterval * 2^(attempt - 1)) + jitter
   */
  static computeRetryBackoffSeconds(
    attempt: number,
    baseIntervalSeconds = 15,
    maxBackoffSeconds = 600,
    jitterSource: () => number = Math.random
  ): number {
    const exponential = baseIntervalSeconds * Math.pow(2, Math.max(0, attempt - 1));
    const capped = Math.min(maxBackoffSeconds, exponential);
    // Jitter: +/- 10%
    const jitter = capped * 0.1 * (jitterSource() * 2 - 1);
    return Math.max(1, Math.round(capped + jitter));
  }

  /**
   * Generates a deterministic idempotency key for periodic or event-driven jobs.
   */
  static buildIdempotencyKey(
    environment: string,
    jobClass: ControlPlaneJobClass,
    jobKey: string,
    windowOrEventId: string
  ): string {
    return `${environment}:${jobClass}:${jobKey}:${windowOrEventId}`;
  }
}
