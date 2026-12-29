import { describe, it, expect, vi } from "vitest";
import {
  validateFlowBuilderGraph,
  EXECUTABLE_ACTION_TYPES,
} from "@/lib/domains/automation/flow-builder-validator";
import { FlowBuilderGraph } from "@/lib/domains/automation/flow-builder-types";


// PROFEA-36/39 (Owner, 28-12): hoy ningún evento está conectado al motor, así que nada se puede activar
// (ver tests/unit/engine-connection.test.ts). Estas pruebas conservan intactas sus aserciones sobre la lógica de
// activación y se ejecutan bajo la condición "los eventos ya están conectados".
vi.mock("@/lib/automation/engine/engine-connection", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/automation/engine/engine-connection")>()),
  isTriggerEngineConnected: () => true,
  // La espera de aprobación de flujos por evento se prueba en tests/unit/automation-approval-and-course.test.ts.
  isApprovalWaitMissing: () => false,
}));

describe("Flow Builder Validator (REQ-045)", () => {
  const createValidGraph = (): FlowBuilderGraph => ({
    name: "Alerta de inasistencias reiteradas",
    description: "Genera borrador seguro cuando un alumno falta reiteradamente.",
    approvalPreference: "ALWAYS_HUMAN_APPROVAL",
    nodes: [
      {
        id: "node-trigger-1",
        type: "trigger",
        title: "Asistencia registrada",
        stepOrder: 1,
        position: { x: 250, y: 50 },
        data: {
          kind: "trigger",
          triggerType: "DOMAIN_EVENT",
          eventType: "absence.detected",
          teacherFriendlyLabel: "Cuando se detecta una inasistencia",
        },
      },
      {
        id: "node-cond-1",
        type: "condition",
        title: "Calificación bajo umbral",
        stepOrder: 2,
        position: { x: 250, y: 180 },
        data: {
          kind: "condition",
          fieldRef: "event.score_percentage",
          operator: "less_than",
          value: 60,
          teacherFriendlyLabel: "Nota < 60%",
        },
      },
      {
        id: "node-act-1",
        type: "action",
        title: "Borrador de comunicación",
        stepOrder: 3,
        position: { x: 250, y: 310 },
        data: {
          kind: "action",
          actionType: "communication.draft_guardian_message",
          actionVersion: "1.0.0",
          inputMapping: { channel: "WHATSAPP", template: "attendance_alert" },
          approvalPreference: "ALWAYS_HUMAN_APPROVAL",
          teacherFriendlyLabel: "Redactar borrador de mensaje para el apoderado",
        },
      },
    ],
    edges: [
      { id: "e1", source: "node-trigger-1", target: "node-cond-1" },
      { id: "e2", source: "node-cond-1", target: "node-act-1" },
    ],
  });

  it("validates a complete, executable flow graph successfully for both draft and activation", () => {
    const graph = createValidGraph();
    const draftDiag = validateFlowBuilderGraph(graph);
    expect(draftDiag.valid).toBe(true);
    expect(draftDiag.canEnable).toBe(true);
    expect(draftDiag.issues.filter((i) => i.severity === "ERROR")).toHaveLength(0);

    const enableDiag = validateFlowBuilderGraph(graph, { requireCanEnable: true });
    expect(enableDiag.valid).toBe(true);
    expect(enableDiag.canEnable).toBe(true);
  });

  it("requires a non-empty name", () => {
    const graph = createValidGraph();
    graph.name = "   ";
    const diag = validateFlowBuilderGraph(graph);
    expect(diag.valid).toBe(false);
    expect(diag.issues.some((i) => i.code === "NAME_REQUIRED")).toBe(true);
  });

  it("fails when graph has no trigger node", () => {
    const graph = createValidGraph();
    graph.nodes = graph.nodes.filter((n) => n.type !== "trigger");
    graph.edges = graph.edges.filter((e) => e.source !== "node-trigger-1");

    const diag = validateFlowBuilderGraph(graph);
    expect(diag.valid).toBe(false);
    expect(diag.issues.some((i) => i.code === "TRIGGER_REQUIRED")).toBe(true);
  });

  it("fails when graph has multiple triggers", () => {
    const graph = createValidGraph();
    graph.nodes.push({
      id: "node-trigger-2",
      type: "trigger",
      title: "Segundo disparador",
      stepOrder: 4,
      position: { x: 400, y: 50 },
      data: {
        kind: "trigger",
        triggerType: "SCHEDULE",
        scheduleCron: "0 8 * * 1",
      },
    });

    const diag = validateFlowBuilderGraph(graph);
    expect(diag.valid).toBe(false);
    expect(diag.issues.some((i) => i.code === "MULTIPLE_TRIGGERS_PROHIBITED")).toBe(true);
  });

  it("fails when graph has no action nodes", () => {
    const graph = createValidGraph();
    graph.nodes = graph.nodes.filter((n) => n.type !== "action");
    graph.edges = graph.edges.filter((e) => e.target !== "node-act-1");

    const diag = validateFlowBuilderGraph(graph);
    expect(diag.valid).toBe(false);
    expect(diag.issues.some((i) => i.code === "ACTION_REQUIRED")).toBe(true);
  });

  it("detects orphan/disconnected node warning", () => {
    const graph = createValidGraph();
    graph.nodes.push({
      id: "node-act-orphan",
      type: "action",
      title: "Acción desconectada",
      stepOrder: 4,
      position: { x: 500, y: 200 },
      data: {
        kind: "action",
        actionType: "task.create_teacher_task",
        actionVersion: "1.0.0",
        inputMapping: {},
        approvalPreference: "ALWAYS_HUMAN_APPROVAL",
      },
    });

    const diag = validateFlowBuilderGraph(graph);
    expect(diag.issues.some((i) => i.code === "ORPHAN_NODE_DETECTED")).toBe(true);
  });

  it("detects cycle in graph and blocks activation", () => {
    const graph = createValidGraph();
    // Add cycle from act-1 back to cond-1
    graph.edges.push({
      id: "e-cycle",
      source: "node-act-1",
      target: "node-cond-1",
    });

    const diag = validateFlowBuilderGraph(graph);
    expect(diag.valid).toBe(false);
    expect(diag.issues.some((i) => i.code === "CYCLE_DETECTED")).toBe(true);
  });

  it("prevents self-loop edges", () => {
    const graph = createValidGraph();
    graph.edges.push({
      id: "e-self",
      source: "node-cond-1",
      target: "node-cond-1",
    });

    const diag = validateFlowBuilderGraph(graph);
    expect(diag.valid).toBe(false);
    expect(diag.issues.some((i) => i.code === "SELF_LOOP_DETECTED")).toBe(true);
  });

  it("blocks activation when action is CONTRACT_ONLY (not in EXECUTABLE_ACTION_TYPES)", () => {
    const graph = createValidGraph();
    const actNode = graph.nodes.find((n) => n.type === "action")!;
    actNode.data = {
      kind: "action",
      // Action registered but contract-only / unintegrated
      actionType: "wellbeing.create_referral",
      actionVersion: "1.0.0",
      inputMapping: {},
      approvalPreference: "ALWAYS_HUMAN_APPROVAL",
    };

    // Valid as draft (warning only)
    const draftDiag = validateFlowBuilderGraph(graph);
    expect(draftDiag.valid).toBe(true);
    expect(draftDiag.canEnable).toBe(false);
    expect(draftDiag.issues.some((i) => i.code === "UNINTEGRATED_ACTION_WARNING")).toBe(true);

    // Blocked from activation
    const enableDiag = validateFlowBuilderGraph(graph, { requireCanEnable: true });
    expect(enableDiag.canEnable).toBe(false);
    expect(enableDiag.issues.some((i) => i.code === "ACTIVATION_BLOCKED")).toBe(true);
  });

  it("validates condition node fields and operators", () => {
    const graph = createValidGraph();
    const condNode = graph.nodes.find((n) => n.type === "condition")!;
    condNode.data = {
      kind: "condition",
      // @ts-expect-error test invalid field
      fieldRef: "nonexistent.field",
      operator: "equals",
      value: "foo",
    };

    const diag = validateFlowBuilderGraph(graph);
    expect(diag.valid).toBe(false);
    expect(diag.issues.some((i) => i.code === "INVALID_CONDITION_FIELD")).toBe(true);
  });

  it("verifies executable actions registry set has physical runtime support", () => {
    expect(EXECUTABLE_ACTION_TYPES.size).toBeGreaterThan(4);
    expect(EXECUTABLE_ACTION_TYPES.has("communication.draft_guardian_message")).toBe(true);
    expect(EXECUTABLE_ACTION_TYPES.has("task.create_teacher_task")).toBe(true);
    expect(EXECUTABLE_ACTION_TYPES.has("alert.create_teacher_alert")).toBe(true);
  });
});
