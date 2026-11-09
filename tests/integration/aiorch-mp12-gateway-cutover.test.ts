/**
 * PROFE A+ — AIORCH MASTER PLAN V3
 * MP12 — Governed Vercel AI Gateway Cutover Integration Tests
 *
 * Enforces:
 * - Real runAiGateway cutover integration with Vercel AI Gateway transport
 * - Exactly one inference call (fake Gateway=1, direct=0, legacy=0)
 * - Route decision vs execution identity assertion
 * - Gateway failure fails closed with ZERO silent fallback to direct provider
 * - Direct-provider compatibility preservation
 * - Gateway and Direct dispatch mutual exclusivity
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
  runAiGateway,
  type AiGatewayRequest,
} from "@/lib/ai/provider-gateway";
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
  type VercelGatewayPreparedRequest,
} from "@/lib/ai-orchestration/vercel-ai-gateway-transport";
import type { CandidateTargetRoute } from "@/lib/ai-orchestration/effective-routing/types";

describe("AIORCH MP12 — Governed Vercel AI Gateway Cutover Integration Tests", () => {
  beforeEach(async () => {
    resetRuntimeExecutionAuthority();
    clearCustomAdapterHandlers();
    clearGatewayTestHandlers();
    runtimeRoutingSnapshotStore.clearSnapshot();
    resetSnapshotRefreshFailureState();
    mockGenerateContent.mockClear();
  });

  afterEach(() => {
    resetRuntimeExecutionAuthority();
    clearCustomAdapterHandlers();
    clearGatewayTestHandlers();
    runtimeRoutingSnapshotStore.clearSnapshot();
    resetSnapshotRefreshFailureState();
    vi.restoreAllMocks();
  });

  // ===========================================================================
  // Section 31: Real runAiGateway Authority Cutover Integration
  // ===========================================================================
  it("MP11_AUTHORITY_GATEWAY_PRODUCT_INTEGRATION_TEST: executes exactly once via Vercel Gateway transport without direct/legacy calls", async () => {
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");

    let gatewayCalls = 0;
    let directCalls = 0;

    // Track direct provider calls if any were attempted
    registerCustomAdapterHandler("google_gemini", async () => {
      directCalls++;
      return { text: "Direct Gemini output" };
    });

    // Register deterministic Gateway fake handler
    registerGatewayTestHandler(async (req: VercelGatewayPreparedRequest) => {
      gatewayCalls++;
      expect(req.canonicalModelId).toBe("gemini-3.6-flash");
      expect(req.gatewayModelSlug).toBe("google/gemini-3.6-flash");
      expect(req.providerOptions.gateway.only).toContain("google");
      return {
        text: "Gateway fake response for rubric evaluation",
        selectedInferenceProvider: "google",
        usageMetadata: {
          promptTokenCount: 50,
          candidatesTokenCount: 120,
        },
      };
    });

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

    const request: AiGatewayRequest = {
      operation: "monthly_planning_generate_materials",
      prompt: "Generar rúbrica de evaluación para Historia 2do año",
      trafficClass: "PRODUCT",
      correlationId: "mp12-test-gateway-correlation",
      safetyMetadata: {
        safeContextApplied: true,
        dataSafetyCheckApplied: true,
        teacherReviewRequired: true,
      },
    };

    const result = await runAiGateway(request);

    // Section 21 & 31 Invariants:
    expect(gatewayCalls).toBe(1);
    expect(directCalls).toBe(0);
    expect(mockGenerateContent).toHaveBeenCalledTimes(0);
    expect(result.text).toBe("Gateway fake response for rubric evaluation");
    expect(result.transport).toBe("vercel_ai_gateway");
    expect(result.model).toBe("gemini-3.6-flash");
    expect(result.inferenceProvider).toBe("google");
  });

  // ===========================================================================
  // Section 32: Direct Provider Route Preservation Test
  // ===========================================================================
  it("DIRECT_PROVIDER_ROUTE_PRESERVATION_TEST: direct_provider routes continue to execute directly without touching Gateway", async () => {
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");

    let gatewayCalls = 0;
    let directCalls = 0;

    registerCustomAdapterHandler("google_gemini", async (input) => {
      directCalls++;
      expect(input.transport).toBe("direct_provider");
      return {
        text: "Direct provider executed successfully",
        usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 40 },
      };
    });

    registerGatewayTestHandler(async () => {
      gatewayCalls++;
      return { text: "Gateway unexpected", selectedInferenceProvider: "google" };
    });

    const directCandidate: CandidateTargetRoute = {
      candidateId: "cand-gemini-3.6-flash-direct",
      modelId: "gemini-3.6-flash",
      providerId: "google_gemini",
      preferredTransport: "direct_provider",
      passesPrivacy: true,
      passesSafety: true,
      passesCapability: true,
    };

    await refreshRuntimeRoutingSnapshot({
      environment: "local",
      explicitPrimaryCandidate: directCandidate,
      explicitFallbackCandidates: [],
    });

    const request: AiGatewayRequest = {
      operation: "monthly_planning_generate_materials",
      prompt: "Generar rúbrica directa",
      trafficClass: "PRODUCT",
      safetyMetadata: {
        safeContextApplied: true,
        dataSafetyCheckApplied: true,
        teacherReviewRequired: true,
      },
    };

    const result = await runAiGateway(request);

    expect(directCalls).toBe(1);
    expect(gatewayCalls).toBe(0);
    expect(mockGenerateContent).toHaveBeenCalledTimes(0);
    expect(result.transport).toBe("direct_provider");
    expect(result.text).toBe("Direct provider executed successfully");
  });

  // ===========================================================================
  // Section 41: Gateway Failure Fails Closed (No Silent Fallback to Direct)
  // ===========================================================================
  it("GATEWAY_FAILURE_FAILS_CLOSED_TEST: Gateway failure never silently falls back to direct provider", async () => {
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");

    let gatewayCalls = 0;
    let directCalls = 0;

    registerCustomAdapterHandler("google_gemini", async () => {
      directCalls++;
      return { text: "Rescued by direct provider (FORBIDDEN)" };
    });

    registerGatewayTestHandler(async () => {
      gatewayCalls++;
      throw new Error("Simulated Vercel Gateway outage");
    });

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

    const request: AiGatewayRequest = {
      operation: "monthly_planning_generate_materials",
      prompt: "Test fail-closed prompt",
      trafficClass: "PRODUCT",
      safetyMetadata: {
        safeContextApplied: true,
        dataSafetyCheckApplied: true,
        teacherReviewRequired: true,
      },
    };

    await expect(runAiGateway(request)).rejects.toThrowError(/Simulated Vercel Gateway outage/);

    // Assert: Gateway was attempted once, direct was NEVER called to rescue, legacy was NEVER called
    expect(gatewayCalls).toBe(1);
    expect(directCalls).toBe(0);
    expect(mockGenerateContent).toHaveBeenCalledTimes(0);
  });
});
