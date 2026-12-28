/**
 * PROFEA-272 — decisión de Profea (2026-12-28): en la cobertura de objetivos solo cuentan
 * las semanas que el docente aprobó, no las que la IA propuso.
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

const oa04ConSemana = async (status: string) => {
  state.rows.monthly_plans = [
    { id: "p1", monthly_plan_weeks: [{ week_number: 2, status, proposed_objectives: "Trabajar OA 04" }] },
  ];
  const res = await getCourseCurriculumCoverage("course-1");
  return res.data!.objectives.find((o) => o.code === "OA 04")!;
};

describe("PROFEA-272 — solo las semanas aprobadas cuentan en la cobertura", () => {
  beforeEach(() => {
    state.rows = {
      courses: { id: "course-1", name: "Matemática 2° Básico", level: "2° Básico" },
      evaluations: [],
      monthly_plans: [],
      teaching_resources: [],
    };
  });

  it.each(["proposed", "archived"])("una semana «%s» no cuenta como trabajada", async (status) => {
    expect(await oa04ConSemana(status)).toMatchObject({ isCovered: false, coveredSources: [] });
  });

  it.each(["approved", "generating", "generated", "in_use", "completed"])(
    "una semana «%s» cuenta como trabajada",
    async (status) => {
      expect(await oa04ConSemana(status)).toMatchObject({ isCovered: true, coveredSources: ["Plan Semanal Sem 2"] });
    }
  );
});
