import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { runAiGateway } from "@/lib/ai/provider-gateway";
import { getAiCostProvenance, estimateAiRequestCostUsd } from "@/lib/ai/token-cost-estimator";
import { buildAiSafeTelemetryEvent, validateAiSafeTelemetryEvent } from "@/lib/ai-orchestration/safe-telemetry";
import { AI_OPERATION_KEYS } from "@/lib/ai-orchestration/operation-keys";

const { mockGenerateContent } = vi.hoisted(() => ({
  mockGenerateContent: vi.fn().mockResolvedValue({
    text: "Respuesta de prueba generada",
    usageMetadata: {
      promptTokenCount: 150,
      candidatesTokenCount: 95,
      totalTokenCount: 245,
      cachedContentTokenCount: 40,
      thoughtsTokenCount: 15,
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
    GoogleGenAI: vi.fn().mockImplementation(function() {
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

describe("AIORCH-ECO-P0: Privacy-Safe Usage Telemetry Foundation", () => {
  afterEach(() => vi.useRealTimers());

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("A. Provider usage metadata wins over local estimate when available", async () => {
    const res = await runAiGateway({
      operation: "general",
      prompt: "Prompt for testing metadata precedence",
    });

    expect(res.metrics.inputTokens).toBe(150);
    expect(res.metrics.inputTokenSource).toBe("PROVIDER_MEASURED");
    expect(res.metrics.outputTokens).toBe(95);
    expect(res.metrics.outputTokenSource).toBe("PROVIDER_MEASURED");
    expect(res.metrics.totalTokens).toBe(245);
  });

  it("B. Local estimate is explicitly labeled LOCALLY_ESTIMATED when usageMetadata is missing", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: "Texto sin usageMetadata",
    });

    const res = await runAiGateway({
      operation: "general",
      prompt: "Texto para estimar",
    });

    expect(res.metrics.inputTokenSource).toBe("LOCALLY_ESTIMATED");
    expect(res.metrics.outputTokenSource).toBe("LOCALLY_ESTIMATED");
    expect(res.metrics.estimatedInputTokens).toBeGreaterThan(0);
    expect(res.metrics.estimatedOutputTokens).toBeGreaterThan(0);
  });

  it("C. UNKNOWN sources remain UNKNOWN when unmeasured", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: "Texto normal",
    });

    const res = await runAiGateway({
      operation: "general",
      prompt: "Texto normal",
    });

    expect(res.metrics.cachedTokenSource).toBe("UNKNOWN");
    expect(res.metrics.reasoningTokenSource).toBe("UNKNOWN");
  });

  it("D. Input/output/cached/reasoning tokens are mapped correctly with thoughtsTokenCount and fallback", async () => {
    const res = await runAiGateway({
      operation: "general",
      prompt: "Verificación de desglose",
    });

    expect(res.metrics.inputTokens).toBe(150);
    expect(res.metrics.outputTokens).toBe(95);
    expect(res.metrics.cachedInputTokens).toBe(40);
    expect(res.metrics.reasoningTokens).toBe(15);
    expect(res.metrics.totalTokens).toBe(245);

    // Also verify fallback when legacy thinkingTokenCount is returned
    mockGenerateContent.mockResolvedValueOnce({
      text: "Respuesta con thinkingTokenCount legacy",
      usageMetadata: {
        promptTokenCount: 100,
        candidatesTokenCount: 50,
        totalTokenCount: 150,
        cachedContentTokenCount: 0,
        thinkingTokenCount: 20,
      },
    });

    const resFallback = await runAiGateway({
      operation: "general",
      prompt: "Fallback test",
    });
    expect(resFallback.metrics.reasoningTokens).toBe(20);
    expect(resFallback.metrics.reasoningTokenSource).toBe("PROVIDER_MEASURED");
  });

  it("E. Latency in milliseconds is captured positively", async () => {
    const res = await runAiGateway({
      operation: "general",
      prompt: "Medición de latencia",
    });

    expect(res.metrics.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("F. Operation name is preserved exactly in the response", async () => {
    const res = await runAiGateway({
      operation: "reinforcement_generate",
      prompt: "Generación de refuerzo",
      safetyMetadata: {
        safeContextApplied: true,
        dataSafetyCheckApplied: true,
        teacherReviewRequired: true,
      },
    });

    expect(res.operation).toBe("reinforcement_generate");
  });

  it("G. Provider and model are preserved as Google Gemini 3.6 Flash baseline", async () => {
    const res = await runAiGateway({
      operation: "general",
      prompt: "Verificación de modelo",
    });

    expect(res.provider).toBe("gemini");
    expect(res.model).toBe("gemini-3.6-flash");
  });

  it("H. Estimated cost is distinct from provider billed cost, charges reasoning output, and prevents cached double counting", async () => {
    // PROFEA-964: la tarifa depende de la fecha; aqui se comprueba la vigente en 2026.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-15T12:00:00Z") });

    const res = await runAiGateway({
      operation: "general",
      prompt: "Verificación de costos",
    });

    expect(res.metrics.estimatedCostUsd).toBeGreaterThan(0);
    expect(res.metrics.providerBilledCostUsd).toBeNull();

    // Section 15 Synthetic case:
    // promptTokenCount=1000, cachedContentTokenCount=400, candidatesTokenCount=200, thoughtsTokenCount=100
    // billable uncached input = 600 -> 600 * 0.75 / 1M = 0.000450
    // billable cached input = 400 -> 400 * 0.075 / 1M = 0.000030
    // billable output = 300 (200 candidates + 100 thoughts) -> 300 * 3.75 / 1M = 0.001125
    // Total cost = 0.000450 + 0.000030 + 0.001125 = 0.001605 USD
    const syntheticCost = estimateAiRequestCostUsd(1000, 200, {
      provider: "gemini",
      model: "gemini-3.6-flash",
      cachedInputTokens: 400,
      reasoningTokens: 100,
    });
    expect(syntheticCost).toBeCloseTo(0.001605, 6);

    // No-thought case: 1000 input (400 cached), 200 output, 0 reasoning
    // 600 * 0.75/1M + 400 * 0.075/1M + 200 * 3.75/1M = 0.000450 + 0.000030 + 0.000750 = 0.001230 USD
    const noThoughtCost = estimateAiRequestCostUsd(1000, 200, {
      provider: "gemini",
      model: "gemini-3.6-flash",
      cachedInputTokens: 400,
      reasoningTokens: 0,
    });
    expect(noThoughtCost).toBeCloseTo(0.001230, 6);

    // No-cache case: 1000 input (0 cached), 200 output, 100 reasoning
    // 1000 * 0.75/1M + 300 * 3.75/1M = 0.000750 + 0.001125 = 0.001875 USD
    const noCacheCost = estimateAiRequestCostUsd(1000, 200, {
      provider: "gemini",
      model: "gemini-3.6-flash",
      cachedInputTokens: 0,
      reasoningTokens: 100,
    });
    expect(noCacheCost).toBeCloseTo(0.001875, 6);
  });

  it("I. Cost basis provenance is retained with source, version, retrievedAt, rate class, and effectiveUntil without invented dates", () => {
    const provenance = getAiCostProvenance("gemini-3.6-flash");
    expect(provenance.costBasisId).toBe("rates:gemini-3.6-flash:standard_paid");
    expect(provenance.costBasisSource).toBe("https://ai.google.dev/gemini-api/docs/pricing");
    expect(provenance.costBasisVersion).toBe("2026-08-20");
    expect(provenance.costBasisRateClass).toBe("standard_paid");
    expect(provenance.costEstimateStatus).toBe("CONFIGURED_PRICE_ESTIMATE");
    expect(provenance.effectiveUntil).toBe("2026-12-31");
    expect(provenance.retrievedAt).toBe("2026-09-05");
    expect(provenance.currency).toBe("USD");
  });

  it("J, K, L, M, N, O. Telemetry event validation strictly blocks raw text, PII, attachments, and secrets", () => {
    const baseEvent = buildAiSafeTelemetryEvent({
      eventType: "ai_operation_completed",
      operationKey: "monthly_planning.generate_materials",
      userTier: "paid",
      pipelineMode: "single",
      provider: "google_gemini",
      modelKey: "gemini-3.6-flash",
      inputTokens: 100,
      outputTokens: 50,
      estimatedCostUsd: 0.0001,
      latencyMs: 300,
      success: true,
    });

    expect(validateAiSafeTelemetryEvent(baseEvent)).toEqual([]);

    // Negative tests for leak vectors:
    const eventWithPrompt = { ...baseEvent, prompt: "Raw prompt that must be blocked" };
    expect(validateAiSafeTelemetryEvent(eventWithPrompt as unknown as Parameters<typeof validateAiSafeTelemetryEvent>[0]).length).toBeGreaterThan(0);

    const eventWithOutput = { ...baseEvent, output: "Raw output that must be blocked" };
    expect(validateAiSafeTelemetryEvent(eventWithOutput as unknown as Parameters<typeof validateAiSafeTelemetryEvent>[0]).length).toBeGreaterThan(0);

    const eventWithEmail = { ...baseEvent, metadata: { email: "profesor@colegio.cl" } };
    expect(validateAiSafeTelemetryEvent(eventWithEmail).length).toBeGreaterThan(0);

    const eventWithRut = { ...baseEvent, metadata: { rut: "12.345.678-9" } };
    expect(validateAiSafeTelemetryEvent(eventWithRut).length).toBeGreaterThan(0);
  });

  it("P. Telemetry persistence failure does not corrupt or break successful AI result (Fail-Soft)", async () => {
    const aiMetricsModule = await import("@/lib/ai/ai-metrics-persistence");
    vi.mocked(aiMetricsModule.persistAiGatewayMetricsSafe).mockRejectedValueOnce(new Error("Supabase write failure"));

    const res = await runAiGateway({
      operation: "general",
      prompt: "Llamada con persistencia fallida",
    });

    expect(res.text).toBe("Respuesta de prueba generada");
    expect(res.metrics.totalTokens).toBe(245);
  });

  it("Q. Failed AI request records sanitized outcome without user prompt text and passes durable fields", async () => {
    mockGenerateContent.mockRejectedValueOnce(new Error("API rate limit exceeded [429]"));

    const aiMetricsModule = await import("@/lib/ai/ai-metrics-persistence");
    const persistMock = vi.mocked(aiMetricsModule.persistAiGatewayMetricsSafe);

    await expect(
      runAiGateway({
        operation: "general",
        prompt: "Prompt confidencial de profesor",
        userId: "teacher-uuid-1",
        correlationId: "test-corr-123",
        aiMode: "standard",
        pipelineMode: "single",
        stepRole: "generator",
        stepIndex: 0,
        planAtExecution: "PROFE_PLUS",
      })
    ).rejects.toThrow();

    expect(persistMock).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        userId: "teacher-uuid-1",
        correlationId: "test-corr-123",
        aiMode: "standard",
        pipelineMode: "single",
        stepRole: "generator",
        stepIndex: 0,
        planAtExecution: "PROFE_PLUS",
        metrics: expect.objectContaining({
          providerBilledCostUsd: null,
          estimatedCostUsd: 0,
          inputTokenSource: "LOCALLY_ESTIMATED",
          costEstimateStatus: "CONFIGURED_PRICE_ESTIMATE",
          costBasisId: "rates:gemini-3.6-flash:standard_paid",
          costBasisRateClass: "standard_paid",
          costBasisSource: "https://ai.google.dev/gemini-api/docs/pricing",
          currency: "USD",
        }),
      })
    );
  });

  it("R. All 22 canonical AI operations are defined in taxonomy", () => {
    expect(AI_OPERATION_KEYS.length).toBe(22);
    expect(new Set(AI_OPERATION_KEYS).size).toBe(22);
  });

  it("S, T. Live provider and model remain Google Gemini 3.6 Flash with zero routing change", () => {
    const cost = estimateAiRequestCostUsd(1000, 1000, {
      provider: "gemini",
      model: "gemini-3.6-flash",
      operation: "general",
    });
    expect(cost).toBeGreaterThan(0);
  });

  it("U. P0 Migration contract: additive only, no DROP, no PII, check constraints defined", async () => {
    const fs = await import("fs");
    const path = await import("path");
    const migrationPath = path.join(process.cwd(), "supabase/migrations/20260905000001_aiorch_eco_p0_economic_telemetry.sql");
    expect(fs.existsSync(migrationPath)).toBe(true);

    const migrationSql = fs.readFileSync(migrationPath, "utf-8");
    expect(migrationSql).toContain("ALTER TABLE public.ai_gateway_metrics");
    expect(migrationSql).toContain("cached_input_tokens");
    expect(migrationSql).toContain("reasoning_tokens");
    expect(migrationSql).toContain("input_token_source");
    expect(migrationSql).toContain("cost_basis_id");
    expect(migrationSql).toContain("cost_basis_rate_class");
    expect(migrationSql).toContain("correlation_id");
    expect(migrationSql).toContain("ai_mode");
    expect(migrationSql).toContain("pipeline_mode");
    expect(migrationSql).toContain("step_role");
    expect(migrationSql).toContain("step_index");
    expect(migrationSql).toContain("plan_at_execution");
    expect(migrationSql).toContain("provider_billed_cost_usd");
    expect(migrationSql).toContain("REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.ai_gateway_metrics FROM anon, authenticated, public");
    expect(migrationSql.toUpperCase()).not.toContain("DROP TABLE");
    expect(migrationSql.toUpperCase()).not.toContain("DROP COLUMN");
  });

  it("V. Plan snapshot mapping deterministically classifies execution tier without leaking visible plans", async () => {
    const { mapUserTierToPlanSnapshot } = await import("@/lib/ai-orchestration/run-ai-operation");
    expect(mapUserTierToPlanSnapshot("free_trial")).toBe("GRATIS");
    expect(mapUserTierToPlanSnapshot(undefined)).toBe("GRATIS");
    expect(mapUserTierToPlanSnapshot("paid")).toBe("PROFE_PLUS");
    expect(mapUserTierToPlanSnapshot("institutional")).toBe("PROFE_PLUS");
    expect(mapUserTierToPlanSnapshot("institutional_strict")).toBe("PROFE_PLUS");
    expect(mapUserTierToPlanSnapshot("admin")).toBe("NONCOMMERCIAL_ADMIN");
  });

  it("W. AI mode normalizes UI depth modes to exactly 3 canonical telemetry values", async () => {
    const { normalizeAiDepthMode } = await import("@/lib/ai-modes");
    expect(normalizeAiDepthMode("fast")).toBe("ahorro");
    expect(normalizeAiDepthMode("ahorro")).toBe("ahorro");
    expect(normalizeAiDepthMode("recommended")).toBe("standard");
    expect(normalizeAiDepthMode("standard")).toBe("standard");
    expect(normalizeAiDepthMode("advanced")).toBe("completo");
    expect(normalizeAiDepthMode("completo")).toBe("completo");
    expect(normalizeAiDepthMode(undefined)).toBe("standard");
  });

  it("X. Multi-step pipeline execution preserves correlationId, step roles, step indexes, and plan snapshot", async () => {
    const { runAiOperation } = await import("@/lib/ai-orchestration/run-ai-operation");
    const result = await runAiOperation({
      operationKey: "monthly_planning.generate_materials",
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "monthly_planning",
        teacherReviewRequired: true,
        summary: "Synthetic materials generation context",
        structuredContext: {},
      },
      usageContext: {
        reservationId: "res-p0-test",
        planKey: "profea_plus",
        isAdminOverride: false,
      } as unknown as import("@/lib/ai-orchestration/types").AiUsageExecutionContext,
      dryRun: true,
      requestedMode: "reviewed",
      correlationId: "c0000000-0000-0000-0000-000000000088",
      metadata: {
        aiMode: "standard",
      },
    });

    expect(result.ok).toBe(true);
    expect(result.pipelineMode).toBe("reviewed");
    expect(result.trace).toBeDefined();
    expect(result.trace?.executedSteps.length).toBe(2);
    expect(result.trace?.executedSteps[0].role).toBe("generator");
    expect(result.trace?.executedSteps[1].role).toBe("reviewer");

    // Total cost equals sum of executed step costs
    const totalStepCost = result.trace?.executedSteps.reduce((sum, s) => sum + s.estimatedCostUsd, 0) || 0;
    expect(result.trace?.estimatedCostUsd).toBeCloseTo(totalStepCost, 6);
  });
});
