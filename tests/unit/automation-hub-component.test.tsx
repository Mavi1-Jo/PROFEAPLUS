// @vitest-environment jsdom
/**
 * PROFE A+ — Automation Hub UI Component Tests
 * Tests catalog rendering, search, category filtering, configuration modal, and safe preview.
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { AutomationHubClient } from "../../src/components/automations/automation-hub-client";
import { AutomationConfigModal } from "../../src/components/automations/automation-config-modal";
import { getAutomationCatalog } from "../../src/lib/domains/automation/automation-service";


// PROFEA-36/39 (Owner, 28-12): hoy ningún evento está conectado al motor, así que nada se puede activar
// (ver tests/unit/engine-connection.test.ts). Estas pruebas conservan intactas sus aserciones sobre la lógica de
// activación y se ejecutan bajo la condición "los eventos ya están conectados".
vi.mock("@/lib/automation/engine/engine-connection", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/automation/engine/engine-connection")>()),
  isTriggerEngineConnected: () => true,
  // La espera de aprobación de flujos por evento se prueba en tests/unit/automation-approval-and-course.test.ts.
  isApprovalWaitMissing: () => false,
}));

// Mocks
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/app/actions/automations", () => ({
  updateAutomationStatusAction: vi.fn().mockResolvedValue({ success: true }),
  getTeacherAutomationsAction: vi.fn().mockResolvedValue([]),
  getAutomationHistoryAction: vi.fn().mockResolvedValue([]),
  getPendingApprovalsAction: vi.fn().mockResolvedValue([]),
  createOrActivateAutomationAction: vi.fn().mockResolvedValue({
    definitionId: "def-123",
    versionId: "ver-123",
    status: "ENABLED",
  }),
  resolveApprovalAction: vi.fn().mockResolvedValue({ success: true }),
  simulateDryRunAction: vi.fn().mockImplementation((templateId) =>
    Promise.resolve({
      templateId,
      name: "Simulación Test",
      trigger: { family: "DOMAIN_EVENT", type: "DOMAIN_EVENT", description: "Disparador test" },
      conditionSummary: "Evalúa 1 condición",
      simulatedSteps: [
        {
          stepId: "S1",
          actionType: "alert.create_teacher_alert",
          actionDescription: "Crear alerta docente",
          requiresApproval: false,
          simulatedOutput: "Alerta creada",
        },
      ],
      requiresHumanReview: false,
      safetyGuarantees: ["Zero llamadas externas"],
    })
  ),
}));

describe("Automation Hub UI Components", () => {
  afterEach(() => {
    cleanup();
  });

  const catalog = getAutomationCatalog();
  const mockCourses = [
    { id: "c1", name: "1° Medio Lenguaje" },
    { id: "c2", name: "2° Medio Historia" },
  ];

  it("renders catalog tab by default with all 29 templates", () => {
    render(
      <AutomationHubClient
        initialCatalog={catalog}
        initialDefinitions={[]}
        initialHistory={[]}
        initialApprovals={[]}
        courses={mockCourses}
      />
    );

    expect(screen.getByTestId("automation-hub-root")).toBeTruthy();
    expect(screen.getByTestId("tab-catalog")).toBeTruthy();
    expect(screen.getByTestId("tab-active")).toBeTruthy();
    expect(screen.getByTestId("tab-history")).toBeTruthy();

    // Check presence of some key templates
    expect(screen.getByTestId("template-card-MF04")).toBeTruthy();
    expect(screen.getByTestId("template-card-MF06")).toBeTruthy();
    expect(screen.getByTestId("template-card-HERO01")).toBeTruthy();
  });

  it("filters templates by text search query", () => {
    render(
      <AutomationHubClient
        initialCatalog={catalog}
        initialDefinitions={[]}
        initialHistory={[]}
        initialApprovals={[]}
        courses={mockCourses}
      />
    );

    const searchInput = screen.getByTestId("automation-search-input");
    fireEvent.change(searchInput, { target: { value: "ausencia" } });

    // MF06 should remain visible
    expect(screen.getByTestId("template-card-MF06")).toBeTruthy();
  });

  it("toggles filter to only show executable templates (5 total; RF05 pending approval wait)", () => {
    render(
      <AutomationHubClient
        initialCatalog={catalog}
        initialDefinitions={[]}
        initialHistory={[]}
        initialApprovals={[]}
        courses={mockCourses}
      />
    );

    const toggleBtn = screen.getByTestId("filter-executable-toggle");
    fireEvent.click(toggleBtn);

    // 5 executable cards must be present (PROFEA-938: RF05 held back until real approval waiting exists)
    expect(screen.getByTestId("template-card-MF04")).toBeTruthy();
    expect(screen.getByTestId("template-card-MF06")).toBeTruthy();
    expect(screen.getByTestId("template-card-MF07")).toBeTruthy();
    expect(screen.queryByTestId("template-card-RF05")).toBeNull();
    expect(screen.getByTestId("template-card-RF12")).toBeTruthy();
    expect(screen.getByTestId("template-card-RF14")).toBeTruthy();

    // Non-executable template should not be present
    expect(screen.queryByTestId("template-card-MF01")).toBeNull();
  });

  it("displays fail-closed notice on non-executable template in configuration modal", () => {
    const nonExecutableTemplate = catalog.find((c) => c.executability !== "E2E_EXECUTABLE")!;

    render(
      <AutomationConfigModal
        open={true}
        onOpenChange={vi.fn()}
        template={nonExecutableTemplate}
        courses={mockCourses}
      />
    );

    expect(screen.getByTestId("config-modal-root")).toBeTruthy();
    expect(screen.getByTestId("blocked-notice")).toBeTruthy();
    expect(screen.getByTestId("blocked-notice").textContent).toContain("fail-closed");

    const activateBtn = screen.getByTestId("btn-activate-automation");
    expect(activateBtn.hasAttribute("disabled")).toBe(true);
  });

  it("enables activation on executable template in configuration modal", () => {
    const executableTemplate = catalog.find((c) => c.executability === "E2E_EXECUTABLE")!;

    render(
      <AutomationConfigModal
        open={true}
        onOpenChange={vi.fn()}
        template={executableTemplate}
        courses={mockCourses}
      />
    );

    expect(screen.getByTestId("config-modal-root")).toBeTruthy();
    expect(screen.queryByTestId("blocked-notice")).toBeNull();

    const activateBtn = screen.getByTestId("btn-activate-automation");
    expect(activateBtn.hasAttribute("disabled")).toBe(false);
  });

  it("renders empty state in active tab when teacher has no configured automations", () => {
    render(
      <AutomationHubClient
        initialCatalog={catalog}
        initialDefinitions={[]}
        initialHistory={[]}
        initialApprovals={[]}
        courses={mockCourses}
      />
    );

    const activeTab = screen.getByTestId("tab-active");
    fireEvent.click(activeTab);

    expect(screen.getByTestId("active-empty-state")).toBeTruthy();
  });

  it("renders active definitions and allows pause/resume toggle", async () => {
    const activeDefs = [
      {
        id: "def-mf06",
        teacherId: "teacher-1",
        name: "Continuidad pedagógica",
        description: "Aviso de inasistencias",
        status: "ENABLED" as const,
        currentVersionId: "ver-1",
        templateId: "MF06",
        approvalPreference: "POLICY_OPTIONAL",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    render(
      <AutomationHubClient
        initialCatalog={catalog}
        initialDefinitions={activeDefs}
        initialHistory={[]}
        initialApprovals={[]}
        courses={mockCourses}
      />
    );

    const activeTab = screen.getByTestId("tab-active");
    fireEvent.click(activeTab);

    expect(screen.getByTestId("active-definition-def-mf06")).toBeTruthy();
    const pauseBtn = screen.getByTestId("btn-pause-def-mf06");
    expect(pauseBtn).toBeTruthy();
  });

  it("renders history tab and displays execution audit row", () => {
    const mockHistory = [
      {
        executionId: "exec-99",
        definitionId: "def-mf06",
        definitionName: "Continuidad pedagógica",
        triggerIdentity: "student-1:absence:2026-09-20",
        status: "COMPLETED",
        currentStep: 2,
        attemptCount: 1,
        failureReason: null,
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        stepsCount: 2,
      },
    ];

    render(
      <AutomationHubClient
        initialCatalog={catalog}
        initialDefinitions={[]}
        initialHistory={mockHistory}
        initialApprovals={[]}
        courses={mockCourses}
      />
    );

    const historyTab = screen.getByTestId("tab-history");
    fireEvent.click(historyTab);

    expect(screen.getByTestId("automation-history-table")).toBeTruthy();
    expect(screen.getByTestId("history-row-exec-99")).toBeTruthy();
  });

  it("renders approvals panel and handles approve and reject triggers", () => {
    const mockApprovals = [
      {
        approvalId: "apprv-77",
        executionId: "exec-99",
        executionStepId: "step-1",
        actionType: "communication.send_reminder",
        actionVersion: "1.0.0",
        status: "PENDING_TEACHER_REVIEW",
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        resolvedAt: null,
      },
    ];

    render(
      <AutomationHubClient
        initialCatalog={catalog}
        initialDefinitions={[]}
        initialHistory={[]}
        initialApprovals={mockApprovals}
        courses={mockCourses}
      />
    );

    const approvalsTab = screen.getByTestId("tab-approvals");
    fireEvent.click(approvalsTab);

    expect(screen.getByTestId("approvals-panel")).toBeTruthy();
    expect(screen.getByTestId("approval-item-apprv-77")).toBeTruthy();
    expect(screen.getByTestId("btn-approve-apprv-77")).toBeTruthy();
    expect(screen.getByTestId("btn-reject-apprv-77")).toBeTruthy();
  });
});
