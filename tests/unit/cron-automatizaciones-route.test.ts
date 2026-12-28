import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

let cycleImpl: () => Promise<unknown> = async () => ({});
const runAutomationCycle = vi.fn(() => cycleImpl());
vi.mock("@/lib/automation/engine/automation-cycle", () => ({ runAutomationCycle: () => runAutomationCycle() }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({}) }));

import { GET } from "@/app/api/cron/automatizaciones/route";

function req(token?: string) {
  return new NextRequest("http://localhost/api/cron/automatizaciones", {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

describe("/api/cron/automatizaciones", () => {
  const original = process.env.CRON_SECRET;
  beforeEach(() => {
    runAutomationCycle.mockClear();
    cycleImpl = async () => ({});
  });
  afterEach(() => {
    if (original === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = original;
  });

  it("sin CRON_SECRET configurado no corre nada", async () => {
    delete process.env.CRON_SECRET;
    const res = await GET(req("x"));
    expect(res.status).toBe(500);
    expect(runAutomationCycle).not.toHaveBeenCalled();
  });

  it("sin credencial o con credencial incorrecta responde 401 y no corre el ciclo", async () => {
    process.env.CRON_SECRET = "secreto-de-prueba";
    expect((await GET(req())).status).toBe(401);
    expect((await GET(req("otro"))).status).toBe(401);
    expect(runAutomationCycle).not.toHaveBeenCalled();
  });

  it("con la credencial correcta corre un ciclo y devuelve el resumen", async () => {
    process.env.CRON_SECRET = "secreto-de-prueba";
    cycleImpl = async () => ({ emitted: 2, skippedExisting: 0, processed: 2, failed: 0 });
    const res = await GET(req("secreto-de-prueba"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, emitted: 2, skippedExisting: 0, processed: 2, failed: 0 });
  });

  it("si el ciclo falla responde 500 sin filtrar el detalle", async () => {
    process.env.CRON_SECRET = "secreto-de-prueba";
    cycleImpl = async () => { throw new Error("detalle interno"); };
    const res = await GET(req("secreto-de-prueba"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("detalle interno");
  });
});
