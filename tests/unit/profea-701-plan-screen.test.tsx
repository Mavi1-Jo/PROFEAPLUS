// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { ProfeaPlusPlanCard } from "@/components/subscription/profea-plus-plan-card";

// PROFEA-701: en Chile se muestra lo que se cobra (CLP 22.000) y la pantalla dice el plan actual.
describe("PROFEA-701 tarjeta del plan", () => {
  afterEach(() => cleanup());

  it("en Chile muestra CLP 22.000 y no USD 22", () => {
    render(<ProfeaPlusPlanCard showChilePrice currentPlan="free" />);
    expect(screen.getByText("CLP 22.000")).toBeTruthy();
    expect(screen.queryByText("USD 22")).toBeNull();
  });

  it("fuera de Chile muestra USD 22", () => {
    render(<ProfeaPlusPlanCard showChilePrice={false} currentPlan="free" />);
    expect(screen.getByText("USD 22")).toBeTruthy();
    expect(screen.queryByText("CLP 22.000")).toBeNull();
  });

  it.each([
    ["free", "Gratis"],
    ["profea_plus", "Profe A+"],
    ["admin", "Administrador"],
  ] as const)("indica el plan actual (%s)", (plan, nombre) => {
    render(<ProfeaPlusPlanCard showChilePrice currentPlan={plan} />);
    expect(screen.getByTestId("plan-actual").textContent).toBe(`Tu plan actual: ${nombre}`);
  });
});
