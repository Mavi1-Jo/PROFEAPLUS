import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { evaluatorNode, reviewerNode, correctorNode, finalMasterNode } from "./nodes";
import { runAiGateway, validateAiGatewaySafetyMetadata, type AiGatewayResponse, type AiGatewayRequest } from "../../provider-gateway";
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

vi.mock("../../provider-gateway", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../provider-gateway")>();
  return {
    ...actual,
    runAiGateway: vi.fn(async (req: AiGatewayRequest) => {
      // Execute real safety validator before returning mock response
      actual.validateAiGatewaySafetyMetadata(req);
      return makeMockAiGatewayResponse(
        JSON.stringify({
          suggested_grade: "6.5",
          justification: "Buen trabajo",
          strengths: ["s1", "s2"],
          improvements: ["i1", "i2"],
          feedback_for_student: "Excelente",
          status: "BIEN",
          feedback: "Aprobado",
        })
      );
    }),
  };
});

describe("Grading Nodes Gateway Integration & Real Safety Validation", () => {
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

  describe("All 4 Grading Graph Nodes Safety Metadata Verification", () => {
    it("runs evaluatorNode, reviewerNode, correctorNode, and finalMasterNode through real safety validator", async () => {
      const state = {
        title: "Evaluación Diagnóstica",
        rubricCriteria: [],
        studentResponse: "Respuesta de prueba",
        draftEvaluation: {
          suggested_grade: "6.0",
          justification: "Justificación",
          strengths: ["Fortaleza 1", "Fortaleza 2"],
          improvements: ["Mejora 1", "Mejora 2"],
          feedback_for_student: "Retroalimentación",
        },
        revisorFeedback: "Feedback revisor",
        humanFeedback: "",
      } as unknown as typeof GradingStateAnnotation.State;

      // Execute all 4 nodes
      await evaluatorNode(state);
      await reviewerNode(state);
      await correctorNode(state);
      await finalMasterNode(state);

      expect(runAiGateway).toHaveBeenCalledTimes(4);

      const calls = vi.mocked(runAiGateway).mock.calls;
      let gradingFeedbackCount = 0;
      let withCompleteSafetyMetadataCount = 0;
      let missingSafetyMetadataCount = 0;
      let safeContextAppliedFalseCount = 0;
      let dataSafetyCheckAppliedFalseCount = 0;
      let teacherReviewRequiredFalseCount = 0;
      let realValidatorExecutionCount = 0;
      let realValidatorFailureCount = 0;

      for (const [req] of calls) {
        if (req.operation === "grading_feedback") {
          gradingFeedbackCount++;
          realValidatorExecutionCount++;

          try {
            validateAiGatewaySafetyMetadata(req);
          } catch {
            realValidatorFailureCount++;
          }

          const sm = req.safetyMetadata;
          if (sm?.safeContextApplied && sm?.dataSafetyCheckApplied && sm?.teacherReviewRequired) {
            withCompleteSafetyMetadataCount++;
          } else {
            missingSafetyMetadataCount++;
            if (!sm?.safeContextApplied) safeContextAppliedFalseCount++;
            if (!sm?.dataSafetyCheckApplied) dataSafetyCheckAppliedFalseCount++;
            if (!sm?.teacherReviewRequired) teacherReviewRequiredFalseCount++;
          }
        }
      }

      expect(gradingFeedbackCount).toBeGreaterThanOrEqual(4);
      expect(withCompleteSafetyMetadataCount).toBe(gradingFeedbackCount);
      expect(missingSafetyMetadataCount).toBe(0);
      expect(safeContextAppliedFalseCount).toBe(0);
      expect(dataSafetyCheckAppliedFalseCount).toBe(0);
      expect(teacherReviewRequiredFalseCount).toBe(0);
      expect(realValidatorExecutionCount).toBeGreaterThanOrEqual(4);
      expect(realValidatorFailureCount).toBe(0);
    });
  });

  describe("Independent Negative Control Test", () => {
    it("demonstrates that real validateAiGatewaySafetyMetadata rejects grading_feedback request without safetyMetadata", () => {
      const invalidRequest: AiGatewayRequest = {
        operation: "grading_feedback",
        model: "gemini-2.5-flash",
        prompt: "Test prompt without safety metadata",
      };

      expect(() => validateAiGatewaySafetyMetadata(invalidRequest)).toThrowError(
        "AI safety metadata is required for sensitive operation: grading_feedback"
      );
    });
  });
});
