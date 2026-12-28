// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

const COUNTS: Record<string, number> = { courses: 1, students: 3, messages: 4, reports: 0, evaluations: 2 };

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: (table: string) => ({
      select: () =>
        table === "profiles"
          ? { eq: () => ({ single: async () => ({ data: { plan: "free", display_name: "Profe" } }) }) }
          : Promise.resolve({ count: COUNTS[table] }),
    }),
  }),
}));
vi.mock("@/lib/usage", () => ({ getMonthlyUsage: async () => 0 }));
vi.mock("@/app/actions/weekly-summary", () => ({ getProactiveWeeklySummaryPrompt: async () => null }));
vi.mock("@/components/weekly-summary/proactive-weekly-summary-banner", () => ({ ProactiveWeeklySummaryBanner: () => null }));
vi.mock("@/components/auth/auth-modal-trigger", () => ({ AuthModalTrigger: () => null }));

import AppDashboard from "@/app/app/page";

afterEach(cleanup);

describe("PROFEA-287: el panel no presenta los mensajes como enviados", () => {
  it("cuenta los mensajes como guardados, porque la app no envía ni sabe si llegaron", async () => {
    const { container } = render(await AppDashboard());

    expect(screen.getByText("4 guardados")).toBeTruthy();
    expect(container.textContent).not.toMatch(/enviados/i);
  });
});
