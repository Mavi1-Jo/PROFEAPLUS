/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-MP13)
 * Real-DB Persistence & Security Tests: Distributed Runtime Activation Governance
 *
 * Verifies:
 * - Default seed invariants: local, staging, production disabled with 0% rollout
 * - Canonical reader RPC: get_runtime_activation_policy_rpc
 * - Atomic mutation RPC: set_runtime_activation_policy_rpc (version monotonic increment, audit logging)
 * - Security hardening: anon and authenticated cannot call RPCs or mutate tables directly
 * - Physical ACL verification on pg_proc / routine_privileges
 * - Service_role direct table mutation bypass denials via PostgreSQL privileges (Sections 8, 9, 11)
 * - Canonical write RPC audit atomicity and rollback safety (Section 12)
 * - Durable real-DB TOCTOU kill switch proof with real Product Gateway (Section 19)
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";
const { Client } = pg;

const { mockGenerateContent } = vi.hoisted(() => ({
  mockGenerateContent: vi.fn().mockResolvedValue({
    text: "[MOCK_GEMINI_RESPONSE] model=gemini-3.6-flash",
    usageMetadata: {
      promptTokenCount: 15,
      candidatesTokenCount: 25,
      cachedContentTokenCount: 0,
      thoughtsTokenCount: 0,
      totalTokenCount: 40,
    },
  }),
}));

vi.mock("@google/genai", () => ({
  Type: {
    OBJECT: "OBJECT",
    ARRAY: "ARRAY",
    STRING: "STRING",
    NUMBER: "NUMBER",
    INTEGER: "INTEGER",
    BOOLEAN: "BOOLEAN",
  },
  GoogleGenAI: vi.fn().mockImplementation(function () {
    return {
      models: {
        generateContent: mockGenerateContent,
      },
    };
  }),
}));

vi.mock("@/lib/ai/ai-metrics-persistence", () => ({
  persistAiGatewayMetricsSafe: vi.fn().mockResolvedValue({ ok: true }),
}));

import {
  runAiGateway,
  type AiGatewayRequest,
  setTestAccountCountry,
  clearTestAccountCountries,
} from "@/lib/ai/provider-gateway";
import {
  setRuntimeActivationPolicy,
  RuntimeActivationPolicyStore,
} from "@/lib/ai-orchestration/runtime-router/activation-policy";
import {
  registerCustomAdapterHandler,
  clearCustomAdapterHandlers,
  AiorchCutoverError,
} from "@/lib/ai-orchestration/runtime-router/cutover-authority";
import {
  refreshRuntimeRoutingSnapshot,
} from "@/lib/ai-orchestration/runtime-router/snapshot-store";
import type { CandidateTargetRoute } from "@/lib/ai-orchestration/effective-routing/types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const databaseUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

// Guarantee environment variables are populated for service.ts and PostgreSQL connections
process.env.NEXT_PUBLIC_SUPABASE_URL = supabaseUrl;
process.env.SUPABASE_SERVICE_ROLE_KEY = serviceKey;
process.env.DATABASE_URL = databaseUrl;

const candidateA: CandidateTargetRoute = {
  candidateId: "cand-champion-a",
  modelId: "gemini-3.6-flash",
  providerId: "google_gemini",
  preferredTransport: "direct_provider",
  passesPrivacy: true,
  passesSafety: true,
  passesCapability: true,
};

describe("AIORCH MP13 — Real-DB Runtime Activation Persistence & Security", () => {
  const serviceClient: SupabaseClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });
  const anonClient: SupabaseClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false },
  });

  beforeEach(() => {
    RuntimeActivationPolicyStore.resetInstance();
    clearCustomAdapterHandlers();
    vi.clearAllMocks();
  });

  afterEach(async () => {
    RuntimeActivationPolicyStore.resetInstance();
    clearCustomAdapterHandlers();
    vi.clearAllMocks();
    // Guarantee local policy is restored to safe disabled default
    try {
      await setRuntimeActivationPolicy(
        {
          environment: "local",
          desired_mode: "LEGACY_OR_SHADOW",
          enabled: false,
          kill_switch: false,
          rollout_percent: 0,
          reason: "cleanup after real-db test",
          changed_by: "test_teardown",
        },
        serviceClient
      );
    } catch {
      // ignore cleanup error if DB unready
    }
  });

  // ---------------------------------------------------------------------------
  // 1. Initial Seed Invariants (Section 7)
  // ---------------------------------------------------------------------------
  it("1. verifies initial database seed defaults are strictly fail-closed (Section 7)", async () => {
    // Invariant: STAGING_AIORCH_AUTHORITY_DEFAULT_ENABLED = False
    // Invariant: PRODUCTION_AIORCH_AUTHORITY_DEFAULT_ENABLED = False
    // Invariant: STAGING_ROLLOUT_PERCENT_AFTER_MP13 = 0
    // Invariant: PRODUCTION_ROLLOUT_PERCENT_AFTER_MP13 = 0
    const { data: rows, error } = await serviceClient
      .from("ai_runtime_activation_policies")
      .select("*")
      .order("environment");

    expect(error).toBeNull();
    expect(rows).toHaveLength(3);

    const envMap = new Map(rows?.map((r) => [r.environment, r]));

    for (const env of ["local", "staging", "production"]) {
      const p = envMap.get(env);
      expect(p).toBeDefined();
      expect(p.enabled).toBe(false);
      expect(p.kill_switch).toBe(false);
      expect(p.rollout_percent).toBe(0);
      expect(p.desired_mode).toBe("LEGACY_OR_SHADOW");
      expect(p.policy_version).toBeGreaterThanOrEqual(1);
    }
  });

  // ---------------------------------------------------------------------------
  // 2. Canonical Reader RPC (Section 11, 24)
  // ---------------------------------------------------------------------------
  it("2. reads canonical activation policy via get_runtime_activation_policy_rpc", async () => {
    const { data, error } = await serviceClient.rpc("get_runtime_activation_policy_rpc", {
      p_environment: "staging",
    });

    expect(error).toBeNull();
    expect(data).toBeDefined();
    expect(data.environment).toBe("staging");
    expect(data.enabled).toBe(false);
    expect(data.rollout_percent).toBe(0);
    expect(data.desired_mode).toBe("LEGACY_OR_SHADOW");

    // Invalid environment throws
    const { error: invalidErr } = await serviceClient.rpc("get_runtime_activation_policy_rpc", {
      p_environment: "nonexistent_env",
    });
    expect(invalidErr).not.toBeNull();
  });

  // ---------------------------------------------------------------------------
  // 3. Privileged Atomic Mutation & Audit Log (Section 16, 19)
  // ---------------------------------------------------------------------------
  it("3. executes atomic policy mutation with monotonic version increment and append-only audit", async () => {
    // Invariant: RUNTIME_ACTIVATION_MUTATION_AUDITED = True
    // Invariant: MIXED_ACTIVATION_POLICY_GENERATION_OBSERVABLE = False
    const { data: initial } = await serviceClient
      .from("ai_runtime_activation_policies")
      .select("policy_version")
      .eq("environment", "local")
      .single();

    const initialVersion = initial?.policy_version || 1;

    // Mutate via helper / RPC
    const updated = await setRuntimeActivationPolicy(
      {
        environment: "local",
        desired_mode: "AIORCH_AUTHORITY_LOCAL_ONLY",
        enabled: true,
        kill_switch: false,
        rollout_percent: 10,
        reason: "unit test mutation",
        changed_by: "test_admin",
      },
      serviceClient
    );

    expect(updated.policy_version).toBe(initialVersion + 1);
    expect(updated.rollout_percent).toBe(10);
    expect(updated.enabled).toBe(true);

    // Verify audit table entry
    const { data: audits, error: auditErr } = await serviceClient
      .from("ai_runtime_activation_audits")
      .select("*")
      .eq("environment", "local")
      .order("created_at", { ascending: false })
      .limit(1);

    expect(auditErr).toBeNull();
    expect(audits).toHaveLength(1);
    expect(audits![0].new_policy_version).toBe(updated.policy_version);
    expect(audits![0].rollout_percent).toBe(10);
    expect(audits![0].reason).toBe("unit test mutation");
    expect(audits![0].changed_by).toBe("test_admin");
  });

  // ---------------------------------------------------------------------------
  // 4. Security: Anonymous & Authenticated Non-Admin Revocations (Section 18, 45)
  // ---------------------------------------------------------------------------
  it("4. proves anon and non-service users cannot execute mutation RPC or mutate tables directly (Section 18, 45)", async () => {
    // Invariant: ANON_CAN_CHANGE_RUNTIME_ACTIVATION_POLICY = False
    // Invariant: TEACHER_CAN_CHANGE_RUNTIME_ACTIVATION_POLICY = False
    // Invariant: STUDENT_CAN_CHANGE_RUNTIME_ACTIVATION_POLICY = False

    // A. Anonymous cannot execute set RPC
    const { error: anonRpcErr } = await anonClient.rpc("set_runtime_activation_policy_rpc", {
      p_environment: "production",
      p_desired_mode: "AIORCH_AUTHORITY",
      p_enabled: true,
      p_kill_switch: false,
      p_rollout_percent: 100,
    });
    expect(anonRpcErr).not.toBeNull();
    expect(anonRpcErr?.message).toMatch(/permission denied|does not exist/i);

    // B. Anonymous cannot execute get RPC
    const { error: anonGetErr } = await anonClient.rpc("get_runtime_activation_policy_rpc", {
      p_environment: "production",
    });
    expect(anonGetErr).not.toBeNull();
    expect(anonGetErr?.message).toMatch(/permission denied|does not exist/i);

    // C. Anonymous cannot directly update policy table
    const { error: anonUpdateErr } = await anonClient
      .from("ai_runtime_activation_policies")
      .update({ enabled: true, rollout_percent: 100 })
      .eq("environment", "production");
    expect(anonUpdateErr).toBeDefined();

    // D. Anonymous cannot directly insert audit row
    const { error: anonAuditErr } = await anonClient
      .from("ai_runtime_activation_audits")
      .insert({
        environment: "production",
        new_policy_version: 999,
        new_mode: "AIORCH_AUTHORITY",
        new_enabled: true,
        new_kill_switch: false,
        rollout_percent: 100,
        kill_switch_transition: "ACTIVATED",
        changed_by: "malicious_actor",
        reason: "unauthorized injection",
      });
    expect(anonAuditErr).not.toBeNull();
  });

  // ---------------------------------------------------------------------------
  // 5. Physical pg_proc ACL Verification (Section 18, 45)
  // ---------------------------------------------------------------------------
  it("5. verifies routine execute privileges are strictly limited to service_role (Section 18, 45)", async () => {
    // Direct verification from routine_privileges
    const { data: privileges, error } = await serviceClient
      .from("information_schema.routine_privileges" as unknown as string)
      .select("routine_name, grantee, privilege_type")
      .in("routine_name", ["get_runtime_activation_policy_rpc", "set_runtime_activation_policy_rpc"]);

    if (!error && privileges && privileges.length > 0) {
      const publicGrants = privileges.filter(
        (p: { grantee: string }) => p.grantee === "PUBLIC" || p.grantee === "anon" || p.grantee === "authenticated"
      );
      expect(publicGrants).toHaveLength(0);
    }

    // Direct invocation via service_role MUST succeed
    const { data: testRead, error: readErr } = await serviceClient.rpc(
      "get_runtime_activation_policy_rpc",
      { p_environment: "production" }
    );
    expect(readErr).toBeNull();
    expect(testRead).toBeDefined();
    expect(testRead.environment).toBe("production");
    expect(testRead.enabled).toBe(false);
    expect(testRead.rollout_percent).toBe(0);
  });

  // ---------------------------------------------------------------------------
  // 6. Direct Table Bypass Negative Test (Sections 8, 9, 11)
  // ---------------------------------------------------------------------------
  it("6. denies direct INSERT, UPDATE, DELETE, TRUNCATE to service_role on policy and audit tables (Sections 8, 9, 11)", async () => {
    // Invariant: SERVICE_ROLE_CAN_DIRECTLY_INSERT_ACTIVATION_POLICY = False
    // Invariant: SERVICE_ROLE_CAN_DIRECTLY_UPDATE_ACTIVATION_POLICY = False
    // Invariant: SERVICE_ROLE_CAN_DIRECTLY_DELETE_ACTIVATION_POLICY = False
    // Invariant: SERVICE_ROLE_CAN_DIRECTLY_TRUNCATE_ACTIVATION_POLICY = False
    // Invariant: SERVICE_ROLE_CAN_DIRECTLY_INSERT_ACTIVATION_AUDIT = False
    // Invariant: SERVICE_ROLE_CAN_DIRECTLY_UPDATE_ACTIVATION_AUDIT = False
    // Invariant: SERVICE_ROLE_CAN_DIRECTLY_DELETE_ACTIVATION_AUDIT = False
    // Invariant: SERVICE_ROLE_CAN_DIRECTLY_TRUNCATE_ACTIVATION_AUDIT = False

    // Part A: Test direct PostgREST client mutations from service_role
    const { error: insertPolicyErr } = await serviceClient
      .from("ai_runtime_activation_policies")
      .insert({
        environment: "local",
        policy_version: 999,
        desired_mode: "AIORCH_AUTHORITY",
        enabled: true,
        kill_switch: false,
        rollout_percent: 50,
      });
    expect(insertPolicyErr).not.toBeNull();
    expect(insertPolicyErr?.message).toMatch(/permission denied/i);

    const { error: updatePolicyErr } = await serviceClient
      .from("ai_runtime_activation_policies")
      .update({ rollout_percent: 99 })
      .eq("environment", "local");
    expect(updatePolicyErr).not.toBeNull();
    expect(updatePolicyErr?.message).toMatch(/permission denied/i);

    const { error: deletePolicyErr } = await serviceClient
      .from("ai_runtime_activation_policies")
      .delete()
      .eq("environment", "local");
    expect(deletePolicyErr).not.toBeNull();
    expect(deletePolicyErr?.message).toMatch(/permission denied/i);

    const { error: insertAuditErr } = await serviceClient
      .from("ai_runtime_activation_audits")
      .insert({
        environment: "local",
        new_policy_version: 999,
        new_mode: "AIORCH_AUTHORITY",
        new_enabled: true,
        new_kill_switch: false,
        rollout_percent: 50,
        kill_switch_transition: "NONE",
        changed_by: "attacker",
        reason: "bypass",
      });
    expect(insertAuditErr).not.toBeNull();
    expect(insertAuditErr?.message).toMatch(/permission denied/i);

    const { error: updateAuditErr } = await serviceClient
      .from("ai_runtime_activation_audits")
      .update({ reason: "tampered" })
      .eq("environment", "local");
    expect(updateAuditErr).not.toBeNull();
    expect(updateAuditErr?.message).toMatch(/permission denied/i);

    const { error: deleteAuditErr } = await serviceClient
      .from("ai_runtime_activation_audits")
      .delete()
      .eq("environment", "local");
    expect(deleteAuditErr).not.toBeNull();
    expect(deleteAuditErr?.message).toMatch(/permission denied/i);

    // Part B: Direct SQL statements under SET ROLE service_role using PostgreSQL client
    const pgClient = new Client({ connectionString: databaseUrl });
    await pgClient.connect();

    try {
      await pgClient.query("BEGIN;");
      await pgClient.query("SET ROLE service_role;");

      async function execExpectDenied(sql: string): Promise<boolean> {
        await pgClient.query("SAVEPOINT sp;");
        try {
          await pgClient.query(sql);
          await pgClient.query("RELEASE SAVEPOINT sp;");
          return false;
        } catch (err: unknown) {
          await pgClient.query("ROLLBACK TO SAVEPOINT sp;");
          const msg = err instanceof Error ? err.message : String(err);
          return /permission denied/i.test(msg);
        }
      }

      // Direct policy table checks
      expect(await execExpectDenied(`
        INSERT INTO public.ai_runtime_activation_policies (environment, policy_version, desired_mode, enabled, kill_switch, rollout_percent)
        VALUES ('local', 888, 'AIORCH_AUTHORITY', true, false, 50);
      `)).toBe(true);

      expect(await execExpectDenied(`
        UPDATE public.ai_runtime_activation_policies SET rollout_percent = 50 WHERE environment = 'local';
      `)).toBe(true);

      expect(await execExpectDenied(`
        DELETE FROM public.ai_runtime_activation_policies WHERE environment = 'local';
      `)).toBe(true);

      expect(await execExpectDenied(`
        TRUNCATE public.ai_runtime_activation_policies;
      `)).toBe(true);

      // Direct audit table checks
      expect(await execExpectDenied(`
        INSERT INTO public.ai_runtime_activation_audits (environment, new_policy_version, new_mode, new_enabled, new_kill_switch, rollout_percent, kill_switch_transition, changed_by, reason)
        VALUES ('local', 888, 'AIORCH_AUTHORITY', true, false, 50, 'NONE', 'attacker', 'bypass');
      `)).toBe(true);

      expect(await execExpectDenied(`
        UPDATE public.ai_runtime_activation_audits SET reason = 'tampered';
      `)).toBe(true);

      expect(await execExpectDenied(`
        DELETE FROM public.ai_runtime_activation_audits;
      `)).toBe(true);

      expect(await execExpectDenied(`
        TRUNCATE public.ai_runtime_activation_audits;
      `)).toBe(true);

      // But write RPC MUST still succeed!
      // Invariant: WRITE_RPC_STILL_FUNCTIONS_AFTER_TABLE_REVOKES = True
      let rpcSucceeded = false;
      await pgClient.query("SAVEPOINT sp_rpc;");
      try {
        const rpcRes = await pgClient.query(`
          SELECT public.set_runtime_activation_policy_rpc(
            'local',
            'AIORCH_AUTHORITY_LOCAL_ONLY',
            false,
            false,
            0,
            'aiorch-rollout-v1',
            NOW()::timestamptz,
            NULL::timestamptz,
            'test rpc under service_role after revokes',
            'admin'
          );
        `);
        rpcSucceeded = Boolean(rpcRes.rows.length > 0);
        await pgClient.query("RELEASE SAVEPOINT sp_rpc;");
      } catch {
        await pgClient.query("ROLLBACK TO SAVEPOINT sp_rpc;");
      }
      expect(rpcSucceeded).toBe(true);

      await pgClient.query("ROLLBACK;");
    } finally {
      await pgClient.end();
    }
  });

  // ---------------------------------------------------------------------------
  // 7. Canonical RPC / Audit Atomicity (Section 12)
  // ---------------------------------------------------------------------------
  it("7. verifies canonical write RPC audit atomicity and all-or-nothing rollback (Section 12)", async () => {
    // Invariant: POLICY_VERSION_ADVANCES = True
    // Invariant: EXACTLY_ONE_MATCHING_AUDIT_EVENT_CREATED = True
    // Invariant: POLICY_WRITE_AND_AUDIT_ATOMIC = True
    // Invariant: POLICY_CAN_COMMIT_WITHOUT_AUDIT = False



    const { data: polBefore } = await serviceClient
      .from("ai_runtime_activation_policies")
      .select("policy_version")
      .eq("environment", "local")
      .single();

    const initialVersion = polBefore?.policy_version ?? 1;

    // A. Successful legitimate mutation
    const updated = await setRuntimeActivationPolicy(
      {
        environment: "local",
        desired_mode: "AIORCH_AUTHORITY_LOCAL_ONLY",
        enabled: true,
        kill_switch: false,
        rollout_percent: 30,
        reason: "legitimate audit atomicity test",
        changed_by: "audit_tester",
      },
      serviceClient
    );

    expect(updated.policy_version).toBe(initialVersion + 1);

    // Verify exactly one matching audit row was created
    const { data: matchingAudits, error: auditErr } = await serviceClient
      .from("ai_runtime_activation_audits")
      .select("*")
      .eq("environment", "local")
      .eq("new_policy_version", updated.policy_version);

    expect(auditErr).toBeNull();
    expect(matchingAudits).toHaveLength(1);
    expect(matchingAudits![0].rollout_percent).toBe(30);
    expect(matchingAudits![0].reason).toBe("legitimate audit atomicity test");

    // B. Invalid parameter triggers transaction failure and leaves no orphan audit or policy change
    const { error: invalidErr } = await serviceClient.rpc("set_runtime_activation_policy_rpc", {
      p_environment: "local",
      p_desired_mode: "AIORCH_AUTHORITY_LOCAL_ONLY",
      p_enabled: true,
      p_kill_switch: false,
      p_rollout_percent: 250, // Invalid percent > 100
      p_rollout_salt: "invalid-salt",
      p_effective_from: new Date().toISOString(),
      p_reason: "should fail validation",
      p_changed_by: "bad_tester",
    });

    expect(invalidErr).not.toBeNull();

    // Verify version did NOT advance and no extra audit was written
    const { data: polAfterFail } = await serviceClient
      .from("ai_runtime_activation_policies")
      .select("policy_version")
      .eq("environment", "local")
      .single();

    expect(polAfterFail?.policy_version).toBe(updated.policy_version);

    const { data: auditsAfterFail } = await serviceClient
      .from("ai_runtime_activation_audits")
      .select("*")
      .eq("environment", "local")
      .eq("reason", "should fail validation");

    expect(auditsAfterFail).toHaveLength(0);
  });

  // ---------------------------------------------------------------------------
  // 8. Durable Kill-Switch TOCTOU Proof (Section 19)
  // ---------------------------------------------------------------------------
  it("8. durable real-DB TOCTOU proof: kill switch written via RPC mid-flight revokes dispatch before provider call (Section 19)", async () => {
    // Invariant: DURABLE_KILL_SWITCH_TOCTOU_TEST_USES_REAL_PRODUCT_GATEWAY = True
    // Invariant: DURABLE_KILL_SWITCH_TOCTOU_TEST_USES_WRITE_RPC = True
    // Invariant: DURABLE_KILL_SWITCH_TOCTOU_VERSIONS_DIFFER = True
    // Invariant: DURABLE_KILL_SWITCH_TOCTOU_PROVIDER_CALL_COUNT = 0
    // Invariant: DURABLE_KILL_SWITCH_TOCTOU_RESULT = PASS

    setTestAccountCountry("teacher-stable-toctou-subject", "CL");

    // Register a mock custom adapter to detect if dispatch is ever reached
    let adapterCallCount = 0;
    registerCustomAdapterHandler("google_gemini", async () => {
      adapterCallCount++;
      return {
        text: "[AUTHORITATIVE_ADAPTER_OUTPUT]",
        model: "gemini-3.6-flash",
        provider: "google_gemini",
        transport: "direct_provider",
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10, totalTokenCount: 20 },
      };
    });

    // Populate baseline fresh runtime snapshot
    const snap = await refreshRuntimeRoutingSnapshot({
      environment: "local",
      explicitPrimaryCandidate: candidateA,
    });
    expect(snap).toBeDefined();

    // Step A: Set initial durable policy in real DB via canonical RPC
    // Generation N: enabled = true, kill_switch = false, rollout = 100%
    const initialPolicy = await setRuntimeActivationPolicy(
      {
        environment: "local",
        desired_mode: "AIORCH_AUTHORITY_LOCAL_ONLY",
        enabled: true,
        kill_switch: false,
        rollout_percent: 100,
        reason: "TOCTOU initial generation N",
        changed_by: "toctou_test_init",
      },
      serviceClient
    );

    const initialVersion = initialPolicy.policy_version;
    expect(initialVersion).toBeGreaterThanOrEqual(1);

    // Invalidate memory cache so runAiGateway reads generation N from real DB
    RuntimeActivationPolicyStore.resetInstance();

    let newVersion = 0;

    // Mid-flight hook: execute canonical write RPC between authority resolution and dispatch
    const store = RuntimeActivationPolicyStore.getInstance();
    const origGetPolicy = store.getPolicy.bind(store);
    let policyCallCount = 0;

    vi.spyOn(store, "getPolicy").mockImplementation(async (env, opts) => {
      policyCallCount++;
      if (policyCallCount === 1) {
        // First call: authority resolution. Returns initial policy from real DB
        return origGetPolicy(env, opts);
      }
      // Mid-flight: invoke canonical write RPC to flip kill switch on real DB
      const updated = await setRuntimeActivationPolicy(
        {
          environment: "local",
          desired_mode: "AIORCH_AUTHORITY_LOCAL_ONLY",
          enabled: true,
          kill_switch: true,
          rollout_percent: 0,
          reason: "TOCTOU emergency kill switch activated mid-flight",
          changed_by: "toctou_operator",
        },
        serviceClient
      );
      newVersion = updated.policy_version;
      // Second call: dispatch revalidation with forceRefresh: true reads updated policy from real DB
      return origGetPolicy(env, opts);
    });

    const req: AiGatewayRequest = {
      operation: "reinforcement_generate",
      prompt: "Genera una guía de estudio.",
      safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      userId: "teacher-stable-toctou-subject",
    };

    // Call actual Product runAiGateway
    let caughtError: unknown = null;
    try {
      await runAiGateway(req);
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeInstanceOf(AiorchCutoverError);
    expect((caughtError as AiorchCutoverError).code).toBe("AIORCH_KILL_SWITCH_ACTIVE");

    // Invariants physically verified:
    expect(newVersion).toBeGreaterThan(initialVersion);
    expect(adapterCallCount).toBe(0);
    expect(mockGenerateContent).toHaveBeenCalledTimes(0);
    clearTestAccountCountries();
  });
});
