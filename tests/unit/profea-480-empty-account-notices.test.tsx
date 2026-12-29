// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

const state = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  courses: [] as { id: string; name: string }[],
  students: [] as { id: string; first_name: string; last_name: string }[],
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from: (table: string) => {
      const data = table === "courses" ? state.courses : table === "students" ? state.students : [];
      const chain = { select: () => chain, eq: () => chain, order: async () => ({ data }) };
      return chain;
    },
  }),
}));
vi.mock("@/app/actions/courses", () => ({ getCourses: async () => state.courses }));
vi.mock("@/app/actions/rubrics", () => ({ getRubrics: async () => [] }));
vi.mock("@/app/actions/assessments", () => ({ getAssessments: async () => [] }));
vi.mock("@/app/actions/evaluations", () => ({ getEvaluations: async () => [] }));
vi.mock("@/components/grading/rubric-builder", () => ({ RubricBuilder: () => null }));
vi.mock("@/components/grading/assessment-wizard", () => ({ AssessmentWizard: () => null }));
vi.mock("@/components/auth/auth-modal-trigger", () => ({ AuthModalTrigger: () => null }));
vi.mock("@/components/meetings/meetings-panel", () => ({ MeetingsPanel: () => null }));
vi.mock("@/components/wellbeing/wellbeing-panel", () => ({ WellbeingPanel: () => null }));
vi.mock("@/lib/domains/meetings/meeting-service", () => ({ listMeetingsService: async () => [] }));
vi.mock("@/lib/domains/wellbeing/wellbeing-service", () => ({ listObservationsService: async () => [] }));

import EvaluarPage from "@/app/app/evaluar/page";
import ReunionesPage from "@/app/app/reuniones/page";
import ConvivenciaPage from "@/app/app/convivencia/page";

const link = () => screen.queryByRole("link", { name: /Ir a Cursos y Alumnos/i });

describe("PROFEA-480: un docente sin datos sabe qué le falta", () => {
  beforeEach(() => {
    state.user = { id: "u1" };
    state.courses = [];
    state.students = [];
  });
  afterEach(cleanup);

  it.each([
    ["Corregir", EvaluarPage, "Primero crea un curso"],
    ["Reuniones", ReunionesPage, "Primero crea un curso"],
    ["Convivencia", ConvivenciaPage, "Primero añade alumnos"],
  ])("%s explica qué falta y enlaza a Cursos", async (_name, Page, title) => {
    render(await Page());
    expect(screen.getByRole("heading", { name: title })).toBeDefined();
    expect(link()?.getAttribute("href")).toBe("/app/cursos");
  });

  it.each([
    ["Corregir", EvaluarPage],
    ["Reuniones", ReunionesPage],
    ["Convivencia", ConvivenciaPage],
  ])("%s no muestra el aviso cuando ya hay datos", async (_name, Page) => {
    state.courses = [{ id: "c1", name: "Curso ficticio" }];
    state.students = [{ id: "s1", first_name: "Ana", last_name: "Ficticia" }];
    render(await Page());
    expect(link()).toBeNull();
  });

  it("Corregir no pide crear un curso a quien mira sin sesión", async () => {
    state.user = null;
    render(await EvaluarPage());
    expect(link()).toBeNull();
  });
});
