import { describe, it, expect } from "vitest";
import { createCreditRechargeCheckout } from "./ai-credit-recharges";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

async function runTests() {
  console.log("Running Legacy Topups tests...");
  let failed = false;
  try {
    await createCreditRechargeCheckout("recharge_1000_90d");
    failed = true;
  } catch (error: unknown) {
    assertEqual(
      (error as Error).message.includes("El sistema de recargas ha sido deshabilitado"),
      true,
      "Should fail closed and throw disabled error"
    );
  }
  if (failed) throw new Error("Should have thrown");
  console.log("Legacy Topups tests passed! ✅");
}

describe("ai-credit-recharges", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
