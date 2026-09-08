/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Benchmark Gateway Execution Adapter Unit Tests
 *
 * Provider-Free / Mock-Only.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { BenchmarkGatewayAdapter } from "@/lib/ai-orchestrator-economics/benchmark/gateway-adapter";
import * as providerGatewayModule from "@/lib/ai/provider-gateway";
import type {
  BenchmarkCase,
  BenchmarkModelExecutionIdentity,
  BenchmarkGenerationParameters,
} from "@/lib/ai-orchestrator-economics/benchmark/types";

describe("AIORCH-ECO-P2: Gateway Execution Adapter Unit Tests", () => {
  let adapter: BenchmarkGatewayAdapter;

  const mockCandidate: BenchmarkModelExecutionIdentity = {
    candidateId: "11111111-1111-4111-8111-111111111111",
    registryVersionId: "22222222-2222-4222-8222-222222222222",
    provider: "google_gemini",
    providerModelId: "gemini-2.5-flash",
    providerRevision: "001",
    dispatchedAt: new Date().toISOString(),
  };

  const mockCase: BenchmarkCase = {
    caseId: "case-01-reinforcement",
    caseVersion: 1,
    routingDecisionKey: "reinforcement.generate:ahorro:generator",
    suiteId: "suite-test",
    suiteVersion: "1.0",
    difficulty: "STANDARD",
    taxonomyTag: "math-fractions",
    inputFixture: {
      prompt: "Genera 3 ejercicios de fracciones equivalentes.",
      systemInstruction: "Eres un profesor de matemáticas.",
    },
    deterministicAssertions: [],
    requiredCapabilities: ["textGeneration"],
  };

  const mockGenParams: BenchmarkGenerationParameters = {
    temperature: 0.1,
    maxOutputTokens: 2048,
  };

  beforeEach(() => {
    adapter = new BenchmarkGatewayAdapter();
    vi.restoreAllMocks();
  });

  it("1. Forwards exact provider model and revision with trafficClass = 'BENCHMARK'", async () => {
    const runAiGatewaySpy = vi
      .spyOn(providerGatewayModule, "runAiGateway")
      .mockResolvedValueOnce({
        text: '{"result": "success"}',
        provider: "gemini",
        model: "gemini-2.5-flash@001",
        operation: "reinforcement_generate",
        metrics: {
          estimatedInputTokens: 50,
          estimatedOutputTokens: 30,
          estimatedTotalTokens: 80,
          estimatedCostUsd: 0.0001,
          latencyMs: 120,
          blockedBeforeProvider: false,
          inputTokens: 50,
          outputTokens: 30,
        },
      });

    const output = await adapter.executeCase({
      caseItem: mockCase,
      candidate: mockCandidate,
      generationParams: mockGenParams,
      caseExecutionId: "exec-uuid-1234",
    });

    expect(runAiGatewaySpy).toHaveBeenCalledTimes(1);
    const passedRequest = runAiGatewaySpy.mock.calls[0][0];

    expect(passedRequest.model).toBe("gemini-2.5-flash@001");
    expect(passedRequest.trafficClass).toBe("BENCHMARK");
    expect(passedRequest.correlationId).toBe("exec-uuid-1234");
    expect(passedRequest.temperature).toBe(0.1);
    expect(passedRequest.maxOutputTokens).toBe(2048);
    expect(passedRequest.prompt).toBe("Genera 3 ejercicios de fracciones equivalentes.");

    expect(output.transportFailure).toBe(false);
    expect(output.outputText).toBe('{"result": "success"}');
    expect(output.rawParsedJson).toEqual({ result: "success" });
    expect(output.inputTokens).toBe(50);
    expect(output.outputTokens).toBe(30);
  });

  it("2. Handles floating alias (providerRevision is NULL) without fabricating revision", async () => {
    const floatingCandidate: BenchmarkModelExecutionIdentity = {
      ...mockCandidate,
      providerRevision: null,
    };

    const runAiGatewaySpy = vi
      .spyOn(providerGatewayModule, "runAiGateway")
      .mockResolvedValueOnce({
        text: "Floating model output",
        provider: "gemini",
        model: "gemini-2.5-flash",
        operation: "reinforcement_generate",
        metrics: {
          estimatedInputTokens: 20,
          estimatedOutputTokens: 10,
          estimatedTotalTokens: 30,
          estimatedCostUsd: 0.00005,
          latencyMs: 80,
          blockedBeforeProvider: false,
        },
      });

    await adapter.executeCase({
      caseItem: mockCase,
      candidate: floatingCandidate,
      generationParams: mockGenParams,
    });

    expect(runAiGatewaySpy).toHaveBeenCalledTimes(1);
    const passedRequest = runAiGatewaySpy.mock.calls[0][0];
    expect(passedRequest.model).toBe("gemini-2.5-flash");
  });

  it("3. Maps transport failure to transportFailure=true without fabricating pedagogical failure", async () => {
    vi.spyOn(providerGatewayModule, "runAiGateway").mockRejectedValueOnce(
      new Error("ETIMEDOUT: Provider network failure")
    );

    const output = await adapter.executeCase({
      caseItem: mockCase,
      candidate: mockCandidate,
      generationParams: mockGenParams,
    });

    expect(output.transportFailure).toBe(true);
    expect(output.failureReason).toContain("ETIMEDOUT");
    expect(output.outputText).toBe("");
    expect(output.rawParsedJson).toBeUndefined();
    expect(output.inputTokens).toBe(0);
    expect(output.outputTokens).toBe(0);
    expect(output.estimatedCostUsd).toBe(0);
  });

  it("4. Generates unique correlation ID when caseExecutionId is not explicitly provided", async () => {
    const runAiGatewaySpy = vi
      .spyOn(providerGatewayModule, "runAiGateway")
      .mockResolvedValueOnce({
        text: "ok",
        provider: "gemini",
        operation: "reinforcement_generate",
        metrics: {
          estimatedInputTokens: 10,
          estimatedOutputTokens: 5,
          estimatedTotalTokens: 15,
          estimatedCostUsd: 0.00001,
          latencyMs: 50,
          blockedBeforeProvider: false,
        },
      });

    await adapter.executeCase({
      caseItem: mockCase,
      candidate: mockCandidate,
      generationParams: mockGenParams,
    });

    expect(runAiGatewaySpy).toHaveBeenCalledTimes(1);
    const correlationId = runAiGatewaySpy.mock.calls[0][0].correlationId;
    expect(correlationId).toBeDefined();
    expect(typeof correlationId).toBe("string");
    expect(correlationId!.length).toBeGreaterThan(10);
  });

  it("5. (A) Operation requiring teacher review reaches gateway with required legitimate safety metadata", async () => {
    const runAiGatewaySpy = vi
      .spyOn(providerGatewayModule, "runAiGateway")
      .mockResolvedValueOnce({
        text: '{"status": "ok"}',
        provider: "gemini",
        operation: "reinforcement_generate",
        metrics: {
          estimatedInputTokens: 10,
          estimatedOutputTokens: 10,
          estimatedTotalTokens: 20,
          estimatedCostUsd: 0.0001,
          latencyMs: 100,
          blockedBeforeProvider: false,
        },
      });

    await adapter.executeCase({
      caseItem: mockCase,
      candidate: mockCandidate,
      generationParams: mockGenParams,
    });

    expect(runAiGatewaySpy).toHaveBeenCalledTimes(1);
    const req = runAiGatewaySpy.mock.calls[0][0];
    expect(req.safetyMetadata).toEqual({
      safeContextApplied: true,
      dataSafetyCheckApplied: true,
      teacherReviewRequired: true,
    });
  });

  it("6. (B) Adapter does NOT weaken provider gateway fail-closed behavior on transport error", async () => {
    vi.spyOn(providerGatewayModule, "runAiGateway").mockRejectedValueOnce(
      new Error("Gateway fail-closed safety block")
    );

    const output = await adapter.executeCase({
      caseItem: mockCase,
      candidate: mockCandidate,
      generationParams: mockGenParams,
    });

    expect(output.transportFailure).toBe(true);
    expect(output.failureReason).toContain("Gateway fail-closed safety block");
    expect(output.outputText).toBe("");
  });

  it("7. (C) BENCHMARK traffic remains strictly BENCHMARK traffic class", async () => {
    const runAiGatewaySpy = vi
      .spyOn(providerGatewayModule, "runAiGateway")
      .mockResolvedValueOnce({
        text: '{"ok": true}',
        provider: "gemini",
        operation: "question_bank_generate",
        metrics: {
          estimatedInputTokens: 10,
          estimatedOutputTokens: 10,
          estimatedTotalTokens: 20,
          estimatedCostUsd: 0.0001,
          latencyMs: 100,
          blockedBeforeProvider: false,
        },
      });

    const nonSensitiveCase: BenchmarkCase = {
      ...mockCase,
      caseId: "case-02-qb",
      routingDecisionKey: "question_bank.generate:standard:generator",
    };

    await adapter.executeCase({
      caseItem: nonSensitiveCase,
      candidate: mockCandidate,
      generationParams: mockGenParams,
    });

    expect(runAiGatewaySpy).toHaveBeenCalledTimes(1);
    expect(runAiGatewaySpy.mock.calls[0][0].trafficClass).toBe("BENCHMARK");
  });

  it("8. (D) No Product routing assignment is required for benchmark execution", async () => {
    const runAiGatewaySpy = vi
      .spyOn(providerGatewayModule, "runAiGateway")
      .mockResolvedValueOnce({
        text: "ok",
        provider: "gemini",
        operation: "monthly_planning_analyze",
        metrics: {
          estimatedInputTokens: 5,
          estimatedOutputTokens: 5,
          estimatedTotalTokens: 10,
          estimatedCostUsd: 0.00005,
          latencyMs: 50,
          blockedBeforeProvider: false,
        },
      });

    const mpCase: BenchmarkCase = {
      ...mockCase,
      caseId: "case-03-mp",
      routingDecisionKey: "monthly_planning.analyze_document:ahorro:generator",
    };

    const output = await adapter.executeCase({
      caseItem: mpCase,
      candidate: mockCandidate,
      generationParams: mockGenParams,
    });

    expect(output.transportFailure).toBe(false);
    expect(runAiGatewaySpy).toHaveBeenCalledTimes(1);
  });

  it("9. (E) Non-sensitive benchmark operations preserve valid safety metadata structure", async () => {
    const runAiGatewaySpy = vi
      .spyOn(providerGatewayModule, "runAiGateway")
      .mockResolvedValueOnce({
        text: '{"data": 1}',
        provider: "gemini",
        operation: "question_bank_generate",
        metrics: {
          estimatedInputTokens: 10,
          estimatedOutputTokens: 10,
          estimatedTotalTokens: 20,
          estimatedCostUsd: 0.0001,
          latencyMs: 80,
          blockedBeforeProvider: false,
        },
      });

    const qbCase: BenchmarkCase = {
      ...mockCase,
      caseId: "case-04-qb",
      routingDecisionKey: "question_bank.generate:standard:generator",
    };

    await adapter.executeCase({
      caseItem: qbCase,
      candidate: mockCandidate,
      generationParams: mockGenParams,
    });

    expect(runAiGatewaySpy.mock.calls[0][0].safetyMetadata?.safeContextApplied).toBe(true);
    expect(runAiGatewaySpy.mock.calls[0][0].safetyMetadata?.dataSafetyCheckApplied).toBe(true);
    expect(runAiGatewaySpy.mock.calls[0][0].safetyMetadata?.teacherReviewRequired).toBe(false);
  });

  it("10. (F) Preserves raw error message when gateway rejects request", async () => {
    vi.spyOn(providerGatewayModule, "runAiGateway").mockRejectedValueOnce(
      new Error("AI safety metadata is required for sensitive operation: reinforcement_generate")
    );

    const output = await adapter.executeCase({
      caseItem: mockCase,
      candidate: mockCandidate,
      generationParams: mockGenParams,
    });

    expect(output.transportFailure).toBe(true);
    expect(output.failureReason).toBe("AI safety metadata is required for sensitive operation: reinforcement_generate");
  });

  it("11. (Policy V2) Omits temperature when not specified in generation parameters", async () => {
    const runAiGatewaySpy = vi
      .spyOn(providerGatewayModule, "runAiGateway")
      .mockResolvedValueOnce({
        text: '{"result": "ok"}',
        provider: "gemini",
        operation: "question_bank_generate",
        metrics: {
          estimatedInputTokens: 10,
          estimatedOutputTokens: 10,
          estimatedTotalTokens: 20,
          estimatedCostUsd: 0.0001,
          latencyMs: 100,
          blockedBeforeProvider: false,
        },
      });

    const paramsWithoutTemp: BenchmarkGenerationParameters = {
      maxOutputTokens: 4096,
    };

    await adapter.executeCase({
      caseItem: mockCase,
      candidate: mockCandidate,
      generationParams: paramsWithoutTemp,
    });

    expect(runAiGatewaySpy).toHaveBeenCalledTimes(1);
    const passedReq = runAiGatewaySpy.mock.calls[0][0];
    expect(passedReq.temperature).toBeUndefined();
  });
});
