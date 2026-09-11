/**
 * @file types.ts
 * @description Provider-neutral typed contracts for AIORCH MP09 Governed Control-Plane Job Execution Layer.
 *              Central authority for handler registry contracts, execution context, cost classification,
 *              and structured safe execution results.
 */

import type { ControlPlaneJobClass } from "../types";

// -----------------------------------------------------------------------------
// Governance Invariants
// -----------------------------------------------------------------------------
export const ONE_CANONICAL_CONTROL_PLANE_HANDLER_REGISTRY = true;
export const UNREGISTERED_JOB_CLASS_EXECUTABLE = false;
export const DUPLICATE_HANDLER_FOR_SAME_JOB_CLASS_ALLOWED = false;
export const JOB_COST_CLASSIFICATION_SINGLE_AUTHORITY = true;
export const DOMAIN_HANDLER_RESULT_CAN_BYPASS_RUN_FENCING = false;
export const DOMAIN_HANDLER_INTERNAL_UNBOUNDED_RETRY = false;
export const UNKNOWN_POST_DISPATCH_COST_FAILS_CLOSED_FOR_BUDGET = true;
export const GOVERNANCE_RECHECK_BEFORE_DOMAIN_EXECUTION = true;
export const STALE_WORKER_CAN_MARK_BUDGET_DISPATCHED = false;
export const WRONG_RUN_CAN_MARK_BUDGET_DISPATCHED = false;
export const MP09_ALTERNATE_PRODUCTION_EXECUTION_PATH_EXISTS = false;
export const MP09_ALTERNATE_STAGING_EXECUTION_PATH_EXISTS = false;
export const PROMOTION_READY_AUTO_ACTIVATES = false;
export const BUDGET_EXPOSURE_COMMITTED_BEFORE_EXTERNAL_DISPATCH = true;

// -----------------------------------------------------------------------------
// Execution Context & Structured Result Contracts
// -----------------------------------------------------------------------------
export interface JobExecutionContext {
  readonly environment: string;
  readonly runId: string;
  readonly jobClass: ControlPlaneJobClass;
  readonly jobKey: string;
  readonly scheduledFor: string;
  readonly policyVersion: number;
  readonly workerId: string;
  readonly fencingToken: number;
  readonly now: Date;
  readonly payload?: Record<string, unknown>;
}

export type HandlerExecutionStatus =
  | "SUCCESS"
  | "RETRYABLE_FAILURE"
  | "TERMINAL_FAILURE"
  | "BLOCKED_SAFE_MODE"
  | "BLOCKED_GOVERNANCE";

export interface JobExecutionResult {
  readonly status: HandlerExecutionStatus;
  readonly resultMetadata: Record<string, unknown>;
  readonly actualCostUsd?: number;
  readonly isCostAccurate?: boolean;
  readonly errorCode?: string;
  readonly errorMessage?: string;
}

export type GovernedJobHandler = (
  context: JobExecutionContext
) => Promise<JobExecutionResult>;

// -----------------------------------------------------------------------------
// Cost Classification Authority
// -----------------------------------------------------------------------------
export interface JobCostClassification {
  readonly jobClass: ControlPlaneJobClass;
  readonly isCostBearing: boolean;
  readonly defaultEstimatedCostUsd: number;
  readonly category: "HEALTH" | "MARKET" | "BENCHMARK" | "CHANGE_IMPACT";
}

export const CANONICAL_COST_CLASSIFICATIONS: Readonly<Record<ControlPlaneJobClass, JobCostClassification>> = Object.freeze({
  // Health: synthetic probes in local/staging, zero external provider cost
  HEALTH_PRIMARY_PROBE: Object.freeze({
    jobClass: "HEALTH_PRIMARY_PROBE",
    isCostBearing: false,
    defaultEstimatedCostUsd: 0,
    category: "HEALTH",
  }),
  HEALTH_BACKUP_PROBE: Object.freeze({
    jobClass: "HEALTH_BACKUP_PROBE",
    isCostBearing: false,
    defaultEstimatedCostUsd: 0,
    category: "HEALTH",
  }),
  HEALTH_SUSPECT_PROBE: Object.freeze({
    jobClass: "HEALTH_SUSPECT_PROBE",
    isCostBearing: false,
    defaultEstimatedCostUsd: 0,
    category: "HEALTH",
  }),

  // Market: external discovery metadata
  MARKET_METADATA_REFRESH: Object.freeze({
    jobClass: "MARKET_METADATA_REFRESH",
    isCostBearing: true,
    defaultEstimatedCostUsd: 0.05,
    category: "MARKET",
  }),

  // Benchmarks: external model evaluation inference
  BENCHMARK_MICRO_EVENT: Object.freeze({
    jobClass: "BENCHMARK_MICRO_EVENT",
    isCostBearing: true,
    defaultEstimatedCostUsd: 0.10,
    category: "BENCHMARK",
  }),
  BENCHMARK_WEEKLY_CHALLENGER: Object.freeze({
    jobClass: "BENCHMARK_WEEKLY_CHALLENGER",
    isCostBearing: true,
    defaultEstimatedCostUsd: 0.50,
    category: "BENCHMARK",
  }),
  BENCHMARK_FULL_GOLD: Object.freeze({
    jobClass: "BENCHMARK_FULL_GOLD",
    isCostBearing: true,
    defaultEstimatedCostUsd: 1.00,
    category: "BENCHMARK",
  }),

  // Change Impact: local database observation windows, zero external cost
  CHANGE_IMPACT_15M: Object.freeze({
    jobClass: "CHANGE_IMPACT_15M",
    isCostBearing: false,
    defaultEstimatedCostUsd: 0,
    category: "CHANGE_IMPACT",
  }),
  CHANGE_IMPACT_1H: Object.freeze({
    jobClass: "CHANGE_IMPACT_1H",
    isCostBearing: false,
    defaultEstimatedCostUsd: 0,
    category: "CHANGE_IMPACT",
  }),
  CHANGE_IMPACT_6H: Object.freeze({
    jobClass: "CHANGE_IMPACT_6H",
    isCostBearing: false,
    defaultEstimatedCostUsd: 0,
    category: "CHANGE_IMPACT",
  }),
  CHANGE_IMPACT_24H: Object.freeze({
    jobClass: "CHANGE_IMPACT_24H",
    isCostBearing: false,
    defaultEstimatedCostUsd: 0,
    category: "CHANGE_IMPACT",
  }),
  CHANGE_IMPACT_7D: Object.freeze({
    jobClass: "CHANGE_IMPACT_7D",
    isCostBearing: false,
    defaultEstimatedCostUsd: 0,
    category: "CHANGE_IMPACT",
  }),
});

export class JobCostClassifier {
  static isCostBearing(jobClass: ControlPlaneJobClass): boolean {
    const classification = CANONICAL_COST_CLASSIFICATIONS[jobClass];
    if (!classification) {
      throw new Error(`UNREGISTERED_JOB_CLASS_COST_CLASSIFICATION: ${jobClass}`);
    }
    return classification.isCostBearing;
  }

  static getEstimatedCostUsd(jobClass: ControlPlaneJobClass): number {
    const classification = CANONICAL_COST_CLASSIFICATIONS[jobClass];
    if (!classification) {
      throw new Error(`UNREGISTERED_JOB_CLASS_COST_CLASSIFICATION: ${jobClass}`);
    }
    return classification.defaultEstimatedCostUsd;
  }

  static getCostBearingClasses(): readonly ControlPlaneJobClass[] {
    return Object.values(CANONICAL_COST_CLASSIFICATIONS)
      .filter((c) => c.isCostBearing)
      .map((c) => c.jobClass);
  }

  static getZeroCostClasses(): readonly ControlPlaneJobClass[] {
    return Object.values(CANONICAL_COST_CLASSIFICATIONS)
      .filter((c) => !c.isCostBearing)
      .map((c) => c.jobClass);
  }
}
