import { describe, it, expect, vi, beforeEach } from "vitest";
import { createFakeDb } from "../helpers/fake-supabase";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { createClient } from "@/lib/supabase/server";
import {
  approveMonthlyPlanWeek,
  advanceMonthlyPlanWeekStatus,
  setMonthlyPlanWeekStatus,
} from "@/app/actions/monthly-planning";

// PROFEA-939 (PED-01 / PED-02): una semana no avanza sin aprobación ni pisa un cambio simultáneo.
function use(status: string, updated: unknown[] = [{ id: "w1" }]) {
  const fake = createFakeDb((c) =>
    c.op === "update" ? { data: updated, error: null } : { data: { id: "w1", plan_id: "p1", status }, error: null },
  );
  const db = fake.db as unknown as Record<string, unknown>;
  db.auth = { getUser: async () => ({ data: { user: { id: "u1" } } }) };
  vi.mocked(createClient).mockResolvedValue(db as never);
  return () => fake.calls.filter((c) => c.op === "update");
}

describe("PROFEA-939 transiciones de la semana", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["proposed", "completed"],
    ["proposed", "generated"],
    ["proposed", "in_use"],
    ["approved", "completed"],
    ["completed", "proposed"],
    ["archived", "approved"],
  ] as const)("rechaza pasar de %s a %s sin escribir", async (from, to) => {
    const updates = use(from);
    expect((await setMonthlyPlanWeekStatus("w1", to)).ok).toBe(false);
    expect(updates()).toHaveLength(0);
  });

  it.each([
    ["proposed", "approved"],
    ["generated", "completed"],
    ["in_use", "completed"],
    ["completed", "archived"],
  ] as const)("permite pasar de %s a %s solo si el estado no cambió entretanto", async (from, to) => {
    const updates = use(from);
    expect((await setMonthlyPlanWeekStatus("w1", to)).ok).toBe(true);
    expect(updates()[0].filters).toContainEqual(["status", from]);
  });

  it("aprobar y avanzar informan si la semana cambió mientras tanto", async () => {
    use("proposed", []);
    expect((await approveMonthlyPlanWeek("w1")).ok).toBe(false);
    use("generated", []);
    expect((await advanceMonthlyPlanWeekStatus("w1", "in_use")).ok).toBe(false);
  });
});
