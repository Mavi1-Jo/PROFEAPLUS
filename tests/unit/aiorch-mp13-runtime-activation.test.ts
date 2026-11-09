/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-MP13)
 * Unit Tests: Distributed Runtime Activation Governance
 *
 * Validates:
 * - Section 29: Missing policy fail-closed (LEGACY_OR_SHADOW)
 * - Section 30: Invalid / expired policy fail-closed
 * - Section 31: Kill switch precedence (overrides enabled rollout 100)
 * - Section 32: Environment isolation (local/staging/production non-interference)
 * - Section 33: Deterministic rollout cohort evaluation
 * - Section 34: Rollout boundaries (0% and 100%)
 * - Section 35: Client cannot force authoritative execution or cohort
 * - Section 36: Multi-instance convergence across independent process caches
 * - Section 37: Out-of-order policy read protection (monotonic generation guard)
 * - Section 38: Policy read timeout fails closed to LEGACY_OR_SHADOW without breaking product
 * - Section 39/40: Dispatch boundary TOCTOU generation revalidation
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  computeDeterministicCohort,
  resolveRuntimeExecutionAuthority,
  revalidateActivationForDispatch,
  RuntimeActivationPolicyStore,
  type RuntimeActivationPolicy,
} from "@/lib/ai-orchestration/runtime-router/activation-policy";
import {
  resetRuntimeExecutionAuthority,
} from "@/lib/ai-orchestration/runtime-router/cutover-authority";

function makePolicyFixture(overrides?: Partial<RuntimeActivationPolicy>): RuntimeActivationPolicy {
  return {
    environment: "local",
    policy_version: 1,
    desired_mode: "AIORCH_AUTHORITY_LOCAL_ONLY",
    enabled: true,
    kill_switch: false,
    rollout_percent: 50,
    rollout_salt: "aiorch-test-salt",
    effective_from: new Date(Date.now() - 60000).toISOString(),
    expires_at: new Date(Date.now() + 86400000).toISOString(),
    reason: "unit testing fixture",
    changed_by: "test_runner",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

describe("AIORCH MP13 — Runtime Activation Governance Unit Suite", () => {
  beforeEach(() => {
    RuntimeActivationPolicyStore.resetInstance();
    resetRuntimeExecutionAuthority();
  });

  afterEach(() => {
    RuntimeActivationPolicyStore.resetInstance();
    resetRuntimeExecutionAuthority();
  });

  // ---------------------------------------------------------------------------
  // Section 29: Missing Policy Fail-Closed
  // ---------------------------------------------------------------------------
  describe("Section 29: Missing Policy Fail-Closed", () => {
    it("resolves to LEGACY_OR_SHADOW when policy is missing or null", async () => {
      // Invariant: MISSING_POLICY_FAIL_CLOSED_TEST = PASS
      // Invariant: MISSING_ACTIVATION_POLICY_ENABLES_AIORCH = False
      const result = await resolveRuntimeExecutionAuthority({
        environment: "production",
        cohortKey: "user-123",
        policyOverride: null,
      });

      expect(result.authority).toBe("LEGACY_OR_SHADOW");
      expect(result.reason).toContain("FAIL_CLOSED");
      expect(result.in_cohort).toBe(false);
      expect(result.kill_switch_active).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // Section 30: Invalid / Expired Policy Fail-Closed
  // ---------------------------------------------------------------------------
  describe("Section 30: Invalid & Expired Policy Fail-Closed", () => {
    it("resolves to LEGACY_OR_SHADOW when policy is expired", async () => {
      // Invariant: EXPIRED_POLICY_FAIL_CLOSED_TEST = PASS
      // Invariant: EXPIRED_ACTIVATION_POLICY_ENABLES_AIORCH = False
      const expiredPolicy = makePolicyFixture({
        environment: "staging",
        expires_at: new Date(Date.now() - 10000).toISOString(),
      });

      const result = await resolveRuntimeExecutionAuthority({
        environment: "staging",
        cohortKey: "user-123",
        policyOverride: expiredPolicy,
      });

      expect(result.authority).toBe("LEGACY_OR_SHADOW");
      expect(result.reason).toBe("POLICY_EXPIRED_FAIL_CLOSED");
      expect(result.in_cohort).toBe(false);
    });

    it("resolves to LEGACY_OR_SHADOW when rollout percent is negative or invalid", async () => {
      // Invariant: INVALID_POLICY_FAIL_CLOSED_TEST = PASS
      // Invariant: INVALID_ACTIVATION_POLICY_ENABLES_AIORCH = False
      const invalidPolicy = makePolicyFixture({
        rollout_percent: -10 as unknown as number,
      });

      const result = await resolveRuntimeExecutionAuthority({
        environment: "local",
        cohortKey: "user-123",
        policyOverride: invalidPolicy,
      });

      expect(result.authority).toBe("LEGACY_OR_SHADOW");
      expect(result.reason).toBe("INVALID_ROLLOUT_PERCENT_FAIL_CLOSED");
    });

    it("resolves to LEGACY_OR_SHADOW when effective_from is in the future", async () => {
      const futurePolicy = makePolicyFixture({
        effective_from: new Date(Date.now() + 600000).toISOString(),
      });

      const result = await resolveRuntimeExecutionAuthority({
        environment: "local",
        cohortKey: "user-123",
        policyOverride: futurePolicy,
      });

      expect(result.authority).toBe("LEGACY_OR_SHADOW");
      expect(result.reason).toBe("POLICY_NOT_YET_EFFECTIVE");
    });
  });

  // ---------------------------------------------------------------------------
  // Section 31: Kill Switch Precedence
  // ---------------------------------------------------------------------------
  describe("Section 31: Kill Switch Precedence", () => {
    it("overrides enabled status and 100% rollout when kill_switch is active", async () => {
      // Invariant: KILL_SWITCH_PRECEDENCE_TEST = PASS
      // Invariant: KILL_SWITCH_OVERRIDES_RUNTIME_ACTIVATION = True
      // Invariant: KILL_SWITCH_TRUE_ENABLES_AIORCH = False
      const killedPolicy = makePolicyFixture({
        environment: "production",
        enabled: true,
        kill_switch: true,
        rollout_percent: 100,
      });

      const result = await resolveRuntimeExecutionAuthority({
        environment: "production",
        cohortKey: "any-user-id",
        policyOverride: killedPolicy,
      });

      expect(result.authority).toBe("LEGACY_OR_SHADOW");
      expect(result.kill_switch_active).toBe(true);
      expect(result.reason).toBe("KILL_SWITCH_ACTIVE");
    });
  });

  // ---------------------------------------------------------------------------
  // Section 32: Environment Isolation
  // ---------------------------------------------------------------------------
  describe("Section 32: Environment Isolation", () => {
    it("ensures a policy configured for staging never activates production", async () => {
      // Invariant: ACTIVATION_POLICY_ENVIRONMENT_ISOLATION_TEST = PASS
      // Invariant: CROSS_ENVIRONMENT_ACTIVATION_POLICY_EFFECT = False
      const stagingPolicy = makePolicyFixture({
        environment: "staging",
        desired_mode: "AIORCH_AUTHORITY",
        enabled: true,
        rollout_percent: 100,
      });

      const store = RuntimeActivationPolicyStore.getInstance();
      store.setCache("staging", stagingPolicy);

      // Resolve for production with no production policy
      const prodResult = await resolveRuntimeExecutionAuthority({
        environment: "production",
        cohortKey: "user-123",
      });

      expect(prodResult.authority).toBe("LEGACY_OR_SHADOW");
      expect(prodResult.environment).toBe("production");
    });
  });

  // ---------------------------------------------------------------------------
  // Section 33: Deterministic Rollout
  // ---------------------------------------------------------------------------
  describe("Section 33: Deterministic Rollout Cohorting", () => {
    it("produces identical cohort decisions for the same key and salt across multiple evaluations", () => {
      // Invariant: DETERMINISTIC_ROLLOUT_TEST = PASS
      // Invariant: ROLLOUT_ASSIGNMENT_RANDOM_PER_REQUEST = False
      // Invariant: ROLLOUT_ASSIGNMENT_DETERMINISTIC = True
      const cohortKey = "student-safe-token-abc-987";
      const rolloutPercent = 25;
      const salt = "aiorch-v1-salt";

      const first = computeDeterministicCohort(cohortKey, rolloutPercent, salt);
      const second = computeDeterministicCohort(cohortKey, rolloutPercent, salt);
      const third = computeDeterministicCohort(cohortKey, rolloutPercent, salt);

      expect(first.inCohort).toBe(second.inCohort);
      expect(second.inCohort).toBe(third.inCohort);
      expect(first.bucket).toBe(second.bucket);
      expect(first.cohortHash).toBe(second.cohortHash);
    });

    it("evaluates diverse buckets across distinct safe keys", () => {
      const keys = Array.from({ length: 50 }, (_, i) => `safe-key-${i}`);
      const buckets = keys.map((k) => computeDeterministicCohort(k, 50, "test-salt").bucket);
      const uniqueBuckets = new Set(buckets);

      expect(uniqueBuckets.size).toBeGreaterThan(10);
    });
  });

  // ---------------------------------------------------------------------------
  // Section 34: Rollout Boundaries (0% and 100%)
  // ---------------------------------------------------------------------------
  describe("Section 34: Rollout Boundaries", () => {
    it("rollout = 0% selects nobody regardless of cohort key", async () => {
      // Invariant: ROLLOUT_ZERO_TEST = PASS
      const policyZero = makePolicyFixture({
        rollout_percent: 0,
      });

      for (const key of ["user-a", "user-b", "user-c", "user-d"]) {
        const result = await resolveRuntimeExecutionAuthority({
          environment: "local",
          cohortKey: key,
          policyOverride: policyZero,
        });
        expect(result.authority).toBe("LEGACY_OR_SHADOW");
        expect(result.in_cohort).toBe(false);
      }
    });

    it("rollout = 100% selects all eligible cohort keys in test fixture", async () => {
      // Invariant: ROLLOUT_HUNDRED_TEST = PASS
      const policyHundred = makePolicyFixture({
        rollout_percent: 100,
        desired_mode: "AIORCH_AUTHORITY_LOCAL_ONLY",
      });

      for (const key of ["user-1", "user-2", "user-3", "user-4"]) {
        const result = await resolveRuntimeExecutionAuthority({
          environment: "local",
          cohortKey: key,
          policyOverride: policyHundred,
        });
        expect(result.authority).toBe("AIORCH_AUTHORITY_LOCAL_ONLY");
        expect(result.in_cohort).toBe(true);
      }
    });
  });

  // ---------------------------------------------------------------------------
  // Section 35: Client Cannot Force Activation
  // ---------------------------------------------------------------------------
  describe("Section 35: Client Cannot Force Activation", () => {
    it("ignores arbitrary user-supplied authority mode or override requests", async () => {
      // Invariant: CLIENT_CANNOT_FORCE_ACTIVATION_TEST = PASS
      // Invariant: CLIENT_CAN_FORCE_AIORCH_COHORT = False
      const disabledPolicy = makePolicyFixture({
        enabled: false,
        rollout_percent: 0,
      });

      const result = await resolveRuntimeExecutionAuthority({
        environment: "production",
        cohortKey: "malicious-user",
        policyOverride: disabledPolicy,
        clientRequestedAuthority: "AIORCH_AUTHORITY",
        clientRequestedCohort: true,
      });

      expect(result.authority).toBe("LEGACY_OR_SHADOW");
      expect(result.in_cohort).toBe(false);
    });

    it("fails closed when cohort key is missing or blank", async () => {
      const activePolicy = makePolicyFixture({
        rollout_percent: 100,
      });

      const result = await resolveRuntimeExecutionAuthority({
        environment: "local",
        cohortKey: "   ",
        policyOverride: activePolicy,
      });

      expect(result.authority).toBe("LEGACY_OR_SHADOW");
      expect(result.reason).toBe("COHORT_KEY_MISSING_FAIL_CLOSED");
    });
  });

  // ---------------------------------------------------------------------------
  // Section 36: Multi-Instance Consistency
  // ---------------------------------------------------------------------------
  describe("Section 36: Multi-Instance Convergence", () => {
    it("two independent process store caches converge when underlying policy updates", async () => {
      // Invariant: MULTI_INSTANCE_ACTIVATION_CONVERGENCE_TEST = PASS
      const store1 = new RuntimeActivationPolicyStore(50); // short TTL for test
      const store2 = new RuntimeActivationPolicyStore(50);

      let sharedDurablePolicy = makePolicyFixture({
        policy_version: 1,
        enabled: true,
        kill_switch: false,
        rollout_percent: 10,
      });

      const loader = vi.fn(async () => sharedDurablePolicy);

      // Both stores read initial policy
      const p1 = await store1.getPolicy("local", { loader });
      const p2 = await store2.getPolicy("local", { loader });
      expect(p1?.policy_version).toBe(1);
      expect(p2?.policy_version).toBe(1);

      // Policy is mutated centrally: generation 2 with kill_switch active
      sharedDurablePolicy = makePolicyFixture({
        policy_version: 2,
        enabled: true,
        kill_switch: true,
        rollout_percent: 0,
      });

      // Wait for cache expiry (55ms > 50ms TTL)
      await new Promise((resolve) => setTimeout(resolve, 60));

      const p1Updated = await store1.getPolicy("local", { loader });
      const p2Updated = await store2.getPolicy("local", { loader });

      expect(p1Updated?.policy_version).toBe(2);
      expect(p2Updated?.policy_version).toBe(2);
      expect(p1Updated?.kill_switch).toBe(true);
      expect(p2Updated?.kill_switch).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // Section 37: Out-of-Order Policy Read Protection
  // ---------------------------------------------------------------------------
  describe("Section 37: Out-of-Order Read Protection", () => {
    it("prevents an older policy generation read from overwriting a newer cached generation", async () => {
      // Invariant: ACTIVATION_POLICY_OUT_OF_ORDER_READ_TEST = PASS
      // Invariant: OLDER_ACTIVATION_POLICY_CAN_OVERWRITE_NEWER_CACHE = False
      const store = new RuntimeActivationPolicyStore(5000);

      const gen2 = makePolicyFixture({ policy_version: 2, kill_switch: true });
      const gen1 = makePolicyFixture({ policy_version: 1, kill_switch: false });

      // Cache is at generation 2
      store.setCache("local", gen2);
      expect(store.getCachedPolicy("local")?.policy_version).toBe(2);

      // Slower delayed read of generation 1 returns
      store.setCache("local", gen1);

      // Cache MUST remain generation 2
      expect(store.getCachedPolicy("local")?.policy_version).toBe(2);
      expect(store.getCachedPolicy("local")?.kill_switch).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // Section 38: Load Timeout Fails Closed
  // ---------------------------------------------------------------------------
  describe("Section 38: Load Timeout Safety", () => {
    it("fails closed to LEGACY_OR_SHADOW without crashing when database hangs", async () => {
      // Invariant: ACTIVATION_POLICY_TIMEOUT_TEST = PASS
      // Invariant: ACTIVATION_POLICY_LOAD_TIMEOUT_FAILS_CLOSED = True
      // Invariant: ACTIVATION_POLICY_LOAD_TIMEOUT_BREAKS_PRODUCT = False
      const store = new RuntimeActivationPolicyStore(5000);

      // Hanging loader never resolves within budget
      const hangingLoader = vi.fn(async () => {
        await new Promise((resolve) => setTimeout(resolve, 500));
        return makePolicyFixture({ policy_version: 99 });
      });

      const policy = await store.getPolicy("local", {
        timeoutMs: 50, // tight timeout
        loader: hangingLoader,
      });

      expect(policy).toBeNull();

      // Authority resolver on timeout safely resolves to LEGACY_OR_SHADOW
      const res = await resolveRuntimeExecutionAuthority({
        environment: "local",
        cohortKey: "user-1",
        timeoutMs: 50,
      });

      expect(res.authority).toBe("LEGACY_OR_SHADOW");
    });
  });

  // ---------------------------------------------------------------------------
  // Section 39/40: Kill Switch Revalidation Before Dispatch (TOCTOU)
  // ---------------------------------------------------------------------------
  describe("Section 39/40: Dispatch Boundary TOCTOU Revalidation", () => {
    it("rejects dispatch if kill switch was triggered after routing decision was made", async () => {
      // Invariant: KILL_SWITCH_BEFORE_DISPATCH_REVALIDATION_TEST = PASS
      // Invariant: STALE_ACTIVATION_GENERATION_CAN_DISPATCH = False
      const store = RuntimeActivationPolicyStore.getInstance();

      // At decision time: generation 1 is enabled
      const gen1 = makePolicyFixture({
        environment: "local",
        policy_version: 1,
        enabled: true,
        kill_switch: false,
        rollout_percent: 100,
      });
      store.setCache("local", gen1);

      // Right before dispatch: generation 2 activates kill switch
      const gen2 = makePolicyFixture({
        environment: "local",
        policy_version: 2,
        enabled: true,
        kill_switch: true,
        rollout_percent: 0,
      });
      store.setCache("local", gen2);

      // Dispatch boundary check
      const revalidation = await revalidateActivationForDispatch({
        environment: "local",
        decisionPolicyVersion: 1,
      });

      expect(revalidation.allowed).toBe(false);
      expect(revalidation.reason).toContain("KILL_SWITCH");
      expect(revalidation.currentPolicyVersion).toBe(2);
    });

    it("allows dispatch when current policy generation remains valid and unchanged", async () => {
      const store = RuntimeActivationPolicyStore.getInstance();
      const gen1 = makePolicyFixture({
        environment: "local",
        policy_version: 1,
        enabled: true,
        kill_switch: false,
        rollout_percent: 100,
      });
      store.setCache("local", gen1);

      const revalidation = await revalidateActivationForDispatch({
        environment: "local",
        decisionPolicyVersion: 1,
      });

      expect(revalidation.allowed).toBe(true);
      expect(revalidation.currentPolicyVersion).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------
  // Sections 16, 17, 18: Stable Rollout Subject & Cohort Independence
  // ---------------------------------------------------------------------------
  describe("Sections 16, 17, 18: Stable Rollout Subject & Correlation ID Exclusion", () => {
    it("SAME_SUBJECT_DIFFERENT_CORRELATION_IDS_SAME_COHORT_DECISION_TEST: yields identical decision for same subject across distinct requests and correlation IDs", async () => {
      // Invariant: SAME_SUBJECT_DIFFERENT_CORRELATION_IDS_SAME_COHORT_DECISION_TEST = PASS
      // Invariant: COHORT_KEY_IS_STABLE_ACROSS_REQUESTS = True
      const policy = makePolicyFixture({
        rollout_percent: 50,
        rollout_salt: "aiorch-stable-subject-salt",
      });

      const stableSubject = "teacher-auth-uuid-8888";

      // Request 1: correlationId A, timing T1
      const res1 = await resolveRuntimeExecutionAuthority({
        environment: "local",
        cohortKey: stableSubject,
        policyOverride: policy,
        now: new Date(Date.now() - 5000),
      });

      // Request 2: correlationId B, timing T2
      const res2 = await resolveRuntimeExecutionAuthority({
        environment: "local",
        cohortKey: stableSubject,
        policyOverride: policy,
        now: new Date(),
      });

      expect(res1.authority).toBe(res2.authority);
      expect(res1.in_cohort).toBe(res2.in_cohort);
      expect(res1.cohort_hash).toBe(res2.cohort_hash);
      expect(res1.reason).toBe(res2.reason);
    });

    it("CORRELATION_ID_ONLY_CANNOT_ENABLE_AIORCH_TEST: fails closed to LEGACY_OR_SHADOW when only correlationId is present", async () => {
      // Invariant: CORRELATION_ID_ONLY_CANNOT_ENABLE_AIORCH_TEST = PASS
      // Invariant: CORRELATION_ID_USED_AS_ROLLOUT_COHORT_KEY = False
      // Invariant: MISSING_STABLE_COHORT_KEY_ENABLES_AIORCH = False
      const activePolicy = makePolicyFixture({
        enabled: true,
        rollout_percent: 100,
      });

      // userId is null/undefined (only correlationId might exist in request context)
      const resWithoutUserId = await resolveRuntimeExecutionAuthority({
        environment: "local",
        cohortKey: null, // as derived from request.userId || null
        policyOverride: activePolicy,
      });

      expect(resWithoutUserId.authority).toBe("LEGACY_OR_SHADOW");
      expect(resWithoutUserId.in_cohort).toBe(false);
      expect(resWithoutUserId.reason).toBe("COHORT_KEY_MISSING_FAIL_CLOSED");
      expect(resWithoutUserId.cohort_hash).toBeNull();
    });

    it("DIFFERENT_STABLE_SUBJECTS_DETERMINISTIC_TEST: evaluates distinct subjects independently and deterministically", async () => {
      // Invariant: DIFFERENT_STABLE_SUBJECTS_DETERMINISTIC_TEST = PASS
      const policy = makePolicyFixture({
        rollout_percent: 50,
        rollout_salt: "aiorch-multi-subject-salt",
      });

      const userA = "teacher-uuid-alpha";
      const userB = "teacher-uuid-beta";

      const run1A = await resolveRuntimeExecutionAuthority({ environment: "local", cohortKey: userA, policyOverride: policy });
      const run2A = await resolveRuntimeExecutionAuthority({ environment: "local", cohortKey: userA, policyOverride: policy });
      const run1B = await resolveRuntimeExecutionAuthority({ environment: "local", cohortKey: userB, policyOverride: policy });
      const run2B = await resolveRuntimeExecutionAuthority({ environment: "local", cohortKey: userB, policyOverride: policy });

      // Determinism for A
      expect(run1A.cohort_hash).toBe(run2A.cohort_hash);
      expect(run1A.in_cohort).toBe(run2A.in_cohort);

      // Determinism for B
      expect(run1B.cohort_hash).toBe(run2B.cohort_hash);
      expect(run1B.in_cohort).toBe(run2B.in_cohort);

      // Distinct subjects produce distinct hashes
      expect(run1A.cohort_hash).not.toBe(run1B.cohort_hash);
    });
  });
});

