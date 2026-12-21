import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/cron/ai-credits/monthly-grants/route";
import * as monthlyGrantsLib from "@/lib/ai-credits-monthly-grants";
import { timingSafeStringEqual } from "@/lib/timing-safe-equal";

describe("timingSafeStringEqual", () => {
  it("devuelve true para valores idénticos", () => {
    expect(timingSafeStringEqual("secreto-123", "secreto-123")).toBe(true);
  });

  it("devuelve false para valores distintos de igual largo", () => {
    expect(timingSafeStringEqual("secreto-123", "secreto-124")).toBe(false);
  });

  it("devuelve false (sin lanzar) para largos distintos", () => {
    expect(timingSafeStringEqual("corto", "mucho-mas-largo")).toBe(false);
    expect(timingSafeStringEqual("", "x")).toBe(false);
  });

  it("maneja caracteres multibyte", () => {
    expect(timingSafeStringEqual("clave-ñ-✓", "clave-ñ-✓")).toBe(true);
    expect(timingSafeStringEqual("clave-ñ-✓", "clave-n-✓")).toBe(false);
  });
});

describe("cron monthly-grants: autenticación con comparación en tiempo constante", () => {
  const CRON_SECRET = "test-cron-secret-12345";
  const URL = "http://localhost/api/cron/ai-credits/monthly-grants";
  let runSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", CRON_SECRET);
    runSpy = vi.spyOn(monthlyGrantsLib, "runMonthlyAiCreditGrants").mockResolvedValue({
      ok: true,
      enforcementEnabled: false,
      dryRun: false,
      scanned: 0,
      granted: 0,
      skipped: 0,
      failed: 0,
      errors: [],
    } as Awaited<ReturnType<typeof monthlyGrantsLib.runMonthlyAiCreditGrants>>);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  const req = (method: "GET" | "POST", authorization?: string) =>
    new NextRequest(URL, {
      method,
      headers: authorization ? { authorization } : {},
    });

  for (const method of ["GET", "POST"] as const) {
    const handler = method === "GET" ? GET : POST;

    it(`${method}: token correcto autoriza`, async () => {
      const res = await handler(req(method, `Bearer ${CRON_SECRET}`));
      expect(res.status).toBe(200);
      expect(runSpy).toHaveBeenCalledTimes(1);
    });

    it(`${method}: sin cabecera Authorization responde 401`, async () => {
      const res = await handler(req(method));
      expect(res.status).toBe(401);
      expect(runSpy).not.toHaveBeenCalled();
    });

    it(`${method}: token con igual largo pero distinto responde 401`, async () => {
      const wrong = "X".repeat(CRON_SECRET.length);
      const res = await handler(req(method, `Bearer ${wrong}`));
      expect(res.status).toBe(401);
      expect(runSpy).not.toHaveBeenCalled();
    });

    it(`${method}: token de largo distinto responde 401 sin lanzar`, async () => {
      const res = await handler(req(method, "Bearer corto"));
      expect(res.status).toBe(401);
      expect(runSpy).not.toHaveBeenCalled();
    });

    it(`${method}: esquema distinto de Bearer responde 401`, async () => {
      const res = await handler(req(method, `Basic ${CRON_SECRET}`));
      expect(res.status).toBe(401);
    });
  }

  it("sin CRON_SECRET configurado responde 500 cron_not_configured", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const res = await GET(req("GET", `Bearer ${CRON_SECRET}`));
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: "cron_not_configured" });
  });
});
