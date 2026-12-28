import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  checkResourceLimit: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/entitlement-service", () => ({
  checkResourceLimit: mocks.checkResourceLimit,
  assertResourceWithinLimit: vi.fn(),
}));

import { createMonthlyPlan } from "@/app/actions/monthly-planning";

const input = { subject: "Historia", month_year: "2026-09", weeks_count: 4 };
const from = vi.fn();

describe("PROFEA-978: fallo del comprobador del límite mensual", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.createClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "u1" } } }) },
      from,
    });
  });

  it("muestra el mensaje genérico, sin texto interno, sin aviso de cupo y sin insertar", async () => {
    mocks.checkResourceLimit.mockRejectedValue(new Error("connect ECONNREFUSED 10.0.0.1:5432 relation user_entitlements"));
    expect(await createMonthlyPlan(input)).toEqual({ ok: false, error: "No se pudo crear la planificación" });
    expect(from).not.toHaveBeenCalled();
  });

  it("si la excepción es el rechazo por límite, conserva el aviso del plan Gratis", async () => {
    mocks.checkResourceLimit.mockRejectedValue(new Error("LIMIT_EXCEEDED: monthly_plannings (max 1/month)"));
    const result = await createMonthlyPlan(input);
    expect(result.ok).toBe(false);
    expect(result).toHaveProperty("error", expect.stringContaining("El plan Gratis permite 1 planificación mensual"));
    expect(from).not.toHaveBeenCalled();
  });
});
