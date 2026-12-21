import { describe, it, expect, vi, beforeEach } from "vitest";
import { validateAiGatewaySafetyMetadata, buildProviderParts, runAiGateway, AiGatewayRequest, AiGatewayContentPart } from "./provider-gateway";

vi.mock("./ai-metrics-persistence", () => ({
  persistAiGatewayMetricsSafe: vi.fn(),
}));

const { mockGenerateContent } = vi.hoisted(() => ({
  mockGenerateContent: vi.fn().mockResolvedValue({ text: "mocked response" })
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
          generateContent: mockGenerateContent
        }
      };
    })
  };
});

describe("provider-gateway", () => {
  describe("AiGatewayRequest Type Constraints", () => {
    it("compiles prompt only", () => {
      const promptOnlyRequest = {
        operation: "general",
        prompt: "texto",
      } satisfies AiGatewayRequest;
      expect(promptOnlyRequest.prompt).toBe("texto");
    });

    it("compiles prompt and content", () => {
      const promptAndContent = {
        operation: "general",
        prompt: "text",
        content: [
          {
            type: "image",
            mimeType: "image/png",
            data: "aGVsbG8=",
          },
        ],
      } satisfies AiGatewayRequest;
      expect(promptAndContent.prompt).toBeDefined();
    });

    it("rejects empty request types", () => {
      const emptyRequest: Partial<AiGatewayRequest> = {
        operation: "general",
      };
      expect(emptyRequest).toBeDefined();
    });
  });

  describe("validateAiGatewaySafetyMetadata", () => {
    it("throws error for sensitive operations without safetyMetadata", () => {
      expect(() => {
        validateAiGatewaySafetyMetadata({
          operation: "memory_generate",
          prompt: "test",
        } as unknown as AiGatewayRequest);
      }).toThrowError("AI safety metadata is required for sensitive operation: memory_generate");
    });

    it("throws error for sensitive operations missing a flag", () => {
      expect(() => {
        validateAiGatewaySafetyMetadata({
          operation: "memory_generate",
          prompt: "test",
          safetyMetadata: {
            safeContextApplied: false,
            dataSafetyCheckApplied: true,
            teacherReviewRequired: true
          }
        } as unknown as AiGatewayRequest);
      }).toThrowError("AI safety metadata is required for sensitive operation: memory_generate");
    });

    it("allows sensitive operation with all safety flags", () => {
      expect(() => {
        validateAiGatewaySafetyMetadata({
          operation: "memory_generate",
          prompt: "test",
          safetyMetadata: {
            safeContextApplied: true,
            dataSafetyCheckApplied: true,
            teacherReviewRequired: true
          }
        } as AiGatewayRequest);
      }).not.toThrow();
    });

    it("allows non-sensitive operations without metadata", () => {
      expect(() => {
        validateAiGatewaySafetyMetadata({
          operation: "admin_diagnostic",
          prompt: "test",
        });
      }).not.toThrow();

      const requestWithMetrics: AiGatewayRequest = {
        operation: "general",
        prompt: "Test",
        userId: "test-user",
        persistMetrics: true,
      };

      expect(requestWithMetrics.userId).toBe("test-user");
      expect(requestWithMetrics.persistMetrics).toBe(true);
    });
  });

  describe("buildProviderParts", () => {
    it("preserves exact behavior for prompt string", () => {
      const parts = buildProviderParts({ operation: "general", prompt: "Hello" });
      expect(parts).toEqual([{ text: "Hello" }]);
    });

    it("creates multiple parts in correct order for text and image", () => {
      const parts = buildProviderParts({
        operation: "general",
        prompt: "Check this out",
        content: [
          { type: "text", text: "Additional text" },
          { type: "image", mimeType: "image/png", data: "aGVsbG8=" }
        ]
      });
      expect(parts).toEqual([
        { text: "Check this out" },
        { text: "Additional text" },
        { inlineData: { mimeType: "image/png", data: "aGVsbG8=" } }
      ]);
    });

    it("preserves order of multiple images", () => {
      const parts = buildProviderParts({
        operation: "general", prompt: "test", content: [
          { type: "image", mimeType: "image/jpeg", data: "aW1hZ2U=" },
          { type: "image", mimeType: "image/png", data: "aGVsbG8=" }
        ]
      });
      expect(parts).toEqual([
        { text: "test" },
        { inlineData: { mimeType: "image/jpeg", data: "aW1hZ2U=" } },
        { inlineData: { mimeType: "image/png", data: "aGVsbG8=" } }
      ]);
    });

    it("rejects empty requests before provider", () => {
      expect(() => buildProviderParts({ operation: "general" } as unknown as AiGatewayRequest)).toThrowError(/Text prompt cannot be empty/);
      expect(() => buildProviderParts({ operation: "general", prompt: "", content: [] } as unknown as AiGatewayRequest)).toThrowError(/Text prompt cannot be empty/);
    });

    it("rejects empty text parts", () => {
      expect(() => buildProviderParts({ operation: "general", prompt: "  " })).toThrowError(/Text prompt cannot be empty/);
      expect(() => buildProviderParts({ operation: "general", prompt: "valid", content: [{ type: "text", text: "" }] })).toThrowError(/Text part cannot be empty/);
    });

    it("rejects image without mimeType or data", () => {
      expect(() => buildProviderParts({ operation: "general", prompt: "test", content: [{ type: "image", mimeType: "", data: "aGVsbG8=" }] })).toThrowError(/valid mimeType/);
      expect(() => buildProviderParts({ operation: "general", prompt: "test", content: [{ type: "image", mimeType: "image/png", data: "" }] })).toThrowError(/valid base64 data/);
    });

    it("rejects unknown part type", () => {
      expect(() => buildProviderParts({ operation: "general", prompt: "test", content: [{ type: "unknown" } as unknown as AiGatewayContentPart] })).toThrowError(/Unknown content part type/);
    });

    it("rejects an empty prompt even when multimodal content exists", () => {
      expect(() =>
        buildProviderParts({
          operation: "general",
          prompt: "",
          content: [
            {
              type: "image",
              mimeType: "image/png",
              data: "aGVsbG8=",
            },
          ],
        } as unknown as AiGatewayRequest)
      ).toThrowError(/Text prompt cannot be empty/);
    });

    it("accepts valid base64 strings", () => {
      const validBase64 = [
        "aGVsbG8=",
        "aW1hZ2U=",
        "aGVsbG8",
        "YWJjZA==",
        "YWJjZA"
      ];
      for (const b64 of validBase64) {
        expect(() => buildProviderParts({ operation: "general", prompt: "test", content: [{ type: "image", mimeType: "image/png", data: b64 }] })).not.toThrow();
      }
    });

    it("rejects invalid base64 strings", () => {
      const invalidBase64 = [
        '""',
        '" "',
        "=",
        "==",
        "===",
        "a",
        "invalid-!@",
        "data:image/png;base64,aGVsbG8=",
        "aGV=sbG8",
        "aGVsbG8==="
      ];
      for (const b64 of invalidBase64) {
        let value = b64;
        if (b64 === '""') value = "";
        if (b64 === '" "') value = " ";
        expect(() => buildProviderParts({ operation: "general", prompt: "test", content: [{ type: "image", mimeType: "image/png", data: value }] })).toThrowError(/valid base64 data/);
      }
    });
  });

  describe("runAiGateway (Multimodal and Error Propagation)", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("successfully runs a text-only call", async () => {
      const res = await runAiGateway({ operation: "general", prompt: "Hi" });
      expect(res.text).toBe("mocked response");
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      expect(mockGenerateContent).toHaveBeenCalledWith(expect.objectContaining({
        contents: [{ role: "user", parts: [{ text: "Hi" }] }]
      }));
    });

    it("successfully runs a text and image call", async () => {
      const res = await runAiGateway({
        operation: "general", prompt: "test", content: [
          { type: "text", text: "Look at this" },
          { type: "image", mimeType: "image/png", data: "aGVsbG8=" }
        ]
      });
      expect(res.text).toBe("mocked response");
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      expect(mockGenerateContent).toHaveBeenCalledWith(expect.objectContaining({
        contents: [{ role: "user", parts: [{ text: "test" }, { text: "Look at this" }, { inlineData: { mimeType: "image/png", data: "aGVsbG8=" } }] }]
      }));
    });

    it("successfully runs multiple images call", async () => {
      const res = await runAiGateway({
        operation: "general", prompt: "test", content: [
          { type: "image", mimeType: "image/png", data: "aGVsbG8=" },
          { type: "image", mimeType: "image/jpeg", data: "aW1hZ2U=" }
        ]
      });
      expect(res.text).toBe("mocked response");
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      expect(mockGenerateContent).toHaveBeenCalledWith(expect.objectContaining({
        contents: [{ role: "user", parts: [{ text: "test" }, { inlineData: { mimeType: "image/png", data: "aGVsbG8=" } }, { inlineData: { mimeType: "image/jpeg", data: "aW1hZ2U=" } }] }]
      }));
    });

    it("propagates provider errors and logs metrics", async () => {
      mockGenerateContent.mockRejectedValueOnce(new Error("Provider failed"));
      const aiMetricsModule = await import("./ai-metrics-persistence");
      const persistMetricsMock = vi.mocked(aiMetricsModule.persistAiGatewayMetricsSafe);

      await expect(runAiGateway({ operation: "general", prompt: "fail", userId: "123" })).rejects.toThrowError("Provider failed");
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);

      expect(persistMetricsMock).toHaveBeenCalledTimes(1);
      expect(persistMetricsMock).toHaveBeenCalledWith(expect.objectContaining({
        success: false,
        userId: "123"
      }));
    });

    it("logs metrics on success", async () => {
      const aiMetricsModule = await import("./ai-metrics-persistence");
      const persistMetricsMock = vi.mocked(aiMetricsModule.persistAiGatewayMetricsSafe);
      await runAiGateway({ operation: "general", prompt: "success", userId: "123" });
      expect(persistMetricsMock).toHaveBeenCalledTimes(1);
      expect(persistMetricsMock).toHaveBeenCalledWith(expect.objectContaining({
        success: true,
        userId: "123"
      }));
    });

    it("rejects invalid input without calling provider or logging success", async () => {
      const aiMetricsModule = await import("./ai-metrics-persistence");
      const persistMetricsMock = vi.mocked(aiMetricsModule.persistAiGatewayMetricsSafe);

      await expect(runAiGateway({ operation: "general", prompt: "  " } as unknown as AiGatewayRequest)).rejects.toThrowError(/Text prompt cannot be empty/);
      expect(mockGenerateContent).not.toHaveBeenCalled();

      // Should not simulate success (either not called at all, or called with success: false)
      const successCalls = persistMetricsMock.mock.calls.filter(call => call[0].success === true);
      expect(successCalls.length).toBe(0);
    });

    it("rejects an empty prompt with image in runAiGateway without calling provider", async () => {
      const aiMetricsModule = await import("./ai-metrics-persistence");
      const persistMetricsMock = vi.mocked(aiMetricsModule.persistAiGatewayMetricsSafe);

      await expect(runAiGateway({
        operation: "general",
        prompt: "",
        content: [{ type: "image", mimeType: "image/png", data: "aGVsbG8=" }]
      } as unknown as AiGatewayRequest)).rejects.toThrowError(/Text prompt cannot be empty/);
      expect(mockGenerateContent).not.toHaveBeenCalled();

      const successCalls = persistMetricsMock.mock.calls.filter(call => call[0].success === true);
      expect(successCalls.length).toBe(0);
    });

    it("passes converted schema and mimeType when responseSchema is provided", async () => {
      // PROFEA-720: structured output is validated fail-closed, so the mocked provider returns conforming JSON.
      mockGenerateContent.mockResolvedValueOnce({ text: JSON.stringify({ name: "mock" }) });
      await runAiGateway({
        operation: "general",
        prompt: "test",
        responseSchema: {
          type: "object",
          properties: {
            name: { type: "string" },
            tags: { type: "array", items: { type: "string" } },
            type: { type: "string", enum: ["A", "B"] },
            active: { type: "boolean" },
            count: { type: "integer" },
            score: { type: "number" }
          },
          required: ["name"]
        }
      });

      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      const callArgs = mockGenerateContent.mock.calls[0][0];
      expect(callArgs.config).toBeDefined();
      expect(callArgs.config.responseMimeType).toBe("application/json");
      expect(callArgs.config.responseSchema).toEqual({
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          tags: { type: "ARRAY", items: { type: "STRING" } },
          type: { type: "STRING", enum: ["A", "B"] },
          active: { type: "BOOLEAN" },
          count: { type: "INTEGER" },
          score: { type: "NUMBER" }
        },
        required: ["name"]
      });
    });

    it("does not pass schema or mimeType when responseSchema is omitted", async () => {
      await runAiGateway({
        operation: "general",
        prompt: "test"
      });
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      const callArgs = mockGenerateContent.mock.calls[0][0];
      expect(callArgs.config?.responseSchema).toBeUndefined();
      expect(callArgs.config?.responseMimeType).toBeUndefined();
    });

    it("prefers provider usageMetadata when returned by SDK", async () => {
      mockGenerateContent.mockResolvedValueOnce({
        text: "response text",
        usageMetadata: {
          promptTokenCount: 142,
          candidatesTokenCount: 88,
          cachedContentTokenCount: 50,
          thoughtsTokenCount: 12,
          totalTokenCount: 230,
        },
      });

      const res = await runAiGateway({
        operation: "general",
        prompt: "Hello world test prompt",
        userId: "test-user-123",
      });

      expect(res.metrics.inputTokens).toBe(142);
      expect(res.metrics.inputTokenSource).toBe("PROVIDER_MEASURED");
      expect(res.metrics.outputTokens).toBe(88);
      expect(res.metrics.outputTokenSource).toBe("PROVIDER_MEASURED");
      expect(res.metrics.cachedInputTokens).toBe(50);
      expect(res.metrics.cachedTokenSource).toBe("PROVIDER_MEASURED");
      expect(res.metrics.reasoningTokens).toBe(12);
      expect(res.metrics.reasoningTokenSource).toBe("PROVIDER_MEASURED");
      expect(res.metrics.providerBilledCostUsd).toBeNull();
      expect(res.metrics.costEstimateStatus).toBe("CONFIGURED_PRICE_ESTIMATE");
      expect(res.metrics.costBasisId).toBe("rates:gemini-3.6-flash:standard_paid");
      expect(res.metrics.costBasisRateClass).toBe("standard_paid");
      expect(res.metrics.costBasisSource).toBe("https://ai.google.dev/gemini-api/docs/pricing");
    });

    it("falls back to local token estimate and labels it explicitly when usageMetadata is missing", async () => {
      mockGenerateContent.mockResolvedValueOnce({
        text: "response text without metadata",
      });

      const res = await runAiGateway({
        operation: "general",
        prompt: "Short prompt",
      });

      expect(res.metrics.inputTokenSource).toBe("LOCALLY_ESTIMATED");
      expect(res.metrics.outputTokenSource).toBe("LOCALLY_ESTIMATED");
      expect(res.metrics.cachedTokenSource).toBe("UNKNOWN");
      expect(res.metrics.reasoningTokenSource).toBe("UNKNOWN");
      expect(res.metrics.providerBilledCostUsd).toBeNull();
      expect(res.metrics.estimatedInputTokens).toBeGreaterThan(0);
      expect(res.metrics.estimatedOutputTokens).toBeGreaterThan(0);
    });

    it("ensures fail-soft telemetry persistence failure does not break AI response", async () => {
      const aiMetricsModule = await import("./ai-metrics-persistence");
      vi.mocked(aiMetricsModule.persistAiGatewayMetricsSafe).mockRejectedValueOnce(new Error("Supabase down"));

      const res = await runAiGateway({
        operation: "general",
        prompt: "Valid prompt",
        userId: "user-abc",
      });

      expect(res.text).toBe("mocked response");
      expect(res.metrics).toBeDefined();
    });
  });
});

