import { POST } from "./route";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

async function runTests() {
  console.log("Running Webhook Topups tests...");

  // Mock Request for payment type
  const req = new Request("http://localhost/api/payments/webhook", {
    method: "POST",
    headers: new Headers({
      "x-signature": "mock",
      "x-request-id": "mock"
    }),
    body: JSON.stringify({
      type: "payment",
      data: { id: "123" }
    })
  });

  const response = await POST(req);
  assertEqual(response.status, 200, "Should return 200 OK status");

  const data = await response.json();
  assertEqual(data.received, true, "Should return received: true");

  console.log("Webhook Topups tests passed! ✅");
}

runTests().catch((e) => {
  console.error(e);
  process.exit(1);
});
