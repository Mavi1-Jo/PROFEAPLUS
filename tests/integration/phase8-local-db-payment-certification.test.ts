import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { Client } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEST_USER_A = "00000000-0000-4000-e000-000000000801";
const TEST_USER_B = "00000000-0000-4000-e000-000000000802";
const PREAPPROVAL_A = "mp_sub_test_p8_alpha";
const PREAPPROVAL_B = "mp_sub_test_p8_beta";

describe("Phase 8 / P0-05: Real Local DB Verified Recurring Payment Certification", () => {
  let pgClient: Client;
  let adminClient: SupabaseClient;
  let anonClient: SupabaseClient;

  beforeAll(async () => {
    pgClient = new Client({ connectionString: DATABASE_URL });
    await pgClient.connect();

    adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });
    anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });

    // Seed test users in auth.users and profiles
    for (const uid of [TEST_USER_A, TEST_USER_B]) {
      await adminClient.auth.admin.createUser({
        id: uid,
        email: `user_p8_${uid.slice(-4)}@example.com`,
        password: "Password123!",
        email_confirm: true,
      }).catch(() => null);

      await pgClient.query(
        `INSERT INTO public.profiles (user_id, plan)
         VALUES ($1, 'free')
         ON CONFLICT (user_id) DO UPDATE SET plan = 'free'`,
        [uid]
      );

      // Clean test data
      await pgClient.query("DELETE FROM public.mp_verified_payment_events WHERE user_id = $1", [uid]);
      await pgClient.query("DELETE FROM public.user_entitlements WHERE user_id = $1", [uid]);
      await pgClient.query("DELETE FROM public.subscriptions WHERE user_id = $1", [uid]);
    }

    // Seed subscription A for TEST_USER_A
    await pgClient.query(
      `INSERT INTO public.subscriptions (user_id, provider, mp_preapproval_id, mp_status, mp_plan, created_at)
       VALUES ($1, 'mercadopago', $2, 'pending', 'profeaplus', now())`,
      [TEST_USER_A, PREAPPROVAL_A]
    );

    // Seed subscription B for TEST_USER_B
    await pgClient.query(
      `INSERT INTO public.subscriptions (user_id, provider, mp_preapproval_id, mp_status, mp_plan, created_at)
       VALUES ($1, 'mercadopago', $2, 'pending', 'profeaplus', now())`,
      [TEST_USER_B, PREAPPROVAL_B]
    );
  });

  afterAll(async () => {
    if (pgClient) {
      for (const uid of [TEST_USER_A, TEST_USER_B]) {
        await pgClient.query("DELETE FROM public.mp_verified_payment_events WHERE user_id = $1", [uid]).catch(() => null);
        await pgClient.query("DELETE FROM public.user_entitlements WHERE user_id = $1", [uid]).catch(() => null);
        await pgClient.query("DELETE FROM public.subscriptions WHERE user_id = $1", [uid]).catch(() => null);
      }
      await pgClient.end().catch(() => null);
    }
  });

  test("1. Catalog & Security: table and RPC exist with expected RLS and permissions", async () => {
    // Verify table exists
    const tableRes = await pgClient.query(`
      SELECT rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = 'mp_verified_payment_events';
    `);
    expect(tableRes.rows.length).toBe(1);
    expect(tableRes.rows[0].rowsecurity).toBe(true);

    // Verify unique constraint on provider_payment_id
    const constraintRes = await pgClient.query(`
      SELECT conname FROM pg_constraint
      WHERE conrelid = 'public.mp_verified_payment_events'::regclass
        AND contype = 'u';
    `);
    const constraints = constraintRes.rows.map((r: { conname: string }) => r.conname);
    expect(constraints.some((c: string) => c.includes("provider_payment_id"))).toBe(true);

    // Verify RPC exists with SECURITY DEFINER and search_path
    const rpcRes = await pgClient.query(`
      SELECT p.proname, p.prosecdef, p.proconfig
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = 'apply_verified_mp_payment_entitlement';
    `);
    expect(rpcRes.rows.length).toBe(1);
    expect(rpcRes.rows[0].prosecdef).toBe(true);
    expect(rpcRes.rows[0].proconfig).toEqual(expect.arrayContaining(["search_path=public, pg_temp"]));

    // Anon cannot execute RPC
    const anonRpcRes = await anonClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: PREAPPROVAL_A,
      p_provider_payment_id: "pay_anon_attempt",
    });
    expect(anonRpcRes.error).not.toBeNull();
  });

  test("2. LOCAL_PAYMENT_RPC_SUCCESS: successfully applies verified payment entitlement", async () => {
    const { data, error } = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: PREAPPROVAL_A,
      p_provider_payment_id: "pay_test_01",
      p_provider_authorized_payment_id: "inv_test_01",
      p_transaction_amount: 22000,
      p_currency_id: "CLP",
      p_provider_status: "approved",
    });

    expect(error).toBeNull();
    expect(data.applied).toBe(true);
    expect(data.duplicate).toBe(false);
    expect(data.reason).toBe("payment_applied_successfully");
    expect(data.user_id).toBe(TEST_USER_A);

    // Ledger row exists
    const ledgerRes = await pgClient.query(
      "SELECT * FROM public.mp_verified_payment_events WHERE provider_payment_id = $1",
      ["pay_test_01"]
    );
    expect(ledgerRes.rows.length).toBe(1);
    expect(ledgerRes.rows[0].user_id).toBe(TEST_USER_A);
    expect(ledgerRes.rows[0].transaction_amount).toBe("22000");
    expect(ledgerRes.rows[0].currency_id).toBe("CLP");
    expect(ledgerRes.rows[0].provider_status).toBe("approved");

    // Profile plan updated
    const profileRes = await pgClient.query(
      "SELECT plan FROM public.profiles WHERE user_id = $1",
      [TEST_USER_A]
    );
    expect(profileRes.rows[0].plan).toBe("profeaplus");

    // Entitlement updated
    const entRes = await pgClient.query(
      "SELECT * FROM public.user_entitlements WHERE user_id = $1",
      [TEST_USER_A]
    );
    expect(entRes.rows.length).toBe(1);
    expect(entRes.rows[0].status).toBe("active");
    expect(entRes.rows[0].plan_key).toBe("profea_plus");
  });

  test("3. LOCAL_PAYMENT_REPLAY: identical provider_payment_id replays return idempotent no-op", async () => {
    // Deliver same payment twice more
    for (let i = 0; i < 2; i++) {
      const { data, error } = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
        p_mp_preapproval_id: PREAPPROVAL_A,
        p_provider_payment_id: "pay_test_01",
        p_provider_authorized_payment_id: "inv_test_01",
        p_transaction_amount: 22000,
        p_currency_id: "CLP",
        p_provider_status: "approved",
      });

      expect(error).toBeNull();
      expect(data.applied).toBe(false);
      expect(data.duplicate).toBe(true);
      expect(data.reason).toBe("payment_already_processed");
    }

    // Ledger row count remains exactly 1
    const ledgerRes = await pgClient.query(
      "SELECT count(*)::int as cnt FROM public.mp_verified_payment_events WHERE provider_payment_id = $1",
      ["pay_test_01"]
    );
    expect(ledgerRes.rows[0].cnt).toBe(1);
  });

  test("4. LOCAL_DISTINCT_MONTHLY_PAYMENTS: two distinct monthly installments for same subscription both recognized", async () => {
    const { data, error } = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: PREAPPROVAL_A,
      p_provider_payment_id: "pay_test_02_month2",
      p_provider_authorized_payment_id: "inv_test_02",
      p_transaction_amount: 22000,
      p_currency_id: "CLP",
      p_provider_status: "approved",
    });

    expect(error).toBeNull();
    expect(data.applied).toBe(true);
    expect(data.duplicate).toBe(false);

    // Ledger for user A now has 2 distinct rows
    const ledgerRes = await pgClient.query(
      "SELECT count(*)::int as cnt FROM public.mp_verified_payment_events WHERE mp_preapproval_id = $1",
      [PREAPPROVAL_A]
    );
    expect(ledgerRes.rows[0].cnt).toBe(2);
  });

  test("5. LOCAL_CONCURRENT_DUPLICATE: concurrent duplicate payment race inserts exactly once", async () => {
    const concurrentPaymentId = "pay_test_race_concurrent";

    const results = await Promise.all([
      adminClient.rpc("apply_verified_mp_payment_entitlement", {
        p_mp_preapproval_id: PREAPPROVAL_A,
        p_provider_payment_id: concurrentPaymentId,
        p_transaction_amount: 22000,
        p_currency_id: "CLP",
        p_provider_status: "approved",
      }),
      adminClient.rpc("apply_verified_mp_payment_entitlement", {
        p_mp_preapproval_id: PREAPPROVAL_A,
        p_provider_payment_id: concurrentPaymentId,
        p_transaction_amount: 22000,
        p_currency_id: "CLP",
        p_provider_status: "approved",
      }),
    ]);

    const appliedCount = results.filter((r) => r.data?.applied === true).length;
    const duplicateCount = results.filter((r) => r.data?.duplicate === true).length;

    expect(appliedCount).toBe(1);
    expect(duplicateCount).toBe(1);

    // Verify exactly 1 ledger row in DB
    const ledgerRes = await pgClient.query(
      "SELECT count(*)::int as cnt FROM public.mp_verified_payment_events WHERE provider_payment_id = $1",
      [concurrentPaymentId]
    );
    expect(ledgerRes.rows[0].cnt).toBe(1);
  });

  test("6. LOCAL_FOREIGN_SUBSCRIPTION & Attack Matrix: unknown/foreign subscriptions fail closed", async () => {
    // Attack 1: Unknown preapproval_id
    const resUnknown = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: "non_existent_preapproval_xyz",
      p_provider_payment_id: "pay_unknown_sub",
      p_transaction_amount: 22000,
      p_currency_id: "CLP",
      p_provider_status: "approved",
    });
    expect(resUnknown.error).not.toBeNull();
    expect(resUnknown.error?.message).toMatch(/Subscription not found/i);

    // Attack 2: Reusing payment ID across subscriptions (payment id already owned by another subscription)
    // pay_test_01 already belongs to PREAPPROVAL_A. Attempt to credit PREAPPROVAL_B with it.
    const resCrossSub = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: PREAPPROVAL_B,
      p_provider_payment_id: "pay_test_01",
      p_transaction_amount: 22000,
      p_currency_id: "CLP",
      p_provider_status: "approved",
    });
    // Must be rejected as duplicate or unique violation
    expect(resCrossSub.data?.duplicate).toBe(true);
    expect(resCrossSub.data?.applied).toBe(false);

    // Verify no ledger row for user B
    const ledgerB = await pgClient.query(
      "SELECT * FROM public.mp_verified_payment_events WHERE user_id = $1",
      [TEST_USER_B]
    );
    expect(ledgerB.rows.length).toBe(0);

    // Attack 3: Attempt to pass local user id directly to RPC
    // RPC ignores caller user_id and derives user strictly from local subscription authority
    const resSpoofedUser = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: PREAPPROVAL_B,
      p_provider_payment_id: "pay_test_spoof_user_id",
      p_transaction_amount: 22000,
      p_currency_id: "CLP",
      p_provider_status: "approved",
      p_user_id: TEST_USER_A, // Spoofed target
    } as unknown as Record<string, unknown>);
    // If applied, user_id MUST be TEST_USER_B (from PREAPPROVAL_B), NEVER TEST_USER_A
    if (resSpoofedUser.data?.applied) {
      expect(resSpoofedUser.data.user_id).toBe(TEST_USER_B);
      expect(resSpoofedUser.data.user_id).not.toBe(TEST_USER_A);
    }

    // Attack 4: Non-approved provider status fails closed
    const resNotApproved = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: PREAPPROVAL_B,
      p_provider_payment_id: "pay_pending_status",
      p_transaction_amount: 22000,
      p_currency_id: "CLP",
      p_provider_status: "pending",
    });
    expect(resNotApproved.error).not.toBeNull();

    // Attack 5: Invalid amounts / currencies fail closed
    const resBadAmount = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: PREAPPROVAL_B,
      p_provider_payment_id: "pay_bad_amount",
      p_transaction_amount: 100,
      p_currency_id: "CLP",
      p_provider_status: "approved",
    });
    expect(resBadAmount.error).not.toBeNull();

    const resBadCurrency = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: PREAPPROVAL_B,
      p_provider_payment_id: "pay_bad_currency",
      p_transaction_amount: 22000,
      p_currency_id: "USD",
      p_provider_status: "approved",
    });
    expect(resBadCurrency.error).not.toBeNull();
  });

  test("7. LOCAL_ATOMIC_ROLLBACK: validation failures leave no orphan ledger rows", async () => {
    const orphanPaymentId = "pay_orphan_test_should_rollback";

    // Attempting with invalid amount fails and returns error
    const { error } = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: PREAPPROVAL_B,
      p_provider_payment_id: orphanPaymentId,
      p_transaction_amount: 99999, // invalid amount
      p_currency_id: "CLP",
      p_provider_status: "approved",
    });
    expect(error).not.toBeNull();

    // Verify NO orphan row exists in mp_verified_payment_events
    const orphanCheck = await pgClient.query(
      "SELECT * FROM public.mp_verified_payment_events WHERE provider_payment_id = $1",
      [orphanPaymentId]
    );
    expect(orphanCheck.rows.length).toBe(0);
  });
});
