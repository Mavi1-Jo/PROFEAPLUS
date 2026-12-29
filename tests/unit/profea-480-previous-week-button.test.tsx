// @vitest-environment jsdom
/** PROFEA-480: el aviso de la semana anterior debe poder generar esa semana desde la página. */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const state = vi.hoisted(() => ({
  calls: [] as unknown[],
  noActivity: false,
  toasts: [] as string[],
  promptStatus: "not_generated" as string,
}));
const PREVIOUS = vi.hoisted(() => ({ weekStart: "2026-12-21", weekEnd: "2026-12-27" }));

vi.mock("@/app/actions/weekly-summary", () => ({
  generateWeeklySummary: async (input?: unknown) => {
    state.calls.push(input);
    return state.noActivity ? { summaryId: null, noActivity: true } : { summaryId: "s1" };
  },
  generateWeeklySummaryNarrative: async () => ({ narrativeText: "texto" }),
  getWeeklySummaries: async () => [],
  getProactiveWeeklySummaryPrompt: async () => ({
    showPrompt: true,
    status: state.promptStatus,
    previousWeekRange: PREVIOUS,
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) } }),
}));
vi.mock("@/components/weekly-summary/weekly-summary-card", () => ({ WeeklySummaryCard: () => null }));
vi.mock("@/components/weekly-summary/proactive-weekly-summary-banner", () => ({ ProactiveWeeklySummaryBanner: () => null }));
vi.mock("@/components/auth/auth-modal-trigger", () => ({ AuthModalTrigger: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false }) }));
vi.mock("@/hooks/use-ai-credit-confirmation-preference", () => ({
  useAiCreditConfirmationPreference: () => ({ confirmBeforeGenerate: false, setConfirmBeforeGenerate: () => undefined }),
}));
vi.mock("@/app/actions/ai-credits-ui", () => ({ getAiOperationEstimateForUi: async () => ({ ok: false }) }));
vi.mock("@/components/auth/auth-required-dialog", () => ({ AuthRequiredDialog: () => null }));
vi.mock("@/components/ai-credits/ai-credit-confirmation-dialog", () => ({ AiCreditConfirmationDialog: () => null }));
vi.mock("@/components/ai-credits/ai-credit-estimate-box", () => ({ AiCreditEstimateBox: () => null }));
vi.mock("@/components/ai-credits/ai-credit-mode-selector", () => ({ AiCreditModeSelector: () => null }));
vi.mock("@/components/ai-credits/ai-credit-confirmation-preference", () => ({ AiCreditConfirmationPreference: () => null }));
vi.mock("sonner", () => ({
  toast: {
    success: (m: string) => state.toasts.push(m),
    info: (m: string) => state.toasts.push(m),
    error: (m: string) => state.toasts.push(m),
  },
}));

import ResumenSemanalPage from "@/app/app/resumen-semanal/page";

const previousButton = () => screen.queryByRole("button", { name: "Generar resumen de la semana anterior" });

describe("PROFEA-480: resumen de la semana anterior", () => {
  beforeEach(() => {
    state.calls.length = 0;
    state.toasts.length = 0;
    state.noActivity = false;
    state.promptStatus = "not_generated";
  });
  afterEach(cleanup);

  it("genera la semana anterior, no la actual", async () => {
    render(await ResumenSemanalPage());
    fireEvent.click(previousButton()!);
    await waitFor(() => expect(state.toasts).toEqual(["Resumen semanal generado"]));
    expect(state.calls).toEqual([PREVIOUS]);
  });

  it("si la semana anterior no tuvo actividad, lo dice así", async () => {
    state.noActivity = true;
    render(await ResumenSemanalPage());
    fireEvent.click(previousButton()!);
    await waitFor(() =>
      expect(state.toasts).toEqual(["No hubo actividad la semana anterior, así que no se generó un resumen."]),
    );
  });

  it("no ofrece el botón cuando ese resumen ya existe", async () => {
    state.promptStatus = "draft";
    render(await ResumenSemanalPage());
    expect(previousButton()).toBeNull();
  });
});
