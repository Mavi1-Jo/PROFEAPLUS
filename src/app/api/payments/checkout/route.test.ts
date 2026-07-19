/* eslint-disable */
// @ts-nocheck
import { POST } from "./route";

describe("Legacy Checkout Endpoint", () => {
  it("should fail closed with 410 Gone", async () => {
    const req = new Request("http://localhost/api/payments/checkout", {
      method: "POST",
      body: JSON.stringify({ plan: "profea" })
    });

    const res = await POST(req);
    expect(res.status).toBe(410);
    
    const body = await res.json();
    expect(body.error).toContain("El sistema de pagos ha sido actualizado");
  });
});
