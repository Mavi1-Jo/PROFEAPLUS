/**
 * PROFEA-481 — si no se pudo consultar el consumo, el panel de administración lo dice;
 * nunca muestra 0 como si no hubiera habido uso.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin-access", () => ({ requireAdmin: vi.fn(async () => ({ isAdmin: true })) }));

/** Decide qué consulta falla, según la tabla y las columnas pedidas. */
let fails: (table: string, columns: string) => boolean = () => false;

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: (table: string) => {
      let columns = "";
      const chain: Record<string, unknown> = {
        select: (cols: string) => {
          columns = cols;
          return chain;
        },
        then: (resolve: (value: unknown) => unknown) =>
          resolve(
            fails(table, columns)
              ? { data: null, count: null, error: { code: "57014", message: "timeout" } }
              : { data: [], count: 0, error: null }
          ),
      };
      for (const method of ["limit", "gte", "gt", "eq", "order"]) chain[method] = () => chain;
      return chain;
    },
  }),
}));

import { getAdminUsageDashboardData } from "@/app/actions/admin-usage";

describe("PROFEA-481: consumo desconocido no se muestra como cero", () => {
  beforeEach(() => {
    fails = () => false;
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("sin uso registrado muestra cero", async () => {
    const result = await getAdminUsageDashboardData();
    expect(result.success).toBe(true);
    expect(result.summary?.totalEvents7d).toBe(0);
  });

  it.each([
    ["un conteo", (table: string, columns: string) => table === "ai_usage_events" && columns === "*"],
    ["los usuarios únicos", (_: string, columns: string) => columns === "user_id"],
    ["el desglose por operación", (_: string, columns: string) => columns.startsWith("task_class")],
    ["los límites activos", (table: string) => table === "feature_cooldowns"],
    ["los eventos recientes", (_: string, columns: string) => columns.startsWith("id, operation")],
  ])("avisa que no está disponible si falla %s", async (_name, rule) => {
    fails = rule;
    const result = await getAdminUsageDashboardData();
    expect(result.success).toBe(false);
  });
});
