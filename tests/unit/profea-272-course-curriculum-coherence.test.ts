/**
 * PROFEA-272 — la cobertura de objetivos del curso no cuenta como trabajado lo que el docente
 * dejó pendiente y reconoce el mismo OA aunque esté escrito sin el cero.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  rows: {} as Record<string, unknown>,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from: (table: string) => {
      const result = () => ({ data: state.rows[table] ?? null, error: null });
      const query: Record<string, unknown> = {};
      for (const method of ["select", "eq", "limit"]) query[method] = () => query;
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

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import { getCourseCurriculumCoverage } from "@/app/actions/curriculum";

const tracker = (isCovered: boolean) => ({
  id: "r1",
  title: "Seguimiento OA: OA 04",
  description: "Registro docente de avance pedagógico para OA 04",
  learning_objective: "OA 04",
  metadata: { is_manual_oa: false, is_covered: isCovered },
});

const oa04 = async () => {
  const res = await getCourseCurriculumCoverage("course-1");
  return res.data!.objectives.find((o) => o.code === "OA 04")!;
};

describe("PROFEA-272 — coherencia de la cobertura curricular del curso", () => {
  beforeEach(() => {
    state.rows = {
      courses: { id: "course-1", name: "Matemática 2° Básico", level: "2° Básico" },
      evaluations: [],
      monthly_plans: [],
      teaching_resources: [],
    };
  });

  it("un objetivo que el docente volvió a marcar como pendiente no cuenta como trabajado", async () => {
    state.rows.teaching_resources = [tracker(false)];

    expect(await oa04()).toMatchObject({ isCovered: false, coveredSources: [] });
  });

  it("un objetivo marcado por el docente cuenta como trabajado", async () => {
    state.rows.teaching_resources = [tracker(true)];

    expect(await oa04()).toMatchObject({ isCovered: true, coveredSources: ["Marcado por docente"] });
  });

  it("si además hay una evaluación, sigue trabajado aunque se quite la marca", async () => {
    state.rows.teaching_resources = [tracker(false)];
    state.rows.evaluations = [{ id: "e1", title: "Control 1", oa_codes: ["OA 04"] }];

    expect(await oa04()).toMatchObject({ isCovered: true, coveredSources: ["Evaluación: Control 1"] });
  });

  it("reconoce «OA 4» de una semana planificada como OA 04", async () => {
    state.rows.monthly_plans = [
      { id: "p1", monthly_plan_weeks: [{ week_number: 2, proposed_objectives: "Trabajar OA 4 con material concreto" }] },
    ];

    expect(await oa04()).toMatchObject({ isCovered: true, coveredSources: ["Plan Semanal Sem 2"] });
  });
});
