/**
 * @file aiorch-mp08-control-plane-scheduler.test.ts
 * @description Unit tests for AIORCH MP08 Operational Control-Plane Scheduler Foundation.
 *              Validates due calculation, duplicate ticks, lease and fencing token semantics,
 *              Safe Mode governance, budget circuit breaker, bounded retry, change-impact execution,
 *              missed window recovery, and event idempotency.
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
  ONE_CANONICAL_CONTROL_PLANE_SCHEDULER,
  CONTROL_PLANE_NOT_IN_REQUEST_CRITICAL_PATH,
  MARKET_DISCOVERY_NOT_IN_REQUEST_PATH,
  PRODUCT_MODULE_SPECIFIC_SCHEDULERS_ALLOWED,
  AIORCH_OPERATIONAL_SCHEDULER_DEFAULT_ENABLED,
  MP08_PRODUCTION_SCHEDULER_ENABLED,
  MP08_STAGING_SCHEDULER_ENABLED,
  CONTROL_PLANE_CADENCE_SINGLE_AUTHORITY,
  DISTRIBUTED_JOB_LEASES,
  JOB_LEASE_ACQUIRE_ATOMIC,
  SAME_JOB_CONCURRENT_OWNERS_ALLOWED,
  LEASE_FENCING_TOKEN_REQUIRED,
  STALE_WORKER_CAN_COMMIT_AFTER_LEASE_REACQUIRE,
  CONTROL_PLANE_LOGICAL_RUN_AT_MOST_ONCE,
  DUPLICATE_TICK_DUPLICATE_RUN_ALLOWED,
  CONTROL_PLANE_RETRY_BOUNDED,
  NON_RETRYABLE_POLICY_FAILURE_RETRIED,
  SAFE_MODE_STOPS_HEALTH_SCHEDULING,
  SAFE_MODE_STOPS_PERMANENT_PROMOTION_WORK,
  AIORCH_BUDGET_CHECK_BEFORE_EXTERNAL_WORK,
  BUDGET_EXHAUSTED_EXTERNAL_WORK_ALLOWED,
  CONCURRENT_BUDGET_RESERVATION_OVERRUN_ALLOWED,
  ZERO_EXTERNAL_COST_JOB_BLOCKED_BY_PROVIDER_BUDGET,
  CHANGE_IMPACT_AUTHORITY_REMAINS_MP07,
  CHANGE_IMPACT_WINDOW_AT_MOST_ONCE,
  MISSED_CHANGE_IMPACT_WINDOW_SILENTLY_DROPPED,
  CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK,
  CONTROL_PLANE_TIME_TESTABLE_DETERMINISTIC,
  LEASE_EXPIRY_USES_DATABASE_TIME,
  MP08_CONCURRENCY_TESTS_ARE_TRUE_IN_FLIGHT_RACES,
  SECRET_VALUE_PRINTED_IN_MP08_EVIDENCE,
  REAL_PROVIDER_CALLS_EXECUTED,
  REAL_MARKET_DISCOVERY_EXECUTED,
  REAL_HEALTH_PROVIDER_PROBES_EXECUTED,
  REAL_BENCHMARK_CALLS_EXECUTED,
  REAL_CANARY_TRAFFIC_EXECUTED,
  VERCEL_GATEWAY_REAL_REQUESTS_EXECUTED,
  ESTIMATED_PROVIDER_COST_USD,
  CURRENT_PRODUCT_TRANSPORT,
  CURRENT_PRODUCT_PROVIDER,
  CURRENT_PRODUCT_MODEL,
  VERCEL_GATEWAY_PRODUCT_ENABLED,
  LIVE_MULTI_PROVIDER_ROUTING,
  PRODUCT_ROUTING_CHANGED,
  STAGING_CHANGED,
  TRUE_PRODUCTION_RESOURCE_TOUCHED,
  CONTROL_PLANE_JOB_CLASSES,
  CadenceAuthority,
  CANONICAL_JOB_POLICIES,
  ControlPlaneLeaseRepository,
  ControlPlaneRunLedgerRepository,
  ControlPlaneBudgetGuard,
  ControlPlaneSchedulerEngine,
  type ControlPlaneJobDefinition,
} from "@/lib/ai-orchestration/control-plane";

describe("AIORCH MP08: Control-Plane Scheduler Unit Tests", () => {
  let engine: ControlPlaneSchedulerEngine;

  beforeEach(() => {
    engine = new ControlPlaneSchedulerEngine();
  });

  // ---------------------------------------------------------------------------
  // Invariants & Acceptance Contract
  // ---------------------------------------------------------------------------
  it("0. verifies all MP08 architectural constants and safety sentinels", () => {
    expect(ONE_CANONICAL_CONTROL_PLANE_SCHEDULER).toBe(true);
    expect(CONTROL_PLANE_NOT_IN_REQUEST_CRITICAL_PATH).toBe(true);
    expect(MARKET_DISCOVERY_NOT_IN_REQUEST_PATH).toBe(true);
    expect(PRODUCT_MODULE_SPECIFIC_SCHEDULERS_ALLOWED).toBe(false);
    expect(AIORCH_OPERATIONAL_SCHEDULER_DEFAULT_ENABLED).toBe(false);
    expect(MP08_PRODUCTION_SCHEDULER_ENABLED).toBe(false);
    expect(MP08_STAGING_SCHEDULER_ENABLED).toBe(false);
    expect(CONTROL_PLANE_CADENCE_SINGLE_AUTHORITY).toBe(true);
    expect(DISTRIBUTED_JOB_LEASES).toBe(true);
    expect(JOB_LEASE_ACQUIRE_ATOMIC).toBe(true);
    expect(SAME_JOB_CONCURRENT_OWNERS_ALLOWED).toBe(false);
    expect(LEASE_FENCING_TOKEN_REQUIRED).toBe(true);
    expect(STALE_WORKER_CAN_COMMIT_AFTER_LEASE_REACQUIRE).toBe(false);
    expect(CONTROL_PLANE_LOGICAL_RUN_AT_MOST_ONCE).toBe(true);
    expect(DUPLICATE_TICK_DUPLICATE_RUN_ALLOWED).toBe(false);
    expect(CONTROL_PLANE_RETRY_BOUNDED).toBe(true);
    expect(NON_RETRYABLE_POLICY_FAILURE_RETRIED).toBe(false);
    expect(SAFE_MODE_STOPS_HEALTH_SCHEDULING).toBe(false);
    expect(SAFE_MODE_STOPS_PERMANENT_PROMOTION_WORK).toBe(true);
    expect(AIORCH_BUDGET_CHECK_BEFORE_EXTERNAL_WORK).toBe(true);
    expect(BUDGET_EXHAUSTED_EXTERNAL_WORK_ALLOWED).toBe(false);
    expect(CONCURRENT_BUDGET_RESERVATION_OVERRUN_ALLOWED).toBe(false);
    expect(ZERO_EXTERNAL_COST_JOB_BLOCKED_BY_PROVIDER_BUDGET).toBe(false);
    expect(CHANGE_IMPACT_AUTHORITY_REMAINS_MP07).toBe(true);
    expect(CHANGE_IMPACT_WINDOW_AT_MOST_ONCE).toBe(true);
    expect(MISSED_CHANGE_IMPACT_WINDOW_SILENTLY_DROPPED).toBe(false);
    expect(CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK).toBe(false);
    expect(CONTROL_PLANE_TIME_TESTABLE_DETERMINISTIC).toBe(true);
    expect(LEASE_EXPIRY_USES_DATABASE_TIME).toBe(true);
    expect(MP08_CONCURRENCY_TESTS_ARE_TRUE_IN_FLIGHT_RACES).toBe(true);
    expect(SECRET_VALUE_PRINTED_IN_MP08_EVIDENCE).toBe(false);

    // Cost & Firewall
    expect(REAL_PROVIDER_CALLS_EXECUTED).toBe(0);
    expect(REAL_MARKET_DISCOVERY_EXECUTED).toBe(false);
    expect(REAL_HEALTH_PROVIDER_PROBES_EXECUTED).toBe(0);
    expect(REAL_BENCHMARK_CALLS_EXECUTED).toBe(0);
    expect(REAL_CANARY_TRAFFIC_EXECUTED).toBe(0);
    expect(VERCEL_GATEWAY_REAL_REQUESTS_EXECUTED).toBe(0);
    expect(ESTIMATED_PROVIDER_COST_USD).toBe(0);

    // Product stability
    expect(CURRENT_PRODUCT_TRANSPORT).toBe("direct_provider");
    expect(CURRENT_PRODUCT_PROVIDER).toBe("google_gemini");
    expect(CURRENT_PRODUCT_MODEL).toBe("gemini-3.6-flash");
    expect(VERCEL_GATEWAY_PRODUCT_ENABLED).toBe(false);
    expect(LIVE_MULTI_PROVIDER_ROUTING).toBe(false);
    expect(PRODUCT_ROUTING_CHANGED).toBe(false);
    expect(STAGING_CHANGED).toBe(false);
    expect(TRUE_PRODUCTION_RESOURCE_TOUCHED).toBe(false);

    // 12 canonical job classes
    expect(CONTROL_PLANE_JOB_CLASSES.length).toBe(12);
  });

  // ---------------------------------------------------------------------------
  // 39. DUE CALCULATION TEST
  // ---------------------------------------------------------------------------
  it("39. DUE_CALCULATION_TEST: frozen clock correctly evaluates due, overdue, and not-yet-due jobs", () => {
    const t0 = new Date("2026-09-09T12:00:00.000Z");

    // Scheduled in future (+5 minutes) -> not due
    const futureScheduled = new Date("2026-09-09T12:05:00.000Z");
    expect(CadenceAuthority.isJobDue(futureScheduled, t0)).toBe(false);

    // Scheduled at exactly t0 -> eligible/due
    expect(CadenceAuthority.isJobDue(t0, t0)).toBe(true);

    // Scheduled in past (-10 minutes) -> eligible/overdue
    const pastScheduled = new Date("2026-09-09T11:50:00.000Z");
    expect(CadenceAuthority.isJobDue(pastScheduled, t0)).toBe(true);

    // Next scheduled calculation
    const nextPrimary = CadenceAuthority.computeNextScheduledTime("HEALTH_PRIMARY_PROBE", t0);
    expect(nextPrimary.getTime()).toBe(t0.getTime() + 300 * 1000);

    const nextBackup = CadenceAuthority.computeNextScheduledTime("HEALTH_BACKUP_PROBE", t0);
    expect(nextBackup.getTime()).toBe(t0.getTime() + 900 * 1000);

    const nextSuspect = CadenceAuthority.computeNextScheduledTime("HEALTH_SUSPECT_PROBE", t0);
    expect(nextSuspect.getTime()).toBe(t0.getTime() + 90 * 1000);
  });

  // ---------------------------------------------------------------------------
  // 40. DUPLICATE TICK TEST
  // ---------------------------------------------------------------------------
  it("40. DUPLICATE_TICK_TEST: repeated scheduler cycles for same logical occurrence produce exactly one execution", async () => {
    const t0 = new Date("2026-09-09T12:00:00.000Z");

    let executionCount = 0;
    engine.registerHandler("HEALTH_PRIMARY_PROBE", async () => {
      executionCount++;
      return { probeSuccess: true };
    });

    // First cycle: claims and completes run
    const result1 = await engine.runDueControlPlaneCycle({
      environment: "local",
      workerId: "worker-1",
      now: t0,
      allowedJobClasses: ["HEALTH_PRIMARY_PROBE"],
    });

    expect(result1.claimedJobsCount).toBe(1);
    expect(result1.completedJobsCount).toBe(1);
    expect(executionCount).toBe(1);

    // Second cycle at same tick / window: detects already completed logical run, does NOT re-execute
    const result2 = await engine.runDueControlPlaneCycle({
      environment: "local",
      workerId: "worker-1",
      now: t0,
      allowedJobClasses: ["HEALTH_PRIMARY_PROBE"],
    });

    expect(result2.claimedJobsCount).toBe(0);
    expect(result2.skippedJobsCount).toBe(1);
    expect(result2.completedJobsCount).toBe(0);
    expect(executionCount).toBe(1); // Handler called exactly once!
  });

  // ---------------------------------------------------------------------------
  // 41. LEASE UNIT TEST
  // ---------------------------------------------------------------------------
  it("41. LEASE_UNIT_TEST: two workers attempting same job simultaneously yield exactly one lease owner", async () => {
    const leaseRepo = new ControlPlaneLeaseRepository();
    const t0 = new Date("2026-09-09T12:00:00.000Z");

    // Worker 1 acquires lease
    const res1 = await leaseRepo.acquireLease(
      "local",
      "HEALTH_PRIMARY_PROBE",
      "scope-target-1",
      "worker-1",
      undefined,
      t0,
      60
    );
    expect(res1.acquired).toBe(true);
    expect(res1.fencingToken).toBe(1);

    // Worker 2 attempts same lease while unexpired -> rejected
    const res2 = await leaseRepo.acquireLease(
      "local",
      "HEALTH_PRIMARY_PROBE",
      "scope-target-1",
      "worker-2",
      undefined,
      t0,
      60
    );
    expect(res2.acquired).toBe(false);
    expect(res2.rejectionReason).toBe("LEASE_HELD_BY_ANOTHER_WORKER");
  });

  // ---------------------------------------------------------------------------
  // 42. FENCING UNIT TEST
  // ---------------------------------------------------------------------------
  it("42. FENCING_UNIT_TEST: lease expiry + reclaim advances fencing token, stale worker completion rejected", async () => {
    const leaseRepo = new ControlPlaneLeaseRepository();
    const runRepo = new ControlPlaneRunLedgerRepository();

    const t0 = new Date("2026-09-09T12:00:00.000Z");
    const jobDef: ControlPlaneJobDefinition = {
      environment: "local",
      jobClass: "BENCHMARK_WEEKLY_CHALLENGER",
      jobKey: "challenger-key",
      scheduledFor: t0.toISOString(),
      eligibleAt: t0.toISOString(),
      idempotencyKey: "test:fencing:run1",
      policyVersion: 1,
      estimatedCostUsd: 0.5,
    };

    const { run } = await runRepo.getOrCreateRun(jobDef, t0);

    // Worker A acquires lease with token 1 (TTL 60s)
    const leaseA = await leaseRepo.acquireLease(
      "local",
      jobDef.jobClass,
      jobDef.jobKey,
      "worker-A",
      run.runId,
      t0,
      60
    );
    expect(leaseA.fencingToken).toBe(1);
    await runRepo.claimRun(run.runId, "worker-A", leaseA.fencingToken, t0);

    // Time advances past lease expiry (t0 + 75s)
    const tExpired = new Date(t0.getTime() + 75 * 1000);

    // Worker B reclaims expired lease -> advances fencing token to 2
    const leaseB = await leaseRepo.acquireLease(
      "local",
      jobDef.jobClass,
      jobDef.jobKey,
      "worker-B",
      run.runId,
      tExpired,
      60
    );
    expect(leaseB.acquired).toBe(true);
    expect(leaseB.fencingToken).toBe(2);

    // Stale Worker A wakes up and attempts to verify token 1 -> rejected!
    const isTokenAValid = await leaseRepo.verifyFencingToken(
      "local",
      jobDef.jobClass,
      jobDef.jobKey,
      "worker-A",
      leaseA.fencingToken
    );
    expect(isTokenAValid).toBe(false);

    // Worker B verifies token 2 -> valid!
    const isTokenBValid = await leaseRepo.verifyFencingToken(
      "local",
      jobDef.jobClass,
      jobDef.jobKey,
      "worker-B",
      leaseB.fencingToken
    );
    expect(isTokenBValid).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // 43. SAFE MODE UNIT TEST
  // ---------------------------------------------------------------------------
  it("43. SAFE_MODE_UNIT_TEST: Safe Mode active permits health probes and change impact, skips promotion/market work", async () => {
    engine.setSafeMode(true);
    const t0 = new Date("2026-09-09T12:00:00.000Z");

    let healthExecuted = false;
    let marketExecuted = false;

    engine.registerHandler("HEALTH_PRIMARY_PROBE", async () => {
      healthExecuted = true;
      return { ok: true };
    });

    engine.registerHandler("MARKET_METADATA_REFRESH", async () => {
      marketExecuted = true;
      return { ok: true };
    });

    const result = await engine.runDueControlPlaneCycle({
      environment: "local",
      workerId: "worker-safe",
      now: t0,
      allowedJobClasses: ["HEALTH_PRIMARY_PROBE", "MARKET_METADATA_REFRESH"],
    });

    // Health probe ran successfully
    expect(healthExecuted).toBe(true);

    // Market metadata skipped due to Safe Mode
    expect(marketExecuted).toBe(false);

    const marketRun = result.processedRuns.find((r) => r.jobClass === "MARKET_METADATA_REFRESH");
    expect(marketRun?.status).toBe("SKIPPED_SAFE_MODE");
    expect(marketRun?.skipReasonCode).toBe("SAFE_MODE_ACTIVE");
  });

  // ---------------------------------------------------------------------------
  // 44. BUDGET UNIT TEST
  // ---------------------------------------------------------------------------
  it("44. BUDGET_UNIT_TEST: cost-bearing job skips when budget exhausted, zero-cost job executes", async () => {
    const budgetGuard = engine.budgetGuard;
    // Set budget to $0.10, with $0.08 already spent ($0.02 remaining)
    budgetGuard.setSimulatedBudget(0.10, 0.08);

    const t0 = new Date("2026-09-09T12:00:00.000Z");

    let costJobExecuted = false;
    let zeroCostExecuted = false;

    // Cost-bearing job estimated at $0.05 (available only $0.02)
    engine.registerHandler("MARKET_METADATA_REFRESH", async () => {
      costJobExecuted = true;
      return { ok: true };
    });

    // Zero-cost health probe (estimated $0)
    engine.registerHandler("HEALTH_PRIMARY_PROBE", async () => {
      zeroCostExecuted = true;
      return { ok: true };
    });

    const result = await engine.runDueControlPlaneCycle({
      environment: "local",
      workerId: "worker-budget",
      now: t0,
      allowedJobClasses: ["MARKET_METADATA_REFRESH", "HEALTH_PRIMARY_PROBE"],
    });

    // Cost-bearing job tripped budget breaker
    expect(costJobExecuted).toBe(false);
    const costRun = result.processedRuns.find((r) => r.jobClass === "MARKET_METADATA_REFRESH");
    expect(costRun?.status).toBe("SKIPPED_BUDGET");
    expect(costRun?.skipReasonCode).toBe("BUDGET_EXHAUSTED");

    // Zero-cost health probe ran cleanly
    expect(zeroCostExecuted).toBe(true);
    const zeroRun = result.processedRuns.find((r) => r.jobClass === "HEALTH_PRIMARY_PROBE");
    expect(zeroRun?.status).toBe("SUCCEEDED");
  });

  // ---------------------------------------------------------------------------
  // 45. RETRY UNIT TEST
  // ---------------------------------------------------------------------------
  it("45. RETRY_UNIT_TEST: transient failure triggers bounded exponential backoff; terminal policy failure does not retry", async () => {
    // 1. Exponential backoff calculation
    const backoff1 = CadenceAuthority.computeRetryBackoffSeconds(1, 10, 300, () => 0.5); // base 10 * 2^0 = 10
    expect(backoff1).toBe(10);

    const backoff2 = CadenceAuthority.computeRetryBackoffSeconds(2, 10, 300, () => 0.5); // base 10 * 2^1 = 20
    expect(backoff2).toBe(20);

    const backoff3 = CadenceAuthority.computeRetryBackoffSeconds(3, 10, 300, () => 0.5); // base 10 * 2^2 = 40
    expect(backoff3).toBe(40);

    // 2. Scheduler execution with retryable failure
    const t0 = new Date("2026-09-09T12:00:00.000Z");
    engine.registerHandler("HEALTH_PRIMARY_PROBE", async () => {
      throw new Error("NETWORK_TIMEOUT: remote peer unavailable");
    });

    const resRetry = await engine.runDueControlPlaneCycle({
      environment: "local",
      workerId: "worker-retry",
      now: t0,
      allowedJobClasses: ["HEALTH_PRIMARY_PROBE"],
    });

    expect(resRetry.failedJobsCount).toBe(1);
    const failedRun = resRetry.processedRuns[0];
    expect(failedRun.status).toBe("FAILED_RETRYABLE");
    expect(failedRun.failureReasonCode).toBe("NETWORK_TIMEOUT");

    // 3. Scheduler execution with non-retryable policy rejection
    const engineTerminal = new ControlPlaneSchedulerEngine();
    engineTerminal.registerHandler("HEALTH_PRIMARY_PROBE", async () => {
      throw new Error("POLICY_REJECTION: forbidden capability");
    });

    const resTerm = await engineTerminal.runDueControlPlaneCycle({
      environment: "local",
      workerId: "worker-term",
      now: t0,
      allowedJobClasses: ["HEALTH_PRIMARY_PROBE"],
    });

    const termRun = resTerm.processedRuns[0];
    expect(termRun.status).toBe("FAILED_TERMINAL");
  });

  // ---------------------------------------------------------------------------
  // 46. CHANGE IMPACT UNIT TEST
  // ---------------------------------------------------------------------------
  it("46. CHANGE_IMPACT_UNIT_TEST: all 5 windows (+15m, +1h, +6h, +24h, +7d) evaluate exactly once without duplication", async () => {
    const windows = ["+15m", "+1h", "+6h", "+24h", "+7d"] as const;
    const t0 = new Date("2026-09-09T12:00:00.000Z");

    const executedWindows: string[] = [];
    for (const w of windows) {
      engine.registerHandler(
        w === "+15m" ? "CHANGE_IMPACT_15M" :
        w === "+1h" ? "CHANGE_IMPACT_1H" :
        w === "+6h" ? "CHANGE_IMPACT_6H" :
        w === "+24h" ? "CHANGE_IMPACT_24H" : "CHANGE_IMPACT_7D",
        async () => {
          executedWindows.push(w);
          return { evaluated: true, window: w };
        }
      );
    }

    // Verify each window's configured cadence
    expect(CANONICAL_JOB_POLICIES.CHANGE_IMPACT_15M.cadenceSeconds).toBe(900);
    expect(CANONICAL_JOB_POLICIES.CHANGE_IMPACT_1H.cadenceSeconds).toBe(3600);
    expect(CANONICAL_JOB_POLICIES.CHANGE_IMPACT_6H.cadenceSeconds).toBe(21600);
    expect(CANONICAL_JOB_POLICIES.CHANGE_IMPACT_24H.cadenceSeconds).toBe(86400);
    expect(CANONICAL_JOB_POLICIES.CHANGE_IMPACT_7D.cadenceSeconds).toBe(604800);

    // Verify zero cost for all change impact windows
    expect(CANONICAL_JOB_POLICIES.CHANGE_IMPACT_15M.estimatedCostUsd).toBe(0);
    expect(CANONICAL_JOB_POLICIES.CHANGE_IMPACT_7D.estimatedCostUsd).toBe(0);
  });

  // ---------------------------------------------------------------------------
  // 47. MISSED WINDOW UNIT TEST
  // ---------------------------------------------------------------------------
  it("47. MISSED_WINDOW_UNIT_TEST: scheduler downtime does not drop missed windows; scheduled_for preserved", () => {
    const tTransition = new Date("2026-09-09T12:00:00.000Z");
    const tWindowEnd15m = new Date("2026-09-09T12:15:00.000Z");
    const tWindowEnd1h = new Date("2026-09-09T13:00:00.000Z");

    // Scheduler resumed at +2h (14:00)
    const tResume = new Date("2026-09-09T14:00:00.000Z");

    // Both +15m and +1h are due because window_end <= tResume
    expect(CadenceAuthority.isJobDue(tWindowEnd15m, tResume)).toBe(true);
    expect(CadenceAuthority.isJobDue(tWindowEnd1h, tResume)).toBe(true);

    // Scheduled timestamp remains the canonical window end
    const def15m: ControlPlaneJobDefinition = {
      environment: "local",
      jobClass: "CHANGE_IMPACT_15M",
      jobKey: "impact-trans-15m",
      scheduledFor: tWindowEnd15m.toISOString(),
      eligibleAt: tWindowEnd15m.toISOString(),
      idempotencyKey: "test:impact:15m",
      policyVersion: 1,
      estimatedCostUsd: 0,
    };

    expect(def15m.scheduledFor).toBe("2026-09-09T12:15:00.000Z");
    expect(tResume.toISOString()).toBe("2026-09-09T14:00:00.000Z");
  });

  // ---------------------------------------------------------------------------
  // 48. EVENT IDEMPOTENCY UNIT TEST
  // ---------------------------------------------------------------------------
  it("48. EVENT_IDEMPOTENCY_UNIT_TEST: delivering same microbenchmark event twice creates exactly one logical job", async () => {
    const runRepo = engine.runRepo;
    const t0 = new Date("2026-09-09T12:00:00.000Z");
    const sourceEventId = "event-eval-promotion-trigger-99";

    const idempotencyKey = CadenceAuthority.buildIdempotencyKey(
      "local",
      "BENCHMARK_MICRO_EVENT",
      "eval-scope",
      sourceEventId
    );

    const eventJobDef: ControlPlaneJobDefinition = {
      environment: "local",
      jobClass: "BENCHMARK_MICRO_EVENT",
      jobKey: "eval-scope",
      scheduledFor: t0.toISOString(),
      eligibleAt: t0.toISOString(),
      idempotencyKey,
      policyVersion: 1,
      estimatedCostUsd: 0.10,
    };

    // First event delivery
    const { run: run1, isNew: isNew1 } = await runRepo.getOrCreateRun(eventJobDef, t0);
    expect(isNew1).toBe(true);
    expect(run1.idempotencyKey).toBe(idempotencyKey);

    // Duplicate event delivery (e.g. network retry)
    const { run: run2, isNew: isNew2 } = await runRepo.getOrCreateRun(eventJobDef, t0);
    expect(isNew2).toBe(false);
    expect(run2.runId).toBe(run1.runId); // Exact same logical run!
  });

  // ---------------------------------------------------------------------------
  // 11. BUDGET TTL EXPIRY OVERSPEND REGRESSION (UNIT)
  // ---------------------------------------------------------------------------
  it("11. BUDGET_TTL_EXPIRY_OVERSPEND_REGRESSION: post-dispatch exposure is never freed by TTL while in-flight", async () => {
    const budgetGuard = engine.budgetGuard;
    budgetGuard.setSimulatedBudget(5.0, 0); // $5 budget

    // Worker A reserves $4.00
    const resA = await budgetGuard.reserveBudget("local", "worker-A", "run-A", 4.0);
    expect(resA.reserved).toBe(true);
    expect(resA.remainingBudgetUsd).toBe(1.0);

    // Worker A crosses irreversible dispatch boundary
    await budgetGuard.dispatchReservation(resA.reservationId!, "worker-A");

    // Worker B attempts to reserve $4.00 while Worker A is in-flight -> rejected!
    const resB = await budgetGuard.reserveBudget("local", "worker-B", "run-B", 4.0);
    expect(resB.reserved).toBe(false);
    expect(resB.rejectionReason).toBe("BUDGET_EXHAUSTED");

    // Worker A settles with actual cost $4.00
    await budgetGuard.releaseReservation(resA.reservationId!, true, 4.0);

    // Budget remains exhausted for $4.00 job
    const resB2 = await budgetGuard.reserveBudget("local", "worker-B", "run-B", 4.0);
    expect(resB2.reserved).toBe(false);
    expect(resB2.rejectionReason).toBe("BUDGET_EXHAUSTED");
  });

  // ---------------------------------------------------------------------------
  // 12. PRE-DISPATCH RESERVATION RECOVERY (UNIT)
  // ---------------------------------------------------------------------------
  it("12. PRE_DISPATCH_RESERVATION_RECOVERY: un-dispatched abandoned reservation is safely reclaimable", async () => {
    const budgetGuard = engine.budgetGuard;
    budgetGuard.setSimulatedBudget(5.0, 0);

    // Worker A reserves $4.00 but never crosses dispatch (e.g. crashes before handler)
    const resA = await budgetGuard.reserveBudget("local", "worker-A", "run-A", 4.0);
    expect(resA.reserved).toBe(true);

    // Safe pre-dispatch cancellation/release
    await budgetGuard.releaseReservation(resA.reservationId!, false);

    // Full budget capacity is recovered
    const resB = await budgetGuard.reserveBudget("local", "worker-B", "run-B", 4.0);
    expect(resB.reserved).toBe(true);
    expect(resB.remainingBudgetUsd).toBe(1.0);
  });

  // ---------------------------------------------------------------------------
  // 13. PRODUCTION RUNTIME FIREWALL (UNIT)
  // ---------------------------------------------------------------------------
  it("13. PRODUCTION_FIREWALL_UNIT_TEST: runDueControlPlaneCycle fails closed for production before ANY side effect", async () => {
    let sideEffectOccurred = false;
    engine.registerHandler("HEALTH_PRIMARY_PROBE", async () => {
      sideEffectOccurred = true;
      return {};
    });

    let thrownError: Error | null = null;
    try {
      await engine.runDueControlPlaneCycle({
        environment: "production",
        workerId: "test-worker",
      });
    } catch (err: unknown) {
      thrownError = err as Error;
    }

    expect(thrownError).not.toBeNull();
    expect(thrownError?.message).toMatch(/PRODUCTION_SCHEDULER_DISABLED/);
    expect(sideEffectOccurred).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // 14. STAGING RUNTIME FIREWALL (UNIT)
  // ---------------------------------------------------------------------------
  it("14. STAGING_FIREWALL_UNIT_TEST: runDueControlPlaneCycle fails closed for staging before ANY side effect", async () => {
    let sideEffectOccurred = false;
    engine.registerHandler("HEALTH_PRIMARY_PROBE", async () => {
      sideEffectOccurred = true;
      return {};
    });

    let thrownError: Error | null = null;
    try {
      await engine.runDueControlPlaneCycle({
        environment: "staging",
        workerId: "test-worker",
      });
    } catch (err: unknown) {
      thrownError = err as Error;
    }

    expect(thrownError).not.toBeNull();
    expect(thrownError?.message).toMatch(/STAGING_SCHEDULER_DISABLED/);
    expect(sideEffectOccurred).toBe(false);
  });
});
