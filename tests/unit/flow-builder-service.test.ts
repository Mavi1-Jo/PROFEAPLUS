import { describe, it, expect } from "vitest";
import {
  graphToAutomationContracts,
  automationContractsToGraph,
  templateToCustomFlowGraph,
} from "@/lib/domains/automation/flow-builder-service";
import { FlowBuilderGraph } from "@/lib/domains/automation/flow-builder-types";

describe("Flow Builder Service (REQ-045)", () => {
  const sampleGraph: FlowBuilderGraph = {
    name: "Avisar atrasos reiterados",
    description: "Flujo personalizado de seguimiento docente.",
    approvalPreference: "ALWAYS_HUMAN_APPROVAL",
    nodes: [
      {
        id: "node-trigger-1",
        type: "trigger",
        title: "Evaluación calificada",
        stepOrder: 1,
        position: { x: 250, y: 50 },
        data: {
          kind: "trigger",
          triggerType: "DOMAIN_EVENT",
          eventType: "assessment.graded",
          teacherFriendlyLabel: "Cuando se califica una evaluación",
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
        title: "Crear tarea docente",
        stepOrder: 3,
        position: { x: 250, y: 310 },
        data: {
          kind: "action",
          actionType: "task.create_teacher_task",
          actionVersion: "1.0.0",
          inputMapping: { title: "Refuerzo para estudiante" },
          approvalPreference: "ALWAYS_HUMAN_APPROVAL",
          teacherFriendlyLabel: "Crear tarea de refuerzo",
        },
      },
    ],
    edges: [
      { id: "e1", source: "node-trigger-1", target: "node-cond-1" },
      { id: "e2", source: "node-cond-1", target: "node-act-1" },
    ],
  };

  it("converts a FlowBuilderGraph to canonical automation contracts losslessly", () => {
    const contracts = graphToAutomationContracts(sampleGraph);

    expect(contracts.trigger.trigger_type).toBe("DOMAIN_EVENT");
    expect((contracts.trigger as unknown as Record<string, unknown>).event_type).toBe("assessment.graded");
    expect(contracts.canvasLayout).toBeDefined();
    expect(contracts.canvasLayout.nodes).toHaveLength(3);
    expect(contracts.canvasLayout.edges).toHaveLength(2);

    expect(contracts.conditionTree.node_type).toBe("LEAF");
    if (contracts.conditionTree.node_type === "LEAF") {
      expect(contracts.conditionTree.field_ref).toBe("event.score_percentage");
      expect(contracts.conditionTree.operator).toBe("less_than");
      expect(contracts.conditionTree.value).toBe(60);
    }

    expect(contracts.actionSteps).toHaveLength(1);
    expect(contracts.actionSteps[0].action_type).toBe("task.create_teacher_task");
    expect(contracts.actionSteps[0].approval_preference).toBe("ALWAYS_HUMAN_APPROVAL");
    expect(contracts.approvalPreference).toBe("ALWAYS_HUMAN_APPROVAL");
  });

  it("reconstructs FlowBuilderGraph from contracts with _canvas_layout", () => {
    const contracts = graphToAutomationContracts(sampleGraph);

    const reconstructed = automationContractsToGraph(
      sampleGraph.name,
      sampleGraph.description,
      {
        trigger: contracts.trigger as unknown as Record<string, unknown>,
        condition_tree: contracts.conditionTree as unknown as Record<string, unknown>,
        action_steps: contracts.actionSteps as unknown as Record<string, unknown>[],
        approval_preference: contracts.approvalPreference,
      }
    );

    expect(reconstructed.name).toBe(sampleGraph.name);
    expect(reconstructed.nodes).toHaveLength(3);
    expect(reconstructed.edges).toHaveLength(2);
    expect(reconstructed.nodes[0].data.kind).toBe("trigger");
    expect(reconstructed.nodes[1].data.kind).toBe("condition");
    expect(reconstructed.nodes[2].data.kind).toBe("action");
  });

  it("reconstructs FlowBuilderGraph from contracts without _canvas_layout (fallback synthesis)", () => {
    const fallbackGraph = automationContractsToGraph(
      "Flujo Sin Layout",
      "Creado fuera del builder",
      {
        trigger: {
          trigger_type: "SCHEDULE",
          schedule_policy: { expression: "0 8 * * 1" },
        },
        condition_tree: {
          node_type: "LEAF",
          field_ref: "event.score_percentage",
          operator: "less_than",
          value: 50,
        },
        action_steps: [
          {
            step_id: "step_1",
            action_type: "task.create_teacher_task",
            action_version: "1.0.0",
            input_mapping: {},
            approval_preference: "ALWAYS_HUMAN_APPROVAL",
            on_failure: "HALT",
          },
        ],
        approval_preference: "ALWAYS_HUMAN_APPROVAL",
      }
    );

    expect(fallbackGraph.nodes.length).toBeGreaterThanOrEqual(3);
    expect(fallbackGraph.nodes.some((n) => n.type === "trigger")).toBe(true);
    expect(fallbackGraph.nodes.some((n) => n.type === "condition")).toBe(true);
    expect(fallbackGraph.nodes.some((n) => n.type === "action")).toBe(true);
    expect(fallbackGraph.edges.length).toBeGreaterThanOrEqual(2);
  });

  it("converts catalog template MF01 into an editable custom flow graph", () => {
    const customGraph = templateToCustomFlowGraph("MF01");
    expect(customGraph).toBeDefined();
    expect(customGraph.nodes.length).toBeGreaterThan(0);
    expect(customGraph.nodes.some((n) => n.type === "trigger")).toBe(true);
    expect(customGraph.nodes.some((n) => n.type === "action")).toBe(true);
    expect(customGraph.name).toContain("(Personalizado)");
  });

  it("throws when template does not exist", () => {
    expect(() => templateToCustomFlowGraph("NONEXISTENT_TEMPLATE_XYZ")).toThrow(
      "Plantilla 'NONEXISTENT_TEMPLATE_XYZ' no encontrada."
    );
  });
});
