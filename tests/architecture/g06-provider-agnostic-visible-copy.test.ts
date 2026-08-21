import { describe, it, expect } from "vitest";
import fs from "fs";
import { getFriendlyAiErrorMessage } from "@/lib/ai-error-messages";

describe("G06 — Provider-Agnostic Visible Copy & User-Facing Error Boundaries", () => {
  const STYLE_WIZARD_FILE = "src/components/style/style-profile-wizard.tsx";

  it("Style profile wizard source exists and is readable", () => {
    expect(fs.existsSync(STYLE_WIZARD_FILE)).toBe(true);
    const content = fs.readFileSync(STYLE_WIZARD_FILE, "utf8");
    expect(content.length).toBeGreaterThan(0);
  });

  it("Style profile wizard contains provider-agnostic copy and NO 'Gemini' leak", () => {
    const content = fs.readFileSync(STYLE_WIZARD_FILE, "utf8");

    // Historical defect string is absent
    expect(content).not.toContain("Gemini ha analizado tus textos");
    expect(content).not.toContain("Gemini");

    // Provider-agnostic neutral copy is present
    expect(content).toContain("La IA ha analizado tus textos");
  });

  it("getFriendlyAiErrorMessage returns provider-agnostic messages for rate/quota limits", () => {
    const rateLimitError = new Error("429 Too Many Requests: quota exceeded");
    const friendlyMsg = getFriendlyAiErrorMessage(rateLimitError);

    // Provider-agnostic message
    expect(friendlyMsg).toContain("La IA alcanzó un límite temporal.");
    expect(friendlyMsg).not.toContain("del proveedor");
    expect(friendlyMsg).not.toContain("Gemini");
    expect(friendlyMsg).not.toContain("Google");
    expect(friendlyMsg).not.toContain("429");
  });

  it("getFriendlyAiErrorMessage returns provider-agnostic fallback for generic provider failures", () => {
    const genericProviderError = new Error("fetch failed: model unavailable");
    const friendlyMsg = getFriendlyAiErrorMessage(genericProviderError);

    expect(friendlyMsg).toContain("No pudimos completar esta generación en este momento.");
    expect(friendlyMsg).not.toContain("Gemini");
    expect(friendlyMsg).not.toContain("fetch failed");
    expect(friendlyMsg).not.toContain("model");
  });

  it("Live user-facing error helpers do not leak infrastructure or provider terms", () => {
    const errorOutputs = [
      getFriendlyAiErrorMessage(new Error("RATE_LIMIT_EXCEEDED")),
      getFriendlyAiErrorMessage(new Error("429 RESOURCE_EXHAUSTED")),
      getFriendlyAiErrorMessage(new Error("Gemini network timeout")),
      getFriendlyAiErrorMessage(new Error("AI model failure")),
    ];

    const forbiddenTerms = [
      "gemini",
      "google ai",
      "supabase",
      "vercel",
      "postgres",
      "proveedor",
      "provider",
      "api key",
      "service role",
      "staging",
    ];

    for (const output of errorOutputs) {
      const lower = output.toLowerCase();
      for (const term of forbiddenTerms) {
        expect(lower).not.toContain(term);
      }
    }
  });

  it("Root and app layout surfaces contain clean brand metadata and no provider leakage", () => {
    const rootLayout = fs.readFileSync("src/app/layout.tsx", "utf8");
    const appLayout = fs.readFileSync("src/app/app/layout.tsx", "utf8");

    expect(rootLayout).toContain("Profe A+");
    expect(rootLayout).not.toContain("Gemini");
    expect(rootLayout).not.toContain("Google AI");
    expect(appLayout).not.toContain("Gemini");
    expect(appLayout).not.toContain("Google AI");
  });
});
