/**
 * PROFEA-959: cuando la ruta normal del informe falla y entra el modo de respaldo,
 * la IA también recibe la prohibición de afirmar hechos que nadie entregó.
 */
import { describe, it, expect, vi } from "vitest";

const state = vi.hoisted(() => ({ prompts: [] as string[] }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }) },
    from: (table: string) => {
      const data = table === "courses" ? { id: "c1", name: "4° B", level: "4° básico" } : null;
      const chain = { select: () => chain, eq: () => chain, single: async () => ({ data }) };
      return chain;
    },
  }),
}));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => {},
  isLegalAcceptanceRequiredError: () => false,
}));
vi.mock("@/lib/ai/graph/report/workflow", () => ({
  getReportGraph: async () => ({
    getState: async () => ({ next: [], values: {} }),
    stream: async () => {
      throw new Error("connection terminated");
    },
  }),
}));
vi.mock("@/lib/profea-usage", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  runWithProfeaUsage: async ({ execute }: { execute: (ctx: unknown) => Promise<unknown> }) => ({
    result: await execute({}),
  }),
}));
vi.mock("@/lib/ai-orchestration", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  runAiOperation: async ({ prompt }: { prompt: string }) => {
    state.prompts.push(prompt);
    return { text: "Borrador" };
  },
}));

describe("PROFEA-959 — informe en modo de respaldo", () => {
  it("el prompt de respaldo incluye la regla de veracidad", async () => {
    const { runReportAgent } = await import("@/app/actions/report");
    const events: unknown[] = [];
    for await (const event of runReportAgent("hilo", {
      courseId: "c1",
      docType: "informe_progreso",
      context: "Completó la unidad de números.",
    })) {
      events.push(event);
    }

    expect(events).toContainEqual(expect.objectContaining({ draft: { body: "Borrador" } }));
    expect(state.prompts).toHaveLength(1);
    expect(state.prompts[0]).toContain("REGLA DE VERACIDAD");
    expect(state.prompts[0]).toContain("No inventes ni supongas actitudes");
    expect(state.prompts[0]).toContain("[fortaleza observada]");
  });
});
