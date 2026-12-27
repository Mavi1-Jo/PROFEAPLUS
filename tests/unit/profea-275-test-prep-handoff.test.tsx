// @vitest-environment jsdom
/**
 * PROFEA-275 — el paso de una preparación de prueba a una copia o a una evaluación nueva no
 * pierde el contexto: la evaluación de origen y el objetivo escrito por el docente.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const state = vi.hoisted(() => ({
  original: {} as Record<string, unknown>,
  inserted: [] as Array<Record<string, unknown>>,
  created: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from: () => {
      let data: unknown = state.original;
      const query: Record<string, unknown> = {};
      for (const method of ["select", "eq"]) query[method] = () => query;
      query.insert = (row: Record<string, unknown>) => {
        state.inserted.push(row);
        data = { id: "copy-1" };
        return query;
      };
      query.single = async () => ({ data, error: null });
      return query;
    },
  }),
}));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false }) }));
vi.mock("@/components/auth/auth-required-dialog", () => ({ AuthRequiredDialog: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/app/actions/evaluations", () => ({
  createEvaluationWithRoster: async (input: Record<string, unknown>) => {
    state.created.push(input);
    return { studentCount: 1 };
  },
}));

import { duplicateTestPrepDocument } from "@/app/actions/test-prep";
import { EvaluationForm } from "@/components/evaluations/evaluation-form";

const copyOf = async (source: Record<string, unknown>) => {
  state.original = { title: "Fracciones", blueprint_json: null, course_id: "course-1", ...source };
  expect((await duplicateTestPrepDocument("doc-1")).ok).toBe(true);
  return state.inserted[0];
};

const COURSE = { id: "course-1", name: "4° A", level: "4° Básico" } as never;

describe("PROFEA-275 — traspaso desde la preparación de pruebas", () => {
  beforeEach(() => {
    state.inserted.length = 0;
    state.created.length = 0;
  });
  afterEach(cleanup);

  it("la copia conserva la evaluación de origen", async () => {
    const copy = await copyOf({ source_type: "evaluation", source_evaluation_id: "eval-1" });

    expect(copy).toMatchObject({ source_type: "evaluation", source_evaluation_id: "eval-1", user_id: "user-1" });
  });

  it("la copia conserva el reforzamiento de origen", async () => {
    const copy = await copyOf({ source_type: "reinforcement", source_reinforcement_id: "reinf-1" });

    expect(copy).toMatchObject({ source_type: "reinforcement", source_reinforcement_id: "reinf-1" });
  });

  it("la evaluación nueva llega con el objetivo de la preparación y sus códigos OA", async () => {
    render(
      <EvaluationForm
        courses={[COURSE]}
        initialContext={{
          testPrepId: "doc-1",
          title: "Fracciones",
          subject: "Matemática",
          courseId: "course-1",
          objectiveText: "OA 4: resolver problemas con fracciones",
        }}
      />,
    );

    fireEvent.submit(screen.getByRole("button", { name: /crear evaluación/i }).closest("form")!);

    await waitFor(() => expect(state.created).toHaveLength(1));
    expect(state.created[0]).toMatchObject({
      courseId: "course-1",
      objectiveText: "OA 4: resolver problemas con fracciones",
      oaCodes: ["OA 04"],
    });
  });
});
