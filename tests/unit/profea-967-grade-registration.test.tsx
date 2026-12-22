// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

// PROFEA-967: registrar la nota guarda antes la revisión del docente y no reutiliza registros.
const runGradingAgent = vi.fn();
const approveAndSync = vi.fn(async (_p: unknown) => ({ success: true as const }));
const createRecord = vi.fn(async (_p: unknown) => ({ ok: true as const, data: { id: "rec-1" } }));
const saveAssessment = vi.fn(async (_p: unknown) => ({ success: true as const }));
const toastError = vi.fn();
const updateReview = vi.fn(async (_id: string, _p: unknown) => ({ ok: true }));

vi.mock("@/app/actions/grading", () => ({
  runGradingAgent: (...args: unknown[]) => runGradingAgent(...args),
  approveAndSyncGradingAction: (p: unknown) => approveAndSync(p),
}));
vi.mock("@/app/actions/grading-persistence", () => ({
  createGradingRecord: (p: unknown) => createRecord(p),
  updateGradingReview: (id: string, p: unknown) => updateReview(id, p),
}));
vi.mock("@/app/actions/assessments", () => ({
  saveAssessment: (p: unknown) => saveAssessment(p),
}));
vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false }),
}));
vi.mock("@/components/auth/auth-required-dialog", () => ({ AuthRequiredDialog: () => null }));
vi.mock("sonner", () => ({
  toast: { error: (m: string) => toastError(m), success: vi.fn(), info: vi.fn() },
}));

import { AssessmentWizard } from "@/components/grading/assessment-wizard";

const APPROVE = "Aprobar y registrar en el libro de notas";

async function reachFinalStep(suggestedGrade: string) {
  runGradingAgent.mockImplementation(async function* () {
    yield {
      status: "completed",
      draft: {
        suggested_grade: suggestedGrade,
        justification: "j",
        strengths: ["a"],
        improvements: ["b"],
        feedback_for_student: "f",
      },
    };
  });
  render(
    <AssessmentWizard
      courses={[{ id: "c1", name: "4° A", level: "4" }]}
      rubrics={[]}
      evaluations={[{ id: "e1", title: "Prueba 1", courses: { id: "c1", name: "4° A" }, status: "open" }]}
    />,
  );
  fireEvent.change(screen.getByLabelText("Curso *"), { target: { value: "c1" } });
  await screen.findByRole("option", { name: "Ana Prueba" });
  fireEvent.change(screen.getByLabelText("Alumno (Opcional)"), { target: { value: "s1" } });
  fireEvent.change(screen.getByLabelText("Evaluación en el libro de notas (Opcional)"), { target: { value: "e1" } });
  fireEvent.click(screen.getByRole("button", { name: /Continuar|Siguiente/ }));
  fireEvent.change(screen.getByLabelText("Texto de la Respuesta"), { target: { value: "Una respuesta del alumno." } });
  fireEvent.click(screen.getByRole("button", { name: /Evaluar con IA/ }));
  return (await screen.findByLabelText("Calificación Final Aprobada")) as HTMLInputElement;
}

const approve = () => fireEvent.click(screen.getByRole("button", { name: APPROVE }));

describe("PROFEA-967 registrar la nota desde Corregir", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async () => ({ json: async () => [{ id: "s1", first_name: "Ana", last_name: "Prueba" }] })));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("guarda la retroalimentación editada por el docente antes de aprobar", async () => {
    await reachFinalStep("5.5");
    fireEvent.change(screen.getByDisplayValue("f"), { target: { value: "Texto revisado por el docente." } });
    approve();
    await waitFor(() => expect(approveAndSync).toHaveBeenCalled());
    expect(updateReview).toHaveBeenCalledWith("rec-1", { teacherEditedFeedback: "Texto revisado por el docente." });
    expect(updateReview.mock.invocationCallOrder[0]).toBeLessThan(approveAndSync.mock.invocationCallOrder[0]);
  });

  it("no aprueba si no se pudo guardar la revisión", async () => {
    updateReview.mockResolvedValueOnce({ ok: false });
    await reachFinalStep("5.5");
    approve();
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(approveAndSync).not.toHaveBeenCalled();
  });

  it("una corrección nueva crea su propio registro", async () => {
    await reachFinalStep("5.5");
    approve();
    await waitFor(() => expect(approveAndSync).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Reevaluar" }));
    fireEvent.click(screen.getByRole("button", { name: /Evaluar con IA/ }));
    await screen.findByRole("button", { name: APPROVE });
    approve();
    await waitFor(() => expect(approveAndSync).toHaveBeenCalledTimes(2));
    expect(createRecord).toHaveBeenCalledTimes(2);
  });
});
