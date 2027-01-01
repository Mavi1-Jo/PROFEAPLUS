import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// PROFEA-700 (COM-01): con el cupo avanzado agotado, el nivel degradado tambien gobierna la ruta del
// orquestador (AIORCH) y su presupuesto. Solo rutas autorizadas; sin red ni consumo real.
vi.mock("@/lib/ai/ai-metrics-persistence", () => ({
  persistAiGatewayMetricsSafe: vi.fn().mockResolvedValue({ ok: true }),
}));

const rpc = vi.fn();
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    rpc,
    from: () => ({ update: () => ({ eq: vi.fn().mockResolvedValue({ error: null }) }) }),
  }),
}));
vi.mock("@/lib/usage", () => ({ recordUsageEvent: vi.fn().mockResolvedValue(undefined) }));

import { runAiGateway, setTestAccountCountry, clearTestAccountCountries } from "@/lib/ai/provider-gateway";
import { runWithProfeaUsage } from "@/lib/profea-usage";
import { runWithQuotaTier } from "@/lib/ai/degraded-tier-context";
import {
  setRuntimeExecutionAuthority,
  resetRuntimeExecutionAuthority,
} from "@/lib/ai-orchestration/runtime-router";
import { refreshRuntimeRoutingSnapshot } from "@/lib/ai-orchestration/runtime-router/snapshot-store";
import {
  registerGatewayTestHandler,
  clearGatewayTestHandlers,
  type VercelGatewayPreparedRequest,
} from "@/lib/ai-orchestration/vercel-ai-gateway-transport";
import type { CandidateTargetRoute } from "@/lib/ai-orchestration/effective-routing/types";
import type { AiRoutingEmergencyOverride } from "@/lib/ai-orchestrator-economics/portfolio/types";
import {
  getControlPlaneBudgetGuard,
  resetSharedBudgetGuard,
} from "@/lib/ai-orchestration/control-plane/budget-guard";

const USER = "user-profea-700";

const route = (modelId: string, extra: Partial<CandidateTargetRoute> = {}): CandidateTargetRoute => ({
  candidateId: `cand-${modelId}`,
  modelId,
  providerId: "google_gemini",
  inferenceProvider: "google",
  preferredTransport: "vercel_ai_gateway",
  passesPrivacy: true,
  passesSafety: true,
  passesCapability: true,
  ...extra,
});

const snapshot = (fallbacks: CandidateTargetRoute[]) =>
  refreshRuntimeRoutingSnapshot({
    environment: "local",
    explicitPrimaryCandidate: route("gemini-3.6-flash"),
    explicitFallbackCandidates: fallbacks,
  });

const request = {
  userId: USER,
  operation: "monthly_planning_generate_materials" as const,
  prompt: "Redacta un mensaje breve para las familias",
  safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
};

describe("PROFEA-700: el nivel degradado gobierna la ruta del orquestador", () => {
  let models: string[];

  beforeEach(() => {
    vi.clearAllMocks();
    clearGatewayTestHandlers();
    clearTestAccountCountries();
    resetSharedBudgetGuard();
    resetRuntimeExecutionAuthority();
    setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
    setTestAccountCountry(USER, "CL");
    models = [];
    registerGatewayTestHandler(async (req: VercelGatewayPreparedRequest) => {
      models.push(req.canonicalModelId);
      return {
        text: "ok",
        selectedInferenceProvider: "google",
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 20 },
      };
    });
  });

  afterEach(() => {
    clearGatewayTestHandlers();
    clearTestAccountCountries();
    resetSharedBudgetGuard();
    resetRuntimeExecutionAuthority();
  });

  it("degradado usa la ruta autorizada mas barata y reserva presupuesto por ella", async () => {
    await snapshot([route("gemini-2.5-flash")]);
    const reserve = vi.spyOn(getControlPlaneBudgetGuard(), "reserveBudget");

    const normal = await runWithQuotaTier(false, () => runAiGateway(request));
    const degraded = await runWithQuotaTier(true, () => runAiGateway(request));

    expect(models).toEqual(["gemini-3.6-flash", "gemini-2.5-flash"]);
    expect(normal.model).toBe("gemini-3.6-flash");
    expect(degraded.model).toBe("gemini-2.5-flash");
    expect(reserve.mock.calls[1][3]).toBeLessThan(reserve.mock.calls[0][3]);
  });

  it("no inventa un modelo: sin otra ruta autorizada se queda en la primaria", async () => {
    await snapshot([]);
    await runWithQuotaTier(true, () => runAiGateway(request));
    expect(models).toEqual(["gemini-3.6-flash"]);
  });

  it("una ruta mas barata que no pasa privacidad no se usa", async () => {
    await snapshot([route("gemini-2.5-flash", { passesPrivacy: false })]);
    await runWithQuotaTier(true, () => runAiGateway(request));
    expect(models).toEqual(["gemini-3.6-flash"]);
  });

  it("con un bloqueo de emergencia activo no cambia de ruta", async () => {
    await refreshRuntimeRoutingSnapshot({
      environment: "local",
      explicitPrimaryCandidate: route("gemini-3.6-flash"),
      explicitFallbackCandidates: [route("gemini-2.5-flash")],
      explicitOverrides: [
        { action: "disable_model", scopeKey: "gemini-2.5-flash" } as AiRoutingEmergencyOverride,
      ],
    });

    await runWithQuotaTier(true, () => runAiGateway(request));
    expect(models).toEqual(["gemini-3.6-flash"]);
  });

  it("una ruta primaria que no pasa privacidad no se ejecuta, tampoco con cupo normal", async () => {
    await refreshRuntimeRoutingSnapshot({
      environment: "local",
      explicitPrimaryCandidate: route("gemini-3.6-flash", { passesPrivacy: false }),
      explicitFallbackCandidates: [],
    });

    await expect(runWithQuotaTier(false, () => runAiGateway(request))).rejects.toThrow(/AIORCH_ROUTE_UNRESOLVED/);
    expect(models).toEqual([]);
  });

  it("una reserva de cuota degradada llega hasta la ruta del orquestador", async () => {
    await snapshot([route("gemini-2.5-flash")]);
    rpc.mockResolvedValue({
      data: { allowed: true, plan_key: "profea_plus", applied_tier: "basic", is_degraded: true },
      error: null,
    });

    await runWithProfeaUsage({
      userId: USER,
      operationType: "generate_message_short",
      legacyEventType: "test_event",
      idempotencyKey: "profea-700-0001",
      execute: () => runAiGateway(request),
    });

    expect(models).toEqual(["gemini-2.5-flash"]);
  });
});
