/**
 * PROFEA-275 — la página de evaluaciones pasa al formulario el contexto de la preparación
 * de origen, y no pasa nada si la preparación es ajena o no existe.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement, ReactNode } from "react";

const state = vi.hoisted(() => ({ prep: {} as unknown }));

vi.mock("@/app/actions/courses", () => ({ getCourses: async () => [{ id: "course-1", name: "4° A" }] }));
vi.mock("@/app/actions/evaluations", () => ({ getEvaluations: async () => [] }));
vi.mock("@/app/actions/test-prep", () => ({ getTestPrepDocument: async () => state.prep }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) } }),
}));
vi.mock("@/components/evaluations/evaluation-form", () => ({ EvaluationForm: () => null }));
vi.mock("@/components/auth/auth-modal-trigger", () => ({ AuthModalTrigger: () => null }));

import EvaluacionesPage from "@/app/app/evaluaciones/page";
import { EvaluationForm } from "@/components/evaluations/evaluation-form";

function findForm(node: ReactNode): ReactElement<{ initialContext?: Record<string, unknown> }> | undefined {
  if (Array.isArray(node)) return node.map(findForm).find(Boolean);
  if (!node || typeof node !== "object") return undefined;
  const element = node as ReactElement<{ children?: ReactNode }>;
  if (element.type === EvaluationForm) return element as never;
  return findForm(element.props?.children);
}

const context = async () =>
  findForm(await EvaluacionesPage({ searchParams: Promise.resolve({ testPrepId: "doc-1" }) }))!.props.initialContext;

describe("PROFEA-275 — contexto de la preparación en la página de evaluaciones", () => {
  beforeEach(() => {
    state.prep = {
      ok: true,
      data: { title: "Fracciones", subject: "Matemática", course_id: "course-1", objective_text: "OA 4" },
    };
  });

  it("lleva título, asignatura, curso y objetivo", async () => {
    expect(await context()).toEqual({
      testPrepId: "doc-1",
      title: "Fracciones",
      subject: "Matemática",
      courseId: "course-1",
      objectiveText: "OA 4",
    });
  });

  it("una preparación ajena o inexistente no aporta contexto", async () => {
    state.prep = { ok: false, error: "DOCUMENT_NOT_FOUND" };

    expect(await context()).toBeUndefined();
  });
});
