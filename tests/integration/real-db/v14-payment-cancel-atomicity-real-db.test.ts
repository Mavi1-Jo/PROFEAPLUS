import { describe, test, expect, beforeAll } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const TEST_USER_ID = "00000000-0000-4000-c000-000000000001";
const OTHER_USER_ID = "00000000-0000-4000-c000-000000000002";
const PREAPPROVAL_ID = "preapproval_atomicity_test_999";
const EXTERNAL_REF = "ext_ref_atomicity_test_999";

describe("V14/V16 Real-DB Payment Cancel Atomicity Suite", () => {
  let adminClient: SupabaseClient;

  beforeAll(async () => {
    adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    // 1. Ensure test users exist in auth.users
    await adminClient.auth.admin.createUser({
      id: TEST_USER_ID,
      email: "cancel_atomicity_a@example.com",
      password: "Password123!",
      email_confirm: true,
    }).catch(() => null);

    await adminClient.auth.admin.createUser({
      id: OTHER_USER_ID,
      email: "cancel_atomicity_b@example.com",
      password: "Password123!",
      email_confirm: true,
    }).catch(() => null);

    // 2. Ensure profile exists for test user
    await adminClient.from("profiles").upsert({
      user_id: TEST_USER_ID,
      email: "cancel_atomicity_a@example.com",
      plan: "profeaplus",
    });

    await adminClient.from("profiles").upsert({
      user_id: OTHER_USER_ID,
      email: "cancel_atomicity_b@example.com",
      plan: "profeaplus",
    });
  });

  test("1. Atomic Success: sync_mp_subscription_to_entitlements updates subscription, profile, and entitlement in a single atomic transaction", async () => {
    // Setup initial authorized state
    await adminClient.from("subscriptions").delete().eq("mp_preapproval_id", PREAPPROVAL_ID);
    await adminClient.from("subscriptions").insert({
      user_id: TEST_USER_ID,
      provider: "mercadopago",
      mp_preapproval_id: PREAPPROVAL_ID,
      mp_external_reference: EXTERNAL_REF,
      mp_status: "authorized",
      mp_plan: "profeaplus",
    });

    await adminClient.from("profiles").update({ plan: "profeaplus" }).eq("user_id", TEST_USER_ID);

    await adminClient.from("user_entitlements").upsert({
      user_id: TEST_USER_ID,
      plan_key: "profea_plus",
      status: "active",
    }, { onConflict: "user_id" });

    // Execute atomic RPC with cancelled status
    const { data: syncResult, error: syncError } = await adminClient.rpc(
      "sync_mp_subscription_to_entitlements",
      {
        p_user_id: TEST_USER_ID,
        p_mp_preapproval_id: PREAPPROVAL_ID,
        p_mp_external_reference: EXTERNAL_REF,
        p_mp_status: "cancelled",
        p_mp_plan: "profeaplus",
        p_provider_updated_at: new Date().toISOString(),
        p_current_period_end: null,
        p_metadata: { test_run: "atomicity_success" },
      }
    );

    expect(syncError).toBeNull();
    expect(syncResult).toBeDefined();
    expect(syncResult.applied).toBe(true);
    expect(syncResult.final_status).toBe("cancelled");

    // Verify all 3 local tables are consistent
    const { data: sub } = await adminClient
      .from("subscriptions")
      .select("mp_status")
      .eq("mp_preapproval_id", PREAPPROVAL_ID)
      .single();
    expect(sub?.mp_status).toBe("cancelled");

    const { data: profile } = await adminClient
      .from("profiles")
      .select("plan")
      .eq("user_id", TEST_USER_ID)
      .single();
    expect(profile?.plan).toBe("free");

    const { data: entitlement } = await adminClient
      .from("user_entitlements")
      .select("status, plan_key")
      .eq("user_id", TEST_USER_ID)
      .single();
    expect(entitlement?.status).toBe("inactive");
  });

  test("2. Atomic Rollback: RPC exception (ownership mismatch) rolls back entire transaction without partial mutation", async () => {
    // Setup initial authorized state
    await adminClient.from("subscriptions").delete().eq("mp_preapproval_id", PREAPPROVAL_ID);
    await adminClient.from("subscriptions").insert({
      user_id: TEST_USER_ID,
      provider: "mercadopago",
      mp_preapproval_id: PREAPPROVAL_ID,
      mp_external_reference: EXTERNAL_REF,
      mp_status: "authorized",
      mp_plan: "profeaplus",
    });

    await adminClient.from("profiles").update({ plan: "profeaplus" }).eq("user_id", TEST_USER_ID);

    await adminClient.from("user_entitlements").upsert({
      user_id: TEST_USER_ID,
      plan_key: "profea_plus",
      status: "active",
    }, { onConflict: "user_id" });

    // Call RPC with mismatched user_id (OTHER_USER_ID instead of owner TEST_USER_ID)
    const { data: syncResult, error: syncError } = await adminClient.rpc(
      "sync_mp_subscription_to_entitlements",
      {
        p_user_id: OTHER_USER_ID,
        p_mp_preapproval_id: PREAPPROVAL_ID,
        p_mp_external_reference: EXTERNAL_REF,
        p_mp_status: "cancelled",
        p_mp_plan: "profeaplus",
        p_provider_updated_at: new Date().toISOString(),
        p_current_period_end: null,
        p_metadata: { test_run: "atomicity_failure" },
      }
    );

    // Expect transaction failure
    expect(syncError).not.toBeNull();
    expect(syncError?.message).toContain("Ownership mismatch");
    expect(syncResult).toBeNull();

    // Verify ZERO partial state change (all tables remain at initial 'authorized'/'profeaplus'/'active')
    const { data: sub } = await adminClient
      .from("subscriptions")
      .select("mp_status")
      .eq("mp_preapproval_id", PREAPPROVAL_ID)
      .single();
    expect(sub?.mp_status).toBe("authorized");

    const { data: profile } = await adminClient
      .from("profiles")
      .select("plan")
      .eq("user_id", TEST_USER_ID)
      .single();
    expect(profile?.plan).toBe("profeaplus");

    const { data: entitlement } = await adminClient
      .from("user_entitlements")
      .select("status, plan_key")
      .eq("user_id", TEST_USER_ID)
      .single();
    expect(entitlement?.status).toBe("active");
  });
});
