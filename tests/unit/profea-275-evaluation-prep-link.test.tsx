// @vitest-environment jsdom
/**
 * PROFEA-275 — la evaluación creada desde una preparación guarda el enlace, solo si la
 * preparación es del docente, y la ficha de la evaluación permite volver a ella.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

type Row = Record<string, unknown>;
const state = vi.hoisted(() => ({
  tables: {} as Record<string, Array<Record<string, unknown>>>,
  inserts: [] as Array<{ table: string; row: Record<string, unknown> }>,
  detail: {} as Record<string, unknown>,
  submitted: [] as Array<Record<string, unknown>>,
  useRealActions: true,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from(table: string) {
      let rows: Row[] = [...(state.tables[table] ?? [])];
      let inserted = false;
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          if (!inserted) rows = rows.filter((r) => r[column] === value);
          return query;
        },
        insert: (row: Row) => {
          state.inserts.push({ table, row });
          inserted = true;
          rows = [{ id: `${table}-nuevo` }];
          return query;
        },
        single: async () => ({ data: rows[0] ?? null, error: rows[0] ? null : { message: "not found" } }),
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then: (resolve: (v: { data: Row[]; error: null }) => unknown) => resolve({ data: rows, error: null }),
      };
      return query;
    },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("@/lib/entitlement-service", () => ({ assertResourceWithinLimit: vi.fn() }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false }) }));
vi.mock("@/components/auth/auth-required-dialog", () => ({ AuthRequiredDialog: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// El selector real no se puede operar en jsdom: un <select> con las mismas opciones.
vi.mock("@/components/ui/select", () => ({
  Select: ({ value, onValueChange, children }: { value: string; onValueChange: (v: string) => void; children: React.ReactNode }) => (
    <select value={value} onChange={(e) => onValueChange(e.target.value)}>
      <option value="" />
      {children}
    </select>
  ),
  SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => <option value={value}>{children}</option>,
  SelectTrigger: () => null,
  SelectValue: () => null,
}));
vi.mock("@/app/actions/gradebook", () => ({ getEvaluationGradebook: async () => null }));
vi.mock("@/components/evaluations/evaluation-roster", () => ({ EvaluationRoster: () => null }));
vi.mock("@/components/evaluations/gradebook-panel", () => ({ GradebookPanel: () => null }));
vi.mock("@/components/evaluations/run-alert-engine-button", () => ({ RunAlertEngineButton: () => null }));
vi.mock("@/components/tasks/run-task-engine-button", () => ({ RunTaskEngineButton: () => null }));
vi.mock("@/components/evaluations/bulk-grade-import-modal", () => ({ BulkGradeImportModal: () => null }));
vi.mock("@/app/actions/evaluations", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/evaluations")>();
  return {
    ...actual,
    getEvaluationDetail: async () => state.detail,
    createEvaluationWithRoster: async (input: Parameters<typeof actual.createEvaluationWithRoster>[0]) => {
      state.submitted.push(input as unknown as Row);
      if (state.useRealActions) return actual.createEvaluationWithRoster(input);
      return { studentCount: 0 };
    },
  };
});

import { createEvaluationWithRoster } from "@/app/actions/evaluations";
import { EvaluationForm } from "@/components/evaluations/evaluation-form";
import EvaluationDetailPage from "@/app/app/evaluaciones/[id]/page";

const input = { courseId: "course-1", title: "Prueba ficticia" };
const evaluationRow = () => state.inserts.find((i) => i.table === "evaluations")?.row;

beforeEach(() => {
  state.inserts.length = 0;
  state.submitted.length = 0;
  state.useRealActions = true;
  state.tables = {
    courses: [{ id: "course-1", user_id: "user-1" }],
    test_prep_documents: [
      { id: "prep-propia", user_id: "user-1" },
      { id: "prep-ajena", user_id: "user-2" },
    ],
  };
  state.detail = { id: "eval-1", title: "Prueba ficticia", status: "draft", evaluation_students: [] };
});
afterEach(cleanup);

describe("PROFEA-275 — enlace entre evaluación y preparación", () => {
  it("guarda la preparación de origen del docente", async () => {
    await createEvaluationWithRoster({ ...input, testPrepId: "prep-propia" });

    expect(evaluationRow()).toMatchObject({ source_test_prep_id: "prep-propia" });
  });

  it("rechaza una preparación ajena sin crear la evaluación", async () => {
    await expect(createEvaluationWithRoster({ ...input, testPrepId: "prep-ajena" })).rejects.toThrow(
      /preparación/i,
    );
    expect(evaluationRow()).toBeUndefined();
  });

  it("sin preparación no envía ningún enlace", async () => {
    await createEvaluationWithRoster(input);

    expect(evaluationRow()).not.toHaveProperty("source_test_prep_id");
  });

  it("el formulario envía la preparación desde la que se abrió", async () => {
    state.useRealActions = false;
    render(
      <EvaluationForm
        courses={[{ id: "course-1", name: "4° A" }]}
        initialContext={{ testPrepId: "prep-propia", title: "Fracciones", subject: "Matemática", courseId: "course-1" }}
      />,
    );

    fireEvent.submit(screen.getByRole("button", { name: /crear evaluación/i }).closest("form")!);

    await waitFor(() => expect(state.submitted).toHaveLength(1));
    expect(state.submitted[0]).toMatchObject({ testPrepId: "prep-propia" });
  });

  it("una segunda evaluación escrita a mano no queda enlazada a la preparación anterior", async () => {
    state.useRealActions = false;
    render(
      <EvaluationForm
        courses={[{ id: "course-1", name: "4° A" }]}
        initialContext={{ testPrepId: "prep-propia", title: "Fracciones", subject: "Matemática", courseId: "course-1" }}
      />,
    );
    const form = screen.getByRole("button", { name: /crear evaluación/i }).closest("form")!;
    const title = () => screen.getByLabelText(/título/i) as HTMLInputElement;
    fireEvent.submit(form);
    await waitFor(() => expect(title().value).toBe(""));

    fireEvent.change(document.querySelector("select")!, { target: { value: "course-1" } });
    fireEvent.change(title(), { target: { value: "Otra prueba" } });
    fireEvent.submit(form);

    await waitFor(() => expect(state.submitted).toHaveLength(2));
    expect(state.submitted[1].testPrepId).toBeUndefined();
  });

  it("la evaluación muestra el acceso a su preparación de origen", async () => {
    state.detail.source_test_prep_id = "prep-propia";
    render(await EvaluationDetailPage({ params: Promise.resolve({ id: "eval-1" }) }));

    expect(screen.getByRole("link", { name: /preparación de origen/i }).getAttribute("href")).toBe(
      "/app/preparacion-pruebas/prep-propia",
    );
  });

  it("sin preparación de origen no muestra el acceso", async () => {
    render(await EvaluationDetailPage({ params: Promise.resolve({ id: "eval-1" }) }));

    expect(screen.queryByRole("link", { name: /preparación de origen/i })).toBeNull();
  });
});
