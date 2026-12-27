import { beforeEach, describe, expect, it, vi } from "vitest";

const prompts = vi.hoisted(() => [] as string[]);

const section = (n: number) => ({
  section_id: `section_${n}`,
  order_index: n - 1,
  title: `Sección ${n}`,
  question_type: "alternatives",
  topic: "Fracciones",
  skill: "Aplicar",
  question_count: 2,
  points_per_question: 5,
  difficulty: "medium",
  instructions: "",
  answer_expectation: "",
  requires_calculation_steps: false,
});

const blueprint = vi.hoisted(() => ({ sections: [] as unknown[] }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from: (table: string) => {
      const doc = {
        id: "doc-1",
        status: "blueprint_ready",
        source_type: "manual",
        title: "Prueba de fracciones",
        subject: "Matemática",
        level: "4° Básico",
        difficulty: "medium",
        include_answers: true,
        contents_text: "Suma de fracciones",
        blueprint_json: {
          version: 1,
          material_goal: "Practicar fracciones",
          estimated_total_questions: 8,
          estimated_total_points: 40,
          sections: blueprint.sections,
        },
      };
      const result = { data: table === "test_prep_questions" ? [] : doc, error: null };
      const query: Record<string, unknown> = {};
      for (const method of ["select", "eq", "limit", "insert", "update", "delete"]) query[method] = () => query;
      query.single = async () => result;
      query.then = (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve);
      return query;
    },
  }),
}));

vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn(async () => undefined),
  isLegalAcceptanceRequiredError: () => false,
}));

vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: async (args: { execute: (ctx: unknown) => Promise<unknown> }) => ({
    result: await args.execute({}),
  }),
}));

vi.mock("@/lib/ai-orchestration", () => ({
  runAiOperation: async (input: { prompt: string }) => {
    prompts.push(input.prompt);
    return { ok: true, text: "{}" };
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import { generateTestPrepQuestions } from "@/app/actions/test-prep";

describe("PROFEA-960 — las preguntas finales respetan la estructura aprobada", () => {
  beforeEach(() => {
    prompts.length = 0;
    blueprint.sections = [section(1), section(2), section(3), section(4)];
  });

  it.each(["ahorro", "standard", "completo"] as const)(
    "modo %s: pide las 8 preguntas y 40 puntos de la estructura, no un rango del modo",
    async (creditMode) => {
      await generateTestPrepQuestions("doc-1", { creditMode });

      expect(prompts).toHaveLength(1);
      expect(prompts[0]).toContain("exactamente 8 preguntas en total (40 puntos)");
      expect(prompts[0]).not.toMatch(/entre \d+ y \d+ preguntas/);
    },
  );
});
