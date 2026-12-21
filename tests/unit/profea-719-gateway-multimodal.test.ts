/**
 * PROFEA-719 — el contenido multimodal autorizado no se omite en silencio en la ruta Gateway.
 * Ambas rutas (legacy/sombra y autoridad AIORCH) transmiten las imágenes al transporte o
 * rechazan antes de red. Sin proveedor real: manejador de prueba del transporte.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const mockGenerateContent = vi.fn().mockResolvedValue({ text: "direct gemini (must not be used)" });
vi.mock("@google/genai", () => ({
  Type: { OBJECT: "OBJECT", ARRAY: "ARRAY", STRING: "STRING", NUMBER: "NUMBER", INTEGER: "INTEGER", BOOLEAN: "BOOLEAN" },
  GoogleGenAI: vi.fn().mockImplementation(function () {
    return { models: { generateContent: mockGenerateContent } };
  }),
}));
vi.mock("@/lib/ai/ai-metrics-persistence", () => ({
  persistAiGatewayMetricsSafe: vi.fn().mockResolvedValue({ ok: true }),
}));

import { runAiGateway, buildProviderParts } from "@/lib/ai/provider-gateway";
import {
  registerGatewayTestHandler,
  clearGatewayTestHandlers,
  type VercelGatewayPreparedRequest,
} from "@/lib/ai-orchestration/vercel-ai-gateway-transport";
import {
  setRuntimeExecutionAuthority,
  resetRuntimeExecutionAuthority,
  clearCustomAdapterHandlers,
} from "@/lib/ai-orchestration/runtime-router";
import {
  runtimeRoutingSnapshotStore,
  resetSnapshotRefreshFailureState,
  refreshRuntimeRoutingSnapshot,
} from "@/lib/ai-orchestration/runtime-router/snapshot-store";
import type { CandidateTargetRoute } from "@/lib/ai-orchestration/effective-routing/types";
import { resetSharedBudgetGuard } from "@/lib/ai-orchestration/control-plane/budget-guard";

const SAFE = { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true };
const IMG = { type: "image" as const, mimeType: "image/png", data: "aGVsbG8=" };
const origEnv = { ...process.env };

describe("PROFEA-719 multimodal content is never silently dropped in Gateway routes", () => {
  beforeEach(() => {
    resetRuntimeExecutionAuthority();
    clearCustomAdapterHandlers();
    clearGatewayTestHandlers();
    runtimeRoutingSnapshotStore.clearSnapshot();
    resetSnapshotRefreshFailureState();
    resetSharedBudgetGuard();
    mockGenerateContent.mockClear();
    process.env = { ...origEnv };
    process.env.AI_GATEWAY_API_KEY = "test-dummy-gateway-credential"; // dummy, non-secret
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

  it("legacy route: images reach the Gateway transport together with the text", async () => {
    let seen: VercelGatewayPreparedRequest | null = null;
    registerGatewayTestHandler(async (req) => {
      seen = req;
      return { text: "ok", selectedInferenceProvider: "google" };
    });
    const res = await runAiGateway({
      operation: "style_generate",
      prompt: "Describe la imagen",
      content: [IMG],
      safetyMetadata: SAFE,
      userId: "u1",
    });
    expect(res.transport).toBe("vercel_ai_gateway");
    expect(seen!.images).toEqual([{ mimeType: "image/png", data: "aGVsbG8=" }]);
    expect(seen!.prompt).toContain("Describe la imagen");
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  it("legacy route: text-only requests carry no images field", async () => {
    let seen: VercelGatewayPreparedRequest | null = null;
    registerGatewayTestHandler(async (req) => {
      seen = req;
      return { text: "ok", selectedInferenceProvider: "google" };
    });
    await runAiGateway({ operation: "style_generate", prompt: "Solo texto", safetyMetadata: SAFE, userId: "u1" });
    expect(seen!.images).toBeUndefined();
  });

  it("AIORCH authority route: images reach the governed Gateway transport", async () => {
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
    const candidate: CandidateTargetRoute = {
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
      explicitPrimaryCandidate: candidate,
      explicitFallbackCandidates: [],
    });
    let seen: VercelGatewayPreparedRequest | null = null;
    registerGatewayTestHandler(async (req) => {
      seen = req;
      return { text: "ok", selectedInferenceProvider: "google" };
    });
    await runAiGateway({
      operation: "monthly_planning_generate_materials",
      prompt: "Analiza el documento",
      content: [IMG],
      maxOutputTokens: 500,
      safetyMetadata: SAFE,
    });
    expect(seen!.images).toEqual([{ mimeType: "image/png", data: "aGVsbG8=" }]);
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  it("invalid images are rejected before any network or transport call", async () => {
    const handler = vi.fn().mockResolvedValue({ text: "no", selectedInferenceProvider: "google" });
    registerGatewayTestHandler(handler);
    await expect(
      runAiGateway({
        operation: "style_generate",
        prompt: "x",
        content: [{ type: "image", mimeType: "application/pdf", data: "aGVsbG8=" }],
        safetyMetadata: SAFE,
        userId: "u1",
      }),
    ).rejects.toThrow(/valid mimeType/);
    await expect(
      runAiGateway({
        operation: "style_generate",
        prompt: "x",
        content: [{ type: "image", mimeType: "image/png", data: "no es base64!!" }],
        safetyMetadata: SAFE,
        userId: "u1",
      }),
    ).rejects.toThrow(/valid base64/);
    expect(handler).not.toHaveBeenCalled();
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  it("buildProviderParts keeps the image part order and data for both routes", () => {
    const parts = buildProviderParts({
      operation: "style_generate",
      prompt: "a",
      content: [IMG, { type: "text", text: "b" }],
      safetyMetadata: SAFE,
    });
    expect(parts).toEqual([
      { text: "a" },
      { inlineData: { mimeType: "image/png", data: "aGVsbG8=" } },
      { text: "b" },
    ]);
  });
});
