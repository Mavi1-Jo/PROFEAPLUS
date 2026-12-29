/**
 * PROFEA-54: condiciones sobre datos que el motor aún no alimenta.
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/automation/engine/engine-connection", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/automation/engine/engine-connection")>()),
  isTriggerEngineConnected: () => true,
  isApprovalWaitMissing: () => false,
}));

import {
  RUNTIME_FED_CONDITION_FIELDS,
  collectConditionFieldRefs,
  conditionTreeHasRuntimeData,
} from "@/lib/automation/engine/condition-facts";
import { CONDITION_FIELD_REGISTRY } from "@/lib/automation/registries/condition-field-registry";
import { validateFlowBuilderGraph } from "@/lib/domains/automation/flow-builder-validator";
import type { FlowBuilderGraph } from "@/lib/domains/automation/flow-builder-types";
import { processOutboxEventRecord } from "@/lib/automation/engine/outbox-processor";

const leaf = (field_ref: string, operator: string, value: unknown) => ({ node_type: "LEAF", field_ref, operator, value });
const group = (children: unknown[]) => ({ node_type: "GROUP", operator: "AND", children });

describe("datos que el motor alimenta al evaluar condiciones", () => {
  it("son exactamente los tres que el procesador entrega y existen en el registro", () => {
    expect([...RUNTIME_FED_CONDITION_FIELDS].sort()).toEqual(["event.rubric_id", "event.score", "event.score_percentage"]);
    for (const f of RUNTIME_FED_CONDITION_FIELDS) expect(CONDITION_FIELD_REGISTRY).toHaveProperty(f);
  });

  it("detecta los campos de las hojas y acepta árboles vacíos", () => {
    const tree = group([leaf("event.score", "less_than", 4), group([leaf("signal.consecutive_low_scores", "greater_than_or_equal", 2)])]);
    expect(collectConditionFieldRefs(tree)).toEqual(["event.score", "signal.consecutive_low_scores"]);
    expect(conditionTreeHasRuntimeData(tree)).toBe(false);
    expect(conditionTreeHasRuntimeData(group([leaf("event.score", "less_than", 4)]))).toBe(true);
    expect(conditionTreeHasRuntimeData(group([]))).toBe(true);
  });
});

function graphWithCondition(fieldRef: string, operator = "less_than"): FlowBuilderGraph {
  return {
    name: "Flujo",
    description: "Flujo",
    approvalPreference: "POLICY_OPTIONAL",
    nodes: [
      { id: "t", type: "trigger", title: "Inicio", stepOrder: 1, position: { x: 0, y: 0 }, data: { kind: "trigger", triggerType: "DOMAIN_EVENT", eventType: "task.overdue" } },
      { id: "c", type: "condition", title: "Cond", stepOrder: 2, position: { x: 0, y: 80 }, data: { kind: "condition", fieldRef, operator, value: 3 } },
      { id: "a", type: "action", title: "Pendiente", stepOrder: 3, position: { x: 0, y: 160 }, data: { kind: "action", actionType: "task.create_teacher_task", actionVersion: "1.0.0", inputMapping: { task_text: "x" }, approvalPreference: "POLICY_OPTIONAL" } },
    ],
    edges: [{ id: "e1", source: "t", target: "c" }, { id: "e2", source: "c", target: "a" }],
  } as unknown as FlowBuilderGraph;
}

describe("constructor: condiciones sin dato en ejecución", () => {
  it("una condición con dato se puede activar", () => {
    expect(validateFlowBuilderGraph(graphWithCondition("event.score")).canEnable).toBe(true);
  });
  it("una condición sin dato se puede guardar como borrador pero no activar", () => {
    const g = graphWithCondition("signal.consecutive_low_scores", "greater_than_or_equal");
    const res = validateFlowBuilderGraph(g, { requireCanEnable: true });
    expect(res.canEnable).toBe(false);
    expect(res.issues.some((i) => i.code === "CONDITION_WITHOUT_RUNTIME_DATA_WARNING")).toBe(true);
    expect(validateFlowBuilderGraph(g).issues.filter((i) => i.severity === "ERROR")).toEqual([]);
  });
});

describe("procesador: una condición sin dato falla cerrada", () => {
  it("no ejecuta las acciones y deja la ejecución como omitida", async () => {
    const inserted: Array<{ table: string; row: Record<string, unknown> }> = [];
    const version = {
      id: "v1", definition_id: "d1", version_number: 1,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "task.overdue" },
      condition_tree: group([leaf("signal.consecutive_low_scores", "not_equals", 99)]),
      action_steps: [{ step_id: "S1", action_type: "task.create_teacher_task", action_version: "1.0.0", input_mapping: { task_text: "x" } }],
    };
    const supabase = {
      from: (table: string) => {
        const c: Record<string, unknown> = {};
        c.select = () => c;
        c.eq = () => c;
        c.in = async () => ({ data: [{ id: "d1", current_version_id: "v1", status: "ENABLED" }], error: null });
        c.single = async () => (table === "automation_definition_versions" ? { data: version, error: null } : { data: { execution_id: "x1" }, error: null });
        c.insert = (row: Record<string, unknown>) => { inserted.push({ table, row }); return c; };
        c.update = () => c;
        return c;
      },
    } as never;
    const res = await processOutboxEventRecord(supabase, { event_id: "e1", event_type: "task.overdue", teacher_id: "t1", minimal_facts: {}, reference_ids: {} });
    expect(res.executions).toHaveLength(1);
    expect(res.executions[0].status).toBe("SKIPPED");
    expect(inserted.filter((i) => i.table === "teacher_tasks" || i.table === "automation_execution_steps")).toEqual([]);
  });
});
