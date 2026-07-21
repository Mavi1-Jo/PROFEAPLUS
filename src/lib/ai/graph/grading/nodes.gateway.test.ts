import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { evaluatorNode, reviewerNode, correctorNode, finalMasterNode } from "./nodes";
import { runAiGateway, type AiGatewayResponse } from "../../provider-gateway";
import { GradingStateAnnotation } from "./state";

function makeMockAiGatewayResponse(text: string): AiGatewayResponse {
  return {
    text,
    provider: "gemini",
    operation: "grading_feedback",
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

vi.mock("../../provider-gateway", () => ({
  runAiGateway: vi.fn(),
}));

describe("Grading Nodes Gateway Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Regression Checks", () => {
    it("does not contain bypass patterns in nodes.ts", () => {
      const nodesContent = readFileSync(join(__dirname, "nodes.ts"), "utf-8");

      const forbiddenPatterns = [
        "@google/genai",
        "@google/generative-ai",
        "GoogleGenAI",
        "GoogleGenerativeAI",
        "GEMINI_API_KEY",
        "GOOGLE_API_KEY",
        "getGenerativeModel",
        "generateContent(",
        "models.generateContent"
      ];

      for (const pattern of forbiddenPatterns) {
        expect(nodesContent).not.toContain(pattern);
      }

      expect(nodesContent).toContain("runAiGateway");
    });
  });

  describe("evaluatorNode", () => {
    it("calls runAiGateway exactly once with grading_feedback and parses result", async () => {
      const mockDraft = { suggested_grade: "6.0", justification: "Good", strengths: ["a", "b"], improvements: ["c", "d"], feedback_for_student: "Well done" };
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse(JSON.stringify(mockDraft)));

      const state = { title: "Test", rubricCriteria: [], studentResponse: "My response", files: [] };
      const result = await evaluatorNode(state as unknown as typeof GradingStateAnnotation.State);

      expect(runAiGateway).toHaveBeenCalledTimes(1);
      expect(runAiGateway).toHaveBeenCalledWith(expect.objectContaining({
        operation: "grading_feedback",
        prompt: expect.stringContaining("EVALUACIÓN: \"Test\""),
      }));
      expect(result.draftEvaluation).toEqual(mockDraft);
    });

    it("converts single image properly and strips prefix", async () => {
      const mockDraft = { suggested_grade: "6.0", justification: "Good", strengths: ["a", "b"], improvements: ["c", "d"], feedback_for_student: "Well done" };
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse(JSON.stringify(mockDraft)));

      const state = { title: "Test", files: [{ type: "image/png", base64: "data:image/png;base64,aGVsbG8=" }] };
      await evaluatorNode(state as unknown as typeof GradingStateAnnotation.State);

      expect(runAiGateway).toHaveBeenCalledWith(expect.objectContaining({
        content: [
          { type: "image", mimeType: "image/png", data: "aGVsbG8=" }
        ]
      }));
    });

    it("maintains multiple image order", async () => {
      const mockDraft = { suggested_grade: "6.0", justification: "Good", strengths: ["a", "b"], improvements: ["c", "d"], feedback_for_student: "Well done" };
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse(JSON.stringify(mockDraft)));

      const state = { title: "Test", files: [
        { type: "image/jpeg", base64: "aW1hZ2Ux" },
        { type: "image/png", base64: "data:image/png;base64,aGVsbG8=" }
      ] };
      await evaluatorNode(state as unknown as typeof GradingStateAnnotation.State);

      expect(runAiGateway).toHaveBeenCalledWith(expect.objectContaining({
        content: [
          { type: "image", mimeType: "image/jpeg", data: "aW1hZ2Ux" },
          { type: "image", mimeType: "image/png", data: "aGVsbG8=" }
        ]
      }));
    });

    it("rejects malformed data url before calling gateway", async () => {
      const state = { title: "Test", files: [{ type: "image/png", base64: "data:image/png;base64" }] }; // missing comma and content

      await expect(evaluatorNode(state as unknown as typeof GradingStateAnnotation.State)).rejects.toThrowError("Invalid or malformed data URL");
      expect(runAiGateway).not.toHaveBeenCalled();
    });

    it("propagates gateway errors without fallback", async () => {
      vi.mocked(runAiGateway).mockRejectedValueOnce(new Error("Gateway Error"));

      const state = { title: "Test", files: [] };
      await expect(evaluatorNode(state as unknown as typeof GradingStateAnnotation.State)).rejects.toThrowError("Gateway Error");
      expect(runAiGateway).toHaveBeenCalledTimes(1);
    });
  });

  describe("Structured Output and Validation", () => {
    it("accepts valid JSON matching the schema and returns correctly", async () => {
      const validDraft = {
        suggested_grade: "6.0",
        justification: "Buen trabajo",
        strengths: ["s1", "s2"],
        improvements: ["i1", "i2"],
        feedback_for_student: "Sigue así"
      };
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse(JSON.stringify(validDraft)));

      const state = { title: "Test", rubricCriteria: [], studentResponse: "Resp", files: [] };
      const result = await evaluatorNode(state as unknown as typeof GradingStateAnnotation.State);

      expect(result.draftEvaluation).toEqual(validDraft);
      const callArgs = vi.mocked(runAiGateway).mock.calls[0][0];
      expect(callArgs.operation).toBe("grading_feedback");
      expect(callArgs.responseSchema).toBeDefined();
    });

    it("rejects malformed JSON", async () => {
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse("```json\n{\"suggested_grade\":\"6.0\"}\n```"));

      const state = { title: "Test", rubricCriteria: [], studentResponse: "Resp", files: [] };
      await expect(evaluatorNode(state as unknown as typeof GradingStateAnnotation.State)).rejects.toThrowError(/Response is not valid JSON/);
    });

    it("rejects valid JSON but incomplete structure", async () => {
      const incompleteDraft = {
        suggested_grade: "6.0"
      };
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse(JSON.stringify(incompleteDraft)));

      const state = { title: "Test", rubricCriteria: [], studentResponse: "Resp", files: [] };
      await expect(evaluatorNode(state as unknown as typeof GradingStateAnnotation.State)).rejects.toThrowError();
    });

    it("rejects JSON with wrong types", async () => {
      const wrongTypesDraft = {
        suggested_grade: 6, // Should be string
        justification: "Bien",
        strengths: "texto", // Should be array
        improvements: [],
        feedback_for_student: "Bien"
      };
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse(JSON.stringify(wrongTypesDraft)));

      const state = { title: "Test", rubricCriteria: [], studentResponse: "Resp", files: [] };
      await expect(evaluatorNode(state as unknown as typeof GradingStateAnnotation.State)).rejects.toThrowError();
    });

    it("rejects invalid review status", async () => {
      const invalidReview = {
        status: "MAS O MENOS", // Not BIEN or MAL
        feedback: "Algo"
      };
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse(JSON.stringify(invalidReview)));

      await expect(reviewerNode({ draftEvaluation: {} } as unknown as typeof GradingStateAnnotation.State)).rejects.toThrowError();
    });

    it("ensures all nodes send operation=grading_feedback and schema exactly once", async () => {
      const validDraft = {
        suggested_grade: "6.0",
        justification: "Bien",
        strengths: ["a", "b"],
        improvements: ["c", "d"],
        feedback_for_student: "Bien"
      };
      const validReview = { status: "BIEN", feedback: "OK" };

      // evaluatorNode
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse(JSON.stringify(validDraft)));
      await evaluatorNode({ title: "Test", rubricCriteria: [], studentResponse: "Resp", files: [] } as unknown as typeof GradingStateAnnotation.State);
      expect(vi.mocked(runAiGateway)).toHaveBeenCalledTimes(1);
      let callArgs = vi.mocked(runAiGateway).mock.calls[0][0];
      expect(callArgs.operation).toBe("grading_feedback");
      expect(callArgs.responseSchema).toBeDefined();
      vi.clearAllMocks();

      // reviewerNode
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse(JSON.stringify(validReview)));
      await reviewerNode({ draftEvaluation: {} } as unknown as typeof GradingStateAnnotation.State);
      expect(vi.mocked(runAiGateway)).toHaveBeenCalledTimes(1);
      callArgs = vi.mocked(runAiGateway).mock.calls[0][0];
      expect(callArgs.operation).toBe("grading_feedback");
      expect(callArgs.responseSchema).toBeDefined();
      vi.clearAllMocks();

      // correctorNode
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse(JSON.stringify(validDraft)));
      await correctorNode({ draftEvaluation: {}, revisorFeedback: "fix" } as unknown as typeof GradingStateAnnotation.State);
      expect(vi.mocked(runAiGateway)).toHaveBeenCalledTimes(1);
      callArgs = vi.mocked(runAiGateway).mock.calls[0][0];
      expect(callArgs.operation).toBe("grading_feedback");
      expect(callArgs.responseSchema).toBeDefined();
      vi.clearAllMocks();

      // finalMasterNode
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse(JSON.stringify(validDraft)));
      await finalMasterNode({ draftEvaluation: {} } as unknown as typeof GradingStateAnnotation.State);
      expect(vi.mocked(runAiGateway)).toHaveBeenCalledTimes(1);
      callArgs = vi.mocked(runAiGateway).mock.calls[0][0];
      expect(callArgs.operation).toBe("grading_feedback");
      expect(callArgs.responseSchema).toBeDefined();
    });
  });

  describe("Other Nodes", () => {
    it("reviewerNode uses runAiGateway", async () => {
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse('{"status":"BIEN","feedback":"Good"}'));
      const result = await reviewerNode({ draftEvaluation: {} } as unknown as typeof GradingStateAnnotation.State);
      expect(runAiGateway).toHaveBeenCalledTimes(1);
      expect(result.revisorStatus).toBe("BIEN");
    });

    it("correctorNode uses runAiGateway", async () => {
      const mockDraft = { suggested_grade: "6.0", justification: "Good", strengths: ["a", "b"], improvements: ["c", "d"], feedback_for_student: "Well done" };
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse(JSON.stringify(mockDraft)));
      const result = await correctorNode({ draftEvaluation: {}, revisorFeedback: "fix this" } as unknown as typeof GradingStateAnnotation.State);
      expect(runAiGateway).toHaveBeenCalledTimes(1);
      expect(result.draftEvaluation).toBeDefined();
    });

    it("finalMasterNode uses runAiGateway", async () => {
      const mockDraft = { suggested_grade: "6.0", justification: "Good", strengths: ["a", "b"], improvements: ["c", "d"], feedback_for_student: "Well done" };
      vi.mocked(runAiGateway).mockResolvedValueOnce(makeMockAiGatewayResponse(JSON.stringify(mockDraft)));
      const result = await finalMasterNode({ draftEvaluation: {} } as unknown as typeof GradingStateAnnotation.State);
      expect(runAiGateway).toHaveBeenCalledTimes(1);
      expect(result.draftEvaluation).toBeDefined();
    });
  });
});
