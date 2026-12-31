// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const { push, deleteMonthlyPlan } = vi.hoisted(() => ({
  push: vi.fn(),
  deleteMonthlyPlan: vi.fn(async () => ({ ok: true as const, data: undefined })),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/app/actions/monthly-planning", () => ({ deleteMonthlyPlan }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { MonthlyPlanDeleteButton } from "@/components/monthly-planning/monthly-plan-delete-button";

afterEach(cleanup);

// PROFEA-173: eliminar una planificación pide confirmación antes de borrar.
describe("PROFEA-173 eliminar planificación", () => {
  it("solo borra después de confirmar y vuelve al listado", async () => {
    render(<MonthlyPlanDeleteButton planId="plan-1" />);
    fireEvent.click(screen.getByRole("button", { name: /Eliminar planificación/ }));
    expect(deleteMonthlyPlan).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sí, eliminar" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/app/planificacion-mensual"));
    expect(deleteMonthlyPlan).toHaveBeenCalledWith("plan-1");
  });
});
