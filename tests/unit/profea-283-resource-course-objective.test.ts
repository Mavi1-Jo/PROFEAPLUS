/**
 * PROFEA-283 — el recurso generado usa el nivel del curso elegido y no presenta como oficial
 * un objetivo de aprendizaje que el docente no escribió.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  prompts: [] as string[],
  inserted: [] as Array<Record<string, unknown>>,
}));

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => {},
  isLegalAcceptanceRequiredError: () => false,
}));
vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: async ({ execute }: { execute: (ctx: object) => Promise<unknown> }) => ({
    result: await execute({}),
  }),
}));
vi.mock("@/lib/ai-orchestration", () => ({
  runAiOperation: async ({ prompt }: { prompt: string }) => {
    state.prompts.push(prompt);
    return { text: JSON.stringify({ title: "T", description: "D", content_text: "C", tags: [] }) };
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        single: async () => ({
          data: table === "courses" ? { id: "course-1", level: "8° Básico" } : { id: "res-1", title: "T" },
          error: null,
        }),
        insert: (row: Record<string, unknown>) => {
          state.inserted.push(row);
          return query;
        },
      };
      return query;
    },
  }),
}));

import { generateTeachingResource } from "@/app/actions/resources";

beforeEach(() => {
  state.prompts = [];
  state.inserted = [];
});

describe("PROFEA-283 — curso y objetivo en los recursos generados", () => {
  it("usa el nivel del curso elegido si el docente no escribió uno", async () => {
    await generateTeachingResource({ courseId: "course-1", subject: "Matemática", level: null });

    expect(state.prompts[0]).toContain("- Nivel/curso: 8° Básico");
    expect(state.inserted[0]).toMatchObject({ level: "8° Básico" });
  });

  it("respeta el nivel que escribió el docente", async () => {
    await generateTeachingResource({ courseId: "course-1", subject: "Matemática", level: "7° Básico" });

    expect(state.prompts[0]).toContain("- Nivel/curso: 7° Básico");
    expect(state.inserted[0]).toMatchObject({ level: "7° Básico" });
  });

  it("sin objetivo pide no inventar códigos ni objetivos oficiales", async () => {
    await generateTeachingResource({ subject: "Ciencias Naturales" });

    expect(state.prompts[0]).toContain("no inventes códigos OA");
    expect(state.prompts[0]).toContain("Objetivo propuesto (por confirmar)");
    expect(state.prompts[0]).not.toContain("alineado al OA");
  });

  it("con solo un código pide declarar el tema supuesto y no presentarlo como oficial", async () => {
    await generateTeachingResource({ subject: "Matemática", learningObjective: "OA7" });

    expect(state.prompts[0]).toContain("- Objetivo de aprendizaje (OA): OA7");
    expect(state.prompts[0]).toContain("No presentes como texto oficial del currículum");
    expect(state.prompts[0]).toContain("Tema supuesto para el código (verifica que corresponda)");
  });
});
