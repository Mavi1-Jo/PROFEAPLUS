/**
 * PROFEA-273 — la preparación de pruebas lleva a las preguntas finales el temario y los objetivos
 * del propio docente, y no usa ni inventa los que faltan o son ajenos.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  prompts: [] as string[],
  filters: [] as Array<{ table: string; column: string; value: unknown }>,
  rows: {} as Record<string, unknown>,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from: (table: string) => {
      const result = () => ({ data: state.rows[table] ?? null, error: null });
      const query: Record<string, unknown> = {};
      for (const method of ["select", "limit", "insert", "update", "delete", "in", "order"]) query[method] = () => query;
      query.eq = (column: string, value: unknown) => {
        state.filters.push({ table, column, value });
        return query;
      };
      query.single = async () => result();
      query.then = (resolve: (value: unknown) => unknown) => Promise.resolve(result()).then(resolve);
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
    state.prompts.push(input.prompt);
    return { ok: true, text: "{}" };
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import { generateTestPrepQuestions } from "@/app/actions/test-prep";

const DOC = {
  id: "doc-1",
  status: "blueprint_ready",
  source_type: "manual",
  title: "Prueba de fracciones",
  subject: "Matemática",
  level: "4° Básico",
  difficulty: "medium",
  include_answers: true,
  contents_text: null as string | null,
  objective_text: null as string | null,
  blueprint_json: {
    version: 1,
    material_goal: "Practicar fracciones",
    estimated_total_questions: 2,
    sections: [
      {
        section_id: "s1",
        order_index: 0,
        title: "Alternativas",
        question_type: "alternatives",
        topic: "Fracciones",
        skill: "Aplicar",
        question_count: 2,
        points_per_question: 1,
        difficulty: "medium",
      },
    ],
  },
};

const prompt = async () => {
  await generateTestPrepQuestions("doc-1");
  expect(state.prompts).toHaveLength(1);
  return state.prompts[0];
};

describe("PROFEA-273 — temario y objetivos en las preguntas finales", () => {
  beforeEach(() => {
    state.prompts.length = 0;
    state.filters.length = 0;
    state.rows = { test_prep_documents: { ...DOC }, test_prep_questions: [] };
  });

  it("lleva el temario y el objetivo escritos por el docente", async () => {
    state.rows.test_prep_documents = { ...DOC, contents_text: "Suma de fracciones", objective_text: "Sumar fracciones" };

    const sent = await prompt();

    expect(sent).toContain("Suma de fracciones");
    expect(sent).toContain("Objetivo: Sumar fracciones");
  });

  it("sin objetivo registrado lo dice y no agrega OA", async () => {
    const sent = await prompt();

    expect(sent).toContain("Objetivo: (no especificado)");
    expect(sent).not.toContain("Objetivos de Aprendizaje");
  });

  it("lleva los objetivos y contenidos de las semanas planificadas, solo del docente", async () => {
    state.rows.test_prep_documents = { ...DOC, source_type: "monthly_plan", source_plan_id: "plan-1", source_week_ids: ["w1"] };
    state.rows.monthly_plans = { subject: "Matemática", level: "4° Básico" };
    state.rows.monthly_plan_weeks = [
      { week_number: 1, proposed_objectives: "Representar fracciones", proposed_content: "Fracciones propias" },
    ];

    const sent = await prompt();

    expect(sent).toContain("Representar fracciones");
    expect(sent).toContain("Fracciones propias");
    expect(state.filters).toContainEqual({ table: "monthly_plan_weeks", column: "user_id", value: "user-1" });
  });

  it("lleva los OA de la evaluación base, solo del docente", async () => {
    state.rows.test_prep_documents = { ...DOC, source_type: "evaluation", source_evaluation_id: "eval-1" };
    state.rows.evaluations = { id: "eval-1", title: "Control 1", oa_codes: ["MA04 OA 08", { code: "MA04 OA 09" }] };

    const sent = await prompt();

    expect(sent).toContain("Objetivos de Aprendizaje: MA04 OA 08, MA04 OA 09");
    expect(state.filters).toContainEqual({ table: "evaluations", column: "user_id", value: "user-1" });
  });

  it("si la evaluación base ya no existe o es ajena, genera sin sus OA", async () => {
    state.rows.test_prep_documents = { ...DOC, source_type: "evaluation", source_evaluation_id: "eval-ajena" };

    const sent = await prompt();

    expect(sent).not.toContain("Objetivos de Aprendizaje");
  });
});
