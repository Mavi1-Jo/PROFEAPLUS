/**
 * PROFEA-282 — la trayectoria del estudiante se calcula en orden cronológico: quien mejora
 * no puede aparecer "a la baja" porque la ficha liste primero lo más reciente.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({ tables: {} as Record<string, Array<Record<string, unknown>>> }));

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from: (table: string) => {
      let rows: Row[] = [...(db.tables[table] ?? [])];
      const query = {
        select: () => query,
        order: () => query,
        eq: (column: string, value: unknown) => {
          rows = rows.filter((r) => r[column] === value);
          return query;
        },
        single: async () => ({ data: rows[0] ?? null, error: rows[0] ? null : { message: "not found" } }),
        then: (resolve: (v: { data: Row[]; error: null }) => unknown) => resolve({ data: rows, error: null }),
      };
      return query;
    },
  }),
}));

import { getStudentEvidencePortfolio } from "@/app/actions/evidence-center";

const result = (id: string, grade: number, date: string) => ({
  user_id: "user-1",
  student_id: "student-1",
  id: `gb-${id}`,
  evaluation_id: id,
  evaluations: { id, title: `Prueba ${id}`, oa_codes: [], max_score: 7 },
  grade_numeric: grade,
  status: "published",
  published_at: date,
  created_at: date,
});

async function portfolio(grades: Array<[number, string]>) {
  db.tables.gradebook_entries = grades.map(([grade, date], i) => result(`e${i}`, grade, date));
  const res = await getStudentEvidencePortfolio("student-1");
  expect(res.success).toBe(true);
  return { trend: res.portfolio!.summary.trend, alerts: res.alerts!.map((a) => a.alert_type) };
}

beforeEach(() => {
  db.tables = {
    students: [{ id: "student-1", course_id: "course-1", user_id: "user-1", first_name: "Ana", last_name: "Rojas" }],
    courses: [{ id: "course-1", user_id: "user-1", name: "4° A", level: "4° Básico" }],
  };
});

describe("PROFEA-282 — trayectoria en orden cronológico", () => {
  it("un estudiante que mejora no aparece a la baja", async () => {
    const { trend, alerts } = await portfolio([
      [2.0, "2026-03-10T10:00:00Z"],
      [3.0, "2026-04-10T10:00:00Z"],
      [4.0, "2026-05-10T10:00:00Z"],
    ]);

    expect(trend).toBe("IMPROVING");
    expect(alerts).not.toContain("DECLINING_PERFORMANCE");
  });

  it("un estudiante que baja genera la alerta, en cualquier orden de llegada", async () => {
    const { trend, alerts } = await portfolio([
      [2.0, "2026-05-10T10:00:00Z"],
      [4.0, "2026-03-10T10:00:00Z"],
      [3.0, "2026-04-10T10:00:00Z"],
    ]);

    expect(trend).toBe("DECLINING");
    expect(alerts).toContain("DECLINING_PERFORMANCE");
  });
});
