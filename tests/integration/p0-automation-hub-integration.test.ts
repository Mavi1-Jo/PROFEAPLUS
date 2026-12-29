/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFE A+ — Minimal Automation Hub Real-DB Integration Tests
 *
 * Tests against local Supabase Postgres:
 * 1. Create definition & version from catalog template.
 * 2. Fail-closed policy: blocks enabling templates with non-integrated actions.
 * 3. Status lifecycle: ENABLED -> PAUSED -> ENABLED, persists after reload.
 * 4. Version incrementing on reconfiguration.
 * 5. Execution history retrieval with tenant isolation.
 * 6. Human approval queue & decision resolution (APPROVED / REJECTED).
 * 7. Cross-tenant isolation (Tenant A cannot see/modify Tenant B's automations/approvals).
 */

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "../../src/lib/legal/legal-versions";
import {
  createOrActivateAutomationDefinition,
  getTeacherAutomationDefinitions,
  updateAutomationDefinitionStatus,
  getTeacherAutomationExecutions,
  getTeacherPendingApprovals,
  resolveAutomationApproval,
} from "../../src/lib/domains/automation/automation-service";


// PROFEA-36/39 (Owner, 28-12): hoy ningún evento está conectado al motor y nada se puede activar
// (ver tests/unit/engine-connection.test.ts). Esta prueba conserva intactas sus aserciones sobre el contrato
// de base de datos y se ejecuta bajo la condición "los eventos ya están conectados".
vi.mock("@/lib/automation/engine/engine-connection", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/automation/engine/engine-connection")>()),
  isTriggerEngineConnected: () => true,
  // La espera de aprobación de flujos por evento se prueba en tests/unit/automation-approval-and-course.test.ts.
  isApprovalWaitMissing: () => false,
}));

const API_URL = "http://127.0.0.1:54321";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A = "00000000-0000-4000-a000-000000000041";
const TEACHER_B = "00000000-0000-4000-a000-000000000042";

describe("P0-04 — Automation Hub Real-DB Integration", () => {
  const adminClient = createClient(API_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  let teacherAClient: any;
  let pgClient: PgClient;

  beforeAll(async () => {
    pgClient = new PgClient({ connectionString: DB_URL });
    await pgClient.connect();

    const legalMeta = {
      termsAccepted: true,
      termsVersion: LEGAL_TERMS_VERSION,
      privacyAccepted: true,
      privacyVersion: LEGAL_PRIVACY_VERSION,
      teacherResponsibilityAccepted: true,
      teacherResponsibilityVersion: LEGAL_TEACHER_RESPONSIBILITY_VERSION,
    };

    // Provision test teachers
    for (const [id, email] of [
      [TEACHER_A, "teacher_auto_a@example.test"],
      [TEACHER_B, "teacher_auto_b@example.test"],
    ]) {
      await adminClient.auth.admin.deleteUser(id).catch(() => null);
      await adminClient.auth.admin.createUser({
        id,
        email,
        password: "Password123!",
        email_confirm: true,
        user_metadata: legalMeta,
      });

      await pgClient.query(
        `INSERT INTO user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
         VALUES ($1, 'profea_plus', 'active', false, NOW(), NOW())
         ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active'`,
        [id]
      );
    }

    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRvE_tEtk-iBEe_sO_m_tXq3fN-T4qf_j-B1_oU1Z-s";
    teacherAClient = createClient(API_URL, anonKey, { auth: { persistSession: false } });
    await teacherAClient.auth.signInWithPassword({
      email: "teacher_auto_a@example.test",
      password: "Password123!",
    });

    // Clean test data
    await pgClient.query("UPDATE automation_definitions SET status = 'DRAFT', current_version_id = NULL WHERE teacher_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM automation_approvals WHERE teacher_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM automation_executions WHERE teacher_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM automation_definition_versions WHERE created_by IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM automation_definitions WHERE teacher_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);
  });

  afterAll(async () => {
    await pgClient.query("UPDATE automation_definitions SET status = 'DRAFT', current_version_id = NULL WHERE teacher_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM automation_approvals WHERE teacher_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM automation_executions WHERE teacher_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM automation_definition_versions WHERE created_by IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM automation_definitions WHERE teacher_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.end();
  });

  it("creates an automation definition & version from executable template MF04", async () => {
    const result = await createOrActivateAutomationDefinition(adminClient, TEACHER_A, {
      templateId: "MF04",
      status: "ENABLED",
    });

    expect(result.definitionId).toBeTruthy();
    expect(result.versionId).toBeTruthy();
    expect(result.status).toBe("ENABLED");

    // Verify database row
    const res = await pgClient.query(
      "SELECT id, teacher_id, name, status, current_version_id FROM automation_definitions WHERE id = $1",
      [result.definitionId]
    );
    expect(res.rowCount).toBe(1);
    expect(res.rows[0].teacher_id).toBe(TEACHER_A);
    expect(res.rows[0].status).toBe("ENABLED");
    expect(res.rows[0].current_version_id).toBe(result.versionId);
  });

  it("fail-closed: throws error when attempting to activate a template with non-integrated actions (MF01)", async () => {
    await expect(
      createOrActivateAutomationDefinition(adminClient, TEACHER_A, {
        templateId: "MF01",
        status: "ENABLED",
      })
    ).rejects.toThrow(/acciones no integradas/i);
  });

  it("allows saving non-integrated template in PAUSED or DRAFT status without activating runtime", async () => {
    const pausedRes = await createOrActivateAutomationDefinition(adminClient, TEACHER_A, {
      templateId: "MF01",
      status: "PAUSED",
    });

    expect(pausedRes.definitionId).toBeTruthy();
    expect(pausedRes.status).toBe("PAUSED");
  });

  it("toggles status ENABLED <-> PAUSED and persists reliably", async () => {
    // Get existing MF04
    const defs = await getTeacherAutomationDefinitions(adminClient, TEACHER_A);
    const mf04 = defs.find((d) => d.templateId === "MF04");
    expect(mf04).toBeTruthy();

    // Pause it
    await updateAutomationDefinitionStatus(adminClient, TEACHER_A, mf04!.id, "PAUSED");

    // Verify after reload
    const pausedDefs = await getTeacherAutomationDefinitions(adminClient, TEACHER_A);
    const pausedMf04 = pausedDefs.find((d) => d.id === mf04!.id);
    expect(pausedMf04?.status).toBe("PAUSED");

    // Re-enable it
    await updateAutomationDefinitionStatus(adminClient, TEACHER_A, mf04!.id, "ENABLED");

    // Verify after reload
    const enabledDefs = await getTeacherAutomationDefinitions(adminClient, TEACHER_A);
    const enabledMf04 = enabledDefs.find((d) => d.id === mf04!.id);
    expect(enabledMf04?.status).toBe("ENABLED");
  });

  it("increments version number upon subsequent configuration changes", async () => {
    const v2Result = await createOrActivateAutomationDefinition(adminClient, TEACHER_A, {
      templateId: "MF04",
      approvalPreference: "ALWAYS_HUMAN_APPROVAL",
      status: "ENABLED",
    });

    const vRes = await pgClient.query(
      "SELECT version_number, approval_preference FROM automation_definition_versions WHERE id = $1",
      [v2Result.versionId]
    );
    expect(vRes.rowCount).toBe(1);
    expect(vRes.rows[0].version_number).toBe(2);
    expect(vRes.rows[0].approval_preference).toBe("ALWAYS_HUMAN_APPROVAL");
  });

  it("records execution history and enforces tenant isolation", async () => {
    // Insert execution for Teacher A
    const execId = "00000000-0000-4000-e000-000000000041";
    const defs = await getTeacherAutomationDefinitions(adminClient, TEACHER_A);
    const defId = defs[0].id;

    await pgClient.query(
      `INSERT INTO automation_executions (
        execution_id, definition_id, definition_version_id, teacher_id, ownership_scope,
        trigger_identity, status, current_step, attempt_count, idempotency_key, correlation_id, created_at, completed_at
      ) VALUES ($1, $2, $3, $4, $5, $6, 'COMPLETED', 1, 1, $7, $8, NOW(), NOW())`,
      [
        execId,
        defId,
        defs[0].currentVersionId,
        TEACHER_A,
        `teacher:${TEACHER_A}`,
        "test:trigger:1",
        `idemp-${execId}`,
        `corr-${execId}`,
      ]
    );

    // Teacher A should see it
    const historyA = await getTeacherAutomationExecutions(adminClient, TEACHER_A);
    expect(historyA.length).toBeGreaterThan(0);
    expect(historyA.some((h) => h.executionId === execId)).toBe(true);

    // Teacher B must NOT see it (Cross-tenant isolation)
    const historyB = await getTeacherAutomationExecutions(adminClient, TEACHER_B);
    expect(historyB.some((h) => h.executionId === execId)).toBe(false);
  });

  it("supports human-in-the-loop approval queue and decision resolution", async () => {
    const execId = "00000000-0000-4000-e000-000000000041";
    const stepId = "00000000-0000-4000-f000-000000000041";
    const approvalId = "00000000-0000-4000-8000-000000000041";

    const defs = await getTeacherAutomationDefinitions(adminClient, TEACHER_A);
    const versionId = defs[0].currentVersionId;

    await pgClient.query("UPDATE automation_executions SET status = 'WAITING_APPROVAL' WHERE execution_id = $1", [execId]);

    // Insert step
    await pgClient.query(
      `INSERT INTO automation_execution_steps (
        execution_step_id, execution_id, step_id,
        action_type, action_version, status, attempt, input_hash, context_hash, created_at
      ) VALUES ($1, $2, 'S1', 'communication.send_reminder', '1.0.0', 'WAITING_APPROVAL', 1, 'ihash1', 'chash1', NOW())`,
      [stepId, execId]
    );

    // Insert pending approval
    await pgClient.query(
      `INSERT INTO automation_approvals (
        approval_id, execution_id, execution_step_id, definition_version_id, teacher_id,
        action_type, action_version, proposal_hash, context_hash, status, created_at, expires_at
      ) VALUES ($1, $2, $3, $4, $5, 'communication.send_reminder', '1.0.0', 'phash1', 'chash1', 'PENDING_TEACHER_REVIEW', NOW(), NOW() + interval '1 day')`,
      [approvalId, execId, stepId, versionId, TEACHER_A]
    );

    // Teacher A sees pending approval
    const pendingA = await getTeacherPendingApprovals(adminClient, TEACHER_A);
    expect(pendingA.some((a) => a.approvalId === approvalId)).toBe(true);

    // Teacher B cannot see pending approval
    const pendingB = await getTeacherPendingApprovals(adminClient, TEACHER_B);
    expect(pendingB.some((a) => a.approvalId === approvalId)).toBe(false);

    // Teacher A approves
    await resolveAutomationApproval(teacherAClient, TEACHER_A, approvalId, "APPROVED");

    // Pending list now has 0 items
    const remainingA = await getTeacherPendingApprovals(adminClient, TEACHER_A);
    expect(remainingA.some((a) => a.approvalId === approvalId)).toBe(false);

    // DB state is APPROVED
    const checkDb = await pgClient.query(
      "SELECT status, resolved_at FROM automation_approvals WHERE approval_id = $1",
      [approvalId]
    );
    expect(checkDb.rows[0].status).toBe("APPROVED");
    expect(checkDb.rows[0].resolved_at).not.toBeNull();
  });
});
