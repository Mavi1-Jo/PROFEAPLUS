// @vitest-environment jsdom
/** PROFEA-122: el historial muestra textos para el docente, nunca códigos de evento ni errores crudos. */
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { AutomationHistoryTable } from "@/components/automations/automation-history-table";
import { describeTriggerIdentity } from "@/lib/domains/automation/trigger-labels";
import { DOMAIN_EVENT_OPTIONS_FOR_TEST } from "./automation-history-labels.helpers";

afterEach(cleanup);

const base = {
  definitionId: "d1",
  definitionName: "Seguimiento de entregas",
  currentStep: 2,
  attemptCount: 1,
  createdAt: "2026-12-31T12:00:00.000Z",
  completedAt: null,
  stepsCount: 2,
};

describe("historial de automatizaciones", () => {
  it("traduce el código del evento y no lo muestra", () => {
    render(
      <AutomationHistoryTable
        executions={[{ ...base, executionId: "e1", triggerIdentity: "task.overdue", status: "COMPLETED", failureReason: null }]}
      />
    );
    expect(screen.getByTestId("history-trigger-e1").textContent).toBe("Cuando una tarea vence");
    expect(screen.queryByText(/task\.overdue/)).toBeNull();
  });

  it("una ejecución fallida nunca dice 'exitosa' ni muestra el error técnico", () => {
    render(
      <AutomationHistoryTable
        executions={[
          { ...base, executionId: "e2", triggerIdentity: "task.overdue", status: "FAILED", failureReason: "ERR relation public.x does not exist" },
          { ...base, executionId: "e3", triggerIdentity: "task.overdue", status: "FAILED", failureReason: null },
        ]}
      />
    );
    for (const id of ["e2", "e3"]) {
      const t = screen.getByTestId(`history-result-${id}`).textContent ?? "";
      expect(t).toContain("No se pudo completar");
      expect(t).not.toContain("exitosa");
    }
    expect(screen.queryByText(/relation public/)).toBeNull();
  });

  it("completada dice exitosa y en curso dice en proceso", () => {
    render(
      <AutomationHistoryTable
        executions={[
          { ...base, executionId: "e4", triggerIdentity: "MANUAL", status: "COMPLETED", failureReason: null },
          { ...base, executionId: "e5", triggerIdentity: "x.y", status: "RUNNING", failureReason: null },
        ]}
      />
    );
    expect(screen.getByTestId("history-result-e4").textContent).toBe("Ejecución exitosa");
    expect(screen.getByTestId("history-result-e5").textContent).toBe("En proceso");
    expect(screen.getByTestId("history-trigger-e5").textContent).toBe("Automático");
  });

  it("todo evento de dominio conocido tiene texto propio", () => {
    for (const ev of DOMAIN_EVENT_OPTIONS_FOR_TEST) {
      expect(describeTriggerIdentity(ev)).not.toBe("Automático");
    }
  });
});
