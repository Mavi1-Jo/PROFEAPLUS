import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const ID = "11111111-1111-4111-8111-111111111111";
const rpc = vi.fn();

vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ rpc }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    const row = {
      id: "row", title: "t", document_type: "custom", report_type: "custom", content_md: "c", ai_draft_content: "c",
      status: "approved", created_at: "2027-01-01T00:00:00Z", storage_bucket: "b", storage_path: "p",
    };
    const queryFor = (table: string) => {
      const query: Record<string, unknown> = {};
      for (const method of ["select", "eq", "is"]) query[method] = () => query;
      query.single = async () => ({ data: table === "test_prep_exports" ? { ...row, status: "ready" } : row, error: null });
      return query;
    };
    return {
      auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
      from: queryFor,
      storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: "https://example.test/f" }, error: null }) }) },
    };
  },
}));

import { GET as documentExport } from "@/app/api/exports/institutional-document/[id]/route";
import { GET as reportExport } from "@/app/api/exports/report/[id]/route";
import { GET as testPrepExport } from "@/app/api/exports/test-prep/[id]/route";

// Nombres de parámetros tal como los declara la función en la base de datos.
const sql = readFileSync("supabase/migrations/20260926050000_atomic_export_quota_and_download_limits.sql", "utf8");
const signature = sql.split("FUNCTION public.profea_reserve_export_quota(")[1].split(")\nRETURNS")[0];
const declared = [...signature.matchAll(/\b(p_\w+)/g)].map((m) => m[1]);

const routes = [
  ["documentos", documentExport],
  ["informes", reportExport],
  ["preparación de pruebas", testPrepExport],
] as const;

describe.each(routes)("PROFEA-31 — descarga de %s", (_name, GET) => {
  const call = () => GET(new NextRequest(`https://example.test/x/${ID}`), { params: Promise.resolve({ id: ID }) });

  beforeEach(() => {
    rpc.mockReset();
    rpc.mockResolvedValue({ data: { allowed: true, reservation_id: ID }, error: null });
  });

  it("reserva la cuota con parámetros que la función declara", async () => {
    const res = await call();
    const [name, args] = rpc.mock.calls[0];
    expect(name).toBe("profea_reserve_export_quota");
    expect(declared).toEqual(expect.arrayContaining(Object.keys(args)));
    expect(res.status).toBeLessThan(400);
  });

  it("un fallo de la reserva no se presenta como límite del plan", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    const res = await call();
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("límite");
  });
});
