import { describe, expect, it } from "vitest";
import { VERCEL_GATEWAY_REQUEST_TIMEOUT_MS } from "@/lib/ai-orchestration/vercel-ai-gateway-transport";

describe("Gateway: tiempo maximo por llamada", () => {
  it("permite generaciones largas (>15 s) y se mantiene bajo el limite de 60 s de la funcion", () => {
    expect(VERCEL_GATEWAY_REQUEST_TIMEOUT_MS).toBeGreaterThanOrEqual(45_000);
    expect(VERCEL_GATEWAY_REQUEST_TIMEOUT_MS).toBeLessThan(60_000);
  });
});
