/**
 * PROFEA-276 — la ficha del estudiante usa solo resultados reales y registrados:
 * notas en su escala, un resultado por evaluación y ningún total de objetivos inventado.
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

const owned = { user_id: "user-1", student_id: "student-1" };
const evaluation = (id: string, maxScore: number | null = 7) => ({
  evaluation_id: id,
  evaluations: { id, title: `Prueba ${id}`, oa_codes: ["OA 04"], max_score: maxScore },
});
const gradebook = (id: string, grade: number, extra: Row = {}) => ({
  ...owned,
  ...evaluation(id),
  id: `gb-${id}`,
  grade_numeric: grade,
  status: "published",
  published_at: "2026-05-02T10:00:00Z",
  created_at: "2026-05-02T10:00:00Z",
  ...extra,
});
const correction = (id: string, score: number | null, extra: Row = {}) => ({
  ...owned,
  ...evaluation(id),
  id: `rec-${id}`,
  approved_score: score,
  status: "approved",
  approved_at: "2026-05-01T10:00:00Z",
  created_at: "2026-05-01T09:00:00Z",
  ...extra,
});
const submission = (id: string, grade: number, extra: Row = {}) => ({
  ...owned,
  ...evaluation(id),
  id: `sub-${id}`,
  grade_numeric: grade,
  submission_status: "submitted",
  submitted_at: "2026-05-01T10:00:00Z",
  created_at: "2026-05-01T09:00:00Z",
  ...extra,
});

async function portfolio() {
  const res = await getStudentEvidencePortfolio("student-1");
  expect(res.success).toBe(true);
  return { summary: res.portfolio!.summary, items: res.items!, alerts: res.alerts! };
}

beforeEach(() => {
  db.tables = {
    students: [{ id: "student-1", course_id: "course-1", user_id: "user-1", first_name: "Ana", last_name: "Rojas" }],
    courses: [{ id: "course-1", user_id: "user-1", name: "4° A", level: "4° Básico" }],
  };
});

describe("PROFEA-276 — ficha del estudiante con datos reales", () => {
  it("muestra la nota sobre la nota máxima de la evaluación, no sobre 10", async () => {
    db.tables.gradebook_entries = [gradebook("e1", 7)];

    const { items, summary } = await portfolio();

    expect(items[0].content).toMatchObject({ score: 7, max_score: 7, percentage: 100 });
    expect(summary.average_score).toBe(100);
  });

  it("sin nota máxima conocida no calcula porcentaje", async () => {
    db.tables.gradebook_entries = [gradebook("e1", 5.5, evaluation("e1", null))];

    const { items, summary } = await portfolio();

    expect(items[0].content.score).toBe(5.5);
    expect(items[0].content.percentage).toBeUndefined();
    expect(summary.average_score).toBeUndefined();
  });

  it("cuenta una vez cada evaluación y se queda con la nota publicada en el libro", async () => {
    db.tables.gradebook_entries = [gradebook("e1", 6), gradebook("e2", 5)];
    db.tables.grading_records = [correction("e1", 4), correction("e2", 5)];
    db.tables.assessment_submissions = [submission("e1", 4), submission("e2", 5)];

    const { items, summary } = await portfolio();

    expect(items.map((i) => i.content.score).sort()).toEqual([5, 6]);
    expect(summary.total_items).toBe(2);
    // Dos resultados reales no alcanzan para afirmar una tendencia.
    expect(summary.trend).toBe("INSUFFICIENT_DATA");
  });

  it("sin nota en el libro usa la corrección aprobada y luego la entrega", async () => {
    db.tables.grading_records = [correction("e1", 4)];
    db.tables.assessment_submissions = [submission("e1", 3), submission("e2", 6)];

    const { items } = await portfolio();

    expect(items.map((i) => [i.source_ref?.source_type, i.content.score]).sort()).toEqual([
      ["assessment_submission", 6],
      ["grading_record", 4],
    ]);
  });

  it("no cuenta correcciones sin aprobar ni notas sin publicar", async () => {
    db.tables.gradebook_entries = [gradebook("e1", 6, { status: "draft" })];
    db.tables.grading_records = [correction("e2", null, { status: "draft", approved_at: null })];

    const { items, summary } = await portfolio();

    expect(items).toEqual([]);
    expect(summary.total_items).toBe(0);
  });

  it("no inventa un total de objetivos ni objetivos pendientes", async () => {
    db.tables.gradebook_entries = [gradebook("e1", 6)];

    const { summary, alerts } = await portfolio();

    expect(summary.oa_coverage_count).toBe(1);
    expect(summary.oa_gap_count).toBe(0);
    expect(alerts.map((a) => a.alert_type)).not.toContain("MISSING_EVIDENCE");
  });
});
