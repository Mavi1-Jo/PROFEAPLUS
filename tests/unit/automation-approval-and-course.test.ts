/**
 * Tres fallas del motor de automatizaciones (reportadas por la línea paralela):
 *  1) un flujo por evento que pide aprobación ejecutaría sus acciones sin preguntar al docente;
 *  2) "Reanudar" activaba un flujo pausado aunque su evento no estuviera conectado o pidiera aprobación;
 *  3) al configurar una plantilla se descartaba el curso elegido.
 * Aquí los eventos se consideran conectados para aislar la regla de aprobación.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

let connected = true;
vi.mock("@/lib/automation/engine/engine-connection", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/automation/engine/engine-connection")>()),
  isTriggerEngineConnected: () => connected,
}));

import { validateFlowBuilderGraph } from "@/lib/domains/automation/flow-builder-validator";
import type { FlowBuilderGraph } from "@/lib/domains/automation/flow-builder-types";
import {
  applyCourseToSteps,
  createOrActivateAutomationDefinition,
  updateAutomationDefinitionStatus,
} from "@/lib/domains/automation/automation-service";

type Approval = "ALWAYS_HUMAN_APPROVAL" | "POLICY_OPTIONAL" | "AUTO_ALLOWED";

function graph(opts: { graphApproval: Approval; actionApproval: Approval; triggerType?: "DOMAIN_EVENT" | "MANUAL" }): FlowBuilderGraph {
  const manual = opts.triggerType === "MANUAL";
  return {
    name: "Flujo de prueba",
    description: "Flujo de prueba",
    approvalPreference: opts.graphApproval,
    nodes: [
      {
        id: "t",
        type: "trigger",
        title: "Inicio",
        stepOrder: 1,
        position: { x: 0, y: 0 },
        data: manual
          ? { kind: "trigger", triggerType: "MANUAL" }
          : { kind: "trigger", triggerType: "DOMAIN_EVENT", eventType: "task.overdue" },
      },
      {
        id: "a",
        type: "action",
        title: "Pendiente",
        stepOrder: 2,
        position: { x: 0, y: 100 },
        data: {
          kind: "action",
          actionType: "task.create_teacher_task",
          actionVersion: "1.0.0",
          inputMapping: { task_text: "Seguimiento" },
          approvalPreference: opts.actionApproval,
        },
      },
    ],
    edges: [{ id: "e", source: "t", target: "a" }],
  } as FlowBuilderGraph;
}

beforeEach(() => {
  connected = true;
});

describe("1) flujo por evento que pide aprobación", () => {
  it("no se puede activar si el flujo pide aprobación, pero sí guardarlo como borrador", () => {
    const g = graph({ graphApproval: "ALWAYS_HUMAN_APPROVAL", actionApproval: "POLICY_OPTIONAL" });
    const res = validateFlowBuilderGraph(g, { requireCanEnable: true });
    expect(res.canEnable).toBe(false);
    expect(res.issues.some((i) => i.code === "APPROVAL_WAIT_NOT_CONNECTED_WARNING")).toBe(true);
    expect(res.issues.some((i) => i.code === "ACTIVATION_BLOCKED")).toBe(true);
    expect(validateFlowBuilderGraph(g).valid).toBe(true);
  });

  it("tampoco si solo un paso pide aprobación", () => {
    const g = graph({ graphApproval: "POLICY_OPTIONAL", actionApproval: "ALWAYS_HUMAN_APPROVAL" });
    expect(validateFlowBuilderGraph(g).canEnable).toBe(false);
  });

  it("sin pedir aprobación se puede activar", () => {
    const g = graph({ graphApproval: "POLICY_OPTIONAL", actionApproval: "POLICY_OPTIONAL" });
    expect(validateFlowBuilderGraph(g).canEnable).toBe(true);
  });

  it("un flujo manual conserva su aprobación al confirmar y se puede activar", () => {
    const g = graph({ graphApproval: "ALWAYS_HUMAN_APPROVAL", actionApproval: "ALWAYS_HUMAN_APPROVAL", triggerType: "MANUAL" });
    expect(validateFlowBuilderGraph(g).canEnable).toBe(true);
  });

  it("una plantilla configurada para pedir aprobación no se activa (el servidor lo rechaza antes de tocar la base)", async () => {
    const supabase = { from: () => { throw new Error("no debe consultar"); } } as never;
    await expect(
      createOrActivateAutomationDefinition(supabase, "t1", { templateId: "MF04", approvalPreference: "ALWAYS_HUMAN_APPROVAL", status: "ENABLED" })
    ).rejects.toThrow(/aprobación/i);
  });
});

function fakeSupabase(version: Record<string, unknown>) {
  const updates: Array<Record<string, unknown>> = [];
  const chain = (table: string): Record<string, unknown> => {
    const c: Record<string, unknown> = {};
    c.select = () => c;
    c.eq = () => c;
    c.update = (v: Record<string, unknown>) => {
      updates.push(v);
      return c;
    };
    c.single = async () =>
      table === "automation_definitions" ? { data: { current_version_id: "v1" } } : { data: version };
    c.then = (resolve: (v: unknown) => unknown) => resolve({ error: null });
    return c;
  };
  return { client: { from: (t: string) => chain(t) } as never, updates };
}

describe("2) Reanudar respeta lo que se exige al activar", () => {
  const baseVersion = {
    template_id: null,
    action_steps: [{ action_type: "task.create_teacher_task", approval_preference: "POLICY_OPTIONAL" }],
    approval_preference: "POLICY_OPTIONAL",
    trigger: { trigger_type: "DOMAIN_EVENT", event_type: "task.overdue" },
  };

  it("reanuda un flujo cuyo evento está conectado y no pide aprobación", async () => {
    const { client, updates } = fakeSupabase(baseVersion);
    await updateAutomationDefinitionStatus(client, "t1", "d1", "ENABLED");
    expect(updates.some((u) => u.status === "ENABLED")).toBe(true);
  });

  it("no reanuda si el evento aún no está conectado al motor", async () => {
    connected = false;
    const { client, updates } = fakeSupabase(baseVersion);
    await expect(updateAutomationDefinitionStatus(client, "t1", "d1", "ENABLED")).rejects.toThrow(/Aún no se ejecuta sola/);
    expect(updates).toEqual([]);
  });

  it("no reanuda un flujo por evento que pide aprobación", async () => {
    const { client, updates } = fakeSupabase({ ...baseVersion, approval_preference: "ALWAYS_HUMAN_APPROVAL" });
    await expect(updateAutomationDefinitionStatus(client, "t1", "d1", "ENABLED")).rejects.toThrow(/aprobación/i);
    expect(updates).toEqual([]);
  });

  it("pausar siempre se puede", async () => {
    connected = false;
    const { client, updates } = fakeSupabase(baseVersion);
    await updateAutomationDefinitionStatus(client, "t1", "d1", "PAUSED");
    expect(updates.some((u) => u.status === "PAUSED")).toBe(true);
  });
});

describe("3) el curso elegido se guarda en los pasos", () => {
  const steps = [
    { step_id: "S1", input_mapping: { course_id: "auto:course_default", template_id: "x" } },
    { step_id: "S2", input_mapping: { course_id: "auto:course", topic: "t" } },
    { step_id: "S3", input_mapping: { task_text: "Seguimiento" } },
  ];

  it("reemplaza el curso automático por el curso elegido y no toca lo demás", () => {
    const out = applyCourseToSteps(steps, "course-123");
    expect(out[0].input_mapping).toEqual({ course_id: "course-123", template_id: "x" });
    expect(out[1].input_mapping).toEqual({ course_id: "course-123", topic: "t" });
    expect(out[2].input_mapping).toEqual({ task_text: "Seguimiento" });
  });

  it("sin curso elegido deja los pasos como están", () => {
    expect(applyCourseToSteps(steps, undefined)).toEqual(steps);
  });

  it("un curso que no es del docente se rechaza antes de crear nada", async () => {
    const calls: string[] = [];
    const supabase = {
      from: (t: string) => {
        calls.push(t);
        const c: Record<string, unknown> = {};
        c.select = () => c;
        c.eq = () => c;
        c.maybeSingle = async () => ({ data: null });
        return c;
      },
    } as never;
    await expect(
      createOrActivateAutomationDefinition(supabase, "t1", { templateId: "MF04", courseId: "ajeno", status: "DRAFT" })
    ).rejects.toThrow(/curso/i);
    expect(calls).toEqual(["courses"]);
  });
});
