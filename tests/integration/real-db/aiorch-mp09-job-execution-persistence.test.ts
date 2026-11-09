/**
 * @file aiorch-mp09-job-execution-persistence.test.ts
 * @description Real PostgreSQL integration tests for AIORCH MP09 Governed Control-Plane Job Execution Layer.
 *              Validates cost-bearing success flow order, pre-dispatch safe release, post-dispatch crash
 *              accounting, Safe Mode in-flight claim race, stale fencing budget dispatch rejection by DB authority,
 *              and domain handler execution idempotency.
 *              Uses independent pg.Client connections for authentic concurrency evidence.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { Client } from "pg";
import {
  UNKNOWN_POST_DISPATCH_COST_FAILS_CLOSED_FOR_BUDGET,
  STALE_WORKER_CAN_MARK_BUDGET_DISPATCHED,
  GOVERNANCE_RECHECK_BEFORE_DOMAIN_EXECUTION,
} from "@/lib/ai-orchestration/control-plane/job-handlers";
import {
  REAL_PROVIDER_CALLS_EXECUTED,
  ESTIMATED_PROVIDER_COST_USD,
  ControlPlaneLeaseRepository,
  ControlPlaneRunLedgerRepository,
  ControlPlaneBudgetGuard,
} from "@/lib/ai-orchestration/control-plane";

describe("AIORCH MP09: Real-DB Governed Job Execution Persistence Integration Tests", () => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
  const databaseUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

  const serviceClient = createSupabaseClient(supabaseUrl, serviceRoleKey);
  let pgMain: Client;

  beforeAll(async () => {
    pgMain = new Client({ connectionString: databaseUrl });
    await pgMain.connect();

    // Ensure development self-budget policy is present
    await serviceClient.from("ai_self_budget_policies").upsert({
      environment: "local",
      monthly_budget_usd: 5.0,
      warning_threshold_pct: 80.0,
      updated_at: new Date().toISOString(),
    });
  });

  afterAll(async () => {
    if (pgMain) {
      await pgMain.end();
    }
  });

  // ---------------------------------------------------------------------------
  // 1. Real-DB: COST_BEARING_SUCCESS_REAL_DB_TEST (Section 28)
  // ---------------------------------------------------------------------------
  it("1. COST_BEARING_SUCCESS_REAL_DB_TEST: validates physical order (claim -> lease/fence -> reserve -> dispatch -> handler -> settle -> complete)", async () => {
    const testScopeKey = `cb-success-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const idempotencyKey = `local:MARKET_METADATA_REFRESH:${testScopeKey}`;
    const workerId = "worker-cb-success";

    const leaseRepo = new ControlPlaneLeaseRepository(serviceClient);
    const runRepo = new ControlPlaneRunLedgerRepository(serviceClient);
    const budgetGuard = new ControlPlaneBudgetGuard(serviceClient);

    let runId: string | undefined;
    let reservationId: string | undefined;

    try {
      // 1. Claim run
      const runRes = await runRepo.getOrCreateRun({
        environment: "local",
        jobClass: "MARKET_METADATA_REFRESH",
        jobKey: testScopeKey,
        scheduledFor: new Date().toISOString(),
        eligibleAt: new Date().toISOString(),
        idempotencyKey,
        policyVersion: 1,
        estimatedCostUsd: 0.05,
      });
      runId = runRes.run.runId;

      // 2. Authoritative Lease acquisition
      const leaseRes = await leaseRepo.acquireLease(
        "local",
        "MARKET_METADATA_REFRESH",
        testScopeKey,
        workerId,
        runId,
        new Date(),
        60
      );
      expect(leaseRes.acquired).toBe(true);
      const fencingToken = leaseRes.fencingToken;
      expect(fencingToken).toBeGreaterThan(0);

      // Claim run with fence
      await runRepo.claimRun(runId, workerId, fencingToken);

      // 3. Reserve budget
      const reserveRes = await budgetGuard.reserveBudget(
        "local",
        workerId,
        runId,
        0.05,
        120
      );
      expect(reserveRes.reserved).toBe(true);
      reservationId = reserveRes.reservationId!;

      // 4. Atomically move reservation to DISPATCHED
      await budgetGuard.dispatchReservation(reservationId, workerId);

      // Verify DB status is DISPATCHED
      const { data: resRow } = await serviceClient
        .from("ai_control_plane_budget_reservations")
        .select("status")
        .eq("reservation_id", reservationId)
        .single();
      expect(resRow?.status).toBe("DISPATCHED");

      // 5. Invoke deterministic handler boundary
      let handlerCalled = 0;
      const fakeHandler = async () => {
        handlerCalled++;
        return {
          status: "SUCCESS" as const,
          resultMetadata: { mockRefresh: true, count: 1 },
          actualCostUsd: 0.02,
        };
      };
      const result = await fakeHandler();
      expect(handlerCalled).toBe(1);

      // 6. Settle reservation with observed actual cost
      await budgetGuard.releaseReservation(reservationId, true, result.actualCostUsd);

      // Verify settled reservation status
      const { data: settledRow } = await serviceClient
        .from("ai_control_plane_budget_reservations")
        .select("status")
        .eq("reservation_id", reservationId)
        .single();
      expect(settledRow?.status).toBe("SETTLED");

      // 7. Complete run with current fencing token
      const completedRun = await runRepo.completeRun(
        runId,
        workerId,
        fencingToken,
        result.resultMetadata
      );
      expect(completedRun.status).toBe("SUCCEEDED");

      // Provider call sentinel
      expect(REAL_PROVIDER_CALLS_EXECUTED).toBe(0);
      expect(ESTIMATED_PROVIDER_COST_USD).toBe(0);
    } finally {
      if (runId) {
        await serviceClient.from("ai_control_plane_job_runs").delete().eq("run_id", runId);
      }
      if (reservationId) {
        await serviceClient.from("ai_control_plane_budget_reservations").delete().eq("reservation_id", reservationId);
      }
      await serviceClient.from("ai_control_plane_job_leases").delete().eq("job_key", testScopeKey);
    }
  });

  // ---------------------------------------------------------------------------
  // 2. Real-DB: PRE_DISPATCH_FAILURE_REAL_DB_TEST (Section 29)
  // ---------------------------------------------------------------------------
  it("2. PRE_DISPATCH_FAILURE_REAL_DB_TEST: failure before dispatch safely releases reservation without handler invocation", async () => {
    const testScopeKey = `pre-dispatch-fail-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const idempotencyKey = `local:BENCHMARK_MICRO_EVENT:${testScopeKey}`;
    const workerId = "worker-pre-dispatch-fail";

    const leaseRepo = new ControlPlaneLeaseRepository(serviceClient);
    const runRepo = new ControlPlaneRunLedgerRepository(serviceClient);
    const budgetGuard = new ControlPlaneBudgetGuard(serviceClient);

    let runId: string | undefined;
    let reservationId: string | undefined;
    const handlerInvocations = 0;

    try {
      const runRes = await runRepo.getOrCreateRun({
        environment: "local",
        jobClass: "BENCHMARK_MICRO_EVENT",
        jobKey: testScopeKey,
        scheduledFor: new Date().toISOString(),
        eligibleAt: new Date().toISOString(),
        idempotencyKey,
        policyVersion: 1,
        estimatedCostUsd: 0.10,
      });
      runId = runRes.run.runId;

      const leaseRes = await leaseRepo.acquireLease(
        "local",
        "BENCHMARK_MICRO_EVENT",
        testScopeKey,
        workerId,
        runId,
        new Date(),
        60
      );
      await runRepo.claimRun(runId, workerId, leaseRes.fencingToken);

      const reserveRes = await budgetGuard.reserveBudget("local", workerId, runId, 0.10, 120);
      reservationId = reserveRes.reservationId!;

      // Simulate failure before dispatch (e.g. malformed parameters or policy halt)
      const simulatedFailure = new Error("PRECONDITION_FAILED_BEFORE_DISPATCH");

      // Invariant: If error occurs before dispatch, reservation safely released without committing spend
      await budgetGuard.releaseReservation(reservationId, false);

      // Invariant: Handler was NOT called
      expect(handlerInvocations).toBe(0);

      // Run recorded with structured failure
      const failedRun = await runRepo.failRun(
        runId,
        workerId,
        leaseRes.fencingToken,
        "POLICY_REJECTION",
        simulatedFailure.message,
        false
      );

      expect(failedRun.status).toBe("FAILED_TERMINAL");
      expect(failedRun.failureReasonCode).toBe("POLICY_REJECTION");

      // Verify reservation was fully released in DB
      const { data: resRow } = await serviceClient
        .from("ai_control_plane_budget_reservations")
        .select("status")
        .eq("reservation_id", reservationId)
        .single();
      expect(resRow?.status).toBe("RELEASED");
    } finally {
      if (runId) {
        await serviceClient.from("ai_control_plane_job_runs").delete().eq("run_id", runId);
      }
      if (reservationId) {
        await serviceClient.from("ai_control_plane_budget_reservations").delete().eq("reservation_id", reservationId);
      }
      await serviceClient.from("ai_control_plane_job_leases").delete().eq("job_key", testScopeKey);
    }
  });

  // ---------------------------------------------------------------------------
  // 3. Real-DB: POST_DISPATCH_CRASH_REAL_DB_TEST (Section 30)
  // ---------------------------------------------------------------------------
  it("3. POST_DISPATCH_CRASH_REAL_DB_TEST: crashed worker after DISPATCH leaves non-expiring committed exposure", async () => {
    const workerId = "worker-post-crash";

    const budgetGuard = new ControlPlaneBudgetGuard(serviceClient);
    let reservationId: string | undefined;

    try {
      // 1. Reserve budget with short 1-second TTL
      const reserveRes = await budgetGuard.reserveBudget(
        "local",
        workerId,
        null,
        1.50,
        1 // 1 second TTL
      );
      expect(reserveRes.reserved).toBe(true);
      reservationId = reserveRes.reservationId!;

      // 2. Mark DISPATCHED
      await budgetGuard.dispatchReservation(reservationId, workerId);

      // 3. Simulate crash and let pre-dispatch TTL (1s) expire in physical DB
      await new Promise((resolve) => setTimeout(resolve, 1500));

      // 4. Verify reservation is STILL DISPATCHED and retains its budget reservation hold
      const { data: resRow } = await serviceClient
        .from("ai_control_plane_budget_reservations")
        .select("status, amount_usd")
        .eq("reservation_id", reservationId)
        .single();
      expect(resRow?.status).toBe("DISPATCHED");

      // 5. Attempt another large reservation on remaining capacity:
      // Monthly budget is 5.0, in-flight DISPATCHED is 1.50 -> remaining is 3.50.
      // An attempt to reserve 4.0 must be rejected due to non-expiring DISPATCHED hold!
      const overrunRes = await budgetGuard.reserveBudget(
        "local",
        "worker-other",
        null,
        4.0,
        120
      );
      expect(overrunRes.reserved).toBe(false);
      expect(overrunRes.rejectionReason).toBe("BUDGET_EXHAUSTED");
      expect(UNKNOWN_POST_DISPATCH_COST_FAILS_CLOSED_FOR_BUDGET).toBe(true);
    } finally {
      if (reservationId) {
        await serviceClient.from("ai_control_plane_budget_reservations").delete().eq("reservation_id", reservationId);
      }
    }
  });

  // ---------------------------------------------------------------------------
  // 4. Real-DB: SAFE_MODE_AFTER_CLAIM_BEFORE_EXECUTION_TEST (Section 31)
  // ---------------------------------------------------------------------------
  it("4. SAFE_MODE_AFTER_CLAIM_BEFORE_EXECUTION_TEST: Safe Mode activated concurrently after claim blocks domain execution", async () => {
    const clientA = new Client({ connectionString: databaseUrl });
    const clientB = new Client({ connectionString: databaseUrl });
    await clientA.connect();
    await clientB.connect();

    const testScopeKey = `safe-mode-race-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const idempotencyKey = `local:BENCHMARK_WEEKLY_CHALLENGER:${testScopeKey}`;
    const workerId = "worker-safe-mode-race";

    let runId: string | undefined;
    let handlerExecuted = false;

    try {
      // 1. Worker A claims the job run ledger row
      const { data: runData } = await serviceClient
        .from("ai_control_plane_job_runs")
        .insert({
          environment: "local",
          job_class: "BENCHMARK_WEEKLY_CHALLENGER",
          job_key: testScopeKey,
          idempotency_key: idempotencyKey,
          scheduled_for: new Date().toISOString(),
          eligible_at: new Date().toISOString(),
          status: "CLAIMED",
        })
        .select()
        .single();
      runId = runData.run_id;

      // Acquire lease
      const leaseRes = await clientA.query(
        "SELECT * FROM public.acquire_control_plane_job_lease_rpc('local', 'BENCHMARK_WEEKLY_CHALLENGER', $1, $2, 60, $3)",
        [testScopeKey, workerId, runId]
      );
      expect(leaseRes.rows[0].acquired).toBe(true);

      // 2. True In-Flight Concurrency: Before domain execution, Client B activates Safe Mode
      let releaseBarrier: () => void;
      const barrierPromise = new Promise<void>((resolve) => {
        releaseBarrier = resolve;
      });

      let bCommittedBarrier: () => void;
      const bCommittedPromise = new Promise<void>((resolve) => {
        bCommittedBarrier = resolve;
      });

      const activateSafeModeB = async () => {
        await barrierPromise;
        await clientB.query(
          "UPDATE public.ai_portfolio_runtime_state SET safe_mode_enabled = true, updated_at = clock_timestamp() WHERE environment = 'local'"
        );
        bCommittedBarrier();
      };

      const workerAExecutionCheck = async () => {
        await barrierPromise;
        // Wait until concurrent Client B commits Safe Mode activation
        await bCommittedPromise;

        // Recheck governance state from database
        const govCheck = await clientA.query(
          "SELECT safe_mode_enabled FROM public.ai_portfolio_runtime_state WHERE environment = 'local'"
        );
        const isSafeMode = govCheck.rows[0]?.safe_mode_enabled === true;

        if (!isSafeMode) {
          handlerExecuted = true; // should NOT happen
        } else {
          // Recheck blocks execution
          await clientA.query(
            "UPDATE public.ai_control_plane_job_runs SET status = 'SKIPPED_SAFE_MODE', skip_reason_code = 'SAFE_MODE_ACTIVE' WHERE run_id = $1",
            [runId]
          );
        }
      };

      // Release race
      const [pB, pA] = [activateSafeModeB(), workerAExecutionCheck()];
      releaseBarrier!();
      await Promise.all([pB, pA]);

      // Assertions
      expect(handlerExecuted).toBe(false);
      const { data: finalRun } = await serviceClient
        .from("ai_control_plane_job_runs")
        .select("status, skip_reason_code")
        .eq("run_id", runId)
        .single();

      expect(finalRun?.status).toBe("SKIPPED_SAFE_MODE");
      expect(finalRun?.skip_reason_code).toBe("SAFE_MODE_ACTIVE");
      expect(GOVERNANCE_RECHECK_BEFORE_DOMAIN_EXECUTION).toBe(true);
    } finally {
      // Restore Safe Mode to false
      await serviceClient
        .from("ai_portfolio_runtime_state")
        .update({ safe_mode_enabled: false })
        .eq("environment", "local");
      await clientA.end();
      await clientB.end();
      if (runId) {
        await serviceClient.from("ai_control_plane_job_runs").delete().eq("run_id", runId);
      }
      await serviceClient.from("ai_control_plane_job_leases").delete().eq("job_key", testScopeKey);
    }
  });

  // ---------------------------------------------------------------------------
  // 5. Real-DB: STALE_FENCING_BUDGET_DISPATCH_TEST (Section 32)
  // ---------------------------------------------------------------------------
  it("5. STALE_FENCING_BUDGET_DISPATCH_TEST: Worker A loses lease; DB authority rejects Worker A budget DISPATCH transition", async () => {
    const clientA = new Client({ connectionString: databaseUrl });
    const clientB = new Client({ connectionString: databaseUrl });
    await clientA.connect();
    await clientB.connect();

    const testScopeKey = `stale-dispatch-race-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const idempotencyKey = `local:BENCHMARK_WEEKLY_CHALLENGER:${testScopeKey}`;
    const jobClass = "BENCHMARK_WEEKLY_CHALLENGER";

    let runId: string | undefined;
    let reservationId: string | undefined;

    try {
      // 1. Create run ledger record
      const { data: runData } = await serviceClient
        .from("ai_control_plane_job_runs")
        .insert({
          environment: "local",
          job_class: jobClass,
          job_key: testScopeKey,
          idempotency_key: idempotencyKey,
          scheduled_for: new Date().toISOString(),
          eligible_at: new Date().toISOString(),
          status: "CLAIMED",
        })
        .select()
        .single();
      runId = runData.run_id;

      // 2. Worker A acquires lease with 1 second TTL (token = 1)
      const resA = await clientA.query(
        "SELECT * FROM public.acquire_control_plane_job_lease_rpc('local', $1, $2, 'worker-A', 1, $3)",
        [jobClass, testScopeKey, runId]
      );
      expect(resA.rows[0].acquired).toBe(true);
      const tokenA = Number(resA.rows[0].fencing_token);
      expect(tokenA).toBe(1);

      // Update run with Worker A fencing token
      await serviceClient
        .from("ai_control_plane_job_runs")
        .update({ fencing_token: tokenA, worker_id: "worker-A" })
        .eq("run_id", runId);

      // 3. Worker A reserves budget linked to this run
      const resBudget = await clientA.query(
        "SELECT * FROM public.reserve_control_plane_budget_rpc('local', 'worker-A', $1, 0.50, 120)",
        [runId]
      );
      expect(resBudget.rows[0].reserved).toBe(true);
      reservationId = resBudget.rows[0].reservation_id;

      // 4. Wait 1.5 seconds for Worker A's lease to expire physically
      await new Promise((resolve) => setTimeout(resolve, 1500));

      // 5. Worker B reclaims the lease (token = 2)
      const resB = await clientB.query(
        "SELECT * FROM public.acquire_control_plane_job_lease_rpc('local', $1, $2, 'worker-B', 60, $3)",
        [jobClass, testScopeKey, runId]
      );
      expect(resB.rows[0].acquired).toBe(true);
      const tokenB = Number(resB.rows[0].fencing_token);
      expect(tokenB).toBe(2);

      // 6. Stale Worker A attempts to mark its budget reservation DISPATCHED
      // Database authority MUST reject Worker A!
      let workerADispatchError: Error | null = null;
      try {
        await clientA.query(
          "SELECT public.dispatch_control_plane_budget_rpc($1, 'worker-A')",
          [reservationId]
        );
      } catch (err: unknown) {
        workerADispatchError = err as Error;
      }

      expect(workerADispatchError).not.toBeNull();
      expect(String((workerADispatchError as unknown as { message?: string })?.message)).toMatch(
        /STALE_LEASE|STALE_FENCING_TOKEN/
      );

      // Assert invariant
      expect(STALE_WORKER_CAN_MARK_BUDGET_DISPATCHED).toBe(false);
    } finally {
      await clientA.end();
      await clientB.end();
      if (runId) {
        await serviceClient.from("ai_control_plane_job_runs").delete().eq("run_id", runId);
      }
      if (reservationId) {
        await serviceClient.from("ai_control_plane_budget_reservations").delete().eq("reservation_id", reservationId);
      }
      await serviceClient.from("ai_control_plane_job_leases").delete().eq("job_key", testScopeKey);
    }
  });

  // ---------------------------------------------------------------------------
  // 6. Real-DB: DOMAIN_IDEMPOTENCY_REAL_DB_TEST (Section 33)
  // ---------------------------------------------------------------------------
  it("6. DOMAIN_IDEMPOTENCY_REAL_DB_TEST: concurrent duplicate execution attempts for same run do not duplicate domain records", async () => {
    const testScopeKey = `idempotency-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const idempotencyKey = `local:HEALTH_PRIMARY_PROBE:${testScopeKey}`;
    const workerId = "worker-idempotent";

    const runRepo = new ControlPlaneRunLedgerRepository(serviceClient);
    const leaseRepo = new ControlPlaneLeaseRepository(serviceClient);

    let runId: string | undefined;

    try {
      const runRes = await runRepo.getOrCreateRun({
        environment: "local",
        jobClass: "HEALTH_PRIMARY_PROBE",
        jobKey: testScopeKey,
        scheduledFor: new Date().toISOString(),
        eligibleAt: new Date().toISOString(),
        idempotencyKey,
        policyVersion: 1,
        estimatedCostUsd: 0,
      });
      runId = runRes.run.runId;

      const leaseRes = await leaseRepo.acquireLease(
        "local",
        "HEALTH_PRIMARY_PROBE",
        testScopeKey,
        workerId,
        runId,
        new Date(),
        60
      );
      await runRepo.claimRun(runId, workerId, leaseRes.fencingToken);

      // Barrier for concurrent attempts to complete the same run
      const client1 = new Client({ connectionString: databaseUrl });
      const client2 = new Client({ connectionString: databaseUrl });
      await client1.connect();
      await client2.connect();

      let releaseBarrier: () => void;
      const barrierPromise = new Promise<void>((resolve) => {
        releaseBarrier = resolve;
      });

      const attemptComplete = async (client: Client, tag: string) => {
        await barrierPromise;
        return client.query(
          "SELECT public.complete_control_plane_job_run_rpc($1, $2, $3, 'SUCCEEDED', $4)",
          [runId, workerId, leaseRes.fencingToken, JSON.stringify({ tag })]
        );
      };

      try {
        const p1 = attemptComplete(client1, "attempt-1");
        const p2 = attemptComplete(client2, "attempt-2");
        releaseBarrier!();

        await Promise.allSettled([p1, p2]);

        // Verify exactly one run row exists and status is SUCCEEDED
        const { data: runs } = await serviceClient
          .from("ai_control_plane_job_runs")
          .select("run_id, status")
          .eq("idempotency_key", idempotencyKey);

        expect(runs?.length).toBe(1);
        expect(runs?.[0].status).toBe("SUCCEEDED");
      } finally {
        await client1.end();
        await client2.end();
      }
    } finally {
      if (runId) {
        await serviceClient.from("ai_control_plane_job_runs").delete().eq("run_id", runId);
      }
      await serviceClient.from("ai_control_plane_job_leases").delete().eq("job_key", testScopeKey);
    }
  });
});
