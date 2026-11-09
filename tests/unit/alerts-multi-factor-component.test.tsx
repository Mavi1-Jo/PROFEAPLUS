// @vitest-environment jsdom
/**
 * PROFE A+ — Alerts Multi-Factor Component Tests
 * Tests UI render, explainability factors display, and action triggers.
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { AlertsList, type AlertRow } from "../../src/components/alerts/alerts-list";

// Mocks
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    isLoading: false,
    user: { id: "teacher-1" },
  }),
}));

vi.mock("@/components/auth/auth-required-dialog", () => ({
  AuthRequiredDialog: () => null,
}));

vi.mock("@/app/actions/alerts", () => ({
  updateAlertStatus: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock("@/app/actions/tasks", () => ({
  createTaskFromAlert: vi.fn().mockResolvedValue({ taskId: "task-123", isExisting: false }),
}));

vi.mock("@/components/alerts/generate-message-from-alert-button", () => ({
  GenerateMessageFromAlertButton: ({ alertId }: { alertId: string }) => (
    <button data-testid={`mock-msg-btn-${alertId}`}>Redactar comunicación</button>
  ),
}));

describe("AlertsList Component — Multi-Factor Early Warning", () => {
  afterEach(() => {
    cleanup();
  });
  const multiFactorAlert: AlertRow = {
    id: "alert-mf-101",
    alert_type: "multi_factor_risk",
    severity: "warning",
    status: "open",
    title: "Señales de acompañamiento detectadas",
    description: "Factores detectados: Promedio 3.2 con notas insuficientes; 2 inasistencias a evaluaciones.",
    recommended_action: "Revisar situación formativa con el estudiante y coordinar apoyo pedagógico.",
    resolved_at: null,
    created_at: new Date().toISOString(),
    courses: { id: "c1", name: "4° Básico Lenguaje" },
    students: { id: "s1", first_name: "Lucas", last_name: "Gómez" },
    evaluations: null,
    metadata: {
      isMultiFactor: true,
      compositeScore: 68,
      riskLevel: "HIGH",
      attentionLabel: "Atención",
      flaggedSourcesCount: 2,
      factors: [
        {
          source: "ACADEMIC_PERFORMANCE",
          label: "Rendimiento académico",
          detail: "Promedio 3.2 con 2 calificaciones insuficientes",
          score: 80,
        },
        {
          source: "ATTENDANCE",
          label: "Asistencia a evaluaciones",
          detail: "2 inasistencia(s) registrada(s) (50% del total evaluado)",
          score: 70,
        },
      ],
    },
  };

  it("should render alert card with multi-factor label and non-stigmatizing attention level", () => {
    render(<AlertsList alerts={[multiFactorAlert]} />);

    expect(screen.getByText("Señales de acompañamiento detectadas")).toBeDefined();
    expect(screen.getByText("Acompañamiento multi-factor")).toBeDefined();
    expect(screen.getByText(/Atención/)).toBeDefined();
    expect(screen.getByText(/Lucas Gómez/)).toBeDefined();
  });

  it("should display the explainability factors breakdown", () => {
    render(<AlertsList alerts={[multiFactorAlert]} />);

    const factorsContainer = screen.getByTestId("alert-factors-alert-mf-101");
    expect(factorsContainer).toBeDefined();

    expect(screen.getByText(/Factores observables detectados \(2\):/)).toBeDefined();
    expect(screen.getByText(/Promedio 3.2 con 2 calificaciones insuficientes/)).toBeDefined();
    expect(screen.getByText(/2 inasistencia\(s\) registrada\(s\)/)).toBeDefined();
  });

  it("should render action buttons for task creation and message generation", () => {
    render(<AlertsList alerts={[multiFactorAlert]} />);

    const createTaskBtn = screen.getByTestId("btn-create-task-alert-mf-101");
    expect(createTaskBtn).toBeDefined();

    const msgBtn = screen.getByTestId("btn-communicate-alert-mf-101");
    expect(msgBtn).toBeDefined();

    const resolveBtn = screen.getByRole("button", { name: /Resolver/i });
    expect(resolveBtn).toBeDefined();

    const dismissBtn = screen.getByRole("button", { name: /Descartar/i });
    expect(dismissBtn).toBeDefined();
  });

  it("should trigger task creation when 'Crear pendiente' is clicked", async () => {
    const { createTaskFromAlert } = await import("@/app/actions/tasks");
    render(<AlertsList alerts={[multiFactorAlert]} />);

    const createTaskBtn = screen.getByTestId("btn-create-task-alert-mf-101");
    fireEvent.click(createTaskBtn);

    expect(createTaskFromAlert).toHaveBeenCalledWith("alert-mf-101");
  });
});
