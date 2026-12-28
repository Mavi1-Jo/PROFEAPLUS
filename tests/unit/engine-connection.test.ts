/**
 * PROFEA-36/39 (Owner, 28-12): el motor de automatizaciones aún no está conectado a la aplicación
 * (nadie emite los eventos ni procesa la cola). Mientras sea así, nada se puede ACTIVAR: ni plantillas
 * del catálogo ni flujos propios. Ver, simular y guardar como borrador sí se puede.
 *
 * Esta prueba fija el comportamiento de hoy. Al conectar un evento se agrega a CONNECTED_TRIGGER_EVENTS
 * y se ajusta la lista "conectados" de aquí, junto con su prueba de punta a punta.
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

const CONECTADOS_HOY: string[] = [];

describe("motor de automatizaciones: qué está conectado hoy", () => {
  it("la lista de eventos conectados es exactamente la declarada en esta prueba", () => {
    expect([...CONNECTED_TRIGGER_EVENTS].sort()).toEqual([...CONECTADOS_HOY].sort());
  });

  it("solo un evento de dominio conectado cuenta como conectado", () => {
    expect(isTriggerEngineConnected({ trigger_type: "DOMAIN_EVENT", event_type: "task.overdue" })).toBe(false);
    expect(isTriggerEngineConnected({ trigger_type: "SCHEDULE" })).toBe(false);
    expect(isTriggerEngineConnected({ trigger_type: "MANUAL" })).toBe(false);
    expect(isTriggerEngineConnected({ trigger_type: "DOMAIN_EVENT" })).toBe(false);
  });

  it("ninguna plantilla del catálogo se puede activar y todas explican por qué", () => {
    const catalogo = getAutomationCatalog();
    expect(catalogo).toHaveLength(29);
    expect(catalogo.filter((c) => c.executability === "E2E_EXECUTABLE")).toEqual([]);
    for (const item of catalogo) {
      expect(item.blockerReason).toBeTruthy();
    }
  });

  it("las plantillas que antes eran activables ahora dicen que aún no se ejecutan solas", () => {
    const catalogo = getAutomationCatalog();
    for (const id of ["MF04", "MF06", "MF07", "RF12", "RF14"]) {
      const item = catalogo.find((c) => c.id === id)!;
      expect(item.executability).toBe("PARTIAL");
      expect(item.blockerReason).toBe(ENGINE_NOT_CONNECTED_MESSAGE);
    }
  });

  it("el servidor rechaza activar una plantilla aunque alguien llame a la acción directamente", async () => {
    await expect(
      createOrActivateAutomationDefinition({} as never, "docente", { templateId: "MF04", status: "ENABLED" })
    ).rejects.toThrow(/Aún no se ejecuta sola/);
    await expect(
      createOrActivateAutomationDefinition({} as never, "docente", { templateId: "MF04" })
    ).rejects.toThrow(/Aún no se ejecuta sola/);
  });

  const grafo = (): FlowBuilderGraph => ({
    name: "Aviso de tarea vencida",
    description: "Crea una tarea para el docente.",
    approvalPreference: "ALWAYS_HUMAN_APPROVAL",
    nodes: [
      {
        id: "t1",
        type: "trigger",
        title: "Tarea vencida",
        stepOrder: 1,
        position: { x: 0, y: 0 },
        data: { kind: "trigger", triggerType: "DOMAIN_EVENT", eventType: "task.overdue", teacherFriendlyLabel: "Cuando una tarea vence" },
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

  it("un flujo propio válido se puede guardar como borrador, pero no activar", () => {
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
});
