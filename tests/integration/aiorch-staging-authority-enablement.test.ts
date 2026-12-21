/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-MP13 / STAGING-AUTHORITY-ENABLEMENT-REPAIR-01)
 * Integration Tests: Staging Authority Enablement & Production Firewall Verification
 *
 * Verifies:
 * - Section 5: Trusted environment resolution ("local", "staging", "production")
 * - Section 9: Staging safe-off default remains legacy execution
 * - Section 10: Staging authority reachability under canonical activation policy
 * - Section 11: Staging outside rollout cohort remains legacy/shadow
 * - Section 12: Staging kill switch blocks authority and falls back to legacy
 * - Section 13: Production absolute firewall (forbidden regardless of activation policy)
 * - Section 14: Local-only mode preservation (forbidden outside local)
 * - Section 15: Staging environment propagation to snapshot and envelope (no "local" leak)
 * - Section 16: No-portfolio state in Staging fails closed with 0 provider calls (no legacy rescue)
 * - Section 17: TOCTOU predispatch revalidation preserved in Staging
 * - Section 18: Exactly one provider call in authoritative execution (0 duplicates)
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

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

vi.mock("@google/genai", () => {
  return {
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
  };
});

vi.mock("@/lib/ai/ai-metrics-persistence", () => ({
  persistAiGatewayMetricsSafe: vi.fn().mockResolvedValue({ ok: true }),
}));

import { runAiGateway, type AiGatewayRequest } from "@/lib/ai/provider-gateway";
import {
  RuntimeActivationPolicyStore,
  resolveTrustedRuntimeEnvironment,
  computeDeterministicCohort,
  type RuntimeActivationPolicy,
} from "@/lib/ai-orchestration/runtime-router/activation-policy";
import {
  setRuntimeExecutionAuthority,
  resetRuntimeExecutionAuthority,
  registerCustomAdapterHandler,
  clearCustomAdapterHandlers,
} from "@/lib/ai-orchestration/runtime-router/cutover-authority";
import {
  runtimeRoutingSnapshotStore,
  refreshRuntimeRoutingSnapshot,
  resetSnapshotRefreshFailureState,
} from "@/lib/ai-orchestration/runtime-router/snapshot-store";
import {
  registerGatewayTestHandler,
  clearGatewayTestHandlers,
} from "@/lib/ai-orchestration/vercel-ai-gateway-transport";
import type { CandidateTargetRoute } from "@/lib/ai-orchestration/effective-routing/types";


// Gateway-only (owner decision): in staging/production the legacy path runs through the
// Vercel AI Gateway transport. Uses the transport's official test hook; no network call.
function installGatewayTransportMock() {
  // Dummy, non-secret value only so the Gateway path is selected.
  process.env.AI_GATEWAY_API_KEY = "test-dummy-gateway-credential";
  const fn = vi.fn().mockResolvedValue({
    text: "[MOCK_GATEWAY_RESPONSE] model=gemini-3.6-flash",
    usageMetadata: { promptTokenCount: 15, candidatesTokenCount: 25, cachedContentTokenCount: 0, thoughtsTokenCount: 0, totalTokenCount: 40 },
    selectedInferenceProvider: "google",
  });
  registerGatewayTestHandler(fn);
  return fn;
}

const candidateStaging: CandidateTargetRoute = {
  candidateId: "cand-champion-staging",
  modelId: "gemini-3.6-flash",
  providerId: "google_gemini",
  preferredTransport: "direct_provider",
  passesPrivacy: true,
  passesSafety: true,
  passesCapability: true,
};

function makeActivationPolicy(overrides?: Partial<RuntimeActivationPolicy>): RuntimeActivationPolicy {
  return {
    environment: "staging",
    policy_version: 1,
    desired_mode: "AIORCH_AUTHORITY",
    enabled: true,
    kill_switch: false,
    rollout_percent: 100,
    rollout_salt: "aiorch-staging-test-salt",
    effective_from: new Date(Date.now() - 60000).toISOString(),
    expires_at: new Date(Date.now() + 86400000).toISOString(),
    reason: "staging enablement test policy",
    changed_by: "test_runner",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

describe("STAGING-AUTHORITY-ENABLEMENT-REPAIR-01 Suite", () => {
  let originalEnv: NodeJS.ProcessEnv;
  let fakeAdapterCallCount = 0;

  beforeEach(async () => {
    originalEnv = { ...process.env };
    resetRuntimeExecutionAuthority();
    clearCustomAdapterHandlers();
    RuntimeActivationPolicyStore.resetInstance();
    runtimeRoutingSnapshotStore.clearSnapshot();
    resetSnapshotRefreshFailureState();
    mockGenerateContent.mockClear();
    fakeAdapterCallCount = 0;

    // Register a custom adapter handler for candidateStaging so we can trace authoritative branch execution
    registerCustomAdapterHandler("google_gemini", async () => {
      fakeAdapterCallCount++;
      return {
        text: "[MOCK_AUTHORITATIVE_RESPONSE] model=gemini-3.6-flash",
        rawPayload: { simulated: true },
        tokens: { input: 20, output: 30, total: 50 },
      };
    });
  });

  afterEach(() => {
    process.env = originalEnv;
    clearGatewayTestHandlers();
    resetRuntimeExecutionAuthority();
    clearCustomAdapterHandlers();
    RuntimeActivationPolicyStore.resetInstance();
    runtimeRoutingSnapshotStore.clearSnapshot();
    resetSnapshotRefreshFailureState();
    vi.restoreAllMocks();
  });

  describe("1. Trusted Environment Resolution (Section 5)", () => {
    it("maps local/test to local", () => {
      expect(resolveTrustedRuntimeEnvironment({ NODE_ENV: "test" })).toBe("local");
      expect(resolveTrustedRuntimeEnvironment({ NODE_ENV: "development" })).toBe("local");
      expect(resolveTrustedRuntimeEnvironment({})).toBe("local");
    });

    it("maps Vercel preview and staging indicators to staging", () => {
      expect(resolveTrustedRuntimeEnvironment({ VERCEL_ENV: "preview" })).toBe("staging");
      expect(resolveTrustedRuntimeEnvironment({ VERCEL_ENV: "staging" })).toBe("staging");
      expect(resolveTrustedRuntimeEnvironment({ APP_ENV: "staging" })).toBe("staging");
      expect(resolveTrustedRuntimeEnvironment({ NEXT_PUBLIC_APP_ENV: "staging" })).toBe("staging");
      expect(resolveTrustedRuntimeEnvironment({ PROFE_ENV: "staging" })).toBe("staging");
      expect(resolveTrustedRuntimeEnvironment({ VERCEL_ENV: "development", NODE_ENV: "production" })).toBe("staging");
    });

    it("maps Vercel production and app production indicators to production", () => {
      expect(resolveTrustedRuntimeEnvironment({ VERCEL_ENV: "production" })).toBe("production");
      expect(resolveTrustedRuntimeEnvironment({ APP_ENV: "production" })).toBe("production");
      expect(resolveTrustedRuntimeEnvironment({ NEXT_PUBLIC_APP_ENV: "production" })).toBe("production");
      expect(resolveTrustedRuntimeEnvironment({ NODE_ENV: "production" })).toBe("production");
    });
  });

  describe("2. Staging Safe-Off Baseline (Section 9)", () => {
    it("preserves legacy path when Staging policy is disabled or rollout is 0", async () => {
      process.env.VERCEL_ENV = "preview";
      expect(resolveTrustedRuntimeEnvironment()).toBe("staging");

      // Canonical safe-off default policy
      const safeOffPolicy = makeActivationPolicy({
        environment: "staging",
        enabled: false,
        desired_mode: "LEGACY_OR_SHADOW",
        rollout_percent: 0,
      });
      RuntimeActivationPolicyStore.getInstance().setCache("staging", safeOffPolicy);

      const req: AiGatewayRequest = {
        operation: "style_generate",
        prompt: "Genera una recomendación de estilo.",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        userId: "user-staging-safe-off",
      };

      const gatewayMock = installGatewayTransportMock();
      const res = await runAiGateway(req);

      // Legacy path in staging is Gateway-only: exactly one Gateway call, zero direct Gemini calls
      expect(res.text).toBe("[MOCK_GATEWAY_RESPONSE] model=gemini-3.6-flash");
      expect(gatewayMock).toHaveBeenCalledTimes(1);
      expect(mockGenerateContent).toHaveBeenCalledTimes(0);
      // Authoritative custom adapter must NOT be called
      expect(fakeAdapterCallCount).toBe(0);
    });
  });

  describe("3. Staging Authority Reachability (Section 10, 18)", () => {
    it("enters authoritative branch in Staging when canonical policy activates it", async () => {
      process.env.VERCEL_ENV = "preview";
      expect(resolveTrustedRuntimeEnvironment()).toBe("staging");

      // Set authoritative Staging policy
      const activePolicy = makeActivationPolicy({
        environment: "staging",
        enabled: true,
        kill_switch: false,
        desired_mode: "AIORCH_AUTHORITY",
        rollout_percent: 100,
      });
      RuntimeActivationPolicyStore.getInstance().setCache("staging", activePolicy);

      // Provide valid hydrated snapshot for Staging
      await refreshRuntimeRoutingSnapshot({
        environment: "staging",
        explicitPrimaryCandidate: candidateStaging,
      });

      const req: AiGatewayRequest = {
        operation: "style_generate",
        prompt: "Genera estilo autoritativo.",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        userId: "user-staging-authoritative-1",
      };

      const res = await runAiGateway(req);

      // Authoritative branch entered
      expect(res.text).toBe("[MOCK_AUTHORITATIVE_RESPONSE] model=gemini-3.6-flash");
      // Exactly ONE provider call (via authoritative custom adapter)
      expect(fakeAdapterCallCount).toBe(1);
      // Zero legacy provider calls
      expect(mockGenerateContent).toHaveBeenCalledTimes(0);
    });
  });

  describe("4. Staging Rollout Cohort Gating (Section 11)", () => {
    it("falls back to legacy when user is outside rollout percentage", async () => {
      process.env.VERCEL_ENV = "preview";

      // 1% rollout with salt
      const salt = "aiorch-staging-test-salt";
      const rolloutPolicy = makeActivationPolicy({
        environment: "staging",
        enabled: true,
        desired_mode: "AIORCH_AUTHORITY",
        rollout_percent: 1,
        rollout_salt: salt,
      });
      RuntimeActivationPolicyStore.getInstance().setCache("staging", rolloutPolicy);

      // Find a userId strictly outside the 1% bucket
      let excludedUserId = "test-user-excluded";
      let cohort = computeDeterministicCohort(excludedUserId, 1, salt);
      let counter = 0;
      while (cohort.inCohort && counter < 100) {
        excludedUserId = `test-user-excluded-${counter++}`;
        cohort = computeDeterministicCohort(excludedUserId, 1, salt);
      }
      expect(cohort.inCohort).toBe(false);

      const req: AiGatewayRequest = {
        operation: "style_generate",
        prompt: "Genera estilo fuera de cohort.",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        userId: excludedUserId,
      };

      const gatewayMock = installGatewayTransportMock();
      const res = await runAiGateway(req);

      // Must execute the legacy path, which in staging is Gateway-only
      expect(res.text).toBe("[MOCK_GATEWAY_RESPONSE] model=gemini-3.6-flash");
      expect(gatewayMock).toHaveBeenCalledTimes(1);
      expect(mockGenerateContent).toHaveBeenCalledTimes(0);
      expect(fakeAdapterCallCount).toBe(0);
    });
  });

  describe("5. Staging Kill Switch (Section 12)", () => {
    it("blocks authoritative execution when kill switch is true", async () => {
      process.env.VERCEL_ENV = "preview";

      const killedPolicy = makeActivationPolicy({
        environment: "staging",
        enabled: true,
        kill_switch: true,
        desired_mode: "AIORCH_AUTHORITY",
        rollout_percent: 100,
      });
      RuntimeActivationPolicyStore.getInstance().setCache("staging", killedPolicy);

      const req: AiGatewayRequest = {
        operation: "style_generate",
        prompt: "Genera estilo con kill switch activo.",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        userId: "user-staging-killed",
      };

      const gatewayMock = installGatewayTransportMock();
      const res = await runAiGateway(req);

      // Authoritative execution impossible; falls back to the legacy path (Gateway-only in staging)
      expect(res.text).toBe("[MOCK_GATEWAY_RESPONSE] model=gemini-3.6-flash");
      expect(gatewayMock).toHaveBeenCalledTimes(1);
      expect(mockGenerateContent).toHaveBeenCalledTimes(0);
      expect(fakeAdapterCallCount).toBe(0);
    });
  });

  describe("6. Production Absolute Firewall (Section 13)", () => {
    it("physically blocks authoritative execution in production even if policy is enabled", async () => {
      process.env.VERCEL_ENV = "production";
      expect(resolveTrustedRuntimeEnvironment()).toBe("production");

      // Even if durable production policy is mocked to enabled 100%
      const prodPolicy = makeActivationPolicy({
        environment: "production",
        enabled: true,
        kill_switch: false,
        desired_mode: "AIORCH_AUTHORITY",
        rollout_percent: 100,
      });
      RuntimeActivationPolicyStore.getInstance().setCache("production", prodPolicy);

      const req: AiGatewayRequest = {
        operation: "style_generate",
        prompt: "Genera en producción.",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        userId: "user-prod-firewall",
      };

      // Must fail closed before authoritative provider dispatch
      await expect(runAiGateway(req)).rejects.toMatchObject({
        code: "AIORCH_FIREWALL_VIOLATION",
      });

      // Zero provider calls
      expect(mockGenerateContent).toHaveBeenCalledTimes(0);
      expect(fakeAdapterCallCount).toBe(0);
    });
  });

  describe("7. Local-Only Semantics Preservation (Section 14)", () => {
    it("allows AIORCH_AUTHORITY_LOCAL_ONLY in local/test environment", async () => {
      // Local environment (process.env has no preview/production)
      delete process.env.VERCEL_ENV;
      delete process.env.APP_ENV;
      expect(resolveTrustedRuntimeEnvironment()).toBe("local");

      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");

      await refreshRuntimeRoutingSnapshot({
        environment: "local",
        explicitPrimaryCandidate: candidateStaging,
      });

      const req: AiGatewayRequest = {
        operation: "style_generate",
        prompt: "Genera en local.",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        userId: "user-local",
      };

      const res = await runAiGateway(req);
      expect(res.text).toBe("[MOCK_AUTHORITATIVE_RESPONSE] model=gemini-3.6-flash");
      expect(fakeAdapterCallCount).toBe(1);
    });

    it("rejects AIORCH_AUTHORITY_LOCAL_ONLY outside local environment", async () => {
      process.env.VERCEL_ENV = "preview";
      expect(resolveTrustedRuntimeEnvironment()).toBe("staging");

      // Trying to set local-only authority in preview throws or is blocked
      expect(() => setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY")).toThrow(/AIORCH_FIREWALL_VIOLATION/);
    });
  });

  describe("8. Environment Propagation & No 'local' Leaks (Section 15)", () => {
    it("propagates 'staging' to snapshot hydration and routing envelope", async () => {
      process.env.VERCEL_ENV = "preview";

      const activePolicy = makeActivationPolicy({
        environment: "staging",
        enabled: true,
        kill_switch: false,
        desired_mode: "AIORCH_AUTHORITY",
        rollout_percent: 100,
      });
      RuntimeActivationPolicyStore.getInstance().setCache("staging", activePolicy);

      await refreshRuntimeRoutingSnapshot({
        environment: "staging",
        explicitPrimaryCandidate: candidateStaging,
      });

      const snapshotSpy = vi.spyOn(runtimeRoutingSnapshotStore, "getSnapshot");

      const req: AiGatewayRequest = {
        operation: "style_generate",
        prompt: "Genera con verificación de entorno.",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        userId: "user-env-prop-1",
      };

      const res = await runAiGateway(req);
      expect(res.text).toBe("[MOCK_AUTHORITATIVE_RESPONSE] model=gemini-3.6-flash");

      // Verify the active snapshot has environment = "staging"
      const snap = runtimeRoutingSnapshotStore.getSnapshot();
      expect(snap).not.toBeNull();
      expect(snap?.portfolio.environment).toBe("staging");
      expect(snap?.sourceAuthorityVersions.portfolioEnvironment).toBe("staging");
      expect(snapshotSpy).toHaveBeenCalled();
    });
  });

  describe("9. Fail-Closed When No Portfolio State (Section 16)", () => {
    it("fails closed with AIORCH_SNAPSHOT_TIMEOUT and 0 provider calls when Staging has no portfolio", async () => {
      process.env.VERCEL_ENV = "preview";

      const activePolicy = makeActivationPolicy({
        environment: "staging",
        enabled: true,
        kill_switch: false,
        desired_mode: "AIORCH_AUTHORITY",
        rollout_percent: 100,
      });
      RuntimeActivationPolicyStore.getInstance().setCache("staging", activePolicy);

      // Explicitly empty snapshot store so it attempts hydration
      runtimeRoutingSnapshotStore.clearSnapshot();

      const req: AiGatewayRequest = {
        operation: "style_generate",
        prompt: "Genera con snapshot ausente.",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        userId: "user-no-portfolio",
      };

      // Must fail closed with AIORCH_SNAPSHOT_TIMEOUT, NOT silently fallback to legacy
      await expect(runAiGateway(req)).rejects.toMatchObject({
        code: "AIORCH_SNAPSHOT_TIMEOUT",
      });

      // Zero provider calls
      expect(mockGenerateContent).toHaveBeenCalledTimes(0);
      expect(fakeAdapterCallCount).toBe(0);
    });
  });

  describe("10. TOCTOU Dispatch Boundary Revalidation (Section 17)", () => {
    it("aborts authoritative dispatch if kill switch is activated mid-flight", async () => {
      process.env.VERCEL_ENV = "preview";

      const store = RuntimeActivationPolicyStore.getInstance();
      const initialPolicy = makeActivationPolicy({
        environment: "staging",
        policy_version: 1,
        enabled: true,
        kill_switch: false,
        desired_mode: "AIORCH_AUTHORITY",
        rollout_percent: 100,
      });
      store.setCache("staging", initialPolicy);

      await refreshRuntimeRoutingSnapshot({
        environment: "staging",
        explicitPrimaryCandidate: candidateStaging,
      });

      // Intercept getPolicy on TOCTOU revalidation right before provider dispatch
      let revalidationTriggered = false;
      const originalGetPolicy = store.getPolicy.bind(store);
      vi.spyOn(store, "getPolicy").mockImplementation(async (env, opts) => {
        if (revalidationTriggered) {
          // Return updated policy with kill switch turned ON
          return makeActivationPolicy({
            environment: "staging",
            policy_version: 2,
            enabled: true,
            kill_switch: true,
            rollout_percent: 0,
          });
        }
        revalidationTriggered = true;
        return originalGetPolicy(env, opts);
      });

      const req: AiGatewayRequest = {
        operation: "style_generate",
        prompt: "Genera con TOCTOU kill switch.",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        userId: "user-toctou-staging",
      };

      await expect(runAiGateway(req)).rejects.toMatchObject({
        code: "AIORCH_KILL_SWITCH_ACTIVE",
      });

      // Zero provider calls
      expect(mockGenerateContent).toHaveBeenCalledTimes(0);
      expect(fakeAdapterCallCount).toBe(0);
    });
  });
});
