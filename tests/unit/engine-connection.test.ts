/**
 * PROFEA-36/39 (Owner, 28-12): un flujo solo se puede ACTIVAR si su evento está conectado a la aplicación
 * (alguien lo emite y algo procesa la cola). Ver, simular y guardar como borrador siempre se puede.
 *
 * 30-12 (Owner): se conecta el piloto MF04 (`task.overdue`: ciclo diario que deja solo borradores y
 * pendientes). Es el único evento conectado; el resto sigue bloqueado y explicando por qué.
 *
 * Al conectar otro evento se agrega a CONNECTED_TRIGGER_EVENTS y a la lista de aquí, con su prueba de punta a punta.
 */
import { describe, it, expect } from "vitest";
import {
  CONNECTED_TRIGGER_EVENTS,
  ENGINE_NOT_CONNECTED_MESSAGE,
  isTriggerEngineConnected,
} from "@/lib/automation/engine/engine-connection";
import {
  getAutomationCatalog,
  createOrActivateAutomationDefinition,
} from "@/lib/domains/automation/automation-service";
import { validateFlowBuilderGraph } from "@/lib/domains/automation/flow-builder-validator";
import type { FlowBuilderGraph } from "@/lib/domains/automation/flow-builder-types";

const CONECTADOS_HOY: string[] = ["task.overdue"];

describe("motor de automatizaciones: qué está conectado hoy", () => {
  it("la lista de eventos conectados es exactamente la declarada en esta prueba", () => {
    expect([...CONNECTED_TRIGGER_EVENTS].sort()).toEqual([...CONECTADOS_HOY].sort());
  });

  it("solo un evento de dominio conectado cuenta como conectado", () => {
    expect(isTriggerEngineConnected({ trigger_type: "DOMAIN_EVENT", event_type: "task.overdue" })).toBe(true);
    expect(isTriggerEngineConnected({ trigger_type: "DOMAIN_EVENT", event_type: "absence.detected" })).toBe(false);
    expect(isTriggerEngineConnected({ trigger_type: "SCHEDULE" })).toBe(false);
    expect(isTriggerEngineConnected({ trigger_type: "MANUAL" })).toBe(false);
    expect(isTriggerEngineConnected({ trigger_type: "DOMAIN_EVENT" })).toBe(false);
  });

  it("solo MF04 se puede activar; todas las demás plantillas explican por qué no", () => {
    const catalogo = getAutomationCatalog();
    expect(catalogo).toHaveLength(29);
    expect(catalogo.filter((c) => c.executability === "E2E_EXECUTABLE").map((c) => c.id)).toEqual(["MF04"]);
    for (const item of catalogo.filter((c) => c.id !== "MF04")) {
      expect(item.blockerReason).toBeTruthy();
    }
  });

  it("las plantillas con evento aún sin conectar dicen que aún no se ejecutan solas", () => {
    const catalogo = getAutomationCatalog();
    for (const id of ["MF06", "MF07", "RF12", "RF14"]) {
      const item = catalogo.find((c) => c.id === id)!;
      expect(item.executability).toBe("PARTIAL");
      expect(item.blockerReason).toBe(ENGINE_NOT_CONNECTED_MESSAGE);
    }
  });

  it("el servidor rechaza activar una plantilla aunque alguien llame a la acción directamente", async () => {
    await expect(
      createOrActivateAutomationDefinition({} as never, "docente", { templateId: "MF06", status: "ENABLED" })
    ).rejects.toThrow(/Aún no se ejecuta sola/);
    await expect(
      createOrActivateAutomationDefinition({} as never, "docente", { templateId: "MF06" })
    ).rejects.toThrow(/Aún no se ejecuta sola/);
  });

  const grafo = (eventType = "absence.detected", approvalPreference = "ALWAYS_HUMAN_APPROVAL"): FlowBuilderGraph => ({
    name: "Aviso de tarea vencida",
    description: "Crea una tarea para el docente.",
    approvalPreference,
    nodes: [
      {
        id: "t1",
        type: "trigger",
        title: "Tarea vencida",
        stepOrder: 1,
        position: { x: 0, y: 0 },
        data: { kind: "trigger", triggerType: "DOMAIN_EVENT", eventType, teacherFriendlyLabel: "Cuando ocurre el evento" },
      },
      {
        id: "a1",
        type: "action",
        title: "Crear pendiente",
        stepOrder: 2,
        position: { x: 0, y: 100 },
        data: {
          kind: "action",
          actionType: "task.create_teacher_task",
          inputMapping: { task_text: "Seguimiento" },
          approvalPreference: "POLICY_OPTIONAL",
          teacherFriendlyLabel: "Crear un pendiente",
        },
      },
    ],
    edges: [{ id: "e1", source: "t1", target: "a1" }],
  } as unknown as FlowBuilderGraph);

  it("un flujo propio con un evento sin conectar se puede guardar como borrador, pero no activar", () => {
    const borrador = validateFlowBuilderGraph(grafo());
    expect(borrador.valid).toBe(true);
    expect(borrador.canEnable).toBe(false);
    expect(borrador.issues.some((i) => i.code === "TRIGGER_NOT_CONNECTED_WARNING" && i.message.includes("Aún no se ejecuta sola"))).toBe(true);

    const activar = validateFlowBuilderGraph(grafo(), { requireCanEnable: true });
    expect(activar.canEnable).toBe(false);
    expect(
      activar.issues.some((i) => i.code === "ACTIVATION_BLOCKED" && i.message.includes("aún no se ejecuta solo"))
    ).toBe(true);
  });

  it("un flujo propio con el evento conectado (tarea vencida) y sin espera de aprobación sí se puede activar", () => {
    const activar = validateFlowBuilderGraph(grafo("task.overdue", "POLICY_OPTIONAL"), { requireCanEnable: true });
    expect(activar.issues.filter((i) => i.code === "ACTIVATION_BLOCKED")).toEqual([]);
    expect(activar.canEnable).toBe(true);
  });

  it("aunque el evento esté conectado, un flujo que exige aprobación antes de actuar sigue sin poder activarse", () => {
    const activar = validateFlowBuilderGraph(grafo("task.overdue", "ALWAYS_HUMAN_APPROVAL"), { requireCanEnable: true });
    expect(activar.canEnable).toBe(false);
  });
});
