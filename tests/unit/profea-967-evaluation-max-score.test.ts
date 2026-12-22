/**
 * PROFEA-967: sin nota máxima en la evaluación, la base rechaza registrar la nota
 * desde Corregir ("Evaluation max_score is missing").
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const inserts: Array<{ table: string; row: unknown }> = [];

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "docente-1" } } }) },
    from(table: string) {
      const builder = {
        select: () => builder,
        eq: () => builder,
        insert(row: unknown) {
          inserts.push({ table, row });
          return builder;
        },
        single: async () => ({ data: { id: `${table}-1` }, error: null }),
        then: (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null }),
      };
      return builder;
    },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/entitlement-service", () => ({ assertResourceWithinLimit: vi.fn() }));

import { createEvaluation, createEvaluationWithRoster } from "@/app/actions/evaluations";

const input = { courseId: "curso-1", title: "Prueba ficticia" };

describe("PROFEA-967: nota máxima de las evaluaciones nuevas", () => {
  beforeEach(() => {
    inserts.length = 0;
  });

  it.each([
    ["createEvaluation", createEvaluation],
    ["createEvaluationWithRoster", createEvaluationWithRoster],
  ])("%s guarda nota máxima 7", async (_name, create) => {
    await create(input);

    const evaluation = inserts.find((i) => i.table === "evaluations");
    expect(evaluation?.row).toMatchObject({ max_score: 7 });
  });
});
