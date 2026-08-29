import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { redactorNode, reviewerNode, correctorNode, finalMasterNode } from "./nodes";
import { runGuardedAiGateway } from "@/lib/ai-orchestration/aulaguard";
import type { AiGatewayResponse, AiGatewayJsonSchema } from "@/lib/ai/provider-gateway";


function makeMockAiGatewayResponse(text: string): AiGatewayResponse {
  return {
    text,
    provider: "gemini",
    operation: "report_generate",
    metrics: {
      estimatedInputTokens: 0,
      estimatedOutputTokens: 0,
      estimatedTotalTokens: 0,
      estimatedCostUsd: 0,
      latencyMs: 100,
      blockedBeforeProvider: false,
    },
  };
}

vi.mock("@/lib/ai-orchestration/aulaguard", () => ({
  runGuardedAiGateway: vi.fn(),
}));

describe("Report Graph Nodes - Gateway Integration", () => {
  const dummyUserId = "user_123";
  const dummySafetyMetadata = {
    safeContextApplied: true,
    dataSafetyCheckApplied: true,
    teacherReviewRequired: true,
    blockedBeforeProvider: false,
  };
  const validConfig = {
    configurable: {
      userId: dummyUserId,
      reportSafetyMetadata: dummySafetyMetadata,
    },
  };

  const dummyState = {
    docType: "informe_semestral",
    docTypeLabel: "Informe semestral",
    courseName: "1B",
    courseLevel: "Basica",
    studentInfo: "Juanito",
    styleInstructions: "Tono formal.",
    context: "",
    draftReport: { body: "Borrador inicial" },
    revisorStatus: null,
    revisorFeedback: "",
    humanFeedback: "",
    iterationCount: 0,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Static Analysis", () => {
    it("should not contain any direct Google Generative AI imports or usages", () => {
      const fileContent = readFileSync(join(__dirname, "nodes.ts"), "utf-8");
      expect(fileContent).not.toMatch(/@langchain\/google-genai/);
      expect(fileContent).not.toMatch(/@google\/genai/);
      expect(fileContent).not.toMatch(/ChatGoogleGenerativeAI/);
      expect(fileContent).not.toMatch(/GoogleGenerativeAI/);
      expect(fileContent).not.toMatch(/GEMINI_API_KEY/);
      expect(fileContent).not.toMatch(/withStructuredOutput/);
      expect(fileContent).not.toMatch(/\.invoke\(/);
    });
  });

  describe("RunnableConfig Validation", () => {
    it("should reject if userId is missing", async () => {
      const invalidConfig = { configurable: { reportSafetyMetadata: dummySafetyMetadata } };
      await expect(redactorNode(dummyState, invalidConfig as unknown as Record<string, unknown>)).rejects.toThrow(/userId/);
    });

    it("should reject if safety metadata is missing", async () => {
      const invalidConfig = { configurable: { userId: dummyUserId } };
      await expect(redactorNode(dummyState, invalidConfig as unknown as Record<string, unknown>)).rejects.toThrow(/reportSafetyMetadata/);
    });

    it("should reject if safety flags are false", async () => {
      const invalidConfig = {
        configurable: {
          userId: dummyUserId,
          reportSafetyMetadata: { ...dummySafetyMetadata, safeContextApplied: false },
        },
      };
      await expect(redactorNode(dummyState, invalidConfig)).rejects.toThrow(/safety flags/);
    });

    it("should reject if blockedBeforeProvider is true", async () => {
      const invalidConfig = {
        configurable: {
          userId: dummyUserId,
          reportSafetyMetadata: { ...dummySafetyMetadata, blockedBeforeProvider: true },
        },
      };
      await expect(redactorNode(dummyState, invalidConfig)).rejects.toThrow(/blocked/);
    });
  });

  describe("Gateway Calls and Schema Translation", () => {
    it("redactorNode uses gateway with correct schema and parameters", async () => {
      vi.mocked(runGuardedAiGateway).mockResolvedValue(
        makeMockAiGatewayResponse(JSON.stringify({ body: "Nuevo reporte" }))
      );

      const result = await redactorNode(dummyState, validConfig);

      expect(runGuardedAiGateway).toHaveBeenCalledTimes(1);
      const callArgs = vi.mocked(runGuardedAiGateway).mock.calls[0][0];

      expect(callArgs.operation).toBe("report_generate");
      expect(callArgs.userId).toBe(dummyUserId);
      expect(callArgs.safetyMetadata).toEqual(dummySafetyMetadata);
      expect(callArgs.model).toBe("gemini-3.7-flash");
      expect(callArgs.temperature).toBe(0.7);
      expect(callArgs.persistMetrics).toBeUndefined();
      expect(callArgs.responseSchema).toEqual({
        type: "OBJECT",
        properties: {
          body: { type: "STRING", description: "El texto completo del informe pedagógico (2-4 párrafos, sin encabezados)" },
        },
        required: ["body"],
      });

      expect(result.draftReport?.body).toBe("Nuevo reporte");
    });

    it("reviewerNode uses gateway with review schema", async () => {
      vi.mocked(runGuardedAiGateway).mockResolvedValue(
        makeMockAiGatewayResponse(JSON.stringify({ status: "BIEN", feedback: "Todo correcto" }))
      );

      const result = await reviewerNode(dummyState, validConfig);

      expect(runGuardedAiGateway).toHaveBeenCalledTimes(1);
      const callArgs = vi.mocked(runGuardedAiGateway).mock.calls[0][0];

      expect(callArgs.operation).toBe("report_generate");
      expect((callArgs.responseSchema as Extract<AiGatewayJsonSchema, { type: "OBJECT" | "object" }>)?.properties).toHaveProperty("status");
      expect(result.revisorStatus).toBe("BIEN");
      expect(result.revisorFeedback).toBe("Todo correcto");
    });

    it("correctorNode uses gateway with report schema", async () => {
      vi.mocked(runGuardedAiGateway).mockResolvedValue(
        makeMockAiGatewayResponse(JSON.stringify({ body: "Corregido" }))
      );

      const stateWithFeedback = { ...dummyState, humanFeedback: "Mejoralo" };
      const result = await correctorNode(stateWithFeedback, validConfig);

      expect(runGuardedAiGateway).toHaveBeenCalledTimes(1);
      const callArgs = vi.mocked(runGuardedAiGateway).mock.calls[0][0];

      expect(callArgs.operation).toBe("report_generate");
      expect(result.draftReport?.body).toBe("Corregido");
      expect(result.iterationCount).toBe(1);
    });

    it("finalMasterNode uses gateway with report schema", async () => {
      vi.mocked(runGuardedAiGateway).mockResolvedValue(
        makeMockAiGatewayResponse(JSON.stringify({ body: "Finalizado" }))
      );

      const result = await finalMasterNode(dummyState, validConfig);

      expect(runGuardedAiGateway).toHaveBeenCalledTimes(1);
      const callArgs = vi.mocked(runGuardedAiGateway).mock.calls[0][0];

      expect(callArgs.operation).toBe("report_generate");
      expect(result.draftReport?.body).toBe("Finalizado");
    });
  });

  describe("Zod Runtime Validation", () => {
    it("should reject malformed JSON", async () => {
      vi.mocked(runGuardedAiGateway).mockResolvedValue(
        makeMockAiGatewayResponse("{ malformed json")
      );
      await expect(redactorNode(dummyState, validConfig)).rejects.toThrow();
    });

    it("should reject incomplete JSON (missing body)", async () => {
      vi.mocked(runGuardedAiGateway).mockResolvedValue(
        makeMockAiGatewayResponse(JSON.stringify({ notBody: "algo" }))
      );
      await expect(redactorNode(dummyState, validConfig)).rejects.toThrow(/body/);
    });

    it("should reject wrong types", async () => {
      vi.mocked(runGuardedAiGateway).mockResolvedValue(
        makeMockAiGatewayResponse(JSON.stringify({ body: 123 }))
      );
      await expect(redactorNode(dummyState, validConfig)).rejects.toThrow();
    });

    it("should reject invalid review status", async () => {
      vi.mocked(runGuardedAiGateway).mockResolvedValue(
        makeMockAiGatewayResponse(JSON.stringify({ status: "REGULAR", feedback: "..." }))
      );
      await expect(reviewerNode(dummyState, validConfig)).rejects.toThrow();
    });
  });

  describe("Error Propagation", () => {
    it("should propagate gateway error without retry", async () => {
      vi.mocked(runGuardedAiGateway).mockRejectedValue(new Error("Gateway Timeout"));
      await expect(redactorNode(dummyState, validConfig)).rejects.toThrow("Gateway Timeout");
      expect(runGuardedAiGateway).toHaveBeenCalledTimes(1);
    });
  });
});
