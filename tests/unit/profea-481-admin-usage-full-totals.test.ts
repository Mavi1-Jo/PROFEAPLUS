/**
 * PROFEA-481 — con más de 1.000 eventos, el panel de administración cuenta todos: la base entrega
 * como máximo 1.000 filas por consulta.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin-access", () => ({ requireAdmin: vi.fn(async () => ({ isAdmin: true })) }));

const MAX_ROWS = 1000;
const events = Array.from({ length: 2600 }, (_, i) => ({
  id: `ev-${String(i).padStart(5, "0")}`,
  user_id: `user-${String(i % 1300).padStart(5, "0")}`,
  operation: i < 2000 ? "grading" : "report",
  task_class: "standard",
  model_tier: "recommended",
  was_blocked: i >= 2400,
  was_degraded: false,
  block_reason: null,
  created_at: new Date().toISOString(),
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: (table: string) => {
      let rows: Record<string, unknown>[] = table === "ai_usage_events" ? [...events] : [];
      let limit = MAX_ROWS;
      let head = false;
      const chain: Record<string, unknown> = {
        select: (_: string, options?: { head?: boolean }) => {
          head = !!options?.head;
          return chain;
        },
        eq: (column: string, value: unknown) => {
          rows = rows.filter((row) => row[column] === value);
          return chain;
        },
        gt: (column: string, value: string) => {
          rows = rows.filter((row) => String(row[column]) > value);
          return chain;
        },
        gte: (column: string, value: string) => {
          rows = rows.filter((row) => String(row[column]) >= value);
          return chain;
        },
        order: (column: string) => {
          rows.sort((a, b) => String(a[column]).localeCompare(String(b[column])));
          return chain;
        },
        limit: (n: number) => {
          limit = Math.min(n, MAX_ROWS);
          return chain;
        },
        then: (resolve: (value: unknown) => unknown) =>
          resolve({ data: head ? null : rows.slice(0, limit), count: rows.length, error: null }),
      };
      return chain;
    },
  }),
}));

import { getAdminUsageDashboardData } from "@/app/actions/admin-usage";

describe("PROFEA-481: totales completos con mucho uso", () => {
  it("cuenta todos los usuarios y todas las operaciones", async () => {
    const result = await getAdminUsageDashboardData();

    expect(result.success).toBe(true);
    expect(result.summary?.totalEvents7d).toBe(2600);
    expect(result.summary?.uniqueUsers7d).toBe(1300);
    expect(result.operationUsage).toEqual([
      { operation: "grading", total: 2000, blocked: 0 },
      { operation: "report", total: 600, blocked: 200 },
    ]);
    expect(result.taskClassUsage?.[0]).toMatchObject({ total: 2600, blocked: 200 });
    expect(result.tierUsage).toEqual([{ modelTier: "recommended", total: 2600 }]);
  });

  it("las alertas comparan bloqueos y eventos del mismo período", async () => {
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    // los 200 bloqueados quedan fuera de las últimas 24 h
    events.slice(2400).forEach((event) => (event.created_at = twoDaysAgo));
    events.slice(0, 2300).forEach((event) => (event.created_at = twoDaysAgo));

    const result = await getAdminUsageDashboardData({ range: "24h" });

    expect(result.alerts?.map((alert) => alert.id)).not.toContain("high_blocks");
  });
});
