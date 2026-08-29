import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";
import crypto from "crypto";

const { randomUUID } = crypto;

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

let adminClient: SupabaseClient;
let pgClient: pg.Client;
let testUsers: string[] = [];

beforeAll(async () => {
  const supabaseUrl = SUPABASE_URL;
  const supabaseKey = SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl.includes("127.0.0.1") && !supabaseUrl.includes("localhost")) {
    throw new Error("ABORT: Tests must run against LOCAL Supabase only.");
  }

  adminClient = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  pgClient = new pg.Client({ connectionString: DATABASE_URL });
  await pgClient.connect();
});

afterAll(async () => {
  if (pgClient) {
    await pgClient.end();
  }
});

async function createTestUser(): Promise<string> {
  const testEmail = `test_${Date.now()}_${randomUUID()}@example.com`;
  const { data, error } = await adminClient.auth.admin.createUser({
    email: testEmail,
    email_confirm: true,
    password: "password123",
  });
  if (error || !data.user) {
    throw new Error("Failed to create test user: " + error?.message);
  }
  testUsers.push(data.user.id);
  return data.user.id;
}

async function cleanupTestUser(userId: string) {
  // Elimina datos locales en vez de truncar, asegurando limpieza segura
  await pgClient.query(`DELETE FROM public.user_entitlements WHERE user_id = $1`, [userId]);
  await pgClient.query(`DELETE FROM public.subscriptions WHERE user_id = $1`, [userId]);
  await adminClient.auth.admin.deleteUser(userId);
}

afterEach(async () => {
  for (const userId of testUsers) {
    await cleanupTestUser(userId);
  }
  testUsers = [];
});

async function seedSubscription(userId: string, mpPreapprovalId: string, mpExternalReference: string, status: string = "pending") {
  const id = randomUUID();
  await pgClient.query(
    `INSERT INTO public.subscriptions (id, user_id, provider, mp_preapproval_id, mp_external_reference, mp_status) VALUES ($1, $2, 'mercadopago', $3, $4, $5)`,
    [id, userId, mpPreapprovalId, mpExternalReference, status]
  );
  return id;
}

describe("COMPLETION-09 Transactional Webhook & Entitlements (Idempotency, Concurrency, Cancellation)", { timeout: 30_000 }, () => {
  it("7. Caso base aprobado", async () => {
    const userId = await createTestUser();
    const preapprovalId = `pre_${randomUUID()}`;
    const externalRef = `${userId}__profeaplus__test`;
    
    await seedSubscription(userId, preapprovalId, externalRef, "pending");

    const t = new Date();
    const { data, error } = await adminClient.rpc("sync_mp_subscription_to_entitlements", {
      p_user_id: userId,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: externalRef,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_updated_at: t.toISOString(),
      p_current_period_end: new Date(t.getTime() + 30 * 86400000).toISOString(),
      p_metadata: {}
    });

    expect(error).toBeNull();
    expect(data.applied).toBe(true);

    const subRes = await pgClient.query("SELECT * FROM public.subscriptions WHERE mp_preapproval_id = $1", [preapprovalId]);
    expect(subRes.rows).toHaveLength(1);
    expect(subRes.rows[0].mp_status).toBe("authorized");

    const entRes = await pgClient.query("SELECT * FROM public.user_entitlements WHERE user_id = $1", [userId]);
    expect(entRes.rows).toHaveLength(1);
    expect(entRes.rows[0].status).toBe("active");
    expect(entRes.rows[0].plan_key).toBe("profea_plus");

    const profRes = await pgClient.query("SELECT plan FROM public.profiles WHERE user_id = $1", [userId]);
    expect(profRes.rows[0].plan).toBe("profeaplus");
  }, 30_000);

  it("8. Duplicado secuencial", async () => {
    const userId = await createTestUser();
    const preapprovalId = `pre_${randomUUID()}`;
    const externalRef = `${userId}__profeaplus__test`;
    
    await seedSubscription(userId, preapprovalId, externalRef);

    const t = new Date();
    const payload = {
      p_user_id: userId,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: externalRef,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_updated_at: t.toISOString(),
      p_current_period_end: new Date(t.getTime() + 30 * 86400000).toISOString(),
      p_metadata: {}
    };

    const res1 = await adminClient.rpc("sync_mp_subscription_to_entitlements", payload);
    expect(res1.error).toBeNull();
    
    const res2 = await adminClient.rpc("sync_mp_subscription_to_entitlements", payload);
    expect(res2.error).toBeNull();
    expect(res2.data.idempotent).toBe(true);

    const entRes = await pgClient.query("SELECT * FROM public.user_entitlements WHERE user_id = $1", [userId]);
    expect(entRes.rows).toHaveLength(1);
  });

  it("9. Duplicado concurrente", async () => {
    const userId = await createTestUser();
    const preapprovalId = `pre_${randomUUID()}`;
    const externalRef = `${userId}__profeaplus__test`;
    
    await seedSubscription(userId, preapprovalId, externalRef);

    const t = new Date();
    const payload = {
      p_user_id: userId,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: externalRef,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_updated_at: t.toISOString(),
      p_current_period_end: new Date(t.getTime() + 30 * 86400000).toISOString(),
      p_metadata: {}
    };

    const promises = [
      adminClient.rpc("sync_mp_subscription_to_entitlements", payload),
      adminClient.rpc("sync_mp_subscription_to_entitlements", payload),
      adminClient.rpc("sync_mp_subscription_to_entitlements", payload)
    ];

    const results = await Promise.allSettled(promises);
    
    let appliedCount = 0;
    let idempotentCount = 0;

    for (const res of results) {
      if (res.status === "fulfilled" && !res.value.error) {
        if (res.value.data.idempotent) idempotentCount++;
        else if (res.value.data.applied) appliedCount++;
      }
    }

    expect(appliedCount).toBe(1); // One first application
    expect(idempotentCount).toBe(2); // Two subsequent applications recognize the identical event

    const entRes = await pgClient.query("SELECT * FROM public.user_entitlements WHERE user_id = $1", [userId]);
    expect(entRes.rows).toHaveLength(1);
  });

  it("10. Retry después de commit (idéntico) y 11. Retry después de fallo previo", async () => {
    const userId = await createTestUser();
    const preapprovalId = `pre_${randomUUID()}`;
    const externalRef = `${userId}__profeaplus__test`;
    
    await seedSubscription(userId, preapprovalId, externalRef);

    const t = new Date();
    
    // Fail first (e.g. invalid plan)
    const failRes = await adminClient.rpc("sync_mp_subscription_to_entitlements", {
      p_user_id: userId,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: externalRef,
      p_mp_status: "authorized",
      p_mp_plan: "INVALID_PLAN",
      p_provider_updated_at: t.toISOString(),
      p_current_period_end: new Date(t.getTime() + 30 * 86400000).toISOString(),
      p_metadata: {}
    });
    expect(failRes.error).not.toBeNull();
    
    // Ensure no partial state
    const emptyEntRes = await pgClient.query("SELECT * FROM public.user_entitlements WHERE user_id = $1", [userId]);
    expect(emptyEntRes.rows).toHaveLength(0);

    // Now valid retry
    const validPayload = {
      p_user_id: userId,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: externalRef,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_updated_at: t.toISOString(),
      p_current_period_end: new Date(t.getTime() + 30 * 86400000).toISOString(),
      p_metadata: {}
    };

    const validRes = await adminClient.rpc("sync_mp_subscription_to_entitlements", validPayload);
    expect(validRes.error).toBeNull();
    expect(validRes.data.applied).toBe(true);
  });

  it("12. Eventos fuera de orden y 17. Cancelación", async () => {
    const userId = await createTestUser();
    const preapprovalId = `pre_${randomUUID()}`;
    const externalRef = `${userId}__profeaplus__test`;
    
    await seedSubscription(userId, preapprovalId, externalRef);

    const t1 = new Date("2026-07-24T10:00:00Z");
    const t2 = new Date("2026-07-24T11:00:00Z");

    // O2: Approved
    await adminClient.rpc("sync_mp_subscription_to_entitlements", {
      p_user_id: userId,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: externalRef,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_updated_at: t1.toISOString(),
      p_current_period_end: null,
      p_metadata: {}
    });

    let entRes = await pgClient.query("SELECT status FROM public.user_entitlements WHERE user_id = $1", [userId]);
    expect(entRes.rows[0].status).toBe("active");

    // O2: Cancelled comes later
    await adminClient.rpc("sync_mp_subscription_to_entitlements", {
      p_user_id: userId,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: externalRef,
      p_mp_status: "cancelled",
      p_mp_plan: "profeaplus",
      p_provider_updated_at: t2.toISOString(),
      p_current_period_end: null,
      p_metadata: {}
    });

    entRes = await pgClient.query("SELECT status FROM public.user_entitlements WHERE user_id = $1", [userId]);
    expect(entRes.rows[0].status).toBe("inactive");

    // O3: Stale approved event arrives after cancelled
    const staleRes = await adminClient.rpc("sync_mp_subscription_to_entitlements", {
      p_user_id: userId,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: externalRef,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_updated_at: t1.toISOString(),
      p_current_period_end: null,
      p_metadata: {}
    });
    expect(staleRes.error).toBeNull();
    expect(staleRes.data.stale).toBe(true);

    // Ensure it remains inactive
    entRes = await pgClient.query("SELECT status FROM public.user_entitlements WHERE user_id = $1", [userId]);
    expect(entRes.rows[0].status).toBe("inactive");
  });

  it("14. Dos pagos diferentes del mismo usuario", async () => {
    const userId = await createTestUser();
    const p1 = `pre_${randomUUID()}`;
    const p2 = `pre_${randomUUID()}`;
    const externalRef = `${userId}__profeaplus__test`;

    // The second checkout overwrites the user's subscription in the DB
    await pgClient.query(
      `INSERT INTO public.subscriptions (id, user_id, provider, mp_preapproval_id, mp_external_reference, mp_status) VALUES ($1, $2, 'mercadopago', $3, $4, $5) ON CONFLICT (user_id) DO UPDATE SET mp_preapproval_id = EXCLUDED.mp_preapproval_id, mp_external_reference = EXCLUDED.mp_external_reference`,
      [randomUUID(), userId, p2, externalRef, "pending"]
    );

    const t = new Date();
    // Simulate user buying twice, both approved concurrently
    const promises = [
      adminClient.rpc("sync_mp_subscription_to_entitlements", {
        p_user_id: userId,
        p_mp_preapproval_id: p1,
        p_mp_external_reference: externalRef,
        p_mp_status: "authorized",
        p_mp_plan: "profeaplus",
        p_provider_updated_at: t.toISOString(),
        p_current_period_end: null,
        p_metadata: {}
      }),
      adminClient.rpc("sync_mp_subscription_to_entitlements", {
        p_user_id: userId,
        p_mp_preapproval_id: p2,
        p_mp_external_reference: externalRef,
        p_mp_status: "authorized",
        p_mp_plan: "profeaplus",
        p_provider_updated_at: t.toISOString(),
        p_current_period_end: null,
        p_metadata: {}
      })
    ];

    const results = await Promise.allSettled(promises);
    let appliedCount = 0;
    let notFoundCount = 0;
    for (const res of results) {
      if (res.status === "fulfilled") {
        if (res.value.error) {
          expect(res.value.error.message).toContain("Subscription not found");
          notFoundCount++;
        } else {
          expect(res.value.error).toBeNull();
          appliedCount++;
        }
      } else {
        throw res.reason;
      }
    }
    
    expect(appliedCount).toBe(1); // Only P2 should apply
    expect(notFoundCount).toBe(1); // P1 should be rejected

    // Still only one active entitlement row
    const entRes = await pgClient.query("SELECT * FROM public.user_entitlements WHERE user_id = $1", [userId]);
    expect(entRes.rows).toHaveLength(1);
    expect(entRes.rows[0].status).toBe("active");
  });

  it("15. Validaciones negativas y 16. Atomic rollback", async () => {
    const userId = await createTestUser();
    const preapprovalId = `pre_${randomUUID()}`;
    const externalRef = `${userId}__profeaplus__test`;
    await seedSubscription(userId, preapprovalId, externalRef);

    const t = new Date();

    // 15. Invalid reference
    const resRef = await adminClient.rpc("sync_mp_subscription_to_entitlements", {
      p_user_id: userId,
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: "tampered_ref",
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_updated_at: t.toISOString(),
      p_current_period_end: null,
      p_metadata: {}
    });
    expect(resRef.error?.message).toContain("external_reference does not match");

    // 15. Invalid user ownership
    const resUser = await adminClient.rpc("sync_mp_subscription_to_entitlements", {
      p_user_id: randomUUID(), // different user
      p_mp_preapproval_id: preapprovalId,
      p_mp_external_reference: externalRef,
      p_mp_status: "authorized",
      p_mp_plan: "profeaplus",
      p_provider_updated_at: t.toISOString(),
      p_current_period_end: null,
      p_metadata: {}
    });
    expect(resUser.error?.message).toContain("user_id does not match");

    // 16. Atomic rollback check - since it failed, nothing should be written
    const entRes = await pgClient.query("SELECT * FROM public.user_entitlements WHERE user_id = $1", [userId]);
    expect(entRes.rows).toHaveLength(0);
  });
});
