/**
 * @file aiorch-mp09-job-execution-layer.test.ts
 * @description Unit tests for AIORCH MP09 Governed Control-Plane Job Execution Layer.
 *              Validates handler registry completeness, unregistered job class fail-closed behavior,
 *              cost classification authority, pre-dispatch budget release, post-dispatch unknown-cost
 *              conservative accounting, governance recheck before domain execution, production/staging
 *              alternate path firewall, retry classification, stale fencing token rejection,
 *              and privacy-safe result metadata.
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
  ONE_CANONICAL_CONTROL_PLANE_HANDLER_REGISTRY,
  UNREGISTERED_JOB_CLASS_EXECUTABLE,
  DUPLICATE_HANDLER_FOR_SAME_JOB_CLASS_ALLOWED,
  JOB_COST_CLASSIFICATION_SINGLE_AUTHORITY,
  DOMAIN_HANDLER_RESULT_CAN_BYPASS_RUN_FENCING,
  DOMAIN_HANDLER_INTERNAL_UNBOUNDED_RETRY,
  UNKNOWN_POST_DISPATCH_COST_FAILS_CLOSED_FOR_BUDGET,
  GOVERNANCE_RECHECK_BEFORE_DOMAIN_EXECUTION,
  STALE_WORKER_CAN_MARK_BUDGET_DISPATCHED,
  WRONG_RUN_CAN_MARK_BUDGET_DISPATCHED,
  MP09_ALTERNATE_PRODUCTION_EXECUTION_PATH_EXISTS,
  MP09_ALTERNATE_STAGING_EXECUTION_PATH_EXISTS,
  PROMOTION_READY_AUTO_ACTIVATES,
  BUDGET_EXPOSURE_COMMITTED_BEFORE_EXTERNAL_DISPATCH,
  ControlPlaneHandlerRegistry,
  JobCostClassifier,
  buildCanonicalHandlerRegistry,
  type JobExecutionContext,
} from "@/lib/ai-orchestration/control-plane/job-handlers";
import {
  CONTROL_PLANE_JOB_CLASSES,
  ControlPlaneSchedulerEngine,
  CHANGE_IMPACT_AUTHORITY_REMAINS_MP07,
  CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK,
  RAW_PROMPT_IN_TELEMETRY,
  RAW_OUTPUT_IN_TELEMETRY,
  RAW_ATTACHMENT_IN_TELEMETRY,
  STUDENT_PII_IN_TELEMETRY,
  SECRETS_IN_TELEMETRY,
  REAL_PROVIDER_CALLS_EXECUTED,
  ESTIMATED_PROVIDER_COST_USD,
} from "@/lib/ai-orchestration/control-plane";

describe("AIORCH MP09: Governed Control-Plane Job Execution Layer Unit Tests", () => {
  let engine: ControlPlaneSchedulerEngine;

  beforeEach(() => {
    engine = new ControlPlaneSchedulerEngine();
  });

  // 0. Architectural Sentinels & Invariants
  it("0. verifies all MP09 architectural constants and governance sentinels", () => {
    expect(ONE_CANONICAL_CONTROL_PLANE_HANDLER_REGISTRY).toBe(true);
    expect(UNREGISTERED_JOB_CLASS_EXECUTABLE).toBe(false);
    expect(DUPLICATE_HANDLER_FOR_SAME_JOB_CLASS_ALLOWED).toBe(false);
    expect(JOB_COST_CLASSIFICATION_SINGLE_AUTHORITY).toBe(true);
    expect(DOMAIN_HANDLER_RESULT_CAN_BYPASS_RUN_FENCING).toBe(false);
    expect(DOMAIN_HANDLER_INTERNAL_UNBOUNDED_RETRY).toBe(false);
    expect(UNKNOWN_POST_DISPATCH_COST_FAILS_CLOSED_FOR_BUDGET).toBe(true);
    expect(GOVERNANCE_RECHECK_BEFORE_DOMAIN_EXECUTION).toBe(true);
    expect(STALE_WORKER_CAN_MARK_BUDGET_DISPATCHED).toBe(false);
    expect(WRONG_RUN_CAN_MARK_BUDGET_DISPATCHED).toBe(false);
    expect(MP09_ALTERNATE_PRODUCTION_EXECUTION_PATH_EXISTS).toBe(false);
    expect(MP09_ALTERNATE_STAGING_EXECUTION_PATH_EXISTS).toBe(false);
    expect(PROMOTION_READY_AUTO_ACTIVATES).toBe(false);
    expect(CHANGE_IMPACT_AUTHORITY_REMAINS_MP07).toBe(true);
    expect(CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK).toBe(false);
    expect(BUDGET_EXPOSURE_COMMITTED_BEFORE_EXTERNAL_DISPATCH).toBe(true);

    // Privacy and Telemetry
    expect(RAW_PROMPT_IN_TELEMETRY).toBe(false);
    expect(RAW_OUTPUT_IN_TELEMETRY).toBe(false);
    expect(RAW_ATTACHMENT_IN_TELEMETRY).toBe(false);
    expect(STUDENT_PII_IN_TELEMETRY).toBe(false);
    expect(SECRETS_IN_TELEMETRY).toBe(false);

    // Provider Sentinels
    expect(REAL_PROVIDER_CALLS_EXECUTED).toBe(0);
    expect(ESTIMATED_PROVIDER_COST_USD).toBe(0);
  });

  // 1. HANDLER REGISTRY COMPLETENESS
  it("1. HANDLER_REGISTRY_COMPLETENESS: canonical registry registers all 12 job classes without duplicates", () => {
    const registry = buildCanonicalHandlerRegistry();
    const registered = registry.getRegisteredClasses();

    expect(registered.length).toBe(12);
    for (const jc of CONTROL_PLANE_JOB_CLASSES) {
      expect(registry.hasHandler(jc)).toBe(true);
      expect(typeof registry.getHandler(jc)).toBe("function");
    }

    // Duplicate registration throws deterministically
    expect(() => {
      registry.register("HEALTH_PRIMARY_PROBE", async () => ({
        status: "SUCCESS",
        resultMetadata: {},
      }));
    }).toThrow(/DUPLICATE_HANDLER_REGISTERED/);
  });

  // 2. UNKNOWN HANDLER FAILS CLOSED
  it("2. UNREGISTERED_HANDLER_FAIL_CLOSED: unregistered job class throws and cannot be executed", () => {
    const emptyRegistry = new ControlPlaneHandlerRegistry();
    expect(() => {
      emptyRegistry.getHandler("HEALTH_PRIMARY_PROBE");
    }).toThrow(/UNREGISTERED_JOB_CLASS/);
  });

  // 3. COST CLASSIFICATION AUTHORITY
  it("3. COST_CLASSIFICATION: single authority partitions cost-bearing vs zero-cost job classes correctly", () => {
    const costBearing = JobCostClassifier.getCostBearingClasses();
    const zeroCost = JobCostClassifier.getZeroCostClasses();

    // Market and Benchmarks are cost-bearing
    expect(costBearing).toEqual(
      expect.arrayContaining([
        "MARKET_METADATA_REFRESH",
        "BENCHMARK_MICRO_EVENT",
        "BENCHMARK_WEEKLY_CHALLENGER",
        "BENCHMARK_FULL_GOLD",
      ])
    );

    // Health probes and Change-impact are zero-cost
    expect(zeroCost).toEqual(
      expect.arrayContaining([
        "HEALTH_PRIMARY_PROBE",
        "HEALTH_BACKUP_PROBE",
        "HEALTH_SUSPECT_PROBE",
        "CHANGE_IMPACT_15M",
        "CHANGE_IMPACT_1H",
        "CHANGE_IMPACT_6H",
        "CHANGE_IMPACT_24H",
        "CHANGE_IMPACT_7D",
      ])
    );

    expect(JobCostClassifier.isCostBearing("MARKET_METADATA_REFRESH")).toBe(true);
    expect(JobCostClassifier.isCostBearing("HEALTH_PRIMARY_PROBE")).toBe(false);
    expect(JobCostClassifier.isCostBearing("CHANGE_IMPACT_15M")).toBe(false);
  });

  // 4. ZERO-COST JOB BYPASSES BUDGET CHECK
  it("4. ZERO_COST_BYPASSES_BUDGET: zero-cost job executes even if monthly budget is exhausted", async () => {
    engine.budgetGuard.setSimulatedBudget(5.0, 5.0); // 100% exhausted

    const t = new Date("2026-09-10T12:00:00Z");
    const cycle = await engine.runDueControlPlaneCycle({
      environment: "local",
      workerId: "test-worker",
      now: t,
      allowedJobClasses: ["HEALTH_PRIMARY_PROBE"],
    });

    expect(cycle.dueJobsCount).toBe(1);
    expect(cycle.completedJobsCount).toBe(1);
    expect(cycle.skippedJobsCount).toBe(0);
    expect(cycle.processedRuns[0].status).toBe("SUCCEEDED");
  });

  // 5. PRE-DISPATCH FAILURE RELEASES BUDGET
  it("5. PRE_DISPATCH_FAILURE_RELEASES_BUDGET: failure before dispatch releases reserved capacity safely", async () => {
    engine.budgetGuard.setSimulatedBudget(5.0, 4.0); // $1.00 remaining
    const res = await engine.budgetGuard.reserveBudget("local", "worker-1", "run-1", 1.0);
    expect(res.reserved).toBe(true);
    expect(res.reservationId).not.toBeNull();

    // Second reservation fails while first is held
    const res2 = await engine.budgetGuard.reserveBudget("local", "worker-2", "run-2", 0.5);
    expect(res2.reserved).toBe(false);

    // Pre-dispatch release (commit = false) returns capacity
    await engine.budgetGuard.releaseReservation(res.reservationId!, false);

    const res3 = await engine.budgetGuard.reserveBudget("local", "worker-3", "run-3", 1.0);
    expect(res3.reserved).toBe(true);
  });

  // 6. POST-DISPATCH UNKNOWN COST FAILS CLOSED (COMMITTED)
  it("6. POST_DISPATCH_UNKNOWN_COST_FAILS_CLOSED: failure after dispatch retains committed budget exposure", async () => {
    engine.budgetGuard.setSimulatedBudget(5.0, 4.0); // $1.00 remaining
    const res = await engine.budgetGuard.reserveBudget("local", "worker-1", "run-1", 1.0);
    expect(res.reserved).toBe(true);

    // Transition to DISPATCHED
    await engine.budgetGuard.dispatchReservation(res.reservationId!, "worker-1");

    // Settle/commit conservatively on unknown post-dispatch cost
    await engine.budgetGuard.releaseReservation(res.reservationId!, true);

    // Budget remains permanently charged, second attempt fails
    const res2 = await engine.budgetGuard.reserveBudget("local", "worker-2", "run-2", 0.5);
    expect(res2.reserved).toBe(false);
    expect(res2.rejectionReason).toBe("BUDGET_EXHAUSTED");
  });

  // 7. GOVERNANCE RECHECK BEFORE DOMAIN EXECUTION
  it("7. GOVERNANCE_RECHECK: activating Safe Mode after candidate discovery skips non-permitted domain work", async () => {
    // Override handler to verify it is NOT called when Safe Mode is enabled before execution
    let handlerCalled = false;
    engine.registerHandler("MARKET_METADATA_REFRESH", async () => {
      handlerCalled = true;
      return { status: "SUCCESS", resultMetadata: {} };
    });

    engine.setSafeMode(true);

    const t = new Date("2026-09-10T12:00:00Z");
    const cycle = await engine.runDueControlPlaneCycle({
      environment: "local",
      workerId: "test-worker",
      now: t,
      allowedJobClasses: ["MARKET_METADATA_REFRESH"],
    });

    expect(handlerCalled).toBe(false);
    expect(cycle.skippedJobsCount).toBe(1);
    expect(cycle.processedRuns[0].status).toBe("SKIPPED_SAFE_MODE");
  });

  // 8. PRODUCTION AND STAGING RUNTIME FIREWALL
  it("8. ENVIRONMENT_FIREWALL: production and staging entries fail closed deterministically", async () => {
    await expect(
      engine.runDueControlPlaneCycle({
        environment: "production",
        workerId: "test-worker",
      })
    ).rejects.toThrow(/PRODUCTION_SCHEDULER_DISABLED/);

    await expect(
      engine.runDueControlPlaneCycle({
        environment: "staging",
        workerId: "test-worker",
      })
    ).rejects.toThrow(/STAGING_SCHEDULER_DISABLED/);
  });

  // 9. STALE FENCING TOKEN REJECTION
  it("9. STALE_FENCING_REJECTION: handler result completed under reclaimed lease throws and fails run as stale", async () => {
    // Override leaseRepo.verifyFencingToken to simulate lease stolen by another worker
    engine.leaseRepo.verifyFencingToken = async () => false;

    const t = new Date("2026-09-10T12:00:00Z");
    const cycle = await engine.runDueControlPlaneCycle({
      environment: "local",
      workerId: "worker-stale",
      now: t,
      allowedJobClasses: ["HEALTH_PRIMARY_PROBE"],
    });

    expect(cycle.failedJobsCount).toBe(1);
    expect(cycle.completedJobsCount).toBe(0);
    expect(cycle.processedRuns[0].status).toBe("STALE_LEASE");
    expect(cycle.processedRuns[0].failureReasonCode).toBe("STALE_FENCING_TOKEN");
  });

  // 10. PRIVACY AND TELEMETRY INTEGRITY IN RESULT METADATA
  it("10. TELEMETRY_MINIMIZATION: handlers output structured metadata without raw prompts, attachments, or PII", async () => {
    const registry = buildCanonicalHandlerRegistry();
    const ctx: JobExecutionContext = {
      environment: "local",
      runId: "test-run-1",
      jobClass: "HEALTH_PRIMARY_PROBE",
      jobKey: "google/gemini-2.5-flash",
      scheduledFor: "2026-09-10T12:00:00Z",
      policyVersion: 1,
      workerId: "worker-1",
      fencingToken: 1,
      now: new Date("2026-09-10T12:00:00Z"),
    };

    const healthRes = await registry.getHandler("HEALTH_PRIMARY_PROBE")(ctx);
    expect(healthRes.status).toBe("SUCCESS");
    expect(healthRes.resultMetadata.syntheticProbe).toBe(true);
    expect(healthRes.resultMetadata).not.toHaveProperty("prompt");
    expect(healthRes.resultMetadata).not.toHaveProperty("rawOutput");
    expect(healthRes.resultMetadata).not.toHaveProperty("studentId");
    expect(healthRes.resultMetadata).not.toHaveProperty("apiKey");

    const marketRes = await registry.getHandler("MARKET_METADATA_REFRESH")(ctx);
    expect(marketRes.status).toBe("SUCCESS");
    expect(marketRes.resultMetadata).not.toHaveProperty("credentials");
    expect(marketRes.resultMetadata.snapshotHash).toBeDefined();

    const benchRes = await registry.getHandler("BENCHMARK_FULL_GOLD")(ctx);
    expect(benchRes.status).toBe("SUCCESS");
    expect(benchRes.resultMetadata.promotionReady).toBe(false); // Invariant
  });
});
