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

import { createMonthlyPlan, createMonthlyPlanWithDocument } from "@/app/actions/monthly-planning";

const LIMIT_MESSAGE =
  "Ya creaste tu planificación de este mes. El plan Gratis permite 1 planificación mensual al mes; con Profe A+ amplías este límite.";
const input = { subject: "Historia", month_year: "2026-09", weeks_count: 4 };

function clientWithInsertError(message: string) {
  const single = vi.fn().mockResolvedValue({ data: null, error: { message } });
  return {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "u1" } } }) },
    from: vi.fn().mockReturnValue({ insert: () => ({ select: () => ({ single }) }) }),
  };
}

describe("PROFEA-947: mensaje de límite de planificación mensual", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkResourceLimit.mockResolvedValue({ allowed: true });
  });

  const creators = [
    ["createMonthlyPlan", () => createMonthlyPlan(input)],
    ["createMonthlyPlanWithDocument", () => createMonthlyPlanWithDocument(input, null)],
  ] as const;

  for (const [name, create] of creators) {
    it(`${name}: explica el límite cuando la base rechaza el insert`, async () => {
      mocks.createClient.mockResolvedValue(
        clientWithInsertError("LIMIT_EXCEEDED: monthly_plannings (max 1/month)")
      );
      expect(await create()).toEqual({ ok: false, error: LIMIT_MESSAGE });
    });

    it(`${name}: otro error de la base mantiene el mensaje genérico`, async () => {
      mocks.createClient.mockResolvedValue(clientWithInsertError("connection reset"));
      expect(await create()).toEqual({ ok: false, error: "No se pudo crear la planificación" });
    });
  }

  it("createMonthlyPlan: la comprobación previa usa el mismo mensaje y no inserta", async () => {
    const client = clientWithInsertError("no debería llegar");
    mocks.createClient.mockResolvedValue(client);
    mocks.checkResourceLimit.mockResolvedValue({ allowed: false, currentCount: 1, maxAllowed: 1 });

    expect(await createMonthlyPlan(input)).toEqual({ ok: false, error: LIMIT_MESSAGE });
    expect(client.from).not.toHaveBeenCalled();
  });

  it("el mensaje no muestra créditos, saldo ni costos", () => {
    expect(LIMIT_MESSAGE).not.toMatch(/cr[eé]dito|saldo|recarga|costo|USD/i);
  });
});
