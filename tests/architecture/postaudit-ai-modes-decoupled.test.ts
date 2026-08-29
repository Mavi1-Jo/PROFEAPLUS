import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { AI_MODES_UI, getAiModeWeight, getSuggestedTier, normalizeAiDepthMode } from "@/lib/ai-modes";
import { AiModeSelector } from "@/components/ai-mode-selector";
import { AiCreditModeSelector } from "@/components/ai-credits/ai-credit-mode-selector";

describe("PA03: Decouple User-Facing AI Modes from Legacy Credit UI", () => {
  const repoRoot = path.resolve(__dirname, "../..");

  it("1. src/lib/ai-modes.ts exports the canonical three-mode contract with exact visible labels", () => {
    expect(Array.isArray(AI_MODES_UI)).toBe(true);
    expect(AI_MODES_UI).toHaveLength(3);

    const values = AI_MODES_UI.map((m) => m.value);
    expect(values).toEqual(["ahorro", "standard", "completo"]);

    const labels = AI_MODES_UI.map((m) => m.label);
    expect(labels).toEqual(["Rápido", "Recomendado", "Avanzado"]);

    // Invariant helpers
    expect(getAiModeWeight("ahorro")).toBe(1);
    expect(getAiModeWeight("standard")).toBe(1);
    expect(getAiModeWeight("completo")).toBe(2);

    expect(getSuggestedTier("ahorro")).toBe("standard");
    expect(getSuggestedTier("standard")).toBe("standard");
    expect(getSuggestedTier("completo")).toBe("advanced");

    expect(normalizeAiDepthMode("fast")).toBe("ahorro");
    expect(normalizeAiDepthMode("recommended")).toBe("standard");
    expect(normalizeAiDepthMode("advanced")).toBe("completo");
  });

  it("2. src/components/ai-mode-selector.tsx provides a credit-independent canonical selector", () => {
    expect(typeof AiModeSelector).toBe("function");

    const filePath = path.join(repoRoot, "src/components/ai-mode-selector.tsx");
    expect(fs.existsSync(filePath)).toBe(true);
    const content = fs.readFileSync(filePath, "utf8");

    // Must import canonical AI_MODES_UI
    expect(content).toContain('from "@/lib/ai-modes"');
    expect(content).toContain("AI_MODES_UI");

    // Must NOT contain credit/wallet/cost coupling
    expect(content).not.toMatch(/credit|wallet|saldo|balance|recarga|topup|costo/i);
  });

  it("3. src/components/ai-credits/ai-credit-mode-selector.tsx acts as backwards-compatible adapter delegating to canonical selector", () => {
    expect(typeof AiCreditModeSelector).toBe("function");

    const filePath = path.join(repoRoot, "src/components/ai-credits/ai-credit-mode-selector.tsx");
    expect(fs.existsSync(filePath)).toBe(true);
    const content = fs.readFileSync(filePath, "utf8");

    // Must delegate to AiModeSelector
    expect(content).toContain('from "@/components/ai-mode-selector"');
    expect(content).toContain("<AiModeSelector");

    // Must NOT use hasAhorroMode / hasCompletoMode to filter available modes
    expect(content).not.toMatch(/MODES\.filter/);
    expect(content).not.toMatch(/available\.length/);
  });

  it("4. All 14 generator and form surfaces decouple user-facing AI mode selection from legacy credits", () => {
    const legacyAdapterConsumers = [
      "src/components/institutional-documents/generate-institutional-document-button.tsx",
      "src/components/monthly-planning/monthly-plan-adjust-material-form.tsx",
      "src/components/monthly-planning/monthly-plan-analyze-button.tsx",
      "src/components/monthly-planning/monthly-plan-bulk-generate-materials-panel.tsx",
      "src/components/monthly-planning/monthly-plan-generate-material-button.tsx",
      "src/components/question-bank/generate-questions-button.tsx",
      "src/components/reports/report-wizard.tsx",
      "src/components/resources/generate-resource-button.tsx",
      "src/components/test-prep/test-prep-blueprint-generate-button.tsx",
      "src/components/test-prep/test-prep-generate-questions-button.tsx",
      "src/components/weekly-summary/generate-weekly-summary-button.tsx"
    ];

    const directAiModesConsumers = [
      "src/components/monthly-planning/monthly-plan-form.tsx",
      "src/components/monthly-planning/monthly-plan-wizard.tsx",
      "src/components/test-prep/test-prep-wizard.tsx"
    ];

    expect(legacyAdapterConsumers.length + directAiModesConsumers.length).toBe(14);

    // 11 adapter consumers use AiCreditModeSelector which delegates to canonical AiModeSelector
    for (const relPath of legacyAdapterConsumers) {
      const fullPath = path.join(repoRoot, relPath);
      expect(fs.existsSync(fullPath)).toBe(true);
      const content = fs.readFileSync(fullPath, "utf8");
      expect(
        content.includes("AiCreditModeSelector") || content.includes("AiModeSelector")
      ).toBe(true);
    }

    // 3 direct consumers use AI_MODES_UI
    for (const relPath of directAiModesConsumers) {
      const fullPath = path.join(repoRoot, relPath);
      expect(fs.existsSync(fullPath)).toBe(true);
      const content = fs.readFileSync(fullPath, "utf8");
      expect(content).toContain("AI_MODES_UI");
    }
  });

  it("5. Zero generator surfaces display per-operation credit balance or cost gating in mode selector", () => {
    const selectorPath = path.join(repoRoot, "src/components/ai-mode-selector.tsx");
    const adapterPath = path.join(repoRoot, "src/components/ai-credits/ai-credit-mode-selector.tsx");

    const selectorContent = fs.readFileSync(selectorPath, "utf8");
    const adapterContent = fs.readFileSync(adapterPath, "utf8");

    // Gating checks
    expect(selectorContent).not.toContain("hasAhorroMode");
    expect(selectorContent).not.toContain("hasCompletoMode");

    // Both files must be free of credit display strings
    expect(selectorContent).not.toMatch(/créditos|credits|saldo|costo por operación/i);
    expect(adapterContent).not.toMatch(/créditos|credits|saldo|costo por operación/i);
  });
});
