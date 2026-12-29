// @vitest-environment jsdom
/** PROFEA-480: antes de generar un informe, el docente sabe con qué datos cuenta la IA. */
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false }) }));
vi.mock("@/components/auth/auth-required-dialog", () => ({ AuthRequiredDialog: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));
vi.mock("@/app/actions/report", () => ({ runReportAgent: vi.fn() }));
vi.mock("@/app/actions/documents", () => ({ saveDocument: vi.fn() }));
vi.mock("@/app/actions/students", () => ({ getStudentsByCourse: async () => [] }));
vi.mock("@/app/actions/ai-credits-ui", () => ({
  getAiOperationEstimateForUi: async () => ({ ok: false }),
  getAiCreditEstimateWithBalance: async () => ({ ok: false }),
}));

import { ReportWizard } from "@/components/reports/report-wizard";

describe("PROFEA-480: fuentes del informe", () => {
  afterEach(cleanup);

  it("el paso de contexto dice que la IA no ve notas ni asistencia", () => {
    render(<ReportWizard courses={[{ id: "c1", name: "Curso ficticio", level: "6° Básico" }]} />);
    fireEvent.change(screen.getByLabelText("Curso"), { target: { value: "c1" } });
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));

    expect(screen.getByText(/La IA no ve las notas ni la asistencia/)).toBeDefined();
    expect(screen.getByText(/observaciones de su ficha/)).toBeDefined();
  });
});
