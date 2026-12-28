// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  legal: vi.fn(),
  toastError: vi.fn(),
  usage: vi.fn(),
  credits: vi.fn(),
  generate: vi.fn(),
  generateQuestions: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { error: mocks.toastError, success: vi.fn(), info: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: mocks.legal,
  isLegalAcceptanceRequiredError: (e: unknown) => e instanceof Error && e.name === "LegalAcceptanceRequiredError",
}));
vi.mock("@/lib/supabase/server", () => {
  const query = {
    select: () => query,
    eq: () => query,
    single: async () => ({ data: null }),
  };
  return {
    createClient: async () => ({
      auth: { getUser: async () => ({ data: { user: { id: "docente" } } }) },
      from: () => query,
    }),
  };
});
vi.mock("@/lib/ai-credit-guard", () => ({ runWithAiCredits: mocks.credits }));
vi.mock("@/lib/profea-usage", () => ({ runWithProfeaUsage: mocks.usage }));
vi.mock("@/lib/ai/graph/report/workflow", () => ({
  getReportGraph: async () => ({ getState: async () => ({ next: [], values: {} }), stream: vi.fn() }),
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false }) }));
vi.mock("@/hooks/use-ai-credit-confirmation-preference", () => ({
  useAiCreditConfirmationPreference: () => ({ confirmBeforeGenerate: false, setConfirmBeforeGenerate: vi.fn() }),
}));
vi.mock("@/app/actions/ai-credits-ui", () => ({
  getAiOperationEstimateForUi: async () => ({ ok: false }),
  getAiCreditEstimateWithBalance: async () => ({ ok: false }),
}));
vi.mock("@/components/auth/auth-required-dialog", () => ({
  AuthRequiredDialog: ({ open }: { open: boolean }) => (open ? <div data-testid="inicio-de-sesion" /> : null),
}));

const AUTH = { error: "Tu sesión venció. Inicia sesión nuevamente para continuar.", code: "AUTH_REQUIRED" };
const LIMIT = "Alcanzaste el límite de IA avanzada por ahora. Puedes seguir usando funciones simples con IA estándar.";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.legal.mockResolvedValue({ userId: "docente" });
});
afterEach(() => {
  cleanup();
  vi.doUnmock("@/app/actions/resources");
  vi.doUnmock("@/app/actions/question-bank");
  vi.resetModules();
});

describe("PROFEA-955: sesión vencida en Recursos y Banco de preguntas", () => {
  it("Recursos responde con código de autenticación, sin consumir IA", async () => {
    mocks.legal.mockRejectedValueOnce(new Error("No autenticado."));
    const { generateTeachingResource } = await import("@/app/actions/resources");
    await expect(generateTeachingResource({ subject: "Historia" })).resolves.toEqual({ resource: null, ...AUTH });
    expect(mocks.credits).not.toHaveBeenCalled();
  });

  it("Banco de preguntas responde con código de autenticación, sin consumir IA", async () => {
    mocks.legal.mockRejectedValueOnce(new Error("No autenticado."));
    const { generateQuestionBankItems } = await import("@/app/actions/question-bank");
    await expect(generateQuestionBankItems({ subject: "Historia" })).resolves.toEqual({ inserted: [], count: 0, ...AUTH });
    expect(mocks.credits).not.toHaveBeenCalled();
  });

  it.each([
    ["Recursos", "@/app/actions/resources", "generateTeachingResource", "@/components/resources/generate-resource-button", "GenerateResourceButton", /Generar recurso con IA/, /^Generar recurso$/],
    ["Banco de preguntas", "@/app/actions/question-bank", "generateQuestionBankItems", "@/components/question-bank/generate-questions-button", "GenerateQuestionsButton", /Generar preguntas con IA/, /^Generar \d+ pregunta/],
  ])("%s: la pantalla abre una sola vez el inicio de sesión, sin aviso de error", async (_n, action, fn, component, name, openLabel, submitLabel) => {
    const call = vi.fn().mockResolvedValue(AUTH);
    vi.doMock(action, () => ({ [fn]: call }));
    const Button = (await import(component))[name];
    render(<Button />);
    fireEvent.click(screen.getByRole("button", { name: openLabel }));
    fireEvent.change(screen.getByPlaceholderText(/Matem|Histor|Lengua|Ciencias/i), { target: { value: "Historia" } });
    fireEvent.click(screen.getByRole("button", { name: submitLabel }));
    await waitFor(() => expect(screen.getAllByTestId("inicio-de-sesion")).toHaveLength(1));
    expect(call).toHaveBeenCalledTimes(1);
    expect(mocks.toastError).not.toHaveBeenCalled();
  });
});

describe("PROFEA-955: Informes con el cupo agotado", () => {
  it("el servidor envía el aviso del límite del plan, no el genérico", async () => {
    mocks.usage.mockRejectedValueOnce(new Error(LIMIT));
    const { runReportAgent } = await import("@/app/actions/report");
    const events: Array<{ error?: string }> = [];
    for await (const event of runReportAgent("hilo", { courseId: "curso", docType: "informe_semestral" }, undefined, undefined, {
      idempotencyKey: "clave-de-prueba",
    })) {
      events.push(event as { error?: string });
    }
    const error = events.find((e) => e.error)?.error;
    expect(error).toContain("Alcanzaste el límite temporal de IA avanzada");
    expect(error).not.toContain("No pudimos completar");
  });
});
