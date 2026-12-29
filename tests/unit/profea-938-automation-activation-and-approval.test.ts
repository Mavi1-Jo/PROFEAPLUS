import { describe, it, expect, vi } from "vitest";

const alertCommit = vi.hoisted(() => vi.fn());
const commCommit = vi.hoisted(() => vi.fn());
const taskCommit = vi.hoisted(() => vi.fn());
vi.mock("@/lib/automation/adapters/alert-adapter", () => ({ executeAlertActionCommit: alertCommit }));
vi.mock("@/lib/automation/adapters/communication-adapter", () => ({ executeCommunicationActionCommit: commCommit }));
vi.mock("@/lib/automation/adapters/task-adapter", () => ({ executeTaskActionCommit: taskCommit }));
import { processOutboxEventRecord } from "@/lib/automation/engine/outbox-processor";
import { FLOW_TEMPLATE_REGISTRY } from "@/lib/automation/registries/flow-template-registry";
import { EXECUTABLE_ACTION_TYPES } from "@/lib/domains/automation/flow-builder-validator";
import { resolveMonotonicApprovalPolicy, getActionMetadata } from "@/lib/automation/registries/action-registry";
import {
  createOrActivateAutomationDefinition,
  updateAutomationDefinitionStatus,
  getAutomationCatalog,
  isApprovalWaitMissingForTemplate,
} from "@/lib/domains/automation/automation-service";


// PROFEA-36/39 (Owner, 28-12): hoy ningún evento está conectado al motor, así que nada se puede activar
// (ver tests/unit/engine-connection.test.ts). Estas pruebas conservan intactas sus aserciones sobre la lógica de
// activación y se ejecutan bajo la condición "los eventos ya están conectados".
vi.mock("@/lib/automation/engine/engine-connection", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/automation/engine/engine-connection")>()),
  isTriggerEngineConnected: () => true,
  // La espera de aprobación de flujos por evento se prueba en tests/unit/automation-approval-and-course.test.ts.
  isApprovalWaitMissing: () => false,
}));

// PROFEA-938 AUT-02 / AUT-04: synthetic fixtures, mocked database, no network, no real messages.

const templates = Object.values(FLOW_TEMPLATE_REGISTRY);
const passesFilter = (t: (typeof templates)[number]) =>
  t.action_steps.every((s) => EXECUTABLE_ACTION_TYPES.has(s.action_type));
const admitted = templates.filter(passesFilter);
const restricted = templates.filter((t) => !passesFilter(t));

type Row = Record<string, unknown>;

/** Minimal chainable fake of the Supabase client used by the service. */
function makeSupabase(opts: { existingVersionSteps?: Array<{ action_type: string }> | null; currentVersionId?: string | null; templateId?: string } = {}) {
  const definitionUpdates: Row[] = [];
  const chain = (result: unknown) => {
    const c: Record<string, unknown> = {};
    for (const m of ["eq", "order", "limit", "select"]) c[m] = () => c;
    c.single = async () => result;
    c.then = (resolve: (v: unknown) => unknown) => resolve(result);
    return c;
  };
  const supabase = {
    from(table: string) {
      if (table === "automation_definitions") {
        return {
          select: () =>
            chain({
              data: opts.currentVersionId === undefined ? { current_version_id: "v1" } : opts.currentVersionId === null ? { current_version_id: null } : { current_version_id: opts.currentVersionId },
              error: null,
            }),
          insert: () => ({ select: () => ({ single: async () => ({ data: { id: "def-new" }, error: null }) }) }),
          update: (payload: Row) => {
            definitionUpdates.push(payload);
            return { eq: () => ({ eq: async () => ({ error: null }), then: (r: (v: unknown) => unknown) => r({ error: null }) }) };
          },
        };
      }
      if (table === "automation_definition_versions") {
        return {
          select: () => chain({ data: opts.existingVersionSteps === undefined ? null : { action_steps: opts.existingVersionSteps, template_id: opts.templateId ?? null }, error: null }),
          insert: () => ({ select: () => ({ single: async () => ({ data: { id: "ver-new" }, error: null }) }) }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
  return { supabase: supabase as never, definitionUpdates };
}

describe("PROFEA-938 AUT-02 universe of templates", () => {
  it("records the historic universe separately: 29 templates, 6 pass the filter, 23 restricted", () => {
    expect(templates).toHaveLength(29);
    expect(admitted.map((t) => t.template_id).sort()).toEqual(["MF04", "MF06", "MF07", "RF05", "RF12", "RF14"]);
    expect(restricted).toHaveLength(23);
  });

  it("the catalog agrees with the filter except RF05, held back until real approval waiting exists (passing the filter is not certification)", () => {
    const catalog = getAutomationCatalog();
    expect(catalog).toHaveLength(29);
    const executable = catalog.filter((c) => c.executability === "E2E_EXECUTABLE").map((c) => c.id).sort();
    expect(executable).toEqual(admitted.map((t) => t.template_id).filter((id) => id !== "RF05").sort());
    expect(catalog.find((c) => c.id === "RF05")).toMatchObject({ executability: "PARTIAL" });
  });

  it("RF05 (event-driven + ALWAYS_HUMAN_APPROVAL) is the only admitted template without an approval wait", () => {
    expect(admitted.filter(isApprovalWaitMissingForTemplate).map((t) => t.template_id)).toEqual(["RF05"]);
  });

  it("RF05 cannot be activated by create (explicit or omitted status) nor by reactivation, but may be saved as DRAFT/PAUSED", async () => {
    for (const params of [{ templateId: "RF05", status: "ENABLED" as const }, { templateId: "RF05" }]) {
      const { supabase, definitionUpdates } = makeSupabase();
      await expect(createOrActivateAutomationDefinition(supabase, "t1", params)).rejects.toThrow(/aprobación humana/);
      expect(definitionUpdates).toHaveLength(0);
    }
    const { supabase } = makeSupabase();
    await expect(createOrActivateAutomationDefinition(supabase, "t1", { templateId: "RF05", status: "DRAFT" })).resolves.toMatchObject({ status: "DRAFT" });

    const reactivation = makeSupabase({ existingVersionSteps: [{ action_type: "alert.create_teacher_alert" }], templateId: "RF05" });
    await expect(updateAutomationDefinitionStatus(reactivation.supabase, "t1", "def1", "ENABLED")).rejects.toThrow(/aprobación humana/);
    expect(reactivation.definitionUpdates).toHaveLength(0);
  });
});

describe("PROFEA-938 AUT-02 activation routes", () => {
  it.each(restricted.map((t) => [t.template_id]))("create: restricted %s is rejected with explicit ENABLED", async (id) => {
    const { supabase } = makeSupabase();
    await expect(createOrActivateAutomationDefinition(supabase, "t1", { templateId: id, status: "ENABLED" })).rejects.toThrow(/no integradas/);
  });

  it.each(restricted.map((t) => [t.template_id]))("create: restricted %s is rejected when status is OMITTED (defaults to ENABLED)", async (id) => {
    const { supabase, definitionUpdates } = makeSupabase();
    await expect(createOrActivateAutomationDefinition(supabase, "t1", { templateId: id })).rejects.toThrow(/no integradas/);
    expect(definitionUpdates).toHaveLength(0);
  });

  it("create: restricted templates may still be saved as DRAFT or PAUSED (never executed)", async () => {
    const id = restricted[0].template_id;
    for (const status of ["DRAFT", "PAUSED"] as const) {
      const { supabase } = makeSupabase();
      const res = await createOrActivateAutomationDefinition(supabase, "t1", { templateId: id, status });
      expect(res.status).toBe(status);
    }
  });

  it("create: an admitted template activates with omitted status", async () => {
    const { supabase } = makeSupabase();
    const res = await createOrActivateAutomationDefinition(supabase, "t1", { templateId: "MF06" });
    expect(res.status).toBe("ENABLED");
  });

  it("reactivation: PAUSED/DRAFT -> ENABLED re-applies the filter to the current version", async () => {
    const blocked = makeSupabase({ existingVersionSteps: [{ action_type: "report.generate_evidence_report" }] });
    await expect(updateAutomationDefinitionStatus(blocked.supabase, "t1", "def1", "ENABLED")).rejects.toThrow(/no integradas/);
    expect(blocked.definitionUpdates).toHaveLength(0);

    const mixed = makeSupabase({ existingVersionSteps: [{ action_type: "task.create_teacher_task" }, { action_type: "wellbeing.create_referral" }] });
    await expect(updateAutomationDefinitionStatus(mixed.supabase, "t1", "def1", "ENABLED")).rejects.toThrow(/no integradas/);

    const ok = makeSupabase({ existingVersionSteps: [{ action_type: "task.create_teacher_task" }] });
    await expect(updateAutomationDefinitionStatus(ok.supabase, "t1", "def1", "ENABLED")).resolves.toBeUndefined();
    expect(ok.definitionUpdates).toHaveLength(1);
  });

  it("reactivation fails closed when the version cannot be verified or does not exist", async () => {
    const unknownVersion = makeSupabase({ existingVersionSteps: null });
    await expect(updateAutomationDefinitionStatus(unknownVersion.supabase, "t1", "def1", "ENABLED")).rejects.toThrow(/no se pudo verificar/);
    const noVersion = makeSupabase({ currentVersionId: null });
    await expect(updateAutomationDefinitionStatus(noVersion.supabase, "t1", "def1", "ENABLED")).rejects.toThrow(/sin versión activa/);
  });

  it("pausing or archiving never needs the filter", async () => {
    const { supabase, definitionUpdates } = makeSupabase({ existingVersionSteps: [{ action_type: "report.generate_evidence_report" }] });
    await updateAutomationDefinitionStatus(supabase, "t1", "def1", "PAUSED");
    await updateAutomationDefinitionStatus(supabase, "t1", "def1", "ARCHIVED");
    expect(definitionUpdates).toHaveLength(2);
  });
});

describe("PROFEA-938 AUT-04 MF07 / RF14 manual flows", () => {
  it.each([["MF07"], ["RF14"]])("%s is MANUAL and requires human approval at template and action level", (id) => {
    const t = FLOW_TEMPLATE_REGISTRY[id];
    expect(t.trigger_config.trigger_type).toBe("MANUAL");
    expect(t.approval_preference).toBe("ALWAYS_HUMAN_APPROVAL");
    for (const step of t.action_steps) {
      const meta = getActionMetadata(step.action_type);
      expect(meta).not.toBeNull();
      const effective = resolveMonotonicApprovalPolicy(meta!.minimum_approval_policy, t.approval_preference);
      expect(effective).toBe("ALWAYS_HUMAN_APPROVAL");
    }
  });

  it("a user preference can never lower the approval required by the registry (monotonic)", () => {
    const meta = getActionMetadata("alert.create_teacher_alert")!;
    expect(resolveMonotonicApprovalPolicy("ALWAYS_HUMAN_APPROVAL", "AUTO_ALLOWED")).toBe("ALWAYS_HUMAN_APPROVAL");
    expect(meta).toBeTruthy();
  });
});

describe("PROFEA-938 AUT-04 no unauthorized calls from the event engine", () => {
  it("MANUAL definitions (MF07, RF14) are never executed by a domain event: no adapter call", async () => {
    for (const id of ["MF07", "RF14"]) {
      const t = FLOW_TEMPLATE_REGISTRY[id];
      const supabase = {
        from(table: string) {
          if (table === "automation_definitions") {
            return { select: () => ({ eq: () => ({ in: async () => ({ data: [{ id: "def1", current_version_id: "v1", status: "ENABLED" }], error: null }) }) }) };
          }
          if (table === "automation_definition_versions") {
            return {
              select: () => ({
                eq: () => ({
                  single: async () => ({
                    data: { id: "v1", definition_id: "def1", version_number: 1, trigger: t.trigger_config, condition_tree: null, action_steps: t.action_steps },
                    error: null,
                  }),
                }),
              }),
            };
          }
          throw new Error(`unexpected table ${table}`);
        },
      } as never;
      const res = await processOutboxEventRecord(supabase, {
        event_id: "ev1",
        event_type: "assessment.graded",
        teacher_id: "t1",
        minimal_facts: {},
        reference_ids: {},
      });
      expect(res.executions).toHaveLength(0);
    }
    expect(alertCommit).not.toHaveBeenCalled();
    expect(commCommit).not.toHaveBeenCalled();
    expect(taskCommit).not.toHaveBeenCalled();
  });
});
