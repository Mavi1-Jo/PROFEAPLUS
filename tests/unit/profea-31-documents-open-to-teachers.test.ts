import { describe, expect, it } from "vitest";
import { evaluateAiTierPolicy } from "@/lib/ai-orchestration/tier-policy";

describe("PROFEA-31: documentos con IA abiertos a docentes", () => {
  it.each(["free_trial", "paid"] as const)("%s puede generar en modo single y sigue exigiendo revisión", (userTier) => {
    const result = evaluateAiTierPolicy({
      userTier,
      operationKey: "institutional_documents.generate",
      requestedMode: "single",
      sensitivityClass: "educational_context",
    });
    expect(result.allowed).toBe(true);
    expect(result.requiresHumanReview).toBe(true);
    expect(result.requiresAiSafety).toBe(true);
  });
});
