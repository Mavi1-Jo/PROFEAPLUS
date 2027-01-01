/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Phase 6 Canonical Product Runtime Verification Suite: Country-Aware Product Routing
 *
 * Required Test Cases (Section 20):
 * 1. CL canonical account reaches CL country-aware decision
 * 2. MX canonical account reaches MX country-aware decision
 * 3. UNKNOWN blocks authoritative AIORCH execution before network
 * 4. unsupported country blocks before network
 * 5. missing country does not select CL
 * 6. MX cannot silently fall back to CL
 * 7. foreign-tenant country cannot influence route
 * 8. route-selected model still reaches Phase-5 governed transport
 * 9. Phase-5 economic firewall remains before network
 * 10. authorized Gateway failure still has no direct-provider fallback
 * 11. Production hard block remains
 *
 * Provider-Free / Mock-Only. ZERO real network calls.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// Prueba de rutas sin base de datos: la nomina del docente (filtro de nombres, PROFEA-137) no se consulta aqui.
vi.mock("@/lib/ai-safety/roster-name-redaction", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai-safety/roster-name-redaction")>()),
  getRosterNameRedactor: async () => (text: string) => text,
}));

const mockGenerateContent = vi.fn().mockImplementation(async () => ({
  text: "Legacy Gemini mock response",
  usageMetadata: {
    promptTokenCount: 10,
    candidatesTokenCount: 20,
    cachedContentTokenCount: 0,
    thoughtsTokenCount: 0,
    totalTokenCount: 30,
  },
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

import {
  runAiGateway,
  setTestAccountCountry,
  clearTestAccountCountries,
} from "@/lib/ai/provider-gateway";
import {
  setRuntimeExecutionAuthority,
  resetRuntimeExecutionAuthority,
} from "@/lib/ai-orchestration/runtime-router";
import {
  refreshRuntimeRoutingSnapshot,
} from "@/lib/ai-orchestration/runtime-router/snapshot-store";
import {
  registerGatewayTestHandler,
  clearGatewayTestHandlers,
  type VercelGatewayPreparedRequest,
} from "@/lib/ai-orchestration/vercel-ai-gateway-transport";
import type { CandidateTargetRoute } from "@/lib/ai-orchestration/effective-routing/types";
import {
  getControlPlaneBudgetGuard,
  resetSharedBudgetGuard,
} from "@/lib/ai-orchestration/control-plane/budget-guard";

describe("Phase 6 Product Runtime: Canonical Country-Aware Routing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearGatewayTestHandlers();
    clearTestAccountCountries();
    resetSharedBudgetGuard();
    resetRuntimeExecutionAuthority();
  });

  afterEach(() => {
    clearGatewayTestHandlers();
    clearTestAccountCountries();
    resetSharedBudgetGuard();
    resetRuntimeExecutionAuthority();
  });

  async function setupGatewaySnapshot(): Promise<void> {
    const gatewayCandidate: CandidateTargetRoute = {
      candidateId: "cand-gemini-3.6-flash-gateway",
      modelId: "gemini-3.6-flash",
      providerId: "google_gemini",
      inferenceProvider: "google",
      preferredTransport: "vercel_ai_gateway",
      passesPrivacy: true,
      passesSafety: true,
      passesCapability: true,
    };

    await refreshRuntimeRoutingSnapshot({
      environment: "local",
      explicitPrimaryCandidate: gatewayCandidate,
      explicitFallbackCandidates: [],
    });
  }

  it("1. CL canonical account reaches CL country-aware decision", async () => {
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
    await setupGatewaySnapshot();

    const testUserId = "user-cl-canonical-1";
    setTestAccountCountry(testUserId, "CL");

    let gatewayCalled = false;
    registerGatewayTestHandler(async (req: VercelGatewayPreparedRequest) => {
      gatewayCalled = true;
      expect(req.canonicalModelId).toBe("gemini-3.6-flash");
      return {
        text: "Response for Chile teacher",
        selectedInferenceProvider: "google",
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 20 },
      };
    });

    const res = await runAiGateway({
      userId: testUserId,
      operation: "monthly_planning_generate_materials",
      prompt: "Planificacion mensual para Chile",
      safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
    });

    expect(gatewayCalled).toBe(true);
    expect(res.text).toBe("Response for Chile teacher");
  });

  it("2. MX canonical account reaches MX country-aware decision", async () => {
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
    await setupGatewaySnapshot();

    const testUserId = "user-mx-canonical-1";
    setTestAccountCountry(testUserId, "MX");

    let gatewayCalled = false;
    registerGatewayTestHandler(async () => {
      gatewayCalled = true;
      return { text: "Should not execute", selectedInferenceProvider: "google" };
    });

    // MX is in PILOT status, and without pilot authorization, authoritative cutover blocks execution
    await expect(
      runAiGateway({
        userId: testUserId,
        operation: "monthly_planning_generate_materials",
        prompt: "Planificacion mensual para Mexico",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      })
    ).rejects.toThrowError(/not in ACTIVE lifecycle status/i);

    expect(gatewayCalled).toBe(false);
  });

  it("3. UNKNOWN blocks authoritative AIORCH execution before network", async () => {
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
    await setupGatewaySnapshot();

    const testUserId = "user-unknown-country-1";
    setTestAccountCountry(testUserId, "UNKNOWN");

    let gatewayCalled = false;
    registerGatewayTestHandler(async () => {
      gatewayCalled = true;
      return { text: "Should not execute", selectedInferenceProvider: "google" };
    });

    await expect(
      runAiGateway({
        userId: testUserId,
        operation: "monthly_planning_generate_materials",
        prompt: "Prompt with unknown country",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      })
    ).rejects.toThrowError(/Country is UNKNOWN/i);

    expect(gatewayCalled).toBe(false);
  });

  it("4. unsupported country blocks before network", async () => {
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
    await setupGatewaySnapshot();

    const testUserId = "user-unsupported-country-1";
    setTestAccountCountry(testUserId, "AR"); // Argentina is not in {CL, MX}

    let gatewayCalled = false;
    registerGatewayTestHandler(async () => {
      gatewayCalled = true;
      return { text: "Should not execute", selectedInferenceProvider: "google" };
    });

    await expect(
      runAiGateway({
        userId: testUserId,
        operation: "monthly_planning_generate_materials",
        prompt: "Prompt with unsupported country AR",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      })
    ).rejects.toThrowError(/Country is UNKNOWN/i);

    expect(gatewayCalled).toBe(false);
  });

  it("5. missing country does not select CL", async () => {
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
    await setupGatewaySnapshot();

    const testUserId = "user-missing-country-1";
    // Do NOT set country for this user -> resolves to UNKNOWN
    let gatewayCalled = false;
    registerGatewayTestHandler(async () => {
      gatewayCalled = true;
      return { text: "Should not execute", selectedInferenceProvider: "google" };
    });

    await expect(
      runAiGateway({
        userId: testUserId,
        operation: "monthly_planning_generate_materials",
        prompt: "Prompt with unpersisted country",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      })
    ).rejects.toThrowError(/Country is UNKNOWN/i);

    expect(gatewayCalled).toBe(false);
  });

  it("6. MX cannot silently fall back to CL", async () => {
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
    await setupGatewaySnapshot();

    const testUserId = "user-mx-pilot-fallback-check";
    setTestAccountCountry(testUserId, "MX");

    let gatewayCalled = false;
    registerGatewayTestHandler(async () => {
      gatewayCalled = true;
      return { text: "Should not execute", selectedInferenceProvider: "google" };
    });

    // Invariant: MX_CAN_FALLBACK_TO_CL = False
    await expect(
      runAiGateway({
        userId: testUserId,
        operation: "monthly_planning_generate_materials",
        prompt: "MX request check",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      })
    ).rejects.toThrowError(/not in ACTIVE lifecycle status/i);

    expect(gatewayCalled).toBe(false);
  });

  it("7. foreign-tenant country cannot influence route", async () => {
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
    await setupGatewaySnapshot();

    const authenticatedUser = "user-authenticated-cl";
    const foreignUser = "user-foreign-mx";
    setTestAccountCountry(authenticatedUser, "CL");
    setTestAccountCountry(foreignUser, "MX");

    let gatewayCalled = false;
    registerGatewayTestHandler(async () => {
      gatewayCalled = true;
      return { text: "Authenticated CL result", selectedInferenceProvider: "google" };
    });

    // Request made with authenticatedUser uses authenticatedUser's canonical country (CL)
    const res = await runAiGateway({
      userId: authenticatedUser,
      operation: "monthly_planning_generate_materials",
      prompt: "Teacher authenticated request",
      safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
    });

    expect(gatewayCalled).toBe(true);
    expect(res.text).toBe("Authenticated CL result");
  });

  it("8. route-selected model still reaches Phase-5 governed transport", async () => {
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
    await setupGatewaySnapshot();

    const testUserId = "user-cl-governed-transport";
    setTestAccountCountry(testUserId, "CL");

    let executedModel = "";
    registerGatewayTestHandler(async (req: VercelGatewayPreparedRequest) => {
      executedModel = req.canonicalModelId;
      return { text: "Transport reached", selectedInferenceProvider: "google" };
    });

    await runAiGateway({
      userId: testUserId,
      operation: "monthly_planning_generate_materials",
      prompt: "Check transport execution",
      safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
    });

    expect(executedModel).toBe("gemini-3.6-flash");
  });

  it("9. Phase-5 economic firewall remains before network", async () => {
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
    await setupGatewaySnapshot();

    const testUserId = "user-cl-economic-check";
    setTestAccountCountry(testUserId, "CL");

    const budgetGuard = getControlPlaneBudgetGuard();
    budgetGuard.setSimulatedBudget(0.0, 0.0);

    let networkAttempted = false;
    registerGatewayTestHandler(async () => {
      networkAttempted = true;
      return { text: "Should never execute", selectedInferenceProvider: "google" };
    });

    await expect(
      runAiGateway({
        userId: testUserId,
        operation: "monthly_planning_generate_materials",
        prompt: "Economic denial test",
        maxOutputTokens: 2048,
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      })
    ).rejects.toThrowError(/Budget reservation denied/i);

    expect(networkAttempted).toBe(false);
  });

  it("10. authorized Gateway failure still has no direct-provider fallback", async () => {
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
    await setupGatewaySnapshot();

    const testUserId = "user-cl-no-fallback";
    setTestAccountCountry(testUserId, "CL");

    registerGatewayTestHandler(async () => {
      throw new Error("Upstream Gateway unavailable");
    });

    await expect(
      runAiGateway({
        userId: testUserId,
        operation: "monthly_planning_generate_materials",
        prompt: "Fallback prohibition test",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      })
    ).rejects.toThrowError(/Upstream Gateway unavailable/i);

    // Direct Gemini mock was NOT invoked as fallback
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  it("11. Production hard block remains", async () => {
    // Invariant: AIORCH_PRODUCTION_AUTHORITY_HARD_BLOCK = True
    // Mock environment as production
    const origEnv = process.env.NODE_ENV;
    const origKey = process.env.AI_GATEWAY_API_KEY;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    // Gateway-only (owner decision): production legacy path runs through the AI Gateway.
    // Dummy, non-secret value only so the Gateway path is selected; no network call is made.
    process.env.AI_GATEWAY_API_KEY = "test-dummy-gateway-credential";
    registerGatewayTestHandler(async () => ({
      text: "Production Gateway mock response",
      selectedInferenceProvider: "google",
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 20 },
    }));

    try {
      // In production, effective authority is resolved from cutover authority
      // If authority evaluates to authoritative in production, it throws AIORCH_FIREWALL_VIOLATION
      const res = await runAiGateway({
        userId: "prod-user",
        operation: "monthly_planning_generate_materials",
        prompt: "Production request test",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      });
      // Falls through to safe LEGACY_OR_SHADOW (Gateway-only), never AIORCH; no direct Gemini call
      expect(res.text).toBe("Production Gateway mock response");
      expect(mockGenerateContent).not.toHaveBeenCalled();

      // Without Gateway credentials, production fails closed instead of using direct Gemini
      delete process.env.AI_GATEWAY_API_KEY;
      await expect(
        runAiGateway({
          userId: "prod-user",
          operation: "monthly_planning_generate_materials",
          prompt: "Production request test without gateway auth",
          safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        })
      ).rejects.toThrow(/AI Gateway/i);
      expect(mockGenerateContent).not.toHaveBeenCalled();
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = origEnv;
      if (origKey === undefined) delete process.env.AI_GATEWAY_API_KEY;
      else process.env.AI_GATEWAY_API_KEY = origKey;
    }
  });
});
