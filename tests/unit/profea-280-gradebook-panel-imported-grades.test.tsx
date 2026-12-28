// @vitest-environment jsdom
/**
 * PROFEA-280 — la tabla de notas muestra la nota del libro de notas (donde escribe la
 * importación por lote) y guardar una fila no la borra. Ausentes y eximidos no promedian.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

type Row = Record<string, unknown>;
const state = vi.hoisted(() => ({
  tables: {} as Record<string, Array<Record<string, unknown>>>,
  saved: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from(table: string) {
      let rows: Row[] = [...(state.tables[table] ?? [])];
      const query = {
        select: () => query,
        order: () => query,
        eq: (column: string, value: unknown) => {
          rows = rows.filter((r) => r[column] === value);
          return query;
        },
        in: (column: string, values: unknown[]) => {
          rows = rows.filter((r) => values.includes(r[column]));
          return query;
        },
        not: (column: string) => {
          rows = rows.filter((r) => r[column] != null);
          return query;
        },
        then: (resolve: (v: { data: Row[]; error: null }) => unknown) => resolve({ data: rows, error: null }),
      };
      return query;
    },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false }) }));
vi.mock("@/components/auth/auth-required-dialog", () => ({ AuthRequiredDialog: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/app/actions/gradebook", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/gradebook")>();
  return {
    ...actual,
    updateSubmission: vi.fn(async () => ({ success: true })),
    upsertGradebookEntry: vi.fn(async (input: Record<string, unknown>) => {
      state.saved.push(input);
      return { success: true };
    }),
    publishGradebookEntry: vi.fn(),
    syncEvaluationSubmissions: vi.fn(),
  };
});

import { GradebookPanel, type GradebookRow } from "@/components/evaluations/gradebook-panel";
import { getEvaluationResultsOverview } from "@/app/actions/gradebook";

function row(
  id: string,
  name: string,
  entry: { grade_numeric: number | null; grade_text?: string | null; status: string },
  submissionGrade: number | null = null,
): GradebookRow {
  return {
    evaluationStudent: { id, student_id: `alumno-${id}`, attendance_status: "present", submission_status: "submitted", grading_status: "graded" },
    student: { id: `alumno-${id}`, first_name: name, last_name: "Prueba" },
    submission: {
      id: `entrega-${id}`,
      evaluation_student_id: id,
      submission_status: "submitted",
      evidence_text: null,
      teacher_feedback: null,
      grade_numeric: submissionGrade,
      grade_text: null,
    },
    gradebookEntry: {
      id: `nota-${id}`,
      evaluation_student_id: id,
      grade_numeric: entry.grade_numeric,
      grade_text: entry.grade_text ?? null,
      weight: 1,
      status: entry.status,
      teacher_feedback: null,
    },
  } as GradebookRow;
}

const panel = (rows: GradebookRow[]) => <GradebookPanel evaluationId="ev-1" courseId="curso-1" rows={rows} synced />;
const tableRow = (name: string) => screen.getByText(new RegExp(name)).closest("tr") as HTMLTableRowElement;
const grade = (name: string) => within(tableRow(name)).getByPlaceholderText("6.5") as HTMLInputElement;
const concept = (name: string) => within(tableRow(name)).getByPlaceholderText("MB") as HTMLInputElement;
function save(name: string) {
  const buttons = within(tableRow(name)).getAllByRole("button");
  fireEvent.click(buttons.find((b) => /guardar/i.test(b.textContent + (b.getAttribute("title") ?? "") + (b.getAttribute("aria-label") ?? "")))!);
}

beforeEach(() => {
  state.tables = {};
  state.saved = [];
});
afterEach(() => cleanup());

describe("PROFEA-280 — tabla de notas", () => {
  it("muestra la nota importada y guardar la fila no la borra", async () => {
    render(panel([row("1", "Ana", { grade_numeric: 5.5, status: "published" })]));
    expect(grade("Ana").value).toBe("5.5");
    save("Ana");
    await waitFor(() => expect(state.saved).toHaveLength(1));
    expect(state.saved[0]).toMatchObject({ gradeNumeric: 5.5, status: "published" });
  });

  it("muestra el concepto importado", () => {
    render(panel([row("1", "Ana", { grade_numeric: null, grade_text: "MB", status: "published" })]));
    expect(concept("Ana").value).toBe("MB");
  });

  it("actualiza la fila importada sin perder lo que se está escribiendo en otra", async () => {
    const before = [row("1", "Ana", { grade_numeric: null, status: "draft" }), row("2", "Beto", { grade_numeric: null, status: "draft" })];
    const view = render(panel(before));
    fireEvent.change(grade("Beto"), { target: { value: "6.1" } });
    view.rerender(panel([row("1", "Ana", { grade_numeric: 4.8, status: "published" }), row("2", "Beto", { grade_numeric: null, status: "draft" })]));
    expect(grade("Ana").value).toBe("4.8");
    expect(grade("Beto").value).toBe("6.1");
  });

  it("un ausente no recupera la nota antigua de la entrega", () => {
    render(panel([row("1", "Ana", { grade_numeric: null, status: "absent" }, 3.2)]));
    expect(grade("Ana").value).toBe("");
  });

  it("sin nota en el libro, conserva la de la entrega", () => {
    render(panel([row("1", "Ana", { grade_numeric: null, status: "draft" }, 6.3)]));
    expect(grade("Ana").value).toBe("6.3");
  });
});

describe("PROFEA-280 — promedio de resultados", () => {
  it("no promedia a ausentes ni eximidos y distingue sin datos", async () => {
    state.tables = {
      evaluations: [
        { id: "ev-1", user_id: "user-1", title: "Prueba 1", evaluation_students: [] },
        { id: "ev-2", user_id: "user-1", title: "Prueba 2", evaluation_students: [] },
      ],
      gradebook_entries: [
        { evaluation_id: "ev-1", user_id: "user-1", grade_numeric: 6, status: "published" },
        { evaluation_id: "ev-1", user_id: "user-1", grade_numeric: 2, status: "absent" },
        { evaluation_id: "ev-1", user_id: "user-1", grade_numeric: 1, status: "exempted" },
        { evaluation_id: "ev-2", user_id: "user-1", grade_numeric: null, status: "absent" },
      ],
    };
    const overview = await getEvaluationResultsOverview();
    expect(overview.map((e) => [e.id, e.average_grade])).toEqual([
      ["ev-1", 6],
      ["ev-2", null],
    ]);
  });
});
