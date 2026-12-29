// @vitest-environment jsdom
/** PROFEA-480: una semana sin actividad no llama a la IA ni crea resumen; se informa al docente. */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const state = vi.hoisted(() => ({
  rows: {} as Record<string, Array<Record<string, unknown>>>,
  summary: null as Record<string, unknown> | null,
  upserts: 0,
  ai: 0,
  toasts: [] as string[],
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: (table: string) => {
      const chain: Record<string, unknown> = {
        select: () => chain,
        eq: () => chain,
        in: () => chain,
        gte: () => chain,
        lte: () => chain,
        maybeSingle: async () => ({ data: null }),
        single: async () => (table === "weekly_summaries" ? { data: state.summary, error: null } : { data: null }),
        upsert: () => {
          state.upserts += 1;
          return { select: () => ({ single: async () => ({ data: { id: "s1" }, error: null }) }) };
        },
        then: (resolve: (value: unknown) => void) => resolve({ data: state.rows[table] ?? [], error: null }),
      };
      return chain;
    },
  }),
}));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => undefined,
  isLegalAcceptanceRequiredError: () => false,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: async () => {
    state.ai += 1;
    return { result: "texto" };
  },
}));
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

import { generateWeeklySummary, generateWeeklySummaryNarrative } from "@/app/actions/weekly-summary";
import { GenerateWeeklySummaryButton } from "@/components/weekly-summary/generate-weekly-summary-button";

const emptyRow = {
  id: "s1",
  week_start: "2026-12-21",
  week_end: "2026-12-27",
  counts: { evaluations_total: 0, evaluations_closed: 0, alerts_open: 0, alerts_resolved: 0, tasks_open: 0, tasks_done: 0 },
  alerts_dismissed: 0,
  tasks_dismissed: 0,
  messages_sent: 0,
};

describe("PROFEA-480: semana sin actividad", () => {
  beforeEach(() => {
    state.rows = {};
    state.summary = null;
    state.upserts = 0;
    state.ai = 0;
    state.toasts.length = 0;
  });
  afterEach(cleanup);

  it("no crea el resumen y lo informa", async () => {
    await expect(generateWeeklySummary()).resolves.toMatchObject({ noActivity: true, summaryId: null });
    expect(state.upserts).toBe(0);
  });

  it("una tarea descartada sí cuenta como actividad", async () => {
    state.rows = { teacher_tasks: [{ id: "t1", status: "dismissed" }] };
    await expect(generateWeeklySummary()).resolves.toMatchObject({ summaryId: "s1" });
    expect(state.upserts).toBe(1);
  });

  it("un resumen guardado sin actividad no llama a la IA", async () => {
    state.summary = emptyRow;
    await expect(generateWeeklySummaryNarrative("s1")).resolves.toMatchObject({ noActivity: true });
    expect(state.ai).toBe(0);
  });

  it("un resumen con actividad sigue usando la IA", async () => {
    state.summary = { ...emptyRow, messages_sent: 2 };
    await expect(generateWeeklySummaryNarrative("s1")).resolves.toEqual({ narrativeText: "texto" });
    expect(state.ai).toBe(1);
  });

  it("el botón muestra el aviso y no pide el texto a la IA", async () => {
    state.summary = emptyRow;
    render(<GenerateWeeklySummaryButton />);
    fireEvent.click(screen.getByRole("button", { name: /Generar resumen semanal/ }));
    await waitFor(() => expect(state.toasts).toHaveLength(1));
    expect(state.toasts[0]).toBe("No hubo actividad esta semana, así que no se generó un resumen.");
    expect(state.ai).toBe(0);
  });
});
