import { describe, it, expect } from "vitest";
import { estimateTokensFromText, estimateAiRequestCostUsd } from "@/lib/ai/token-cost-estimator";
import { evaluateAiProviderReadinessChecklist } from "@/lib/ai-orchestration/provider-readiness-checklist";
import type { AiProviderReadinessChecklistInput } from "@/lib/ai-orchestration/types";

describe("AI Orchestration Unit Contracts", () => {
  describe("Token & Cost Estimation", () => {
    it("returns 0 tokens for empty or whitespace text", () => {
      expect(estimateTokensFromText("")).toBe(0);
      expect(estimateTokensFromText("   ")).toBe(0);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect(estimateTokensFromText(null as any)).toBe(0);
    });

    it("returns positive token count for non-empty text and scales with length", () => {
      const shortTokens = estimateTokensFromText("Hola mundo");
      expect(shortTokens).toBeGreaterThan(0);
      const longTokens = estimateTokensFromText("Hola mundo, este es un texto más largo para probar la estimación.");
      expect(longTokens).toBeGreaterThan(shortTokens);
    });

    it("never returns negative cost for negative token counts", () => {
      const negativeCost = estimateAiRequestCostUsd(-100, -50, { provider: "gemini", operation: "general" });
      expect(negativeCost).toBe(0);
    });

    it("calculates exact pricing arithmetic for Gemini Flash models", () => {
      const cost = estimateAiRequestCostUsd(1000, 500, {
        provider: "gemini",
        model: "gemini-2.5-flash",
        operation: "general",
      });
      expect(cost).toBeGreaterThan(0);
      // 1000 input tokens = (1000 / 1000000) * 0.075 = 0.000075
      // 500 output tokens = (500 / 1000000) * 0.3 = 0.00015
      // total = 0.000225
      expect(cost).toBe(0.000225);
    });

    it("falls back to default positive pricing for unknown models", () => {
      const defaultCost = estimateAiRequestCostUsd(1000, 500, {
        provider: "gemini",
        model: "unknown-model",
        operation: "general",
      });
      expect(defaultCost).toBeGreaterThan(0);
    });
  });

  describe("Provider Readiness Checklist", () => {
    const baseInput: AiProviderReadinessChecklistInput = {
      provider: "google_gemini",
      events: [],
      decision: {
        decision: "allow_next_step",
        reason: "real_provider_smoke_confirmed",
        provider: "google_gemini",
        allowedForProductIntegration: false,
        summary: "",
        blockers: [],
        warnings: [],
      },
      realRetryAttempted: false,
      realRetrySucceeded: false,
      dummyKeyUsed: false,
      secretsSafe: true,
      testsPassed: true,
      productionUntouched: true,
      humanReviewCompleted: false,
    };

    it("returns hold with dummy_key_only reason when dummyKeyUsed is true", () => {
      const result = evaluateAiProviderReadinessChecklist({ ...baseInput, dummyKeyUsed: true });
      expect(result.status).toBe("hold");
      expect(result.reason).toBe("dummy_key_only");
      expect(result.requiredNextActions).toContain("Si dummy key: ejecutar retry real con key temporal o mantener hold.");
    });

    it("fails closed when secretsSafe is false", () => {
      const result = evaluateAiProviderReadinessChecklist({ ...baseInput, secretsSafe: false });
      expect(result.status).toBe("blocked");
      expect(result.blockers.length).toBeGreaterThan(0);
    });

    it("fails closed when testsPassed is false", () => {
      const result = evaluateAiProviderReadinessChecklist({ ...baseInput, testsPassed: false });
      expect(result.status).toBe("hold");
      expect(result.warnings.length).toBeGreaterThan(0);
    });
  });
});
