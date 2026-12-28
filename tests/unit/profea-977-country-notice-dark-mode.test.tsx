// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

vi.mock("@/app/actions/account-country", () => ({ confirmAccountCountry: vi.fn() }));

import { AccountCountryConfirm } from "@/components/account/account-country-confirm";

afterEach(cleanup);

describe("PROFEA-977: aviso de país legible en modo oscuro", () => {
  it("la variante de banner define fondo, borde y texto oscuros", () => {
    render(<AccountCountryConfirm initialCountry={null} isUserConfirmed={false} compact />);
    const box = screen.getByRole("region", { name: "Confirmar país de la cuenta" });
    expect(box.className).toMatch(/\bdark:bg-/);
    expect(box.className).toMatch(/\bdark:border-/);
    expect(box.className).toMatch(/\bdark:text-/);
  });
});
