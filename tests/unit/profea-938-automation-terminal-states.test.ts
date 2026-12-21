import { describe, it, expect, vi, beforeEach } from "vitest";

// PROFEA-938 AUT-01: terminal execution state must reflect integral execution (mocked adapters/DB, no network).
const alertCommit = vi.fn();
const taskCommit = vi.fn();
vi.mock("@/lib/automation/adapters/alert-adapter", () => ({ executeAlertActionCommit: (...a: unknown[]) => alertCommit(...a) }));
vi.mock("@/lib/automation/adapters/communication-adapter", () => ({ executeCommunicationActionCommit: vi.fn() }));
vi.mock("@/lib/automation/adapters/task-adapter", () => ({ executeTaskActionCommit: (...a: unknown[]) => taskCommit(...a) }));
vi.mock("@/lib/automation/audit/receipt-generator", () => ({
  generateExecutionStepReceipt: () => ({ receipt: { input_hash: "h1", context_hash: "h2" } }),
}));
vi.mock("@/lib/automation/security/execution-principal", () => ({ createExecutionPrincipal: () => ({}) }));

import { processOutboxEventRecord } from "@/lib/automation/engine/outbox-processor";

type Row = Record<string, unknown>;

function makeSupabase(actionSteps: Array<Record<string, unknown>>) {
  const stepInserts: Row[] = [];
  const executionUpdates: Row[] = [];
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
                data: {
                  id: "v1",
                  definition_id: "def1",
                  version_number: 1,
                  trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
                  condition_tree: null,
                  action_steps: actionSteps,
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "automation_executions") {
        return {
          insert: () => ({ select: () => ({ single: async () => ({ data: { execution_id: "exec1" }, error: null }) }) }),
          update: (payload: Row) => {
            executionUpdates.push(payload);
            return { eq: async () => ({ error: null }) };
          },
        };
      }
      if (table === "automation_execution_steps") {
        return {
          insert: async (row: Row) => {
            stepInserts.push(row);
            return { error: null };
          },
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
  return { supabase: supabase as never, stepInserts, executionUpdates };
}

const event = { event_id: "ev1", event_type: "assessment.graded", teacher_id: "t1", minimal_facts: {}, reference_ids: {} };
const alertStep = (id: string) => ({ step_id: id, action_type: "alert.create_teacher_alert", action_version: "1.0.0", input_mapping: {} });
const taskStep = (id: string) => ({ step_id: id, action_type: "task.create_teacher_task", action_version: "1.0.0", input_mapping: {} });

describe("PROFEA-938 AUT-01 terminal states", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    alertCommit.mockResolvedValue({ ok: true, data: { id: "a1" } });
    taskCommit.mockResolvedValue({ ok: true, data: { id: "t1" } });
  });

  it("COMPLETED only when every step succeeded", async () => {
    const { supabase, stepInserts, executionUpdates } = makeSupabase([alertStep("s1"), taskStep("s2")]);
    const res = await processOutboxEventRecord(supabase, event);
    expect(res.executions[0].status).toBe("COMPLETED");
    expect(executionUpdates.at(-1)?.status).toBe("COMPLETED");
    expect(stepInserts.map((r) => r.status)).toEqual(["COMPLETED", "COMPLETED"]);
  });

  it("a failed first step ends the execution as FAILED and the second step is not executed", async () => {
    alertCommit.mockResolvedValue({ ok: false, error: "boom" });
    const { supabase, stepInserts, executionUpdates } = makeSupabase([alertStep("s1"), taskStep("s2")]);
    const res = await processOutboxEventRecord(supabase, event);
    expect(res.executions[0].status).toBe("FAILED");
    expect(executionUpdates.at(-1)?.status).toBe("FAILED");
    expect(stepInserts).toHaveLength(1);
    expect(stepInserts[0]).toMatchObject({ step_id: "s1", status: "FAILED" });
    expect(taskCommit).not.toHaveBeenCalled();
  });

  it("a failure in the second step keeps the first step's evidence and ends FAILED", async () => {
    taskCommit.mockResolvedValue({ ok: false, error: "second step failed" });
    const { supabase, stepInserts, executionUpdates } = makeSupabase([alertStep("s1"), taskStep("s2")]);
    const res = await processOutboxEventRecord(supabase, event);
    expect(res.executions[0].status).toBe("FAILED");
    expect(executionUpdates.at(-1)?.status).toBe("FAILED");
    expect(stepInserts.map((r) => [r.step_id, r.status])).toEqual([["s1", "COMPLETED"], ["s2", "FAILED"]]);
  });

  it("an unknown action type is recorded as FAILED evidence and never completes silently", async () => {
    const { supabase, stepInserts, executionUpdates } = makeSupabase([
      { step_id: "s1", action_type: "unknown.do_something", action_version: "1.0.0", input_mapping: {} },
      alertStep("s2"),
    ]);
    const res = await processOutboxEventRecord(supabase, event);
    expect(res.executions[0].status).toBe("FAILED");
    expect(executionUpdates.at(-1)?.status).toBe("FAILED");
    expect(stepInserts[0]).toMatchObject({ step_id: "s1", status: "FAILED", failure_metadata: { error: "UNSUPPORTED_ACTION_TYPE" } });
    expect(alertCommit).not.toHaveBeenCalled();
  });
});
