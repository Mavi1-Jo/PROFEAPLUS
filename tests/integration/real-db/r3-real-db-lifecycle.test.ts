import { describe, test, expect, beforeAll } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const USER_A_ID = "00000000-0000-4000-d000-000000000001";
const USER_B_ID = "00000000-0000-4000-d000-000000000002";

describe("R3: Real-DB Payments State Machine Lifecycle & Security Suite", () => {
  let adminClient: SupabaseClient;
  let anonClient: SupabaseClient;
  let authenticatedClient: SupabaseClient;

  beforeAll(async () => {
    adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });

    // 1. Create or ensure test users exist in auth.users
    await adminClient.auth.admin.createUser({
      id: USER_A_ID,
      email: "r3_user_a@example.com",
      password: "Password123!",
      email_confirm: true,
    }).catch(() => null);

    await adminClient.auth.admin.createUser({
      id: USER_B_ID,
      email: "r3_user_b@example.com",
      password: "Password123!",
      email_confirm: true,
    }).catch(() => null);

    // 2. Ensure base profiles exist in free plan
    await adminClient.from("profiles").upsert({
      user_id: USER_A_ID,
      email: "r3_user_a@example.com",
      plan: "free",
    });

    await adminClient.from("profiles").upsert({
      user_id: USER_B_ID,
      email: "r3_user_b@example.com",
      plan: "free",
    });

    // 3. Create authenticated client using user credentials on a separate client
    authenticatedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });

    await authenticatedClient.auth.signInWithPassword({
      email: "r3_user_a@example.com",
      password: "Password123!",
    });
  });

  test("1. Security Definer & Privilege Boundaries: anon and authenticated cannot execute apply_mp_preapproval_lifecycle, service_role can", async () => {
    const dummyParams = {
      p_user_id: USER_A_ID,
      p_mp_preapproval_id: "preapp-perm-test",
      p_mp_external_reference: `${USER_A_ID}__profeaplus__staging`,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_event_at: new Date().toISOString(),
    };

    // anon execution attempt -> must fail with permission denied
    const { error: anonError } = await anonClient.rpc("apply_mp_preapproval_lifecycle", dummyParams);
    expect(anonError).toBeDefined();
    expect(anonError?.message).toMatch(/permission denied/i);

    // authenticated execution attempt -> must fail with permission denied
    const { error: authError } = await authenticatedClient.rpc("apply_mp_preapproval_lifecycle", dummyParams);
    expect(authError).toBeDefined();
    expect(authError?.message).toMatch(/permission denied/i);

    // service_role execution -> succeeds
    const { data: adminResult, error: adminError } = await adminClient.rpc("apply_mp_preapproval_lifecycle", dummyParams);
    expect(adminError).toBeNull();
    expect(adminResult?.applied).toBe(true);
  });

  test("2. Resubscription & Uniqueness: returning user with new preapproval_id rebinds canonical row without UNIQUE(user_id) failure or duplicate rows", async () => {
    // Initial subscription setup for USER_A
    await adminClient.from("subscriptions").delete().eq("user_id", USER_A_ID);

    const initialPreapproval = "preapp-lifecycle-initial-111";
    const { data: res1, error: err1 } = await adminClient.rpc("apply_mp_preapproval_lifecycle", {
      p_user_id: USER_A_ID,
      p_mp_preapproval_id: initialPreapproval,
      p_mp_external_reference: `${USER_A_ID}__profeaplus__staging`,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_event_at: "2026-09-26T01:00:00.000Z",
    });
    expect(err1).toBeNull();
    expect(res1.applied).toBe(true);

    // Verify exactly 1 subscription row exists for USER_A
    const { data: subsAfter1 } = await adminClient
      .from("subscriptions")
      .select("id, mp_preapproval_id, mp_status")
      .eq("user_id", USER_A_ID);
    expect(subsAfter1?.length).toBe(1);
    expect(subsAfter1?.[0].mp_preapproval_id).toBe(initialPreapproval);

    // Returning user checkouts again months later -> gets brand new preapproval_id
    const newPreapproval = "preapp-lifecycle-resub-222";
    const { data: res2, error: err2 } = await adminClient.rpc("apply_mp_preapproval_lifecycle", {
      p_user_id: USER_A_ID,
      p_mp_preapproval_id: newPreapproval,
      p_mp_external_reference: `${USER_A_ID}__profeaplus__staging`,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_event_at: "2026-09-26T02:00:00.000Z",
    });
    expect(err2).toBeNull();
    expect(res2.applied).toBe(true);

    // Verify still exactly 1 row exists (no duplicate row, no UNIQUE constraint crash)
    const { data: subsAfter2 } = await adminClient
      .from("subscriptions")
      .select("id, mp_preapproval_id, mp_status")
      .eq("user_id", USER_A_ID);
    expect(subsAfter2?.length).toBe(1);
    expect(subsAfter2?.[0].mp_preapproval_id).toBe(newPreapproval);
  });

  test("3. Foreign Hijacking Defense: foreign user B cannot bind or hijack user A's preapproval_id", async () => {
    const hijackedPreapproval = "preapp-lifecycle-resub-222"; // Belongs to USER_A from test 2

    // USER_B tries to claim USER_A's preapproval
    const { data, error } = await adminClient.rpc("apply_mp_preapproval_lifecycle", {
      p_user_id: USER_B_ID,
      p_mp_preapproval_id: hijackedPreapproval,
      p_mp_external_reference: `${USER_B_ID}__profeaplus__staging`,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_event_at: "2026-09-26T03:00:00.000Z",
    });

    expect(error).toBeDefined();
    expect(error?.message).toMatch(/hijacking blocked/i);
  });

  test("4. Stale Event Guard: older lifecycle event cannot regress state; replayed event is idempotent", async () => {
    const preapprovalId = "preapp-stale-test-333";
    await adminClient.from("subscriptions").delete().eq("user_id", USER_A_ID);

    // Newer event at 04:00:00
    const { data: res1, error: err1 } = await adminClient.rpc("apply_mp_preapproval_lifecycle", {
      p_user_id: USER_A_ID,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: `${USER_A_ID}__profeaplus__staging`,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_event_at: "2026-09-26T04:00:00.000Z",
    });
    expect(err1).toBeNull();
    expect(res1.applied).toBe(true);

    // Stale older event arrives at 02:00:00 -> rejected/discarded
    const { data: resStale, error: errStale } = await adminClient.rpc("apply_mp_preapproval_lifecycle", {
      p_user_id: USER_A_ID,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: `${USER_A_ID}__profeaplus__staging`,
      p_mp_status: "pending",
      p_mp_plan: "profeaplus",
      p_provider_event_at: "2026-09-26T02:00:00.000Z",
    });
    expect(errStale).toBeNull();
    expect(resStale.applied).toBe(false);
    expect(resStale.stale).toBe(true);

    // Verify local subscription status was NOT regressed to pending
    const { data: sub } = await adminClient
      .from("subscriptions")
      .select("mp_status")
      .eq("user_id", USER_A_ID)
      .single();
    expect(sub?.mp_status).toBe("authorized");

    // Identical replayed event at 04:00:00 -> idempotent
    const { data: resReplay, error: errReplay } = await adminClient.rpc("apply_mp_preapproval_lifecycle", {
      p_user_id: USER_A_ID,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: `${USER_A_ID}__profeaplus__staging`,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_event_at: "2026-09-26T04:00:00.000Z",
    });
    expect(errReplay).toBeNull();
    expect(resReplay.applied).toBe(true);
    expect(resReplay.idempotent).toBe(true);
  });

  test("5. Hard Invariant: PREAPPROVAL AUTHORIZED NEVER grants paid entitlement or changes profile plan", async () => {
    const preapprovalId = "preapp-auth-not-paid-444";
    await adminClient.from("subscriptions").delete().eq("user_id", USER_A_ID);
    await adminClient.from("profiles").update({ plan: "free" }).eq("user_id", USER_A_ID);
    await adminClient.from("user_entitlements").delete().eq("user_id", USER_A_ID);

    // Apply preapproval lifecycle: authorized
    const { data: res, error: err } = await adminClient.rpc("apply_mp_preapproval_lifecycle", {
      p_user_id: USER_A_ID,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: `${USER_A_ID}__profeaplus__staging`,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_event_at: new Date().toISOString(),
    });
    expect(err).toBeNull();
    expect(res.applied).toBe(true);

    // Invariant verification: profile plan MUST remain "free"
    const { data: profile } = await adminClient
      .from("profiles")
      .select("plan")
      .eq("user_id", USER_A_ID)
      .single();
    expect(profile?.plan).toBe("free");

    // Invariant verification: user_entitlements MUST NOT have active paid access
    const { data: entitlement } = await adminClient
      .from("user_entitlements")
      .select("status, plan_key")
      .eq("user_id", USER_A_ID)
      .maybeSingle();
    expect(entitlement?.status).not.toBe("active");
  });

  test("6. Verified Payment Entitlement Path Preserved & Idempotent: payment grants Profe A+, duplicate is idempotent", async () => {
    const preapprovalId = "preapp-verified-pay-555";
    const paymentId = "mp-payment-tx-555-1";
    await adminClient.from("subscriptions").delete().eq("user_id", USER_A_ID);
    await adminClient.from("profiles").update({ plan: "free" }).eq("user_id", USER_A_ID);
    await adminClient.from("user_entitlements").delete().eq("user_id", USER_A_ID);
    await adminClient.from("mp_verified_payment_events").delete().eq("provider_payment_id", paymentId);

    // First setup subscription
    await adminClient.rpc("apply_mp_preapproval_lifecycle", {
      p_user_id: USER_A_ID,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: `${USER_A_ID}__profeaplus__staging`,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_event_at: "2026-09-26T05:00:00.000Z",
    });

    // Verified payment arrives and calls canonical entitlement RPC
    const { data: payRes1, error: payErr1 } = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: preapprovalId,
      p_provider_payment_id: paymentId,
      p_provider_authorized_payment_id: null,
      p_transaction_amount: 22000,
      p_currency_id: "CLP",
      p_provider_status: "approved",
      p_provider_paid_at: "2026-09-26T05:05:00.000Z",
    });
    expect(payErr1).toBeNull();
    expect(payRes1.applied).toBe(true);

    // Profile plan is now profeaplus
    const { data: profileAfterPay } = await adminClient
      .from("profiles")
      .select("plan")
      .eq("user_id", USER_A_ID)
      .single();
    expect(profileAfterPay?.plan).toBe("profeaplus");

    // user_entitlements is active
    const { data: entAfterPay } = await adminClient
      .from("user_entitlements")
      .select("status, plan_key")
      .eq("user_id", USER_A_ID)
      .single();
    expect(entAfterPay?.status).toBe("active");
    expect(entAfterPay?.plan_key).toBe("profea_plus");

    // Duplicate delivery of the exact same payment -> must be idempotent, applied=false, duplicate=true
    const { data: payRes2, error: payErr2 } = await adminClient.rpc("apply_verified_mp_payment_entitlement", {
      p_mp_preapproval_id: preapprovalId,
      p_provider_payment_id: paymentId,
      p_provider_authorized_payment_id: null,
      p_transaction_amount: 22000,
      p_currency_id: "CLP",
      p_provider_status: "approved",
      p_provider_paid_at: "2026-09-26T05:05:00.000Z",
    });
    expect(payErr2).toBeNull();
    expect(payRes2.applied).toBe(false);
    expect(payRes2.duplicate).toBe(true);
  });

  test("7. Cancellation Convergence: cancelled subscription cannot be resurrected by authorized event", async () => {
    const preapprovalId = "preapp-cancel-resurrect-666";
    await adminClient.from("subscriptions").delete().eq("user_id", USER_A_ID);

    // Create subscription and cancel it
    await adminClient.rpc("apply_mp_preapproval_lifecycle", {
      p_user_id: USER_A_ID,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: `${USER_A_ID}__profeaplus__staging`,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_event_at: "2026-09-26T06:00:00.000Z",
    });

    const { error: cancelErr } = await adminClient.rpc("sync_mp_subscription_to_entitlements", {
      p_user_id: USER_A_ID,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: `${USER_A_ID}__profeaplus__staging`,
      p_mp_status: "cancelled",
      p_mp_plan: "profeaplus",
      p_provider_updated_at: "2026-09-26T06:10:00.000Z",
      p_current_period_end: null,
      p_metadata: {},
    });
    expect(cancelErr).toBeNull();

    // Verify local status is cancelled
    const { data: subCancelled } = await adminClient
      .from("subscriptions")
      .select("mp_status")
      .eq("user_id", USER_A_ID)
      .single();
    expect(subCancelled?.mp_status).toBe("cancelled");

    // Later, an authorized preapproval webhook arrives -> MUST be rejected from resurrecting cancelled subscription
    const { data: resResurrect, error: errResurrect } = await adminClient.rpc("apply_mp_preapproval_lifecycle", {
      p_user_id: USER_A_ID,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: `${USER_A_ID}__profeaplus__staging`,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_event_at: "2026-09-26T06:20:00.000Z",
    });
    expect(errResurrect).toBeNull();
    expect(resResurrect.applied).toBe(false);
    expect(resResurrect.reason).toBe("cancelled_preapproval_cannot_reauthorize");

    // Status remains cancelled
    const { data: subFinal } = await adminClient
      .from("subscriptions")
      .select("mp_status")
      .eq("user_id", USER_A_ID)
      .single();
    expect(subFinal?.mp_status).toBe("cancelled");
  });
});
