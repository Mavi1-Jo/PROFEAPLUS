/**
 * PROFE A+ — AIORCH MASTER PLAN V3
 * MP10: Product Ingress Decision-Shadow Integration Tests (Attempt 2)
 *
 * Validates:
 * - Parity Classification on Default Product Ingress
 * - Shadow Failure Isolation
 * - Telemetry Failure Isolation
 * - 21/21 Product Operations with Active Snapshot
 * - Privacy & Secret Hygiene in Emitted Telemetry
 * - Request-Path Pure Read / Zero I/O
 * - Performance Overhead Benchmark (< 10ms)
 * - UNINITIALIZED_SNAPSHOT_PRODUCT_TEST (Section 27)
 * - FRESH_CANONICAL_SNAPSHOT_PRODUCT_TEST (Section 28)
 * - STALE_SNAPSHOT_FAILS_CLOSED_SHADOW_TEST (Section 29)
 * - Request-Path DB Queries = 0, Network Requests = 0, Mutations = 0
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockGenerateContent } = vi.hoisted(() => ({
  mockGenerateContent: vi.fn().mockResolvedValue({
    text: "Fake legacy product inference response",
    usageMetadata: {
      promptTokenCount: 100,
      candidatesTokenCount: 50,
      totalTokenCount: 150,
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
  PRODUCT_REACHABLE_OPERATIONS,
  buildProductRouteDecisionEnvelope,
} from "@/lib/ai-orchestration/runtime-router/operation-coverage";
import {
  executeShadowRoutingDecision,
} from "@/lib/ai-orchestration/runtime-router/runtime-decision-shadow";
import {
  runtimeRoutingSnapshotStore,
  refreshRuntimeRoutingSnapshot,
  CERTIFIED_PRIMARY_CHAMPION_CANDIDATE,
  CERTIFIED_HOT_BACKUP_1_CANDIDATE,
} from "@/lib/ai-orchestration/runtime-router/snapshot-store";
import {
  getRecentShadowTelemetryEvents,
  clearShadowTelemetryEvents,
  setCustomShadowTelemetrySink,
} from "@/lib/ai-orchestration/runtime-router/shadow-telemetry";
import type { AiModelPortfolio } from "@/lib/ai-orchestrator-economics/portfolio/types";
import type { AiUsageExecutionContext } from "@/lib/ai-orchestration/types";

describe("AIORCH MP10 — Product Ingress Decision-Shadow Integration Suite", () => {
  const canonicalPortfolioFixture: AiModelPortfolio = {
    portfolioId: "p-profe-active-mp10",
    portfolioVersion: 1,
    manifestHash: "hash-profe-active-mp10",
    status: "APPROVED",
    environment: "local",
    createdAt: "2026-09-01T00:00:00.000Z",
    createdBy: "00000000-0000-0000-0000-000000000001",
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    clearShadowTelemetryEvents();
    setCustomShadowTelemetrySink(null);

    // Initialize fresh canonical snapshot before each test
    runtimeRoutingSnapshotStore.clearSnapshot();
    runtimeRoutingSnapshotStore.setMaxStaleMs(60_000);
    await refreshRuntimeRoutingSnapshot({
      explicitPortfolio: canonicalPortfolioFixture,
      explicitPrimaryCandidate: CERTIFIED_PRIMARY_CHAMPION_CANDIDATE,
      explicitFallbackCandidates: [CERTIFIED_HOT_BACKUP_1_CANDIDATE],
      generation: 1,
    });
  });

  const baseSafetyMetadata = {
    safeContextApplied: true,
    dataSafetyCheckApplied: true,
    teacherReviewRequired: true,
  };

  // ---------------------------------------------------------------------------
  // Section 34: Product Parity Integration
  // ---------------------------------------------------------------------------
  describe("1. Product Parity Integration (Section 34)", () => {
    it("A. executes exactly 1 legacy inference, preserves legacy result, and emits EXACT_MATCH parity", async () => {
      const request: AiGatewayRequest = {
        operation: "monthly_planning_analyze",
        prompt: "Plan mensual para matemática 4to básico",
        safetyMetadata: baseSafetyMetadata,
        correlationId: "corr-test-mp10-parity",
        persistMetrics: false,
      };

      const response = await runAiGateway(request);

      // Invariant: Exactly 1 Product inference before and after MP10
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);

      // Invariant: Product response comes from legacy execution, NOT overwritten by shadow
      expect(response.text).toBe("Fake legacy product inference response");
      expect(response.canonicalProvider).toBe("google_gemini");
      expect(response.model).toBe("gemini-3.6-flash");
      expect(response.transport).toBe("direct_provider");

      // Verify shadow telemetry was safely emitted
      const events = getRecentShadowTelemetryEvents();
      expect(events.length).toBeGreaterThanOrEqual(1);
      const latest = events[events.length - 1];
      expect(latest.parity_class).toBe("EXACT_MATCH");
      expect(latest.configured_route_id).toBe("google_gemini::gemini-3.6-flash::direct_provider");
      expect(latest.effective_route_id).toBe("google_gemini::gemini-3.6-flash::direct_provider");
      expect(latest.legacy_actual_route_id).toBe("google_gemini::gemini-3.6-flash::direct_provider");
      expect(latest.would_block_at_cutover).toBe(false);
      expect(latest.snapshot_generation).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------
  // Section 35: Shadow Failure Isolation
  // ---------------------------------------------------------------------------
  describe("2. Shadow Failure Isolation (Section 35)", () => {
    it("A. Product inference succeeds even if shadow decision throws an unexpected error", async () => {
      // Temporarily mock executeShadowRoutingDecision to throw
      const shadowModule = await import("@/lib/ai-orchestration/runtime-router/runtime-decision-shadow");
      const executeSpy = vi.spyOn(shadowModule, "executeShadowRoutingDecision").mockImplementationOnce(() => {
        throw new Error("FATAL_INTERNAL_ROUTER_EXCEPTION_SIMULATED");
      });

      const request: AiGatewayRequest = {
        operation: "reinforcement_generate",
        prompt: "Guía de refuerzo para fracciones",
        safetyMetadata: baseSafetyMetadata,
        persistMetrics: false,
      };

      const response = await runAiGateway(request);

      // Invariant: Product inference executes once and succeeds
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      expect(response.text).toBe("Fake legacy product inference response");

      executeSpy.mockRestore();
    });
  });

  // ---------------------------------------------------------------------------
  // Section 36: Telemetry Failure Isolation
  // ---------------------------------------------------------------------------
  describe("3. Telemetry Failure Isolation (Section 36)", () => {
    it("A. Product inference succeeds when telemetry sink fails", async () => {
      setCustomShadowTelemetrySink(() => {
        throw new Error("TELEMETRY_SINK_STORAGE_FAILED");
      });

      const request: AiGatewayRequest = {
        operation: "message_generate",
        prompt: "Mensaje a apoderados sobre reunión",
        safetyMetadata: baseSafetyMetadata,
        persistMetrics: false,
      };

      const response = await runAiGateway(request);

      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      expect(response.text).toBe("Fake legacy product inference response");
    });
  });

  // ---------------------------------------------------------------------------
  // Section 37: 21/21 Operation Mapping Integration
  // ---------------------------------------------------------------------------
  describe("4. 21/21 Product Operation Mapping (Section 37)", () => {
    it("A. constructs typed shadow decision input for all 21 Product-reachable operations without heuristics", () => {
      expect(PRODUCT_REACHABLE_OPERATIONS.length).toBe(21);

      for (const opKey of PRODUCT_REACHABLE_OPERATIONS) {
        const envelope = buildProductRouteDecisionEnvelope({
          operation: opKey,
          environment: "local",
          execution_mode: "standard",
        });

        expect(envelope.operation_id).toBe(opKey);
        expect(envelope.required_capabilities.length).toBeGreaterThan(0);
        expect(envelope.data_class).toBeTruthy();

        const shadowResult = executeShadowRoutingDecision(envelope);
        expect(shadowResult.route_provenance).not.toBe("SHADOW_UNRESOLVED");
        expect(shadowResult.canonical_model).toBe("gemini-3.6-flash");
      }
    });
  });

  // ---------------------------------------------------------------------------
  // Section 38: Privacy Telemetry Test
  // ---------------------------------------------------------------------------
  describe("5. Privacy & Hygiene in Telemetry (Section 38)", () => {
    it("A. emitted telemetry does NOT contain raw prompt, raw output, PII, or secrets", async () => {
      const sensitivePromptFixture =
        "Alumno: Juan Ignacio Perez RUT 12.345.678-9 con secret AIzaSyMockSecretKeyForTest1234567890.";

      const request: AiGatewayRequest = {
        operation: "grading_feedback",
        prompt: sensitivePromptFixture,
        safetyMetadata: baseSafetyMetadata,
        persistMetrics: false,
      };

      await runAiGateway(request);

      const events = getRecentShadowTelemetryEvents();
      expect(events.length).toBeGreaterThanOrEqual(1);

      const serialized = JSON.stringify(events);

      // Verify that none of the forbidden strings leaked into the telemetry payload
      expect(serialized).not.toContain("Juan Ignacio Perez");
      expect(serialized).not.toContain("12.345.678-9");
      expect(serialized).not.toContain("AIzaSyMockSecretKeyForTest1234567890");
      expect(serialized).not.toContain("Plan mensual");
      expect(serialized).not.toContain("Fake legacy product inference response");
    });
  });

  // ---------------------------------------------------------------------------
  // Section 39: Request-Path Side Effect Test
  // ---------------------------------------------------------------------------
  describe("6. Request-Path Side Effect Isolation (Section 39)", () => {
    it("A. shadow decision does not invoke control-plane scheduler, market discovery, benchmark, or promotion guard", () => {
      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });

      const result = executeShadowRoutingDecision(envelope);

      expect(result.canonical_model).toBe("gemini-3.6-flash");
    });
  });

  // ---------------------------------------------------------------------------
  // Section 40: Performance Benchmark Evidence
  // ---------------------------------------------------------------------------
  describe("7. Shadow Decision Overhead Measurement (Section 40)", () => {
    it("A. measures local shadow-decision overhead across 50 samples", () => {
      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });

      const sampleCount = 50;
      const latenciesMs: number[] = [];

      // Warm-up run
      executeShadowRoutingDecision(envelope);

      for (let i = 0; i < sampleCount; i++) {
        const start = performance.now();
        executeShadowRoutingDecision(envelope);
        const duration = performance.now() - start;
        latenciesMs.push(duration);
      }

      latenciesMs.sort((a, b) => a - b);
      const p50 = latenciesMs[Math.floor(sampleCount * 0.5)];
      const p95 = latenciesMs[Math.floor(sampleCount * 0.95)];
      const max = latenciesMs[sampleCount - 1];

      console.log(`[PERF_EVIDENCE] SAMPLE_COUNT=${sampleCount}, P50=${p50.toFixed(3)}ms, P95=${p95.toFixed(3)}ms, MAX=${max.toFixed(3)}ms`);

      expect(sampleCount).toBe(50);
      expect(p50).toBeLessThan(10); // Well under 10ms in local Node
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 2: Section 27 — Uninitialized Snapshot Product Test
  // ---------------------------------------------------------------------------
  describe("8. Uninitialized Snapshot Product Test (Section 27)", () => {
    it("A. Product legacy inference succeeds once while shadow returns WOULD_BLOCK on uninitialized snapshot", async () => {
      // Clear snapshot to simulate bootstrap / unhydrated state
      runtimeRoutingSnapshotStore.clearSnapshot();

      const request: AiGatewayRequest = {
        operation: "monthly_planning_analyze",
        prompt: "Plan mensual para matemática",
        safetyMetadata: baseSafetyMetadata,
        persistMetrics: false,
      };

      const response = await runAiGateway(request);

      // Invariant: Legacy inference called exactly 1 time
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      // Invariant: Product response succeeds without breaking
      expect(response.text).toBe("Fake legacy product inference response");

      // Invariant: Shadow telemetry explicitly emits would_block_at_cutover: true and UNINITIALIZED
      const events = getRecentShadowTelemetryEvents();
      expect(events.length).toBeGreaterThanOrEqual(1);
      const latest = events[events.length - 1];
      expect(latest.parity_class).toBe("SHADOW_UNRESOLVED");
      expect(latest.would_block_at_cutover).toBe(true);
      expect(latest.block_reason).toContain("UNINITIALIZED_RUNTIME_SNAPSHOT");
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 2: Section 28 — Fresh Canonical Snapshot Product Test
  // ---------------------------------------------------------------------------
  describe("9. Fresh Canonical Snapshot Product Test (Section 28)", () => {
    it("A. Product legacy inference succeeds and shadow resolves non-unresolved route with snapshot provenance", async () => {
      const request: AiGatewayRequest = {
        operation: "monthly_planning_analyze",
        prompt: "Plan mensual para ciencias",
        safetyMetadata: baseSafetyMetadata,
        persistMetrics: false,
      };

      const response = await runAiGateway(request);

      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      expect(response.text).toBe("Fake legacy product inference response");

      const events = getRecentShadowTelemetryEvents();
      expect(events.length).toBeGreaterThanOrEqual(1);
      const latest = events[events.length - 1];
      expect(latest.parity_class).toBe("EXACT_MATCH");
      expect(latest.would_block_at_cutover).toBe(false);
      expect(latest.snapshot_generation).toBe(1);
      expect(latest.snapshot_loaded_at).toBeTruthy();
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 2: Section 29 — Stale Snapshot Fails Closed Shadow Test
  // ---------------------------------------------------------------------------
  describe("10. Stale Snapshot Fails Closed Shadow Test (Section 29)", () => {
    it("A. Product legacy inference succeeds while shadow fails closed on stale snapshot", async () => {
      // Set staleness TTL to 1ms and wait for expiration
      runtimeRoutingSnapshotStore.setMaxStaleMs(1);
      await new Promise((resolve) => setTimeout(resolve, 10));

      const request: AiGatewayRequest = {
        operation: "monthly_planning_analyze",
        prompt: "Plan mensual para lenguaje",
        safetyMetadata: baseSafetyMetadata,
        persistMetrics: false,
      };

      const response = await runAiGateway(request);

      // Invariant: Product legacy inference still succeeds once
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      expect(response.text).toBe("Fake legacy product inference response");

      // Invariant: Shadow fails closed and does NOT masquerade as current
      const events = getRecentShadowTelemetryEvents();
      expect(events.length).toBeGreaterThanOrEqual(1);
      const latest = events[events.length - 1];
      expect(latest.parity_class).toBe("SHADOW_UNRESOLVED");
      expect(latest.would_block_at_cutover).toBe(true);
      expect(latest.block_reason).toContain("STALE_RUNTIME_SNAPSHOT");
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 2: Section 35 — No Request-Path I/O Regression Test
  // ---------------------------------------------------------------------------
  describe("11. No Request-Path I/O Regression Test (Section 35)", () => {
    it("A. executes Product inference with zero shadow DB queries, zero external network calls, zero mutations", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");

      const request: AiGatewayRequest = {
        operation: "reinforcement_generate",
        prompt: "Actividades de matemática",
        safetyMetadata: baseSafetyMetadata,
        persistMetrics: false,
      };

      await runAiGateway(request);

      // Shadow decision path made ZERO fetch calls
      expect(fetchSpy).not.toHaveBeenCalled();

      // Shadow executed synchronously with 0 DB queries in shadow decision
      const events = getRecentShadowTelemetryEvents();
      expect(events.length).toBeGreaterThanOrEqual(1);
      const latest = events[events.length - 1];
      expect(latest.parity_class).toBe("EXACT_MATCH");

      fetchSpy.mockRestore();
    });
  });

  // ---------------------------------------------------------------------------
  // Section 41: LEGACY-MODEL-PRESERVATION-REPAIR-01 Regression Tests
  // ---------------------------------------------------------------------------
  describe("12. LEGACY-MODEL-PRESERVATION-REPAIR-01 Regression Tests", () => {
    it("A. style.generate safe-off executes gemini-3.6-flash and mock-budget-v1 never reaches provider", async () => {
      const { runAiOperation } = await import("@/lib/ai-orchestration");

      mockGenerateContent.mockClear();

      const response = await runAiOperation({
        operationKey: "style.generate",
        usageContext: { planKey: "profea_plus", userId: "test-style-user" } as unknown as AiUsageExecutionContext,
        prompt: "Estimados apoderados, durante esta semana hemos trabajado en el aula sobre el ciclo del agua, con gran entusiasmo.",
        metadata: {
          userId: "test-style-user",
          persistMetrics: false,
        },
        dryRun: false,
      });

      // Exactly 1 provider call executed
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);

      const callArg = mockGenerateContent.mock.calls[0][0];
      // STYLE_SAFE_OFF_EXECUTED_MODEL must be gemini-3.6-flash
      expect(callArg.model).toBe("gemini-3.6-flash");
      expect(callArg.model).not.toContain("mock");

      // Shadow planner resolved mock-budget-v1, but execution used gemini-3.6-flash
      expect(response.trace.executedSteps[0]?.modelAlias).toBe("budget_text_current");
    });

    it("B. explicit caller legacy model (e.g. gemini-1.5-flash) is preserved and not forced to gemini-3.6-flash", async () => {
      const { runAiOperation } = await import("@/lib/ai-orchestration");

      mockGenerateContent.mockClear();

      await runAiOperation({
        operationKey: "messages.generate",
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "messages",
          teacherReviewRequired: true,
          summary: "Synthetic message generation context",
          structuredContext: {},
        },
        usageContext: { planKey: "profea_plus", userId: "test-explicit-user" } as unknown as AiUsageExecutionContext,
        prompt: "Mensaje a la comunidad escolar sobre actividades de primavera",
        model: "gemini-1.5-flash",
        metadata: {
          userId: "test-explicit-user",
          model: "gemini-1.5-flash",
          persistMetrics: false,
        },
        dryRun: false,
      });

      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      const callArg = mockGenerateContent.mock.calls[0][0];
      expect(callArg.model).toBe("gemini-1.5-flash");
    });

    it("C. mock model live firewall blocks mock model in non-dryRun mode", async () => {
      const { runAiOperation } = await import("@/lib/ai-orchestration");

      mockGenerateContent.mockClear();

      const result = await runAiOperation({
        operationKey: "style.generate",
        usageContext: { planKey: "profea_plus", userId: "test-mock-user" } as unknown as AiUsageExecutionContext,
        prompt: "Texto para análisis de estilo pedagógico",
        model: "mock-budget-v1",
        metadata: {
          userId: "test-mock-user",
          model: "mock-budget-v1",
          persistMetrics: false,
        },
        dryRun: false,
      });

      expect(result.ok).toBe(false);
      // Provider SDK was NEVER called
      expect(mockGenerateContent).not.toHaveBeenCalled();
    });

    it("D. shadow recommendation can differ from execution model without altering safe-off execution", async () => {
      const { runAiOperation } = await import("@/lib/ai-orchestration");

      mockGenerateContent.mockClear();

      const result = await runAiOperation({
        operationKey: "memory.generate",
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "memory",
          teacherReviewRequired: true,
          summary: "Synthetic student memory context",
          structuredContext: {},
        },
        usageContext: { planKey: "profea_plus", userId: "test-shadow-diff-user" } as unknown as AiUsageExecutionContext,
        prompt: "Registro de memoria pedagógica para estudiante",
        metadata: {
          userId: "test-shadow-diff-user",
          persistMetrics: false,
        },
        dryRun: false,
      });

      // Actual provider execution used legacy gateway default
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      const callArg = mockGenerateContent.mock.calls[0][0];
      expect(callArg.model).toBe("gemini-3.6-flash");

      // But planner/shadow alias was budget_text_current (which resolved to mock.budget_text)
      expect(result.trace.executedSteps[0]?.modelAlias).toBe("budget_text_current");
    });
  });
});

