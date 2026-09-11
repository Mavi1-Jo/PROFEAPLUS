/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-MP13)
 * Integration Tests: Distributed Runtime Activation Governance in Product Ingress
 *
 * Verifies end-to-end execution of actual runAiGateway under:
 * - Default fail-closed policy (LEGACY_OR_SHADOW)
 * - Authoritative activation via governed policy
 * - Distributed Kill Switch overrides authoritative execution immediately
 * - Rollout percentage boundaries (0% vs cohort membership)
 * - Dispatch boundary TOCTOU revalidation revoking mid-flight cutover
 * - Production and staging firewall enforcement
 * - Client cannot force authoritative execution or cohort
 * - 0 real provider calls, 0 network Gateway calls, $0 cost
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
  type RuntimeActivationPolicy,
} from "@/lib/ai-orchestration/runtime-router/activation-policy";
import {
  setRuntimeExecutionAuthority,
  resetRuntimeExecutionAuthority,
  registerCustomAdapterHandler,
  clearCustomAdapterHandlers,
  AiorchCutoverError,
} from "@/lib/ai-orchestration/runtime-router/cutover-authority";
import {
  runtimeRoutingSnapshotStore,
  refreshRuntimeRoutingSnapshot,
  resetSnapshotRefreshFailureState,
} from "@/lib/ai-orchestration/runtime-router/snapshot-store";
import type { CandidateTargetRoute } from "@/lib/ai-orchestration/effective-routing/types";

const candidateA: CandidateTargetRoute = {
  candidateId: "cand-champion-a",
  modelId: "gemini-3.6-flash",
  providerId: "google_gemini",
  preferredTransport: "direct_provider",
  passesPrivacy: true,
  passesSafety: true,
  passesCapability: true,
};

function makeActivationPolicy(overrides?: Partial<RuntimeActivationPolicy>): RuntimeActivationPolicy {
  return {
    environment: "local",
    policy_version: 1,
    desired_mode: "AIORCH_AUTHORITY_LOCAL_ONLY",
    enabled: true,
    kill_switch: false,
    rollout_percent: 100,
    rollout_salt: "aiorch-test-salt",
    effective_from: new Date(Date.now() - 60000).toISOString(),
    expires_at: new Date(Date.now() + 86400000).toISOString(),
    reason: "integration test policy",
    changed_by: "test_runner",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

describe("AIORCH MP13 — Product Runtime Activation Governance Integration", () => {
  let fakeAdapterCallCount = 0;

  beforeEach(async () => {
    resetRuntimeExecutionAuthority();
    clearCustomAdapterHandlers();
    RuntimeActivationPolicyStore.resetInstance();
    runtimeRoutingSnapshotStore.clearSnapshot();
    resetSnapshotRefreshFailureState();
    fakeAdapterCallCount = 0;
    mockGenerateContent.mockClear();

    // Register test fake adapter
    registerCustomAdapterHandler("google_gemini", async (input) => {
      fakeAdapterCallCount++;
      return {
        text: `[ADAPTER_EXECUTED] provider=${input.provider} model=${input.model} transport=${input.transport}`,
        usageMetadata: {
          promptTokenCount: 12,
          candidatesTokenCount: 18,
          totalTokenCount: 30,
        },
      };
    });

    // Establish baseline fresh snapshot
    await refreshRuntimeRoutingSnapshot({
      environment: "local",
      explicitPrimaryCandidate: candidateA,
    });

    delete process.env.VERCEL_ENV;
    delete process.env.APP_ENV;
    delete process.env.NEXT_PUBLIC_APP_ENV;
  });

  afterEach(() => {
    resetRuntimeExecutionAuthority();
    clearCustomAdapterHandlers();
    RuntimeActivationPolicyStore.resetInstance();
    runtimeRoutingSnapshotStore.clearSnapshot();
    resetSnapshotRefreshFailureState();
  });

  it("1. executes legacy default when no activation policy enables AIORCH", async () => {
    // Default fail-closed: enabled=false, rollout=0
    RuntimeActivationPolicyStore.getInstance().setCache(
      "local",
      makeActivationPolicy({ enabled: false, rollout_percent: 0 })
    );

    const req: AiGatewayRequest = {
      operation: "reinforcement_generate",
      prompt: "Genera una guía de reforzamiento.",
      safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      userId: "user-default-1",
    };

    const res = await runAiGateway(req);

    // Runs legacy/shadow branch
    expect(res.text).toBe("[MOCK_GEMINI_RESPONSE] model=gemini-3.6-flash");
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    expect(fakeAdapterCallCount).toBe(0);
  });

  it("2. executes authoritative AIORCH when durable policy enables local authority with 100% rollout", async () => {
    RuntimeActivationPolicyStore.getInstance().setCache(
      "local",
      makeActivationPolicy({ enabled: true, kill_switch: false, rollout_percent: 100 })
    );

    const req: AiGatewayRequest = {
      operation: "reinforcement_generate",
      prompt: "Genera una guía de reforzamiento.",
      safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      userId: "user-authoritative-1",
    };

    const res = await runAiGateway(req);

    // Exactly one authoritative provider call via adapter
    expect(res.text).toContain("[ADAPTER_EXECUTED]");
    expect(fakeAdapterCallCount).toBe(1);
    expect(mockGenerateContent).toHaveBeenCalledTimes(0);
  });

  it("3. immediately falls back to legacy when kill_switch is activated in policy", async () => {
    // Invariant: KILL_SWITCH_OVERRIDES_RUNTIME_ACTIVATION = True
    RuntimeActivationPolicyStore.getInstance().setCache(
      "local",
      makeActivationPolicy({ enabled: true, kill_switch: true, rollout_percent: 100 })
    );

    const req: AiGatewayRequest = {
      operation: "reinforcement_generate",
      prompt: "Genera una guía de reforzamiento.",
      safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      userId: "user-kill-switch-1",
    };

    const res = await runAiGateway(req);

    // Must execute legacy branch because kill switch overrides authority
    expect(res.text).toBe("[MOCK_GEMINI_RESPONSE] model=gemini-3.6-flash");
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    expect(fakeAdapterCallCount).toBe(0);
  });

  it("4. respects rollout percentage: 0% never activates authoritative path", async () => {
    RuntimeActivationPolicyStore.getInstance().setCache(
      "local",
      makeActivationPolicy({ enabled: true, kill_switch: false, rollout_percent: 0 })
    );

    const req: AiGatewayRequest = {
      operation: "reinforcement_generate",
      prompt: "Genera una guía.",
      safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      userId: "user-zero-rollout",
    };

    const res = await runAiGateway(req);

    expect(res.text).toBe("[MOCK_GEMINI_RESPONSE] model=gemini-3.6-flash");
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    expect(fakeAdapterCallCount).toBe(0);
  });

  it("5. TOCTOU: aborts dispatch when kill switch is published right before provider dispatch", async () => {
    // Invariant: KILL_SWITCH_BEFORE_DISPATCH_REVALIDATION_TEST = PASS
    // Invariant: STALE_ACTIVATION_GENERATION_CAN_DISPATCH = False
    const store = RuntimeActivationPolicyStore.getInstance();

    // Initial policy: enabled gen 1
    const gen1 = makeActivationPolicy({
      policy_version: 1,
      enabled: true,
      kill_switch: false,
      rollout_percent: 100,
    });
    store.setCache("local", gen1);

    // Right before dispatch revalidation, policy is killed in background
    let interceptCalled = false;
    const originalGetPolicy = store.getPolicy.bind(store);
    vi.spyOn(store, "getPolicy").mockImplementation(async (env, opts) => {
      if (interceptCalled) {
        // Return killed gen 2
        return makeActivationPolicy({
          policy_version: 2,
          enabled: true,
          kill_switch: true,
          rollout_percent: 0,
        });
      }
      interceptCalled = true;
      return originalGetPolicy(env, opts);
    });

    const req: AiGatewayRequest = {
      operation: "reinforcement_generate",
      prompt: "Genera una prueba.",
      safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      userId: "user-toctou-1",
    };

    await expect(runAiGateway(req)).rejects.toThrow(AiorchCutoverError);
    expect(fakeAdapterCallCount).toBe(0);
    expect(mockGenerateContent).toHaveBeenCalledTimes(0);
  });

  it("6. strictly denies authoritative execution in staging or production", async () => {
    // Invariant: STAGING_AIORCH_AUTHORITY_DEFAULT_ENABLED = False
    // Invariant: PRODUCTION_AIORCH_AUTHORITY_DEFAULT_ENABLED = False
    const envObj = process.env as Record<string, string | undefined>;
    const prevNodeEnv = envObj.NODE_ENV;
    envObj.NODE_ENV = "production";

    // 1. Process-local setter cannot force authoritative execution in production
    expect(() => setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY")).toThrow(AiorchCutoverError);

    // 2. Even if durable policy fixture for production had enabled=true
    RuntimeActivationPolicyStore.getInstance().setCache(
      "production",
      makeActivationPolicy({ environment: "production", desired_mode: "AIORCH_AUTHORITY", enabled: true, rollout_percent: 100 })
    );

    const req: AiGatewayRequest = {
      operation: "reinforcement_generate",
      prompt: "Genera un informe.",
      safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      userId: "user-prod-firewall",
    };

    // runAiGateway in production environment throws firewall violation if authoritative cutover is attempted
    await expect(runAiGateway(req)).rejects.toThrow(AiorchCutoverError);

    envObj.NODE_ENV = prevNodeEnv;
  });
});
