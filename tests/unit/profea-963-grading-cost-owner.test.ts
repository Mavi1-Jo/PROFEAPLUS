import { describe, it, expect, vi, beforeEach } from "vitest";

// PROFEA-963: sin userId el Gateway no registra el costo de la llamada.
// Recorre el flujo real (grafo, pausa y correcciones) con el Gateway simulado.
const calls: { userId?: string | null; prompt: string }[] = [];
let reviews: string[] = [];

vi.mock("@/lib/ai-orchestration/aulaguard", () => ({
  runGuardedAiGateway: async (req: { userId?: string | null; prompt: string }) => {
    calls.push(req);
    const isReview = req.prompt.startsWith("Eres un Profesor Jefe Revisor");
    return {
      text: JSON.stringify({
        suggested_grade: "5.5",
        justification: "j",
        strengths: ["a"],
        improvements: ["b"],
        feedback_for_student: "Buen trabajo",
        status: isReview ? (reviews.shift() ?? "BIEN") : "BIEN",
        feedback: "f",
      }),
    };
  },
}));
vi.mock("@/lib/ai/graph/checkpointer", async () => {
  const { MemorySaver } = await import("@langchain/langgraph");
  const saver = new MemorySaver();
  return { getActiveCheckpointer: () => saver, ensureSetup: async () => {} };
});
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => {},
  isLegalAcceptanceRequiredError: () => false,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "docente-1" } } }) } }),
}));
vi.mock("@/lib/profea-usage", () => ({
  runWithProfeaUsage: async (o: { execute: (ctx: object) => Promise<unknown> }) => ({ result: await o.execute({}) }),
}));

import { runGradingAgent } from "@/app/actions/grading";

const input = { title: "Prueba", studentResponse: "La respuesta del estudiante sobre el tema." };

async function run(threadId: string, humanFeedback?: string) {
  const events: { status?: string; error?: string }[] = [];
  for await (const event of runGradingAgent(threadId, input, humanFeedback)) events.push(event);
  expect(events.find((e) => e.error)).toBeUndefined();
  return events.at(-1)?.status;
}

describe("PROFEA-963 costo de Corregir asociado al docente", () => {
  beforeEach(() => {
    calls.length = 0;
    reviews = [];
  });

  it("evaluador, revisor, corrector y versión final envían el userId de la sesión", async () => {
    reviews = ["MAL", "BIEN"];
    expect(await run("t-963-a")).toBe("requires_human_approval");
    expect(await run("t-963-a", "")).toBe("completed");
    // evaluador, revisor, corrector, revisor, versión final
    expect(calls).toHaveLength(5);
    expect(calls.map((c) => c.userId)).toEqual(Array(5).fill("docente-1"));
  });

  it("también al aplicar las correcciones del docente", async () => {
    expect(await run("t-963-b")).toBe("requires_human_approval");
    calls.length = 0;
    await run("t-963-b", "Baja un poco la nota.");
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.map((c) => c.userId)).toEqual(Array(calls.length).fill("docente-1"));
  });
});
