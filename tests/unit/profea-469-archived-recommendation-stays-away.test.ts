/**
 * PROFEA-469 — una recomendación que el docente archivó no vuelve a aparecer al
 * buscar recomendaciones otra vez, y una nota que no califica no genera ninguna.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
let tables: Record<string, Row[]>;
let inserted: Row[];

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "docente-1" } } }) },
    from: (table: string) => {
      let rows = [...(tables[table] ?? [])];
      const chain: Record<string, unknown> = {
        then: (resolve: (value: unknown) => unknown) => resolve({ data: rows, error: null }),
        neq: (column: string, value: unknown) => {
          rows = rows.filter((r) => r[column] !== value);
          return chain;
        },
        insert: (row: Row) => {
          inserted.push(row);
          return { select: () => ({ single: async () => ({ data: { id: `nueva-${inserted.length}` }, error: null }) }) };
        },
      };
      for (const method of ["select", "eq", "not", "order", "limit", "in"]) chain[method] = () => chain;
      return chain;
    },
  }),
}));

import { runDeterministicReinforcementEngine } from "@/app/actions/reinforcement-engine";

const entry = (grade: number): Row => ({
  id: "nota-1",
  evaluation_id: "eval-1",
  student_id: "alumno-1",
  course_id: "curso-1",
  grade_numeric: grade,
  evaluations: { id: "eval-1", title: "Prueba ficticia", subject: "Lenguaje", oa_codes: ["OA 4"] },
  courses: { id: "curso-1", name: "6° A", level: "6° Básico" },
});

const suggestion = (status: string): Row => ({
  id: "previa",
  evaluation_id: "eval-1",
  student_id: "alumno-1",
  status,
  metadata: { fingerprint: "low_grade_individual:eval-1:alumno-1" },
});

describe("PROFEA-469: recomendaciones de práctica", () => {
  beforeEach(() => {
    inserted = [];
    tables = { gradebook_entries: [entry(3.0)], reinforcement_suggestions: [] };
  });

  it("una nota baja crea un borrador para revisar", async () => {
    await runDeterministicReinforcementEngine();
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({ status: "draft", student_id: "alumno-1" });
  });

  it.each(["draft", "applied", "archived"])("no la repite si ya existe en estado %s", async (status) => {
    tables.reinforcement_suggestions = [suggestion(status)];
    const result = await runDeterministicReinforcementEngine();
    expect(inserted).toHaveLength(0);
    expect(result.skipped).toBe(1);
  });

  it("una nota suficiente no genera recomendación", async () => {
    tables.gradebook_entries = [entry(5.5)];
    await runDeterministicReinforcementEngine();
    expect(inserted).toHaveLength(0);
  });
});
