/**
 * PROFE A+ — AIORCH V4 CANONICAL PRODUCT GATEWAY RUNTIME + COST FIREWALL
 * Phase 5 Unit & Integration Verification Suite
 *
 * Tests:
 * 1. Transport Foundation & Fail-Closed Guardrails (Section 16)
 * 2. Runtime Economic Firewall & Budget Guard (Section 17)
 * 3. Canonical Product-Runtime Cutover Boundary (Section 18)
 *
 * Provider-Free / Mock-Only. ZERO real network calls.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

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
  GATEWAY_EXECUTION_IMPLEMENTATION_DEFERRED,
  executeVercelGatewayTransport,
  executeGovernedVercelGatewayTransport,
  buildVercelGatewayRequest,
  getGatewayModelSlugForCanonicalModel,
  registerGatewayTestHandler,
  clearGatewayTestHandlers,
  VercelGatewayTransportError,
  type VercelGatewayPreparedRequest,
} from "@/lib/ai-orchestration/vercel-ai-gateway-transport";
import {
  runAiGateway,
} from "@/lib/ai/provider-gateway";
import {
  setRuntimeExecutionAuthority,
  resetRuntimeExecutionAuthority,
  resolveRuntimeExecutionAuthority,
  clearCustomAdapterHandlers,
  registerCustomAdapterHandler,
} from "@/lib/ai-orchestration/runtime-router";
import {
  runtimeRoutingSnapshotStore,
  resetSnapshotRefreshFailureState,
  refreshRuntimeRoutingSnapshot,
} from "@/lib/ai-orchestration/runtime-router/snapshot-store";
import type { CandidateTargetRoute } from "@/lib/ai-orchestration/effective-routing/types";
import {
  getControlPlaneBudgetGuard,
  resetSharedBudgetGuard,
} from "@/lib/ai-orchestration/control-plane/budget-guard";

describe("PROFE A+ Phase 5: AIORCH V4 Canonical Product Gateway Runtime & Cost Firewall", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    resetRuntimeExecutionAuthority();
    clearCustomAdapterHandlers();
    clearGatewayTestHandlers();
    runtimeRoutingSnapshotStore.clearSnapshot();
    resetSnapshotRefreshFailureState();
    resetSharedBudgetGuard();
    mockGenerateContent.mockClear();
    process.env = { ...origEnv };
    delete process.env.AI_GATEWAY_API_KEY;
    delete process.env.VERCEL_AI_GATEWAY_API_KEY;
    delete process.env.VERCEL_OIDC_TOKEN;
  });

  afterEach(() => {
    resetRuntimeExecutionAuthority();
    clearCustomAdapterHandlers();
    clearGatewayTestHandlers();
    runtimeRoutingSnapshotStore.clearSnapshot();
    resetSnapshotRefreshFailureState();
    resetSharedBudgetGuard();
    process.env = { ...origEnv };
  });

  // ===========================================================================
  // Section 16: Transport Tests
  // ===========================================================================
  describe("Section 16: Transport Tests", () => {
    it("1. implementation-deferred flag is false", () => {
      expect(GATEWAY_EXECUTION_IMPLEMENTATION_DEFERRED).toBe(false);
    });

    it("2. implemented transport is callable only with governed valid input", async () => {
      await expect(executeVercelGatewayTransport()).rejects.toThrowError(
        /Vercel Gateway transport cannot execute without governed prepared request input/
      );
    });

    it("3. missing Gateway auth blocks before network", async () => {
      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: { type: "restricted", allowedProviders: ["google"] },
        privacyPolicy: {
          zeroDataRetentionRequired: true,
          disallowPromptTrainingRequired: true,
          allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
          dataClass: "educational_context",
        },
        prompt: "Test missing auth",
      });

      // No test handler, no auth token in env
      await expect(executeGovernedVercelGatewayTransport(req)).rejects.toThrowError(
        /Missing required Gateway authentication fails closed before network/
      );
    });

    it("4. unauthorized model blocks before network", async () => {
      expect(() => getGatewayModelSlugForCanonicalModel("unregistered-rogue-model" as never)).toThrowError(
        VercelGatewayTransportError
      );

      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: { type: "restricted", allowedProviders: ["google"] },
        privacyPolicy: {
          zeroDataRetentionRequired: true,
          disallowPromptTrainingRequired: true,
          allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
          dataClass: "educational_context",
        },
        prompt: "Test rogue model",
      });

      // Tamper with canonicalModelId to rogue model
      const tamperedReq = { ...req, canonicalModelId: "unregistered-rogue-model" as never };
      process.env.AI_GATEWAY_API_KEY = "mock-key";
      await expect(executeGovernedVercelGatewayTransport(tamperedReq)).rejects.toThrowError(
        /is not in canonical catalog/
      );
    });

    it("5. unauthorized provider blocks before network", () => {
      expect(() =>
        buildVercelGatewayRequest({
          canonicalModelId: "gemini-3.6-flash",
          gatewayModelSlug: "google/gemini-3.6-flash",
          allowlistPolicy: { type: "restricted", allowedProviders: ["unapproved_provider" as never] },
          privacyPolicy: {
            zeroDataRetentionRequired: true,
            disallowPromptTrainingRequired: true,
            allowedInferenceProviders: { type: "restricted", allowedProviders: ["unapproved_provider" as never] },
            dataClass: "educational_context",
          },
          prompt: "Test rogue provider",
        })
      ).toThrowError(/is not authorized to serve canonical model/);
    });

    it("6. authorized model equals transmitted model", async () => {
      let transmittedModel = "";
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementationOnce(async (_url, init) => {
        const body = JSON.parse(init?.body as string);
        transmittedModel = body.model;
        return new Response(
          JSON.stringify({
            model: "google/gemini-3.6-flash",
            choices: [{ message: { content: "Transmitted model matches" } }],
            usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      });

      process.env.AI_GATEWAY_API_KEY = "mock-gateway-key";
      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: { type: "restricted", allowedProviders: ["google"] },
        privacyPolicy: {
          zeroDataRetentionRequired: true,
          disallowPromptTrainingRequired: true,
          allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
          dataClass: "educational_context",
        },
        prompt: "Verify model transmission",
      });

      const res = await executeGovernedVercelGatewayTransport(req);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(transmittedModel).toBe("google/gemini-3.6-flash");
      expect(res.text).toBe("Transmitted model matches");
    });

    it("7. response model mismatch blocks fail-closed", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            model: "openai/gpt-4o", // Mismatch with requested gemini-3.6-flash
            choices: [{ message: { content: "Spoofed model response" } }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );

      process.env.AI_GATEWAY_API_KEY = "mock-gateway-key";
      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: { type: "restricted", allowedProviders: ["google"] },
        privacyPolicy: {
          zeroDataRetentionRequired: true,
          disallowPromptTrainingRequired: true,
          allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
          dataClass: "educational_context",
        },
        prompt: "Verify model mismatch",
      });

      await expect(executeGovernedVercelGatewayTransport(req)).rejects.toThrowError(
        /Model mismatch fails closed/
      );
    });

    it("8. malformed Gateway response blocks fail-closed", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            model: "google/gemini-3.6-flash",
            choices: [], // Empty choices array
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );

      process.env.AI_GATEWAY_API_KEY = "mock-gateway-key";
      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: { type: "restricted", allowedProviders: ["google"] },
        privacyPolicy: {
          zeroDataRetentionRequired: true,
          disallowPromptTrainingRequired: true,
          allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
          dataClass: "educational_context",
        },
        prompt: "Verify malformed response",
      });

      await expect(executeGovernedVercelGatewayTransport(req)).rejects.toThrowError(
        /Gateway returned malformed completion response/
      );
    });

    it("9. network failure returns governed failure", async () => {
      vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
        new Error("ECONNREFUSED connect to Gateway")
      );

      process.env.AI_GATEWAY_API_KEY = "mock-gateway-key";
      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: { type: "restricted", allowedProviders: ["google"] },
        privacyPolicy: {
          zeroDataRetentionRequired: true,
          disallowPromptTrainingRequired: true,
          allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
          dataClass: "educational_context",
        },
        prompt: "Verify network error",
      });

      await expect(executeGovernedVercelGatewayTransport(req)).rejects.toThrowError(
        /Gateway transport network failure/
      );
    });

    it("10. network failure does not call direct Gemini", async () => {
      let directCalls = 0;
      registerCustomAdapterHandler("google_gemini", async () => {
        directCalls++;
        return { text: "Rogue direct call" };
      });

      vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
        new Error("Gateway unreachable")
      );

      process.env.AI_GATEWAY_API_KEY = "mock-gateway-key";
      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: { type: "restricted", allowedProviders: ["google"] },
        privacyPolicy: {
          zeroDataRetentionRequired: true,
          disallowPromptTrainingRequired: true,
          allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
          dataClass: "educational_context",
        },
        prompt: "Verify no fallback",
      });

      await expect(executeGovernedVercelGatewayTransport(req)).rejects.toThrow();
      expect(directCalls).toBe(0);
    });

    it("11. raw prompt/response/secrets are not operational telemetry", () => {
      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: { type: "restricted", allowedProviders: ["google"] },
        privacyPolicy: {
          zeroDataRetentionRequired: true,
          disallowPromptTrainingRequired: true,
          allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
          dataClass: "educational_context",
        },
        prompt: "Student confidential query",
      });

      const metadata = req.metadataSafe;
      expect(metadata).not.toHaveProperty("prompt");
      expect(metadata).not.toHaveProperty("studentPii");
      expect(metadata).not.toHaveProperty("apiKey");
      expect(metadata.transportId).toBe("vercel_ai_gateway");
    });
  });

  // ===========================================================================
  // Section 17: Economic Firewall Tests
  // ===========================================================================
  describe("Section 17: Economic Firewall Tests", () => {
    async function setupGatewaySnapshot(model = "gemini-3.6-flash"): Promise<void> {
      const gatewayCandidate: CandidateTargetRoute = {
        candidateId: `cand-${model}-gateway`,
        modelId: model,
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

    it("1. budget authorization occurs before transport invocation", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot();

      const budgetGuard = getControlPlaneBudgetGuard();
      const reserveSpy = vi.spyOn(budgetGuard, "reserveBudget");

      let transportCalled = false;
      registerGatewayTestHandler(async () => {
        transportCalled = true;
        expect(reserveSpy).toHaveBeenCalledTimes(1);
        return { text: "Success", selectedInferenceProvider: "google" };
      });

      await runAiGateway({
        operation: "monthly_planning_generate_materials",
        prompt: "Test budget ordering",
        maxOutputTokens: 500,
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      });

      expect(transportCalled).toBe(true);
      expect(reserveSpy).toHaveBeenCalledTimes(1);
    });

    it("2. authorized bounded request may reach mocked transport", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot();

      registerGatewayTestHandler(async () => {
        return { text: "Authorized bounded output", selectedInferenceProvider: "google" };
      });

      const res = await runAiGateway({
        operation: "monthly_planning_generate_materials",
        prompt: "Valid bounded prompt",
        maxOutputTokens: 1024,
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      });

      expect(res.text).toBe("Authorized bounded output");
      expect(res.transport).toBe("vercel_ai_gateway");
    });

    it("3. unknown model price blocks before transport", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot("unknown-unpriced-model");

      let transportCalled = false;
      registerGatewayTestHandler(async () => {
        transportCalled = true;
        return { text: "Should not be reached", selectedInferenceProvider: "google" };
      });

      await expect(
        runAiGateway({
          operation: "monthly_planning_generate_materials",
          prompt: "Unpriced model prompt",
          safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        })
      ).rejects.toThrow();

      expect(transportCalled).toBe(false);
    });

    it("4. unknown token estimate blocks before transport", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot();

      let transportCalled = false;
      registerGatewayTestHandler(async () => {
        transportCalled = true;
        return { text: "Should not reach", selectedInferenceProvider: "google" };
      });

      await expect(
        runAiGateway({
          operation: "monthly_planning_generate_materials",
          prompt: "   ", // Blank prompt produces 0 input tokens
          safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        })
      ).rejects.toThrow();

      expect(transportCalled).toBe(false);
    });

    it("5. unbounded output exposure blocks before transport", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot();

      let transportCalled = false;
      registerGatewayTestHandler(async () => {
        transportCalled = true;
        return { text: "Should not reach", selectedInferenceProvider: "google" };
      });

      // Explicitly unbounded (> 8192)
      await expect(
        runAiGateway({
          operation: "monthly_planning_generate_materials",
          prompt: "Test unbounded output",
          maxOutputTokens: 999999,
          safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        })
      ).rejects.toThrowError(/Unbounded or invalid maxOutputTokens fails closed/);

      expect(transportCalled).toBe(false);
    });

    it("6. budget denial blocks before transport", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot();

      const budgetGuard = getControlPlaneBudgetGuard();
      // Set budget cap to $0 to force denial
      budgetGuard.setSimulatedBudget(0.0, 0.0);

      let transportCalled = false;
      registerGatewayTestHandler(async () => {
        transportCalled = true;
        return { text: "Should not reach", selectedInferenceProvider: "google" };
      });

      await expect(
        runAiGateway({
          operation: "monthly_planning_generate_materials",
          prompt: "Test budget denial",
          maxOutputTokens: 2048,
          safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        })
      ).rejects.toThrowError(/Budget reservation denied/);

      expect(transportCalled).toBe(false);
    });

    it("7. budget guard exception blocks before transport", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot();

      const budgetGuard = getControlPlaneBudgetGuard();
      vi.spyOn(budgetGuard, "reserveBudget").mockRejectedValueOnce(
        new Error("Database connection failure in budget guard")
      );

      let transportCalled = false;
      registerGatewayTestHandler(async () => {
        transportCalled = true;
        return { text: "Should not reach", selectedInferenceProvider: "google" };
      });

      await expect(
        runAiGateway({
          operation: "monthly_planning_generate_materials",
          prompt: "Test budget guard failure",
          maxOutputTokens: 1024,
          safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        })
      ).rejects.toThrowError(/Budget guard execution failed/);

      expect(transportCalled).toBe(false);
    });

    it("8. provider failure does not incorrectly commit budget reservation", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot();

      const budgetGuard = getControlPlaneBudgetGuard();
      const releaseSpy = vi.spyOn(budgetGuard, "releaseReservation");

      registerGatewayTestHandler(async () => {
        throw new Error("Simulated upstream provider outage");
      });

      await expect(
        runAiGateway({
          operation: "monthly_planning_generate_materials",
          prompt: "Test failure release",
          maxOutputTokens: 1024,
          safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        })
      ).rejects.toThrowError(/Simulated upstream provider outage/);

      // Verify releaseReservation was called with commit = false (not committing spent budget)
      expect(releaseSpy).toHaveBeenCalledWith(expect.any(String), false);
    });

    it("9. visible credits/wallet are not introduced", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot();

      registerGatewayTestHandler(async () => {
        return { text: "Output check", selectedInferenceProvider: "google" };
      });

      const res = await runAiGateway({
        operation: "monthly_planning_generate_materials",
        prompt: "Inspect response fields",
        maxOutputTokens: 500,
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      });

      expect(res).not.toHaveProperty("credits");
      expect(res).not.toHaveProperty("wallet");
      expect(res).not.toHaveProperty("userBalance");
    });
  });

  // ===========================================================================
  // Section 18: Canonical Product-Runtime Test
  // ===========================================================================
  describe("Section 18: Canonical Product-Runtime Test", () => {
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

    it("1. LEGACY_OR_SHADOW preserves current safe-off behavior", async () => {
      resetRuntimeExecutionAuthority(); // Defaults to LEGACY_OR_SHADOW

      let gatewayCalls = 0;
      registerGatewayTestHandler(async () => {
        gatewayCalls++;
        return { text: "Gateway called", selectedInferenceProvider: "google" };
      });

      const res = await runAiGateway({
        operation: "monthly_planning_generate_materials",
        prompt: "Legacy safe-off test",
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      });

      expect(gatewayCalls).toBe(0);
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      expect(res.text).toBe("Legacy Gemini mock response");
    });

    it("2. AIORCH_AUTHORIZED reaches governed Vercel Gateway transport", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot();

      let gatewayCalls = 0;
      registerGatewayTestHandler(async (req: VercelGatewayPreparedRequest) => {
        gatewayCalls++;
        expect(req.canonicalModelId).toBe("gemini-3.6-flash");
        return {
          text: "Authorized Gateway completion",
          selectedInferenceProvider: "google",
          usageMetadata: { promptTokenCount: 15, candidatesTokenCount: 30 },
        };
      });

      const res = await runAiGateway({
        operation: "monthly_planning_generate_materials",
        prompt: "Authoritative dispatch test",
        maxOutputTokens: 500,
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      });

      expect(gatewayCalls).toBe(1);
      expect(res.text).toBe("Authorized Gateway completion");
      expect(res.transport).toBe("vercel_ai_gateway");
    });

    it("3. AIORCH_AUTHORIZED does not call direct Gemini", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot();

      let directCalls = 0;
      registerCustomAdapterHandler("google_gemini", async () => {
        directCalls++;
        return { text: "Direct Gemini called" };
      });

      registerGatewayTestHandler(async () => {
        return { text: "Gateway executed", selectedInferenceProvider: "google" };
      });

      const res = await runAiGateway({
        operation: "monthly_planning_generate_materials",
        prompt: "No direct calls test",
        maxOutputTokens: 500,
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      });

      expect(directCalls).toBe(0);
      expect(res.text).toBe("Gateway executed");
    });

    it("4. Gateway failure cannot trigger direct Gemini fallback", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot();

      let directCalls = 0;
      registerCustomAdapterHandler("google_gemini", async () => {
        directCalls++;
        return { text: "Fallback direct call" };
      });

      registerGatewayTestHandler(async () => {
        throw new Error("Gateway 503 Overloaded");
      });

      await expect(
        runAiGateway({
          operation: "monthly_planning_generate_materials",
          prompt: "No fallback on error",
          maxOutputTokens: 500,
          safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        })
      ).rejects.toThrowError(/Gateway 503 Overloaded/);

      expect(directCalls).toBe(0);
    });

    it("5. model/provider denial fails closed", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");

      const rogueCandidate: CandidateTargetRoute = {
        candidateId: "cand-rogue",
        modelId: "gemini-3.6-flash",
        providerId: "google_gemini",
        inferenceProvider: "unapproved_rogue_provider" as never,
        preferredTransport: "vercel_ai_gateway",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: true,
      };

      await refreshRuntimeRoutingSnapshot({
        environment: "local",
        explicitPrimaryCandidate: rogueCandidate,
        explicitFallbackCandidates: [],
      });

      let gatewayCalled = false;
      registerGatewayTestHandler(async () => {
        gatewayCalled = true;
        return { text: "Rogue", selectedInferenceProvider: "unapproved_rogue_provider" };
      });

      await expect(
        runAiGateway({
          operation: "monthly_planning_generate_materials",
          prompt: "Rogue inference provider",
          safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        })
      ).rejects.toThrow();

      expect(gatewayCalled).toBe(false);
    });

    it("6. economic denial fails before network", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot();

      const budgetGuard = getControlPlaneBudgetGuard();
      budgetGuard.setSimulatedBudget(0.000001, 0.000001); // Exceeded budget

      let networkAttempted = false;
      registerGatewayTestHandler(async () => {
        networkAttempted = true;
        return { text: "Should not be called", selectedInferenceProvider: "google" };
      });

      await expect(
        runAiGateway({
          operation: "monthly_planning_generate_materials",
          prompt: "Economic denial prompt",
          maxOutputTokens: 2048,
          safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
        })
      ).rejects.toThrowError(/Budget reservation denied/);

      expect(networkAttempted).toBe(false);
    });

    it("7. canonical Product response contract preserved", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot();

      registerGatewayTestHandler(async () => {
        return {
          text: "Canonical contract text",
          selectedInferenceProvider: "google",
          usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 40 },
        };
      });

      const res = await runAiGateway({
        operation: "monthly_planning_generate_materials",
        prompt: "Check response shape",
        maxOutputTokens: 500,
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      });

      expect(res).toHaveProperty("text");
      expect(res).toHaveProperty("provider");
      expect(res).toHaveProperty("canonicalProvider");
      expect(res).toHaveProperty("transport");
      expect(res).toHaveProperty("model");
      expect(res).toHaveProperty("operation");
      expect(res).toHaveProperty("metrics");
      expect(res.metrics.estimatedInputTokens).toBe(20);
      expect(res.metrics.estimatedOutputTokens).toBe(40);
      expect(res.metrics.estimatedCostUsd).toBeGreaterThan(0);
    });

    it("8. Production hard-block remains", async () => {
      // 1. Production runtime authority resolves to safe-off LEGACY_OR_SHADOW
      const prodAuth = await resolveRuntimeExecutionAuthority({ environment: "production" });
      expect(prodAuth.authority).toBe("LEGACY_OR_SHADOW");

      // 2. Direct gateway transport call in production fails closed with firewall violation
      const origNodeEnv = process.env.NODE_ENV;
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";

      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: { type: "restricted", allowedProviders: ["google"] },
        privacyPolicy: {
          zeroDataRetentionRequired: true,
          disallowPromptTrainingRequired: true,
          allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
          dataClass: "educational_context",
        },
        prompt: "Prod block test",
      });

      try {
        await expect(executeVercelGatewayTransport(req)).rejects.toThrowError(
          /Vercel AI Gateway execution is strictly disabled in production and staging/
        );
      } finally {
        (process.env as Record<string, string | undefined>).NODE_ENV = origNodeEnv;
      }
    });

    it("9. operational telemetry contains no raw educational content", async () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      await setupGatewaySnapshot();

      registerGatewayTestHandler(async () => {
        return { text: "Confidential pedagogical answer", selectedInferenceProvider: "google" };
      });

      const res = await runAiGateway({
        operation: "monthly_planning_generate_materials",
        prompt: "Confidential teacher lesson plan prompt",
        maxOutputTokens: 500,
        safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
      });

      expect(res.metrics).not.toHaveProperty("prompt");
      expect(res.metrics).not.toHaveProperty("responseText");
      expect(res.metrics).not.toHaveProperty("lessonPlan");
      expect(res.metrics.costBasisId).toContain("rates:gemini-3.6-flash");
    });
  });
});
