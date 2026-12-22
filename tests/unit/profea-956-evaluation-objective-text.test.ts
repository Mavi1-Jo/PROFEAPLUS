import { beforeEach, describe, expect, it, vi } from "vitest";

const inserts: Array<Record<string, unknown>> = [];

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/entitlement-service", () => ({ assertResourceWithinLimit: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: (table: string) => {
      if (table === "courses") {
        const q: Record<string, unknown> = {};
        q.select = () => q;
        q.eq = () => q;
        q.single = async () => ({ data: { id: "c1" }, error: null });
        return q;
      }
      if (table === "evaluations") {
        return {
          insert: (row: Record<string, unknown>) => {
            inserts.push(row);
            return { select: () => ({ single: async () => ({ data: { id: "e1", ...row }, error: null }) }) };
          },
        };
      }
      const q: Record<string, unknown> = {};
      q.select = () => q;
      q.eq = () => q;
      q.then = (res: (v: unknown) => void) => res({ data: [], error: null });
      return q;
    },
  }),
}));

import { createEvaluation } from "@/app/actions/evaluations";

describe("PROFEA-956: el objetivo redactado por el profesor se conserva en la evaluacion", () => {
  beforeEach(() => {
    inserts.length = 0;
  });

  it("guarda el texto libre junto a los codigos OA", async () => {
    await createEvaluation({
      courseId: "c1",
      title: "Prueba 1",
      oaCodes: ["OA 04"],
      objectiveText: "  Resolver ecuaciones de primer grado  ",
    });
    expect(inserts[0]).toMatchObject({
      oa_codes: ["OA 04"],
      objective_text: "Resolver ecuaciones de primer grado",
    });
  });

  it("sin texto guarda null (no cadena vacia)", async () => {
    await createEvaluation({ courseId: "c1", title: "Prueba 2", objectiveText: "   " });
    expect(inserts[0].objective_text).toBeNull();
  });

  it("recorta a 2000 caracteres (limite de la columna)", async () => {
    await createEvaluation({ courseId: "c1", title: "Prueba 3", objectiveText: "a".repeat(5000) });
    expect((inserts[0].objective_text as string).length).toBe(2000);
  });
});
