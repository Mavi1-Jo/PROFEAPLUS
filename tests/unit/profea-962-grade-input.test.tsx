// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

// PROFEA-962: la nota que se registra en el libro debe ser la que el docente ve.
const runGradingAgent = vi.fn();
const approveAndSync = vi.fn(async (_p: unknown) => ({ success: true as const }));
const createRecord = vi.fn(async (_p: unknown) => ({ ok: true as const, data: { id: "rec-1" } }));
const saveAssessment = vi.fn(async (_p: unknown) => ({ success: true as const }));
const toastError = vi.fn();

vi.mock("@/app/actions/grading", () => ({
  runGradingAgent: (...args: unknown[]) => runGradingAgent(...args),
  approveAndSyncGradingAction: (p: unknown) => approveAndSync(p),
}));
vi.mock("@/app/actions/grading-persistence", () => ({
  createGradingRecord: (p: unknown) => createRecord(p),
  updateGradingReview: async () => ({ ok: true }),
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

describe("PROFEA-962 nota final en Corregir", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async () => ({ json: async () => [{ id: "s1", first_name: "Ana", last_name: "Prueba" }] })));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("respeta la coma decimal: 3,5 se registra como 3.5", async () => {
    const input = await reachFinalStep("3,5");
    expect(input.value).toBe("3,5");
    approve();
    await waitFor(() => expect(approveAndSync).toHaveBeenCalled());
    expect(approveAndSync).toHaveBeenCalledWith({ gradingRecordId: "rec-1", approvedScore: 3.5 });
    expect(createRecord).toHaveBeenCalledWith(expect.objectContaining({ suggestedScore: 3.5 }));
  });

  it.each(["7/10 (Nota 4.9)", "6/10 puntos", "2.5 (3 de 10 puntos)", "Logrado", "10"])(
    "no copia a la casilla un texto que no es una nota: %s",
    async (suggested) => {
      const input = await reachFinalStep(suggested);
      expect(input.value).toBe("");
      expect(screen.getByText(new RegExp("La IA sugirió")).textContent).toContain(suggested);
      approve();
      expect(createRecord).not.toHaveBeenCalled();
      expect(approveAndSync).not.toHaveBeenCalled();
      expect(toastError).toHaveBeenCalled();
    },
  );

  it("registra lo que escribe el docente y rechaza texto que no es un número", async () => {
    const input = await reachFinalStep("7/10 (Nota 4.9)");
    fireEvent.change(input, { target: { value: "4,9 aprox" } });
    approve();
    expect(createRecord).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "4,9" } });
    approve();
    await waitFor(() => expect(approveAndSync).toHaveBeenCalledWith({ gradingRecordId: "rec-1", approvedScore: 4.9 }));
  });

  it("no guarda una nota mal escrita", async () => {
    const input = await reachFinalStep("5.5");
    fireEvent.change(input, { target: { value: "5/7" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(saveAssessment).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalled();
  });
});
