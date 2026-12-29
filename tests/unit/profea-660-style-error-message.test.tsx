// @vitest-environment jsdom
/** PROFEA-660: en producción Next oculta el motivo del rechazo; el docente igual debe leer algo útil. */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const state = vi.hoisted(() => ({ error: null as Error | null, toasts: [] as string[] }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false }) }));
vi.mock("@/components/auth/auth-required-dialog", () => ({ AuthRequiredDialog: () => null }));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: (m: string) => state.toasts.push(m) },
}));
vi.mock("@/app/actions/style", () => ({
  saveStyleProfile: vi.fn(),
  generateStyleProfile: async () => {
    throw state.error;
  },
}));

import { StyleProfileWizard } from "@/components/style/style-profile-wizard";

async function analyze() {
  render(<StyleProfileWizard />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "texto ficticio de ejemplo. ".repeat(10) } });
  fireEvent.click(screen.getByRole("button", { name: /Analizar mi Estilo/ }));
  await waitFor(() => expect(state.toasts).toHaveLength(1));
  return state.toasts[0];
}

describe("PROFEA-660: error al analizar el estilo", () => {
  beforeEach(() => {
    state.toasts.length = 0;
  });
  afterEach(cleanup);

  it.each([
    "An error occurred in the Server Components render. The specific message is omitted in production builds.",
    "Minified React error #441; visit https://react.dev/errors/441 for the full message.",
  ])("un error ocultado por el servidor se explica en español", async (hidden) => {
    state.error = Object.assign(new Error(hidden), { digest: "123" });
    const shown = await analyze();
    expect(shown).not.toMatch(/Server Components|Minified|react\.dev/);
    expect(shown).toMatch(/No pudimos analizar tu estilo/);
    expect(shown).toMatch(/nombres ni RUT/);
    expect(shown).toMatch(/vuelve a iniciar sesión/);
  });

  it("un mensaje propio se muestra tal cual", async () => {
    state.error = new Error("Alcanzaste el límite de tu plan.");
    expect(await analyze()).toBe("Alcanzaste el límite de tu plan.");
  });
});
