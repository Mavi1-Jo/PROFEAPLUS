import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { Client } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const USER_A_ID = "00000000-0000-4000-f000-000000000901";
const USER_B_ID = "00000000-0000-4000-f000-000000000902";
const PREAPP_A = "mp_sub_p9_alpha";
const PREAPP_B = "mp_sub_p9_beta";

describe("Phase 9: Real Local DB Cross-Certification (RLS, Permissions, Multi-Tenant)", () => {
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
    for (const uid of [USER_A_ID, USER_B_ID]) {
      await adminClient.auth.admin.createUser({
        id: uid,
        email: `user_p9_${uid.slice(-4)}@example.com`,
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

    // Seed subscription A for USER_A_ID
    await pgClient.query(
      `INSERT INTO public.subscriptions (user_id, provider, mp_preapproval_id, mp_status, mp_plan, created_at)
       VALUES ($1, 'mercadopago', $2, 'pending', 'profeaplus', now())`,
      [USER_A_ID, PREAPP_A]
    );

    // Seed subscription B for USER_B_ID
    await pgClient.query(
      `INSERT INTO public.subscriptions (user_id, provider, mp_preapproval_id, mp_status, mp_plan, created_at)
       VALUES ($1, 'mercadopago', $2, 'pending', 'profeaplus', now())`,
      [USER_B_ID, PREAPP_B]
    );
  });

  afterAll(async () => {
    if (pgClient) {
      for (const uid of [USER_A_ID, USER_B_ID]) {
        await pgClient.query("DELETE FROM public.mp_verified_payment_events WHERE user_id = $1", [uid]).catch(() => null);
        await pgClient.query("DELETE FROM public.user_entitlements WHERE user_id = $1", [uid]).catch(() => null);
        await pgClient.query("DELETE FROM public.subscriptions WHERE user_id = $1", [uid]).catch(() => null);
      }
      await pgClient.end().catch(() => null);
    }
  });

  test("1. PAYMENT_EVENT_RLS: RLS is active, anon and direct writes are blocked", async () => {
    // 1.1 Verify RLS enabled on table
    const tableRes = await pgClient.query(`
      SELECT rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = 'mp_verified_payment_events';
    `);
    expect(tableRes.rows.length).toBe(1);
    expect(tableRes.rows[0].rowsecurity).toBe(true);

    // 1.2 Anon cannot insert into table
    const { error: anonInsertError } = await anonClient
      .from("mp_verified_payment_events")
      .insert({
        provider_payment_id: "pay_anon_illegal",
        mp_preapproval_id: PREAPP_A,
        user_id: USER_A_ID,
        provider_status: "approved",
        transaction_amount: 22000,
        currency_id: "CLP",
      });
    expect(anonInsertError).not.toBeNull();

    // 1.3 Anon cannot read from table
    const { error: anonReadError, data: anonData } = await anonClient
      .from("mp_verified_payment_events")
      .select("*");
    expect(anonData?.length ?? 0).toBe(0);
    // Even if query succeeds, RLS returns empty
    if (!anonReadError) {
      expect(anonData).toEqual([]);
    }
  });

  test("2. PAYMENT_RPC_PRIVILEGE: Only service_role can execute apply_verified_mp_payment_entitlement", async () => {
    // Anon cannot execute RPC
    const anonRpcRes = await anonClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: PREAPP_A,
      p_provider_payment_id: "pay_anon_exec_attempt",
    });
    expect(anonRpcRes.error).not.toBeNull();

    // Service role CAN execute RPC
    const serviceRpcRes = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: PREAPP_A,
      p_provider_payment_id: "pay_p9_certified_01",
      p_provider_authorized_payment_id: "inv_p9_01",
      p_transaction_amount: 22000,
      p_currency_id: "CLP",
      p_provider_status: "approved",
    });
    expect(serviceRpcRes.error).toBeNull();
    expect(serviceRpcRes.data.applied).toBe(true);
    expect(serviceRpcRes.data.user_id).toBe(USER_A_ID);
  });

  test("3. CROSS_TENANT_ENTITLEMENT: Payment A applies entitlement to User A only, User B remains untouched", async () => {
    // User A should now be profeaplus
    const profileA = await pgClient.query("SELECT plan FROM public.profiles WHERE user_id = $1", [USER_A_ID]);
    expect(profileA.rows[0].plan).toBe("profeaplus");

    const entA = await pgClient.query("SELECT status, plan_key FROM public.user_entitlements WHERE user_id = $1", [USER_A_ID]);
    expect(entA.rows[0].status).toBe("active");
    expect(entA.rows[0].plan_key).toBe("profea_plus");

    // User B must remain free
    const profileB = await pgClient.query("SELECT plan FROM public.profiles WHERE user_id = $1", [USER_B_ID]);
    expect(profileB.rows[0].plan).toBe("free");

    const entB = await pgClient.query("SELECT * FROM public.user_entitlements WHERE user_id = $1", [USER_B_ID]);
    expect(entB.rows.length).toBe(0);

    // Ledger row exists for User A only
    const ledgerA = await pgClient.query("SELECT * FROM public.mp_verified_payment_events WHERE user_id = $1", [USER_A_ID]);
    expect(ledgerA.rows.length).toBe(1);

    const ledgerB = await pgClient.query("SELECT * FROM public.mp_verified_payment_events WHERE user_id = $1", [USER_B_ID]);
    expect(ledgerB.rows.length).toBe(0);
  });

  test("4. CROSS_TENANT_PAYMENT: Replay is idempotent, cross-sub attacks blocked, second distinct payment recognized", async () => {
    // Replay same payment ID pay_p9_certified_01
    const replayRes = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: PREAPP_A,
      p_provider_payment_id: "pay_p9_certified_01",
      p_transaction_amount: 22000,
      p_currency_id: "CLP",
      p_provider_status: "approved",
    });
    expect(replayRes.error).toBeNull();
    expect(replayRes.data.applied).toBe(false);
    expect(replayRes.data.duplicate).toBe(true);

    // Cross-tenant attack: try to use pay_p9_certified_01 for Subscription B
    const crossSubRes = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: PREAPP_B,
      p_provider_payment_id: "pay_p9_certified_01",
      p_transaction_amount: 22000,
      p_currency_id: "CLP",
      p_provider_status: "approved",
    });
    expect(crossSubRes.data?.applied).toBe(false);
    expect(crossSubRes.data?.duplicate).toBe(true);

    // User B still has 0 ledger rows and remains free
    const ledgerB = await pgClient.query("SELECT count(*)::int as cnt FROM public.mp_verified_payment_events WHERE user_id = $1", [USER_B_ID]);
    expect(ledgerB.rows[0].cnt).toBe(0);

    // Second distinct payment for Subscription A (month 2) is recognized and applied
    const month2Res = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: PREAPP_A,
      p_provider_payment_id: "pay_p9_certified_02_month2",
      p_transaction_amount: 22000,
      p_currency_id: "CLP",
      p_provider_status: "approved",
    });
    expect(month2Res.error).toBeNull();
    expect(month2Res.data.applied).toBe(true);

    const ledgerA = await pgClient.query("SELECT count(*)::int as cnt FROM public.mp_verified_payment_events WHERE user_id = $1", [USER_A_ID]);
    expect(ledgerA.rows[0].cnt).toBe(2);
  });
});
