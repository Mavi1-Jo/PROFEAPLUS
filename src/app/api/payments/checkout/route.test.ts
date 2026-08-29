import { describe, it, expect } from "vitest";
import { POST } from "./route";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

async function runTests() {
  console.log("Running Legacy Checkout Endpoint tests...");

  // Mock Request
  const req = new Request("http://localhost/api/payments/checkout", {
    method: "POST",
    body: JSON.stringify({ plan: "profe_a_plus" })
  });

  const response = await POST(req);
  assertEqual(response.status, 410, "Should return 410 Gone status");

  const data = await response.json();
  assertEqual(
    data.error,
    "El sistema de pagos ha sido actualizado. Por favor recargue la página.",
    "Should return updated system error"
  );

  console.log("Legacy Checkout Endpoint tests passed! ✅");
}

describe("route", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
