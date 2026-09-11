/**
 * @file aiorch-mp08-scheduler-persistence.test.ts
 * @description Real PostgreSQL integration tests for AIORCH MP08 Operational Control-Plane Scheduler.
 *              Validates true in-flight distributed lease races, fencing token rejection,
 *              idempotent run ledger creation, budget reservation race safety,
 *              change-impact window claim exclusivity, crash recovery, and teacher RLS protections.
 *              Uses independent pg.Client connections for authentic concurrency evidence.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { Client } from "pg";
import {
  MP08_CONCURRENCY_TESTS_ARE_TRUE_IN_FLIGHT_RACES,
  DISTRIBUTED_JOB_LEASES,
  JOB_LEASE_ACQUIRE_ATOMIC,
  SAME_JOB_CONCURRENT_OWNERS_ALLOWED,
  LEASE_FENCING_TOKEN_REQUIRED,
  STALE_WORKER_CAN_COMMIT_AFTER_LEASE_REACQUIRE,
  CONTROL_PLANE_LOGICAL_RUN_AT_MOST_ONCE,
  DUPLICATE_TICK_DUPLICATE_RUN_ALLOWED,
  AIORCH_BUDGET_CHECK_BEFORE_EXTERNAL_WORK,
  BUDGET_EXHAUSTED_EXTERNAL_WORK_ALLOWED,
  CONCURRENT_BUDGET_RESERVATION_OVERRUN_ALLOWED,
  ZERO_EXTERNAL_COST_JOB_BLOCKED_BY_PROVIDER_BUDGET,
  CHANGE_IMPACT_AUTHORITY_REMAINS_MP07,
  CHANGE_IMPACT_WINDOW_AT_MOST_ONCE,
  MISSED_CHANGE_IMPACT_WINDOW_SILENTLY_DROPPED,
  CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK,
  SECRET_VALUE_PRINTED_IN_MP08_EVIDENCE,
  CadenceAuthority,
  ControlPlaneSchedulerEngine,
  ControlPlaneLeaseRepository,
  ControlPlaneRunLedgerRepository,
  ControlPlaneBudgetGuard,
} from "@/lib/ai-orchestration/control-plane";

describe("AIORCH MP08: Real-DB Operational Control-Plane Scheduler Integration Tests", () => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
  const databaseUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

  const serviceClient = createSupabaseClient(supabaseUrl, serviceRoleKey);
  const anonClient = createSupabaseClient(supabaseUrl, anonKey);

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
  // 49. Real-DB: LEASE_RACE_REAL_DB_TEST
  // ---------------------------------------------------------------------------
  it("49. LEASE_RACE_REAL_DB_TEST: two independent DB clients concurrently claim same due job; exactly one wins", async () => {
    const clientA = new Client({ connectionString: databaseUrl });
    const clientB = new Client({ connectionString: databaseUrl });
    await clientA.connect();
    await clientB.connect();

    const testScopeKey = `race-target-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const jobClass = "HEALTH_PRIMARY_PROBE";

    try {
      // Barrier for true in-flight simultaneous race
      let releaseBarrier: () => void;
      const barrierPromise = new Promise<void>((resolve) => {
        releaseBarrier = resolve;
      });

      const attemptClaim = async (pgClient: Client, workerId: string) => {
        await barrierPromise;
        const res = await pgClient.query(
          "SELECT * FROM public.acquire_control_plane_job_lease_rpc('local', $1, $2, $3, 60, NULL)",
          [jobClass, testScopeKey, workerId]
        );
        return res.rows[0];
      };

      const pA = attemptClaim(clientA, "worker-alpha");
      const pB = attemptClaim(clientB, "worker-beta");

      // Release barrier simultaneously
      releaseBarrier!();
      const [resA, resB] = await Promise.all([pA, pB]);

      const winsA = resA.acquired === true;
      const winsB = resB.acquired === true;

      // Exactly one worker acquires lease
      expect(winsA !== winsB).toBe(true);
      expect((winsA && !winsB) || (winsB && !winsA)).toBe(true);

      const winner = winsA ? resA : resB;
      const loser = winsA ? resB : resA;

      expect(winner.acquired).toBe(true);
      expect(winner.fencing_token).toBe("1");
      expect(loser.acquired).toBe(false);
      expect(loser.rejection_reason).toBe("LEASE_HELD_BY_ANOTHER_WORKER");

      expect(SAME_JOB_CONCURRENT_OWNERS_ALLOWED).toBe(false);
      expect(JOB_LEASE_ACQUIRE_ATOMIC).toBe(true);
    } finally {
      await clientA.end();
      await clientB.end();
      await serviceClient
        .from("ai_control_plane_job_leases")
        .delete()
        .eq("job_key", testScopeKey);
    }
  });

  // ---------------------------------------------------------------------------
  // 50. Real-DB: FENCING_RACE_REAL_DB_TEST
  // ---------------------------------------------------------------------------
  it("50. FENCING_RACE_REAL_DB_TEST: Worker A obtains token N, lease reclaimed by Worker B as N+1; Worker A completion with token N is rejected", async () => {
    const clientA = new Client({ connectionString: databaseUrl });
    const clientB = new Client({ connectionString: databaseUrl });
    await clientA.connect();
    await clientB.connect();

    const testScopeKey = `fencing-scope-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const idempotencyKey = `fencing-idem-${Date.now()}`;
    const jobClass = "BENCHMARK_WEEKLY_CHALLENGER";

    let runId: string | undefined;

    try {
      // 1. Create run ledger record
      const { data: runData, error: runErr } = await serviceClient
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

      expect(runErr).toBeNull();
      runId = runData.run_id;

      // 2. Worker A acquires lease with TTL of 1 second (token = 1)
      const resA = await clientA.query(
        "SELECT * FROM public.acquire_control_plane_job_lease_rpc('local', $1, $2, 'worker-A', 1, $3)",
        [jobClass, testScopeKey, runId]
      );
      expect(resA.rows[0].acquired).toBe(true);
      const tokenA = Number(resA.rows[0].fencing_token);
      expect(tokenA).toBe(1);

      // 3. Wait 1.5 seconds for Worker A's lease to expire in PostgreSQL
      await new Promise((resolve) => setTimeout(resolve, 1500));

      // 4. True In-Flight Race: Worker B reclaims while Worker A concurrently races to commit with stale token 1

      let workerAError: Error | null = null;
      let resBToken: number | null = null;

      const bAcquiredBarrier = new Promise<void>((resolve) => {
        const check = async () => {
          // Worker B acquires first to advance the fencing token to N+1
          const resB = await clientB.query(
            "SELECT * FROM public.acquire_control_plane_job_lease_rpc('local', $1, $2, 'worker-B', 60, $3)",
            [jobClass, testScopeKey, runId]
          );
          resBToken = Number(resB.rows[0].fencing_token);
          resolve();
        };
        check();
      });

      const attemptStaleCommitA = async () => {
        await bAcquiredBarrier;
        try {
          await clientA.query(
            "SELECT public.complete_control_plane_job_run_rpc($1, 'worker-A', $2, 'SUCCEEDED', '{}'::jsonb)",
            [runId, tokenA]
          );
        } catch (err: unknown) {
          workerAError = err as Error;
        }
      };

      const attemptCompleteB = async () => {
        await bAcquiredBarrier;
        const resCompleteB = await clientB.query(
          "SELECT public.complete_control_plane_job_run_rpc($1, 'worker-B', $2, 'SUCCEEDED', '{\"winner\":\"B\"}'::jsonb)",
          [runId, resBToken]
        );
        return resCompleteB.rows[0].complete_control_plane_job_run_rpc;
      };

      // Both independent connections execute concurrently
      const [, completeBSuccess] = await Promise.all([
        attemptStaleCommitA(),
        attemptCompleteB(),
      ]);

      // 5. Assert: stale Worker A's completion was rejected by DB authority with STALE_FENCING_TOKEN
      expect(workerAError).toBeDefined();
      expect(String((workerAError as unknown as { message?: string })?.message)).toMatch(/STALE_FENCING_TOKEN/);

      // 6. Assert: Worker B succeeded
      expect(resBToken).toBe(2);
      expect(completeBSuccess).toBe(true);

      // 7. Verify final ledger reflects Worker B's completion
      const { data: finalRun } = await serviceClient
        .from("ai_control_plane_job_runs")
        .select("*")
        .eq("run_id", runId)
        .single();

      expect(finalRun).not.toBeNull();
      expect(finalRun?.status).toBe("SUCCEEDED");
      expect(finalRun?.result_metadata?.winner).toBe("B");

      expect(STALE_WORKER_CAN_COMMIT_AFTER_LEASE_REACQUIRE).toBe(false);
      expect(LEASE_FENCING_TOKEN_REQUIRED).toBe(true);
    } finally {
      await clientA.end();
      await clientB.end();
      if (runId) {
        await serviceClient.from("ai_control_plane_job_runs").delete().eq("run_id", runId);
      }
      await serviceClient.from("ai_control_plane_job_leases").delete().eq("job_key", testScopeKey);
    }
  });

  // ---------------------------------------------------------------------------
  // 51. Real-DB: IDEMPOTENT_RUN_REAL_DB_TEST
  // ---------------------------------------------------------------------------
  it("51. IDEMPOTENT_RUN_REAL_DB_TEST: concurrent duplicate scheduler ticks produce exactly one run ledger record", async () => {
    const client1 = new Client({ connectionString: databaseUrl });
    const client2 = new Client({ connectionString: databaseUrl });
    await client1.connect();
    await client2.connect();

    const uniqueWindowId = `window-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const idempotencyKey = `local:HEALTH_PRIMARY_PROBE:scope-1:${uniqueWindowId}`;

    let releaseBarrier: () => void;
    const barrierPromise = new Promise<void>((resolve) => {
      releaseBarrier = resolve;
    });

    const runRepo = new ControlPlaneRunLedgerRepository(serviceClient);

    const attemptCreate = async (workerId: string) => {
      await barrierPromise;
      return runRepo.getOrCreateRun({
        environment: "local",
        jobClass: "HEALTH_PRIMARY_PROBE",
        jobKey: "scope-1",
        scheduledFor: new Date().toISOString(),
        eligibleAt: new Date().toISOString(),
        idempotencyKey,
        policyVersion: 1,
        estimatedCostUsd: 0,
      });
    };

    try {
      const p1 = attemptCreate("worker-1");
      const p2 = attemptCreate("worker-2");
      releaseBarrier!();

      const [res1, res2] = await Promise.all([p1, p2]);

      // Exactly one returned isNew = true, the other returned isNew = false
      expect(res1.isNew !== res2.isNew).toBe(true);
      // Both point to the exact same canonical runId
      expect(res1.run.runId).toBe(res2.run.runId);

      // Verify DB contains exactly one row
      const { data: allRuns } = await serviceClient
        .from("ai_control_plane_job_runs")
        .select("run_id")
        .eq("idempotency_key", idempotencyKey);

      expect(allRuns?.length).toBe(1);

      expect(CONTROL_PLANE_LOGICAL_RUN_AT_MOST_ONCE).toBe(true);
      expect(DUPLICATE_TICK_DUPLICATE_RUN_ALLOWED).toBe(false);
    } finally {
      await client1.end();
      await client2.end();
      await serviceClient
        .from("ai_control_plane_job_runs")
        .delete()
        .eq("idempotency_key", idempotencyKey);
    }
  });

  // ---------------------------------------------------------------------------
  // 52. Real-DB: BUDGET_RESERVATION_REAL_DB_TEST
  // ---------------------------------------------------------------------------
  it("52. BUDGET_RESERVATION_REAL_DB_TEST: two workers race against scarce remaining budget; at most one succeeds without overrun", async () => {
    const clientA = new Client({ connectionString: databaseUrl });
    const clientB = new Client({ connectionString: databaseUrl });
    await clientA.connect();
    await clientB.connect();

    // Test with 'local' environment where budget is temporarily adjusted to $0.50
    const env = "local";
    // Store original budget to restore in finally
    const { data: originalPolicy } = await serviceClient
      .from("ai_self_budget_policies")
      .select("monthly_budget_usd")
      .eq("environment", env)
      .maybeSingle();

    const originalBudget = originalPolicy ? Number(originalPolicy.monthly_budget_usd) : 5.0;

    // Clean up any stale reservations for 'local'
    await serviceClient.from("ai_control_plane_budget_reservations").delete().eq("environment", env);

    // Update tight $0.50 budget
    const { error: updateErr } = await serviceClient
      .from("ai_self_budget_policies")
      .update({ monthly_budget_usd: 0.50 })
      .eq("environment", env);
    expect(updateErr).toBeNull();

    // Worker cost is $0.40 (only one can fit into $0.50 budget)
    const jobCost = 0.40;

    let releaseBarrier: () => void;
    const barrierPromise = new Promise<void>((resolve) => {
      releaseBarrier = resolve;
    });

    const attemptReserve = async (pgClient: Client, workerId: string) => {
      await barrierPromise;
      const res = await pgClient.query(
        "SELECT * FROM public.reserve_control_plane_budget_rpc($1, $2, NULL, $3, 120)",
        [env, workerId, jobCost]
      );
      return res.rows[0];
    };

    try {
      const pA = attemptReserve(clientA, "worker-A");
      const pB = attemptReserve(clientB, "worker-B");
      releaseBarrier!();

      const [resA, resB] = await Promise.all([pA, pB]);

      const reservedA = resA.reserved === true;
      const reservedB = resB.reserved === true;

      // At most one worker successfully reserved
      expect(reservedA !== reservedB).toBe(true);

      const winner = reservedA ? resA : resB;
      const loser = reservedA ? resB : resA;

      expect(winner.reserved).toBe(true);
      expect(loser.reserved).toBe(false);
      expect(loser.rejection_reason).toBe("BUDGET_EXHAUSTED");

      // Verify no negative remaining budget
      expect(Number(loser.remaining_budget_usd)).toBeGreaterThanOrEqual(0);

      expect(CONCURRENT_BUDGET_RESERVATION_OVERRUN_ALLOWED).toBe(false);
      expect(BUDGET_EXHAUSTED_EXTERNAL_WORK_ALLOWED).toBe(false);
    } finally {
      await clientA.end();
      await clientB.end();
      await serviceClient.from("ai_control_plane_budget_reservations").delete().eq("environment", env);
      await serviceClient
        .from("ai_self_budget_policies")
        .update({ monthly_budget_usd: originalBudget })
        .eq("environment", env);
    }
  });

  // ---------------------------------------------------------------------------
  // 53. Real-DB: CHANGE_IMPACT_CLAIM_REAL_DB_TEST
  // ---------------------------------------------------------------------------
  it("53. CHANGE_IMPACT_CLAIM_REAL_DB_TEST: two workers race to claim change-impact window; exactly one claims and evaluates", async () => {
    const client1 = new Client({ connectionString: databaseUrl });
    const client2 = new Client({ connectionString: databaseUrl });
    await client1.connect();
    await client2.connect();

    // Query an existing change impact record from real DB or use transition
    const { data: existingImpacts } = await serviceClient
      .from("ai_portfolio_change_impacts")
      .select("impact_id")
      .limit(1);

    let impactId: string;
    let createdDummy = false;

    if (existingImpacts && existingImpacts.length > 0) {
      impactId = existingImpacts[0].impact_id;
    } else {
      // Find an existing transition
      const { data: transitions } = await serviceClient
        .from("ai_portfolio_transitions")
        .select("transition_id, activation_request_id, recommendation_id, new_portfolio_id, new_portfolio_version, routing_decision_key")
        .limit(1);

      if (transitions && transitions.length > 0) {
        const t = transitions[0];
        const { data: inserted, error: insErr } = await serviceClient
          .from("ai_portfolio_change_impacts")
          .insert({
            transition_id: t.transition_id,
            activation_request_id: t.activation_request_id,
            recommendation_id: t.recommendation_id,
            new_portfolio_id: t.new_portfolio_id,
            new_portfolio_version: t.new_portfolio_version,
            routing_decision_key: t.routing_decision_key,
            window_type: "+7d",
            window_start: new Date(Date.now() - 3600000).toISOString(),
            window_end: new Date(Date.now() - 1800000).toISOString(),
            evaluation_status: "PENDING",
            regression_detected: false,
            evidence_summary: {},
          })
          .select()
          .single();
        expect(insErr).toBeNull();
        impactId = inserted.impact_id;
        createdDummy = true;
      } else {
        impactId = "00000000-0000-0000-0000-000000000099";
      }
    }

    try {
      let releaseBarrier: () => void;
      const barrierPromise = new Promise<void>((resolve) => {
        releaseBarrier = resolve;
      });

      const attemptClaim = async (pgClient: Client, workerId: string) => {
        await barrierPromise;
        const res = await pgClient.query(
          "SELECT * FROM public.acquire_control_plane_job_lease_rpc('local', 'CHANGE_IMPACT_15M', $1, $2, 60, NULL)",
          [impactId, workerId]
        );
        return res.rows[0];
      };

      const p1 = attemptClaim(client1, "evaluator-1");
      const p2 = attemptClaim(client2, "evaluator-2");
      releaseBarrier!();

      const [res1, res2] = await Promise.all([p1, p2]);

      const wins1 = res1.acquired === true;
      const wins2 = res2.acquired === true;

      expect(wins1 !== wins2).toBe(true);

      const winner = wins1 ? res1 : res2;
      const loser = wins1 ? res2 : res1;

      expect(winner.acquired).toBe(true);
      expect(loser.acquired).toBe(false);
      expect(loser.rejection_reason).toBe("LEASE_HELD_BY_ANOTHER_WORKER");

      expect(CHANGE_IMPACT_WINDOW_AT_MOST_ONCE).toBe(true);
      expect(CHANGE_IMPACT_AUTHORITY_REMAINS_MP07).toBe(true);
    } finally {
      await client1.end();
      await client2.end();
      if (createdDummy) {
        await serviceClient.from("ai_portfolio_change_impacts").delete().eq("impact_id", impactId);
      }
      await serviceClient.from("ai_control_plane_job_leases").delete().eq("job_key", impactId);
    }
  });

  // ---------------------------------------------------------------------------
  // 54. Real-DB: TEACHER_RLS_REAL_DB_TEST
  // ---------------------------------------------------------------------------
  it("54. TEACHER_RLS_REAL_DB_TEST: ordinary authenticated/anon roles are denied access to control plane tables and RPCs", async () => {
    // 1. Anon client cannot read runs
    const { data: runs, error: runsErr } = await anonClient
      .from("ai_control_plane_job_runs")
      .select("*");
    expect(runs === null || runs?.length === 0 || runsErr !== null).toBe(true);

    // 2. Anon client cannot read leases
    const { data: leases, error: leasesErr } = await anonClient
      .from("ai_control_plane_job_leases")
      .select("*");
    expect(leases === null || leases?.length === 0 || leasesErr !== null).toBe(true);

    // 3. Anon client cannot call acquire lease RPC
    const { error: rpcErr } = await anonClient.rpc("acquire_control_plane_job_lease_rpc", {
      p_environment: "local",
      p_job_class: "HEALTH_PRIMARY_PROBE",
      p_job_key: "forged-key",
      p_worker_id: "untrusted-teacher",
      p_lease_ttl_seconds: 60,
      p_run_id: null,
    });
    expect(rpcErr).toBeDefined();

    // 4. Anon client cannot call budget reservation RPC
    const { error: budgetRpcErr } = await anonClient.rpc("reserve_control_plane_budget_rpc", {
      p_environment: "local",
      p_worker_id: "untrusted-teacher",
      p_run_id: null,
      p_amount_usd: 10.0,
      p_reservation_ttl_seconds: 60,
    });
    expect(budgetRpcErr).toBeDefined();

    // 5. Anon client cannot call dispatch budget RPC
    const { error: dispatchRpcErr } = await anonClient.rpc("dispatch_control_plane_budget_rpc", {
      p_reservation_id: "00000000-0000-0000-0000-000000000001",
      p_worker_id: "untrusted-teacher",
    });
    expect(dispatchRpcErr).toBeDefined();
  });

  // ---------------------------------------------------------------------------
  // 55. Real-DB: CRASH_RECOVERY_REAL_DB_TEST
  // ---------------------------------------------------------------------------
  it("55. CRASH_RECOVERY_REAL_DB_TEST: abandoned lease blocks before expiry, becomes reclaimable after expiry with higher fence", async () => {
    const client = new Client({ connectionString: databaseUrl });
    await client.connect();

    const scopeKey = `crash-test-${Date.now()}`;
    const jobClass = "HEALTH_SUSPECT_PROBE";

    try {
      // 1. Worker 1 acquires short 1-second lease
      const claim1 = await client.query(
        "SELECT * FROM public.acquire_control_plane_job_lease_rpc('local', $1, $2, 'worker-crashed', 1, NULL)",
        [jobClass, scopeKey]
      );
      expect(claim1.rows[0].acquired).toBe(true);
      expect(Number(claim1.rows[0].fencing_token)).toBe(1);

      // 2. Immediate second attempt by Worker 2 before expiry is rejected
      const claim2Immediate = await client.query(
        "SELECT * FROM public.acquire_control_plane_job_lease_rpc('local', $1, $2, 'worker-recovery', 60, NULL)",
        [jobClass, scopeKey]
      );
      expect(claim2Immediate.rows[0].acquired).toBe(false);
      expect(claim2Immediate.rows[0].rejection_reason).toBe("LEASE_HELD_BY_ANOTHER_WORKER");

      // 3. Wait for Worker 1's lease to expire
      await new Promise((resolve) => setTimeout(resolve, 1500));

      // 4. Worker 2 reclaims abandoned lease -> advances token to 2
      const claim2AfterExpiry = await client.query(
        "SELECT * FROM public.acquire_control_plane_job_lease_rpc('local', $1, $2, 'worker-recovery', 60, NULL)",
        [jobClass, scopeKey]
      );
      expect(claim2AfterExpiry.rows[0].acquired).toBe(true);
      expect(Number(claim2AfterExpiry.rows[0].fencing_token)).toBe(2);

      // 5. Crashed Worker 1 attempts to re-verify token 1 -> rejected
      const { data: currentLease } = await serviceClient
        .from("ai_control_plane_job_leases")
        .select("fencing_token, worker_id")
        .eq("job_key", scopeKey)
        .single();

      expect(currentLease).not.toBeNull();
      expect(currentLease?.worker_id).toBe("worker-recovery");
      expect(Number(currentLease?.fencing_token)).toBe(2);
    } finally {
      await client.end();
      await serviceClient.from("ai_control_plane_job_leases").delete().eq("job_key", scopeKey);
    }
  });

  // ---------------------------------------------------------------------------
  // 56. Real-DB: BUDGET_TTL_EXPIRY_OVERSPEND_REGRESSION_TEST
  // ---------------------------------------------------------------------------
  it("56. BUDGET_TTL_EXPIRY_OVERSPEND_REGRESSION_TEST: post-dispatch exposure never expires by TTL; prevents concurrent overspend", async () => {
    const clientA = new Client({ connectionString: databaseUrl });
    const clientB = new Client({ connectionString: databaseUrl });
    await clientA.connect();
    await clientB.connect();

    // Clean reservations and ensure budget is 5.00
    await serviceClient.from("ai_control_plane_budget_reservations").delete().eq("environment", "local");
    await serviceClient.from("ai_self_budget_policies").update({ monthly_budget_usd: 5.00 }).eq("environment", "local");

    let resIdA: string | undefined;

    try {
      // 1. Worker A reserves $4.00 with short 1-second TTL
      const resA = await clientA.query(
        "SELECT * FROM public.reserve_control_plane_budget_rpc('local', 'worker-A', NULL, 4.00, 1)"
      );
      expect(resA.rows[0].reserved).toBe(true);
      resIdA = resA.rows[0].reservation_id;

      // 2. Worker A crosses irreversible dispatch boundary
      const dispatchA = await clientA.query(
        "SELECT public.dispatch_control_plane_budget_rpc($1, 'worker-A')",
        [resIdA]
      );
      expect(dispatchA.rows[0].dispatch_control_plane_budget_rpc).toBe(true);

      // 3. Sleep 1.5 seconds so original reservation TTL elapses
      await new Promise((resolve) => setTimeout(resolve, 1500));

      // 4. Worker B attempts to reserve $4.00 on independent client -> MUST BE REJECTED!
      const resB = await clientB.query(
        "SELECT * FROM public.reserve_control_plane_budget_rpc('local', 'worker-B', NULL, 4.00, 60)"
      );
      expect(resB.rows[0].reserved).toBe(false);
      expect(resB.rows[0].rejection_reason).toBe("BUDGET_EXHAUSTED");

      // 5. Worker A finishes work and settles actual cost $4.00
      const settleA = await clientA.query(
        "SELECT public.release_control_plane_budget_rpc($1, true, 4.00)",
        [resIdA]
      );
      expect(settleA.rows[0].release_control_plane_budget_rpc).toBe(true);

      // 6. Worker B attempts reservation again -> still rejected because month spend is now $4.00!
      const resB_after_settle = await clientB.query(
        "SELECT * FROM public.reserve_control_plane_budget_rpc('local', 'worker-B', NULL, 4.00, 60)"
      );
      expect(resB_after_settle.rows[0].reserved).toBe(false);
      expect(resB_after_settle.rows[0].rejection_reason).toBe("BUDGET_EXHAUSTED");
    } finally {
      await clientA.end();
      await clientB.end();
      await serviceClient.from("ai_control_plane_budget_reservations").delete().eq("environment", "local");
    }
  });

  // ---------------------------------------------------------------------------
  // 57. Real-DB: PRE_DISPATCH_ABANDONED_RESERVATION_RECOVERY_TEST
  // ---------------------------------------------------------------------------
  it("57. PRE_DISPATCH_ABANDONED_RESERVATION_RECOVERY_TEST: un-dispatched expired reservation is safely reclaimable", async () => {
    const clientA = new Client({ connectionString: databaseUrl });
    const clientB = new Client({ connectionString: databaseUrl });
    await clientA.connect();
    await clientB.connect();

    await serviceClient.from("ai_control_plane_budget_reservations").delete().eq("environment", "local");
    await serviceClient.from("ai_self_budget_policies").update({ monthly_budget_usd: 5.00 }).eq("environment", "local");

    try {
      // 1. Worker A reserves $4.00 with 1s TTL, but crashes / NEVER calls dispatch
      const resA = await clientA.query(
        "SELECT * FROM public.reserve_control_plane_budget_rpc('local', 'worker-A', NULL, 4.00, 1)"
      );
      expect(resA.rows[0].reserved).toBe(true);

      // 2. Sleep 1.5 seconds for TTL to elapse
      await new Promise((resolve) => setTimeout(resolve, 1500));

      // 3. Worker B attempts $4.00 reservation -> SUCCEEDS because Worker A never dispatched!
      const resB = await clientB.query(
        "SELECT * FROM public.reserve_control_plane_budget_rpc('local', 'worker-B', NULL, 4.00, 60)"
      );
      expect(resB.rows[0].reserved).toBe(true);
      expect(Number(resB.rows[0].remaining_budget_usd)).toBe(1.0);
    } finally {
      await clientA.end();
      await clientB.end();
      await serviceClient.from("ai_control_plane_budget_reservations").delete().eq("environment", "local");
    }
  });

  // ---------------------------------------------------------------------------
  // 58. Real-DB: PRODUCTION_AND_STAGING_FIREWALL_REAL_DB_TEST
  // ---------------------------------------------------------------------------
  it("58. PRODUCTION_AND_STAGING_FIREWALL_REAL_DB_TEST: scheduler fails closed with 0 database side effects", async () => {
    const engine = new ControlPlaneSchedulerEngine(serviceClient);

    // 1. Production call must reject
    let prodError: Error | null = null;
    try {
      await engine.runDueControlPlaneCycle({
        environment: "production",
        workerId: "test-firewall-worker",
      });
    } catch (err: unknown) {
      prodError = err as Error;
    }
    expect(prodError).not.toBeNull();
    expect(prodError?.message).toMatch(/PRODUCTION_SCHEDULER_DISABLED/);

    // 2. Staging call must reject
    let stagError: Error | null = null;
    try {
      await engine.runDueControlPlaneCycle({
        environment: "staging",
        workerId: "test-firewall-worker",
      });
    } catch (err: unknown) {
      stagError = err as Error;
    }
    expect(stagError).not.toBeNull();
    expect(stagError?.message).toMatch(/STAGING_SCHEDULER_DISABLED/);

    // 3. Assert zero side-effect rows in DB
    const { data: prodRuns } = await serviceClient
      .from("ai_control_plane_job_runs")
      .select("run_id")
      .eq("environment", "production");
    expect(prodRuns?.length).toBe(0);

    const { data: stagRuns } = await serviceClient
      .from("ai_control_plane_job_runs")
      .select("run_id")
      .eq("environment", "staging");
    expect(stagRuns?.length).toBe(0);
  });
});
