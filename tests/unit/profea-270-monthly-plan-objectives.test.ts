/**
 * PROFEA-270 — la planificación mensual lleva a la IA los objetivos y contenidos del propio docente:
 * cambia cuando cambia el OA y, si faltan datos, lo dice en vez de rellenarlos.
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
    rpc: async () => ({ data: { ok: true }, error: null }),
    from: (table: string) => {
      const result = () => ({ data: state.rows[table] ?? null, count: 0, error: null });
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

import { analyzeMonthlyPlanDocument, generateMonthlyPlanWeekMaterials } from "@/app/actions/monthly-planning";
import { CANONICAL_BASELINE_OAS, formatObjectiveWithProvenance } from "@/lib/curriculum/curriculum-engine-service";

const [OA_A, OA_B] = CANONICAL_BASELINE_OAS.filter((oa) => oa.subject === "MATEMATICAS").map(formatObjectiveWithProvenance);

const PLAN = {
  id: "plan-1",
  subject: "Matemática",
  level: "4° Básico",
  month_year: "2027-03",
  weeks_count: 4,
  general_objective: null as string | null,
  inclusive_focus: false,
  course_id: null,
  hours_per_week: null,
  teaching_style: null,
};

const monthPrompt = async (generalObjective: string | null) => {
  state.prompts.length = 0;
  state.rows.monthly_plans = { ...PLAN, general_objective: generalObjective };
  await analyzeMonthlyPlanDocument("plan-1");
  expect(state.prompts).toHaveLength(1);
  return state.prompts[0];
};

describe("PROFEA-270 — objetivos y contenidos en la planificación mensual", () => {
  beforeEach(() => {
    state.prompts.length = 0;
    state.filters.length = 0;
    state.rows = { monthly_plan_documents: [] };
  });

  it("lleva el OA elegido con su procedencia y cambia cuando cambia el OA", async () => {
    const before = await monthPrompt(OA_A);
    const after = await monthPrompt(OA_B);

    expect(before).toContain(`Objetivo general: ${OA_A}`);
    expect(after).toContain(`Objetivo general: ${OA_B}`);
    expect(after).not.toContain(OA_A);
    expect(state.filters).toContainEqual({ table: "monthly_plans", column: "user_id", value: "user-1" });
  });

  it("sin objetivo ni documento lo dice y no agrega OA del catálogo", async () => {
    const sent = await monthPrompt(null);

    expect(sent).toContain("Objetivo general: no especificado");
    expect(sent).toContain("No se proporcionó documento base");
    for (const oa of CANONICAL_BASELINE_OAS) expect(sent).not.toContain(oa.description);
  });

  it("los materiales de una semana usan sus objetivos y contenidos, y señalan los que faltan", async () => {
    state.rows.monthly_plans = { ...PLAN, general_objective: OA_A };
    state.rows.monthly_plan_weeks = {
      id: "w1",
      plan_id: "plan-1",
      status: "generated",
      week_number: 1,
      week_label: "Fracciones",
      proposed_objectives: "Representar fracciones",
      proposed_content: null,
      proposed_activities: null,
    };

    await generateMonthlyPlanWeekMaterials("w1", { materialTypes: ["test"] });

    expect(state.prompts).toHaveLength(1);
    expect(state.prompts[0]).toContain("Objetivos propuestos: Representar fracciones");
    expect(state.prompts[0]).toContain("Contenidos: no especificados");
    expect(state.filters).toContainEqual({ table: "monthly_plan_weeks", column: "user_id", value: "user-1" });
  });
});
