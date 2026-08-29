import { describe, it, expect } from "vitest";
import assert from "node:assert";

import { estimateTokensFromText, estimateAiRequestCostUsd } from "./token-cost-estimator";

async function runTests() {
  console.log("Running token-cost-estimator tests...");

  // 1. texto vacío devuelve 0 tokens
  assert.strictEqual(estimateTokensFromText(""), 0, "Empty string should return 0 tokens");
  assert.strictEqual(estimateTokensFromText("   "), 0, "Whitespace string should return 0 tokens");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  assert.strictEqual(estimateTokensFromText(null as any), 0, "Null should return 0 tokens");

  // 2. texto corto estima tokens positivos
  const shortTokens = estimateTokensFromText("Hola mundo");
  assert.ok(shortTokens > 0, "Short text should have positive tokens");

  // 3. texto largo estima más tokens que texto corto
  const longTokens = estimateTokensFromText("Hola mundo, este es un texto más largo para probar la estimación.");
  assert.ok(longTokens > shortTokens, "Long text should have more tokens than short text");

  // 4. costo nunca es negativo
  const negativeCost = estimateAiRequestCostUsd(-100, -50, { provider: "gemini", operation: "general" });
  assert.strictEqual(negativeCost, 0, "Cost should not be negative");

  // 5. provider gemini calcula costo estimado
  const cost = estimateAiRequestCostUsd(1000, 500, { provider: "gemini", model: "gemini-2.5-flash", operation: "general" });
  assert.ok(cost > 0, "Cost should be positive");
  // 1000 input tokens = (1000 / 1000000) * 0.075 = 0.000075
  // 500 output tokens = (500 / 1000000) * 0.3 = 0.00015
  // total = 0.000225
  assert.strictEqual(cost, 0.000225, "Cost calculation should match expected value");

  // 6. operación desconocida cae en default seguro
  const defaultCost = estimateAiRequestCostUsd(1000, 500, { provider: "gemini", model: "unknown-model", operation: "general" });
  assert.ok(defaultCost > 0, "Unknown model should fall back to default pricing and be positive");

  console.log("All token-cost-estimator tests passed!");
}

describe("token-cost-estimator", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
