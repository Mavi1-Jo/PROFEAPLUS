// @vitest-environment jsdom
/** PROFEA-480: sin un resumen generado, el aviso no puede decir que ya está listo. */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const state = vi.hoisted(() => ({ summary: null as null | { id: string; status: string } }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: (table: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({ data: state.summary }),
        then: (resolve: (v: unknown) => unknown) => resolve({ count: table === "courses" ? 1 : 0 }),
      };
      return chain;
    },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import { getProactiveWeeklySummaryPrompt } from "@/app/actions/weekly-summary";
import { ProactiveWeeklySummaryBanner } from "@/components/weekly-summary/proactive-weekly-summary-banner";

const banner = async () => render(<ProactiveWeeklySummaryBanner prompt={await getProactiveWeeklySummaryPrompt()} />);

describe("PROFEA-480: aviso de la semana anterior", () => {
  beforeEach(() => {
    state.summary = null;
  });
  afterEach(cleanup);

  it("sin resumen generado, invita a prepararlo", async () => {
    await banner();
    expect(screen.queryByText(/está listo/)).toBeNull();
    expect(screen.getByRole("heading", { name: "Puedes preparar el resumen de la semana anterior" })).toBeDefined();
    expect(screen.getByRole("link", { name: /Preparar resumen/ }).getAttribute("href")).toBe("/app/resumen-semanal");
  });

  it("con un resumen en borrador, sigue diciendo que está listo para revisar", async () => {
    state.summary = { id: "s1", status: "draft" };
    await banner();
    expect(
      screen.getByRole("heading", { name: "Tu resumen pedagógico de la semana anterior está listo para revisar" })
    ).toBeDefined();
    expect(screen.getByRole("link", { name: /Revisar Resumen/ })).toBeDefined();
  });
});
