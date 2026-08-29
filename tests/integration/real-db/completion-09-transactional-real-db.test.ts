import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { Client } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEST_TEACHER_1 = "00000000-0000-4000-f000-000000000091";
const TEST_TEACHER_2 = "00000000-0000-4000-f000-000000000092";
const TEST_FRESH_TEACHER = "00000000-0000-4000-f000-000000000093";

describe("Completion 09 / F05 — Real-DB Atomic AI Usage Quota Reservation & Concurrency Verification", () => {
  let pgClient: Client;
  let adminClient: SupabaseClient;
  let anonClient: SupabaseClient;

  beforeAll(async () => {
    pgClient = new Client({ connectionString: DATABASE_URL });
    await pgClient.connect();

    adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });

    // Seed test users in auth.users if not present
    for (const uid of [TEST_TEACHER_1, TEST_TEACHER_2, TEST_FRESH_TEACHER]) {
      await adminClient.auth.admin.createUser({
        id: uid,
        email: `teacher_c09_${uid.slice(-4)}@example.com`,
        password: "Password123!",
        email_confirm: true,
      }).catch(() => null);

      // Clean existing events for clean test run
      await pgClient.query("DELETE FROM public.ai_usage_events WHERE user_id = $1", [uid]);
      await pgClient.query("DELETE FROM public.feature_cooldowns WHERE user_id = $1", [uid]);
      await pgClient.query("DELETE FROM public.user_entitlements WHERE user_id = $1", [uid]);
    }
  });

  afterAll(async () => {
    if (pgClient) {
      await pgClient.end().catch(() => null);
    }
  });

  test("1. Catalog Verification: public.profea_check_and_reserve_ai_usage exists with SECURITY DEFINER and safe search_path", async () => {
    const res = await pgClient.query(`
      SELECT p.proname, p.prosecdef, pg_get_function_identity_arguments(p.oid) as args, p.proconfig
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = 'profea_check_and_reserve_ai_usage';
    `);

    expect(res.rows.length).toBe(1);
    expect(res.rows[0].prosecdef).toBe(true);
    expect(res.rows[0].proconfig).toEqual(expect.arrayContaining(["search_path=public, pg_temp"]));
  });

  test("2. Privilege Boundary: anon cannot execute profea_check_and_reserve_ai_usage", async () => {
    const { error } = await anonClient.rpc("profea_check_and_reserve_ai_usage", {
      p_user_id: TEST_TEACHER_1,
      p_idempotency_key: "anon_forbidden_key_12345",
      p_operation: "rubric",
      p_task_class: "rubric",
      p_requested_tier: "standard",
      p_task_weight: 1,
      p_is_heavy: false,
    });

    expect(error).toBeTruthy();
    expect(String(error?.message || "").toLowerCase()).toContain("permission denied");
  });

  test("3. Normal Allow: A reservation inside available quota succeeds and records reserved event", async () => {
    const key = `key_normal_allow_${Date.now()}`;
    const { data, error } = await adminClient.rpc("profea_check_and_reserve_ai_usage", {
      p_user_id: TEST_TEACHER_1,
      p_idempotency_key: key,
      p_operation: "rubric",
      p_task_class: "rubric",
      p_requested_tier: "standard",
      p_task_weight: 1,
      p_is_heavy: false,
    });

    expect(error).toBeNull();
    expect(data.allowed).toBe(true);
    expect(data.applied_tier).toBe("standard");
    expect(data.task_weight).toBe(1);
    expect(data.reservation_id).toBeTruthy();

    const ev = await pgClient.query(
      "SELECT status, was_blocked, task_weight FROM public.ai_usage_events WHERE user_id = $1 AND idempotency_key = $2",
      [TEST_TEACHER_1, key]
    );
    expect(ev.rows.length).toBe(1);
    expect(ev.rows[0].status).toBe("reserved");
    expect(ev.rows[0].was_blocked).toBe(false);
  });

  test("4. Idempotent Replay: Repeating the same idempotency key does not consume double quota", async () => {
    const key = `key_idempotent_replay_${Date.now()}`;
    
    // First call
    const first = await adminClient.rpc("profea_check_and_reserve_ai_usage", {
      p_user_id: TEST_TEACHER_1,
      p_idempotency_key: key,
      p_operation: "simple questions",
      p_task_class: "simple_questions",
      p_requested_tier: "standard",
      p_task_weight: 1,
      p_is_heavy: false,
    });
    expect(first.data.allowed).toBe(true);

    // Second call with exact same key
    const second = await adminClient.rpc("profea_check_and_reserve_ai_usage", {
      p_user_id: TEST_TEACHER_1,
      p_idempotency_key: key,
      p_operation: "simple questions",
      p_task_class: "simple_questions",
      p_requested_tier: "standard",
      p_task_weight: 1,
      p_is_heavy: false,
    });
    expect(second.data.allowed).toBe(false);
    expect(second.data.idempotent).toBe(true);
    expect(second.data.reason).toBe("ALREADY_IN_PROGRESS");

    // Only one row exists in database
    const count = await pgClient.query(
      "SELECT count(*) as cnt FROM public.ai_usage_events WHERE user_id = $1 AND idempotency_key = $2",
      [TEST_TEACHER_1, key]
    );
    expect(parseInt(count.rows[0].cnt, 10)).toBe(1);
  });

  test("5. Normal Deny: A reservation exceeding quota is denied and records blocked event", async () => {
    // Fill free standard daily limit (5 points total). Currently TEST_TEACHER_1 has 2 points used.
    // Insert 3 points directly so total used = 5.
    await adminClient.rpc("profea_check_and_reserve_ai_usage", {
      p_user_id: TEST_TEACHER_1,
      p_idempotency_key: `key_fill_1_${Date.now()}`,
      p_operation: "rubric",
      p_task_class: "rubric",
      p_requested_tier: "standard",
      p_task_weight: 1,
      p_is_heavy: false,
    });
    await adminClient.rpc("profea_check_and_reserve_ai_usage", {
      p_user_id: TEST_TEACHER_1,
      p_idempotency_key: `key_fill_2_${Date.now()}`,
      p_operation: "rubric",
      p_task_class: "rubric",
      p_requested_tier: "standard",
      p_task_weight: 2,
      p_is_heavy: false,
    });

    // Now total standard usage = 1 + 1 + 1 + 2 = 5 points (limit reached).
    // An attempt for another standard point with a distinct key must be blocked (or degraded to basic if available).
    // For a free user with basic available (limit 20), requesting standard degrades to basic.
    // Fill basic limit to 20 to test hard denial.
    await pgClient.query(
      "INSERT INTO public.ai_usage_events (id, user_id, idempotency_key, operation, task_class, model_tier, requested_tier, applied_tier, task_weight, was_degraded, was_blocked, status) VALUES (gen_random_uuid(), $1, $2, 'generic', 'generic', 'basic', 'basic', 'basic', 20, false, false, 'consumed')",
      [TEST_TEACHER_1, `key_basic_max_${Date.now()}`]
    );

    // Now standard is 5/5 and basic is 20/20 -> requesting standard cannot degrade, must be DENIED!
    const overflowKey = `key_overflow_${Date.now()}`;
    const res = await adminClient.rpc("profea_check_and_reserve_ai_usage", {
      p_user_id: TEST_TEACHER_1,
      p_idempotency_key: overflowKey,
      p_operation: "rubric",
      p_task_class: "rubric",
      p_requested_tier: "standard",
      p_task_weight: 1,
      p_is_heavy: false,
    });

    expect(res.data.allowed).toBe(false);
    expect(res.data.was_blocked).toBe(true);

    const blockedRow = await pgClient.query(
      "SELECT status, was_blocked FROM public.ai_usage_events WHERE user_id = $1 AND idempotency_key = $2",
      [TEST_TEACHER_1, overflowKey]
    );
    expect(blockedRow.rows.length).toBe(1);
    expect(blockedRow.rows[0].status).toBe("blocked");
    expect(blockedRow.rows[0].was_blocked).toBe(true);
  });

  test("6. Concurrent Different Keys (MANDATORY): Competing requests serialize atomically without overspending", async () => {
    // Setup TEST_TEACHER_2: Free user (daily standard limit: 5).
    // Seed 3 points of usage so remaining capacity is exactly 2 points.
    await pgClient.query("DELETE FROM public.ai_usage_events WHERE user_id = $1", [TEST_TEACHER_2]);
    await pgClient.query(
      "INSERT INTO public.ai_usage_events (id, user_id, idempotency_key, operation, task_class, model_tier, requested_tier, applied_tier, task_weight, was_degraded, was_blocked, status) VALUES (gen_random_uuid(), $1, 'seed_pre_used_3pts', 'rubric', 'rubric', 'standard', 'standard', 'standard', 3, false, false, 'consumed')",
      [TEST_TEACHER_2]
    );
    // Also max out basic so degradation is not possible
    await pgClient.query(
      "INSERT INTO public.ai_usage_events (id, user_id, idempotency_key, operation, task_class, model_tier, requested_tier, applied_tier, task_weight, was_degraded, was_blocked, status) VALUES (gen_random_uuid(), $1, 'seed_max_basic', 'rewrite', 'rewrite', 'basic', 'basic', 'basic', 20, false, false, 'consumed')",
      [TEST_TEACHER_2]
    );

    // Launch 6 simultaneous concurrent requests each requesting 1 point of standard usage
    // Capacity remaining: 2. Expected: exactly 2 succeed, 4 denied.
    const concurrentKeys = Array.from({ length: 6 }, (_, i) => `key_concurrent_diff_${i}_${Date.now()}`);

    const results = await Promise.all(
      concurrentKeys.map((key) =>
        adminClient.rpc("profea_check_and_reserve_ai_usage", {
          p_user_id: TEST_TEACHER_2,
          p_idempotency_key: key,
          p_operation: "rubric",
          p_task_class: "rubric",
          p_requested_tier: "standard",
          p_task_weight: 1,
          p_is_heavy: false,
        })
      )
    );

    const allowedCount = results.filter((r) => r.data?.allowed === true).length;
    const blockedCount = results.filter((r) => r.data?.allowed === false).length;

    expect(allowedCount).toBe(2);
    expect(blockedCount).toBe(4);

    // Total persisted standard usage for TEST_TEACHER_2 must be exactly 3 (seed) + 2 (allowed) = 5 <= 5
    const totalStandard = await pgClient.query(
      "SELECT SUM(task_weight) as total FROM public.ai_usage_events WHERE user_id = $1 AND applied_tier = 'standard' AND was_blocked = false AND status NOT IN ('failed', 'blocked')",
      [TEST_TEACHER_2]
    );
    expect(parseInt(totalStandard.rows[0].total, 10)).toBe(5);
  });

  test("7. Zero-Row / Fresh-Day Concurrency Case: Competing initial reservations on 0 existing rows serialize safely", async () => {
    // TEST_FRESH_TEACHER has 0 rows in ai_usage_events.
    // Also max out basic so standard cannot degrade to basic.
    await pgClient.query(
      "INSERT INTO public.ai_usage_events (id, user_id, idempotency_key, operation, task_class, model_tier, requested_tier, applied_tier, task_weight, was_degraded, was_blocked, status) VALUES (gen_random_uuid(), $1, 'seed_fresh_basic', 'rewrite', 'rewrite', 'basic', 'basic', 'basic', 20, false, false, 'consumed')",
      [TEST_FRESH_TEACHER]
    );

    // Launch 10 concurrent requests of weight 1 for standard tier (limit = 5).
    const freshKeys = Array.from({ length: 10 }, (_, i) => `key_fresh_zero_row_${i}_${Date.now()}`);

    const results = await Promise.all(
      freshKeys.map((key) =>
        adminClient.rpc("profea_check_and_reserve_ai_usage", {
          p_user_id: TEST_FRESH_TEACHER,
          p_idempotency_key: key,
          p_operation: "rubric",
          p_task_class: "rubric",
          p_requested_tier: "standard",
          p_task_weight: 1,
          p_is_heavy: false,
        })
      )
    );

    const allowed = results.filter((r) => r.data?.allowed === true).length;
    const blocked = results.filter((r) => r.data?.allowed === false).length;

    expect(allowed).toBe(5);
    expect(blocked).toBe(5);

    const totalStandard = await pgClient.query(
      "SELECT SUM(task_weight) as total FROM public.ai_usage_events WHERE user_id = $1 AND applied_tier = 'standard' AND was_blocked = false AND status NOT IN ('failed', 'blocked')",
      [TEST_FRESH_TEACHER]
    );
    expect(parseInt(totalStandard.rows[0].total, 10)).toBe(5);
  });
});
