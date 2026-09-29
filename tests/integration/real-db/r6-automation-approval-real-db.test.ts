import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client as PgClient } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { resolveAutomationApproval } from "../../../src/lib/domains/automation/automation-service";
import crypto from "crypto";

const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const SUPABASE_URL = "http://127.0.0.1:54321";
const ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SERVICE_ROLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const TEACHER_A_ID = "00000000-0000-4000-a098-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-a098-000000000002";

describe("R6 — Real-DB: Atomic Automation Approval State Machine (P2-10)", () => {
  let pg: PgClient;
  let adminClient: SupabaseClient;
  let teacherAClient: SupabaseClient;
  let teacherAClient2: SupabaseClient;
  let teacherBClient: SupabaseClient;

  beforeAll(async () => {
    pg = new PgClient({ connectionString: DB_URL });
    await pg.connect();

    adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

    await adminClient.auth.admin.deleteUser(TEACHER_A_ID).catch(() => null);
    await adminClient.auth.admin.deleteUser(TEACHER_B_ID).catch(() => null);

    // Provision Teacher A
    await adminClient.auth.admin.createUser({
      id: TEACHER_A_ID,
      email: "teacher_a_r6@profea.local",
      password: "Password123!",
      email_confirm: true,
    }).catch(() => null);

    // Provision Teacher B
    await adminClient.auth.admin.createUser({
      id: TEACHER_B_ID,
      email: "teacher_b_r6@profea.local",
      password: "Password123!",
      email_confirm: true,
    }).catch(() => null);

    teacherAClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
    await teacherAClient.auth.signInWithPassword({
      email: "teacher_a_r6@profea.local",
      password: "Password123!",
    });

    teacherAClient2 = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
    await teacherAClient2.auth.signInWithPassword({
      email: "teacher_a_r6@profea.local",
      password: "Password123!",
    });

    teacherBClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
    await teacherBClient.auth.signInWithPassword({
      email: "teacher_b_r6@profea.local",
      password: "Password123!",
    });
  });

  afterAll(async () => {
    await pg.end();
  });

  async function createApprovalFixture(options: {
    teacherId: string;
    expiresInInterval?: string;
  }) {
    const defId = crypto.randomUUID();
    const verId = crypto.randomUUID();
    const execId = crypto.randomUUID();
    const stepId = crypto.randomUUID();
    const approvalId = crypto.randomUUID();
    const intervalStr = options.expiresInInterval || "'1 day'";

    // 1. Definition in DRAFT
    await pg.query(
      `INSERT INTO automation_definitions (id, ownership_scope, teacher_id, name, status)
       VALUES ($1, $2, $3, 'R6 Test Def', 'DRAFT')`,
      [defId, `teacher:${options.teacherId}`, options.teacherId]
    );

    // 2. Definition version
    const trigger = JSON.stringify({ trigger_type: "DOMAIN_EVENT", event_type: "task.overdue" });
    const conditionTree = JSON.stringify({ node_type: "GROUP", operator: "AND", children: [] });
    const actionSteps = JSON.stringify([
      {
        step_id: "MF04-S1",
        action_type: "communication.send_reminder",
        action_version: "1.0.0",
        input_mapping: { task_id: "auto:task_overdue" },
        approval_preference: "POLICY_OPTIONAL",
        on_failure: "HALT",
      },
    ]);

    await pg.query(
      `INSERT INTO automation_definition_versions (
        id, definition_id, version_number, template_id, template_version,
        template_registry_version, trigger, condition_tree, action_steps,
        approval_preference, created_by
      ) VALUES ($1, $2, 1, 'MF04', '1.0.0', '1.0.0', $3::jsonb, $4::jsonb, $5::jsonb, 'ALWAYS_HUMAN_APPROVAL', $6)`,
      [verId, defId, trigger, conditionTree, actionSteps, options.teacherId]
    );

    // 3. Link version and enable
    await pg.query(
      `UPDATE automation_definitions SET current_version_id = $1, status = 'ENABLED' WHERE id = $2`,
      [verId, defId]
    );

    // 4. Execution in WAITING_APPROVAL
    await pg.query(
      `INSERT INTO automation_executions (
        execution_id, definition_id, definition_version_id, trigger_identity,
        ownership_scope, teacher_id, status, idempotency_key, correlation_id
      ) VALUES ($1, $2, $3, 'trig_r6', $4, $5, 'WAITING_APPROVAL', $6, $7)`,
      [execId, defId, verId, `teacher:${options.teacherId}`, options.teacherId, `idemp_${approvalId}`, `corr_${approvalId}`]
    );

    // 5. Execution step
    await pg.query(
      `INSERT INTO automation_execution_steps (
        execution_step_id, execution_id, step_id, action_type, action_version,
        status, input_hash, context_hash
      ) VALUES ($1, $2, 'MF04-S1', 'communication.send_reminder', '1.0.0', 'WAITING_APPROVAL', 'ihash', 'chash')`,
      [stepId, execId]
    );

    // 6. Pending approval
    await pg.query(
      `INSERT INTO automation_approvals (
        approval_id, execution_id, execution_step_id, definition_version_id,
        teacher_id, action_type, action_version, proposal_hash, context_hash,
        status, expires_at
      ) VALUES ($1, $2, $3, $4, $5, 'communication.send_reminder', '1.0.0', 'phash', 'chash', 'PENDING_TEACHER_REVIEW', NOW() + interval ${intervalStr})`,
      [approvalId, execId, stepId, verId, options.teacherId]
    );

    return { defId, verId, execId, stepId, approvalId };
  }

  it("1. Valid APPROVED resolution transitions both approval and execution atomically", async () => {
    const fixture = await createApprovalFixture({ teacherId: TEACHER_A_ID });

    const result = await resolveAutomationApproval(
      teacherAClient,
      TEACHER_A_ID,
      fixture.approvalId,
      "APPROVED"
    );

    expect(result.success).toBe(true);
    expect(result.status).toBe("APPROVED");
    expect(result.executionId).toBe(fixture.execId);

    // Verify DB state
    const appRes = await pg.query(
      "SELECT status, resolved_at FROM automation_approvals WHERE approval_id = $1",
      [fixture.approvalId]
    );
    expect(appRes.rows[0].status).toBe("APPROVED");
    expect(appRes.rows[0].resolved_at).not.toBeNull();

    const exRes = await pg.query(
      "SELECT status FROM automation_executions WHERE execution_id = $1",
      [fixture.execId]
    );
    expect(exRes.rows[0].status).toBe("APPROVED");
  });

  it("2. Valid REJECTED resolution transitions both approval and execution atomically", async () => {
    const fixture = await createApprovalFixture({ teacherId: TEACHER_A_ID });

    const result = await resolveAutomationApproval(
      teacherAClient,
      TEACHER_A_ID,
      fixture.approvalId,
      "REJECTED"
    );

    expect(result.success).toBe(true);
    expect(result.status).toBe("REJECTED");
    expect(result.executionId).toBe(fixture.execId);

    const appRes = await pg.query(
      "SELECT status, resolved_at FROM automation_approvals WHERE approval_id = $1",
      [fixture.approvalId]
    );
    expect(appRes.rows[0].status).toBe("REJECTED");
    expect(appRes.rows[0].resolved_at).not.toBeNull();

    const exRes = await pg.query(
      "SELECT status FROM automation_executions WHERE execution_id = $1",
      [fixture.execId]
    );
    expect(exRes.rows[0].status).toBe("REJECTED");
  });

  it("3. Sequential opposite resolution (APPROVED -> REJECTED): call 2 cannot mutate execution (P2-10 core fix)", async () => {
    const fixture = await createApprovalFixture({ teacherId: TEACHER_A_ID });

    // Call 1: APPROVED
    const res1 = await resolveAutomationApproval(
      teacherAClient,
      TEACHER_A_ID,
      fixture.approvalId,
      "APPROVED"
    );
    expect(res1.success).toBe(true);

    // Verify after call 1
    const check1App = await pg.query("SELECT status FROM automation_approvals WHERE approval_id = $1", [fixture.approvalId]);
    const check1Exec = await pg.query("SELECT status FROM automation_executions WHERE execution_id = $1", [fixture.execId]);
    expect(check1App.rows[0].status).toBe("APPROVED");
    expect(check1Exec.rows[0].status).toBe("APPROVED");

    // Call 2: REJECTED (Opposite decision on already resolved approval)
    const res2 = await resolveAutomationApproval(
      teacherAClient,
      TEACHER_A_ID,
      fixture.approvalId,
      "REJECTED"
    );
    expect(res2.success).toBe(false);
    expect(res2.reason).toBe("NOT_RESOLVABLE");

    // Verify after call 2: Invariant preserved! Approval is STILL APPROVED, execution is STILL APPROVED
    const check2App = await pg.query("SELECT status FROM automation_approvals WHERE approval_id = $1", [fixture.approvalId]);
    const check2Exec = await pg.query("SELECT status FROM automation_executions WHERE execution_id = $1", [fixture.execId]);
    expect(check2App.rows[0].status).toBe("APPROVED");
    expect(check2Exec.rows[0].status).toBe("APPROVED");
  });

  it("4. Sequential opposite resolution (REJECTED -> APPROVED): call 2 cannot mutate execution", async () => {
    const fixture = await createApprovalFixture({ teacherId: TEACHER_A_ID });

    // Call 1: REJECTED
    const res1 = await resolveAutomationApproval(
      teacherAClient,
      TEACHER_A_ID,
      fixture.approvalId,
      "REJECTED"
    );
    expect(res1.success).toBe(true);

    // Call 2: APPROVED
    const res2 = await resolveAutomationApproval(
      teacherAClient,
      TEACHER_A_ID,
      fixture.approvalId,
      "APPROVED"
    );
    expect(res2.success).toBe(false);
    expect(res2.reason).toBe("NOT_RESOLVABLE");

    // Execution must remain REJECTED
    const checkApp = await pg.query("SELECT status FROM automation_approvals WHERE approval_id = $1", [fixture.approvalId]);
    const checkExec = await pg.query("SELECT status FROM automation_executions WHERE execution_id = $1", [fixture.execId]);
    expect(checkApp.rows[0].status).toBe("REJECTED");
    expect(checkExec.rows[0].status).toBe("REJECTED");
  });

  it("5. Same-decision retry idempotency: repeated resolution attempts perform no mutations", async () => {
    const fixture = await createApprovalFixture({ teacherId: TEACHER_A_ID });

    // Call 1: APPROVED
    const res1 = await resolveAutomationApproval(teacherAClient, TEACHER_A_ID, fixture.approvalId, "APPROVED");
    expect(res1.success).toBe(true);

    // Call 2: APPROVED (retry)
    const res2 = await resolveAutomationApproval(teacherAClient, TEACHER_A_ID, fixture.approvalId, "APPROVED");
    expect(res2.success).toBe(false);
    expect(res2.reason).toBe("NOT_RESOLVABLE");

    // Call 3: APPROVED (retry)
    const res3 = await resolveAutomationApproval(teacherAClient, TEACHER_A_ID, fixture.approvalId, "APPROVED");
    expect(res3.success).toBe(false);

    const checkExec = await pg.query("SELECT status FROM automation_executions WHERE execution_id = $1", [fixture.execId]);
    expect(checkExec.rows[0].status).toBe("APPROVED");
  });

  it("6. True concurrency: concurrent opposite decisions yield exactly 1 winner, 1 loser, consistent final state", async () => {
    const fixture = await createApprovalFixture({ teacherId: TEACHER_A_ID });

    // Two concurrent calls with opposite decisions from two authenticated clients of Teacher A
    const [outcome1, outcome2] = await Promise.all([
      resolveAutomationApproval(teacherAClient, TEACHER_A_ID, fixture.approvalId, "APPROVED"),
      resolveAutomationApproval(teacherAClient2, TEACHER_A_ID, fixture.approvalId, "REJECTED"),
    ]);

    const results = [outcome1, outcome2];
    const winners = results.filter((r) => r.success === true);
    const losers = results.filter((r) => r.success === false);

    expect(winners.length).toBe(1);
    expect(losers.length).toBe(1);
    expect(losers[0].reason).toBe("NOT_RESOLVABLE");

    const winningDecision = winners[0].status;

    // Check physical DB state: final approval and final execution must exactly match the winning decision
    const checkApp = await pg.query("SELECT status FROM automation_approvals WHERE approval_id = $1", [fixture.approvalId]);
    const checkExec = await pg.query("SELECT status FROM automation_executions WHERE execution_id = $1", [fixture.execId]);

    expect(checkApp.rows[0].status).toBe(winningDecision);
    expect(checkExec.rows[0].status).toBe(winningDecision);
  });

  it("7. Foreign tenant denial: Teacher B cannot resolve Teacher A's approval", async () => {
    const fixture = await createApprovalFixture({ teacherId: TEACHER_A_ID });

    // Teacher B attempts to resolve Teacher A's approval
    const result = await resolveAutomationApproval(
      teacherBClient,
      TEACHER_B_ID,
      fixture.approvalId,
      "APPROVED"
    );

    expect(result.success).toBe(false);
    expect(result.reason).toBe("NOT_RESOLVABLE");

    // In DB: Teacher A's approval and execution remain in initial state
    const checkApp = await pg.query("SELECT status FROM automation_approvals WHERE approval_id = $1", [fixture.approvalId]);
    const checkExec = await pg.query("SELECT status FROM automation_executions WHERE execution_id = $1", [fixture.execId]);

    expect(checkApp.rows[0].status).toBe("PENDING_TEACHER_REVIEW");
    expect(checkExec.rows[0].status).toBe("WAITING_APPROVAL");
  });

  it("8. Expired approval: resolution blocked and zero execution mutation", async () => {
    // Fixture with expires_at in the past
    const fixture = await createApprovalFixture({
      teacherId: TEACHER_A_ID,
      expiresInInterval: "'-1 hour'",
    });

    const resApprove = await resolveAutomationApproval(
      teacherAClient,
      TEACHER_A_ID,
      fixture.approvalId,
      "APPROVED"
    );
    expect(resApprove.success).toBe(false);
    expect(resApprove.reason).toBe("NOT_RESOLVABLE");

    const resReject = await resolveAutomationApproval(
      teacherAClient,
      TEACHER_A_ID,
      fixture.approvalId,
      "REJECTED"
    );
    expect(resReject.success).toBe(false);
    expect(resReject.reason).toBe("NOT_RESOLVABLE");

    // In DB: approval remains pending, execution remains WAITING_APPROVAL
    const checkApp = await pg.query("SELECT status FROM automation_approvals WHERE approval_id = $1", [fixture.approvalId]);
    const checkExec = await pg.query("SELECT status FROM automation_executions WHERE execution_id = $1", [fixture.execId]);

    expect(checkApp.rows[0].status).toBe("PENDING_TEACHER_REVIEW");
    expect(checkExec.rows[0].status).toBe("WAITING_APPROVAL");
  });

  it("9. Invalid decision rejection: invalid decisions throw and mutate neither table", async () => {
    const fixture = await createApprovalFixture({ teacherId: TEACHER_A_ID });

    // Invalid decisions
    const invalidDecisions = ["PENDING_TEACHER_REVIEW", "WAITING_APPROVAL", "INVALID", ""] as unknown as ("APPROVED" | "REJECTED")[];

    for (const badDecision of invalidDecisions) {
      await expect(
        resolveAutomationApproval(teacherAClient, TEACHER_A_ID, fixture.approvalId, badDecision)
      ).rejects.toThrow();
    }

    const checkApp = await pg.query("SELECT status FROM automation_approvals WHERE approval_id = $1", [fixture.approvalId]);
    const checkExec = await pg.query("SELECT status FROM automation_executions WHERE execution_id = $1", [fixture.execId]);

    expect(checkApp.rows[0].status).toBe("PENDING_TEACHER_REVIEW");
    expect(checkExec.rows[0].status).toBe("WAITING_APPROVAL");
  });

  it("10. Transactional consistency: simulated execution failure rolls back approval update", async () => {
    const fixture = await createApprovalFixture({ teacherId: TEACHER_A_ID });

    // Create temporary trigger to cause failure on automation_executions update
    await pg.query(`
      CREATE OR REPLACE FUNCTION test_fail_execution_update()
      RETURNS trigger AS $$
      BEGIN
        IF NEW.execution_id = '${fixture.execId}'::uuid THEN
          RAISE EXCEPTION 'SIMULATED_EXECUTION_FAILURE';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;

      CREATE TRIGGER trg_test_fail_exec
      BEFORE UPDATE ON automation_executions
      FOR EACH ROW EXECUTE FUNCTION test_fail_execution_update();
    `);

    try {
      // Resolution should fail because execution update fails in same transaction
      await expect(
        resolveAutomationApproval(teacherAClient, TEACHER_A_ID, fixture.approvalId, "APPROVED")
      ).rejects.toThrow("No se pudo procesar la aprobación de la automatización.");

      // Check DB: approval transition must have rolled back to PENDING_TEACHER_REVIEW!
      const checkApp = await pg.query(
        "SELECT status, resolved_at FROM automation_approvals WHERE approval_id = $1",
        [fixture.approvalId]
      );
      expect(checkApp.rows[0].status).toBe("PENDING_TEACHER_REVIEW");
      expect(checkApp.rows[0].resolved_at).toBeNull();
    } finally {
      // Clean up trigger and function
      await pg.query("DROP TRIGGER IF EXISTS trg_test_fail_exec ON automation_executions;");
      await pg.query("DROP FUNCTION IF EXISTS test_fail_execution_update();");
    }
  });

  it("11. Execution binding integrity: execution mutated is strictly bound to returned execution_id", async () => {
    const fixture = await createApprovalFixture({ teacherId: TEACHER_A_ID });

    const res = await resolveAutomationApproval(teacherAClient, TEACHER_A_ID, fixture.approvalId, "APPROVED");
    expect(res.success).toBe(true);
    expect(res.executionId).toBe(fixture.execId);

    const checkExec = await pg.query("SELECT status FROM automation_executions WHERE execution_id = $1", [fixture.execId]);
    expect(checkExec.rows[0].status).toBe("APPROVED");
  });

  it("12. Stale execution state: zero execution rows rolls back approval (Section 7)", async () => {
    const fixture = await createApprovalFixture({ teacherId: TEACHER_A_ID });

    // Put execution in a non-waiting state (e.g. COMPLETED)
    await pg.query("UPDATE automation_executions SET status = 'COMPLETED' WHERE execution_id = $1", [fixture.execId]);

    // Attempting resolution via application service must fail safely
    await expect(
      resolveAutomationApproval(teacherAClient, TEACHER_A_ID, fixture.approvalId, "APPROVED")
    ).rejects.toThrow("No se pudo procesar la aprobación de la automatización.");

    // Approval must have rolled back to PENDING_TEACHER_REVIEW, execution remains COMPLETED
    const checkApp = await pg.query("SELECT status, resolved_at FROM automation_approvals WHERE approval_id = $1", [fixture.approvalId]);
    const checkExec = await pg.query("SELECT status FROM automation_executions WHERE execution_id = $1", [fixture.execId]);

    expect(checkApp.rows[0].status).toBe("PENDING_TEACHER_REVIEW");
    expect(checkApp.rows[0].resolved_at).toBeNull();
    expect(checkExec.rows[0].status).toBe("COMPLETED");
  });

  it("13. Direct RPC invocation with stale execution state throws AUTOMATION_EXECUTION_TRANSITION_FAILED", async () => {
    const fixture = await createApprovalFixture({ teacherId: TEACHER_A_ID });

    // Set execution to FAILED
    await pg.query("UPDATE automation_executions SET status = 'FAILED' WHERE execution_id = $1", [fixture.execId]);

    const { data, error } = await teacherAClient.rpc("profea_resolve_automation_approval", {
      p_approval_id: fixture.approvalId,
      p_decision: "APPROVED",
    });

    expect(data).toBeNull();
    expect(error).toBeDefined();
    expect(error?.message).toMatch(/AUTOMATION_EXECUTION_TRANSITION_FAILED/);

    // Verify rollback
    const checkApp = await pg.query("SELECT status, resolved_at FROM automation_approvals WHERE approval_id = $1", [fixture.approvalId]);
    const checkExec = await pg.query("SELECT status FROM automation_executions WHERE execution_id = $1", [fixture.execId]);

    expect(checkApp.rows[0].status).toBe("PENDING_TEACHER_REVIEW");
    expect(checkApp.rows[0].resolved_at).toBeNull();
    expect(checkExec.rows[0].status).toBe("FAILED");
  });

  it("14. Structural verification of FK / composite ownership constraints (Sections 8 & 9)", async () => {
    const fixtureA = await createApprovalFixture({ teacherId: TEACHER_A_ID });
    const fixtureB = await createApprovalFixture({ teacherId: TEACHER_B_ID });

    // Section 8: Attempting to insert an approval for Teacher A pointing to Teacher B's execution
    // is blocked by composite foreign key fk_approval_execution_teacher_ver
    const newApprovalId = crypto.randomUUID();
    let ownershipMismatchBlocked = false;
    try {
      await pg.query(
        `INSERT INTO automation_approvals (
           approval_id, execution_id, execution_step_id, definition_version_id,
           teacher_id, action_type, action_version, proposal_hash, context_hash,
           status, expires_at
         ) VALUES ($1, $2, $3, $4, $5, 'communication.send_reminder', '1.0.0', 'phash', 'chash', 'PENDING_TEACHER_REVIEW', now() + interval '1 day')`,
        [newApprovalId, fixtureB.execId, fixtureB.stepId, fixtureA.verId, TEACHER_A_ID]
      );
    } catch (err: unknown) { const pgErr = err as { code?: string };
      ownershipMismatchBlocked = true;
      expect(pgErr.code).toBe("23503"); // foreign_key_violation
    }
    expect(ownershipMismatchBlocked).toBe(true);

    // Section 9: Attempting to insert an approval pointing to a non-existent execution
    // is blocked by foreign key constraint
    const nonExistentExecId = crypto.randomUUID();
    let missingExecBlocked = false;
    try {
      await pg.query(
        `INSERT INTO automation_approvals (
           approval_id, execution_id, execution_step_id, definition_version_id,
           teacher_id, action_type, action_version, proposal_hash, context_hash,
           status, expires_at
         ) VALUES ($1, $2, $3, $4, $5, 'communication.send_reminder', '1.0.0', 'phash', 'chash', 'PENDING_TEACHER_REVIEW', now() + interval '1 day')`,
        [crypto.randomUUID(), nonExistentExecId, fixtureA.stepId, fixtureA.verId, TEACHER_A_ID]
      );
    } catch (err: unknown) { const pgErr = err as { code?: string };
      missingExecBlocked = true;
      expect(pgErr.code).toBe("23503"); // foreign_key_violation
    }
    expect(missingExecBlocked).toBe(true);
  });
});
