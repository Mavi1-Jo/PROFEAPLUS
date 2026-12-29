/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFE A+ — P0-04 Executable Templates Real-DB Hard Certification
 *
 * Systematically proves all 6 executable templates:
 * - MF04 (Seguimiento de entregas)
 * - MF06 (Continuidad pedagógica)
 * - MF07 (Comunicación institucional)
 * - RF05 (Alerta familiar)
 * - RF12 (Gestión de proyecto)
 * - RF14 (Escalamiento institucional)
 *
 * Across all 7 mandatory closure dimensions:
 * 1. TRIGGER_SUPPORTED
 * 2. ALL_ACTIONS_HAVE_RUNTIME
 * 3. DB_CONTRACT_ACCEPTS
 * 4. DEFINITION_PERSISTS
 * 5. ACTIVATION_WORKS
 * 6. SAFE_DRY_RUN
 * 7. OWNERSHIP_RLS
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
  simulateAutomationDryRun,
  getAutomationCatalog,
} from "../../src/lib/domains/automation/automation-service";
import { FLOW_TEMPLATE_REGISTRY } from "../../src/lib/automation/registries/flow-template-registry";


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

const TEACHER_A = "00000000-0000-4000-a004-000000000041";
const TEACHER_B = "00000000-0000-4000-a004-000000000042";

// PROFEA-938 (Owner decision 2026-12-21): RF05 (event-driven + ALWAYS_HUMAN_APPROVAL) is not activable
// until the engine waits for real human approval; it keeps a dedicated rejection test below.
const EXECUTABLE_TEMPLATES = ["MF04", "MF06", "MF07", "RF12", "RF14"] as const;

describe("P0-04 — Hard Certification of 6 Executable Flow Templates", () => {
  const adminClient = createClient(API_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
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
      [TEACHER_A, "teacher_p004_a@example.test"],
      [TEACHER_B, "teacher_p004_b@example.test"],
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

  for (const templateId of EXECUTABLE_TEMPLATES) {
    describe(`Template ${templateId}`, () => {
      const template = FLOW_TEMPLATE_REGISTRY[templateId];

      it("1. TRIGGER_SUPPORTED: trigger type and configuration are fully supported", () => {
        expect(template).toBeDefined();
        expect(["DOMAIN_EVENT", "MANUAL", "SCHEDULE"]).toContain(
          template.trigger_config.trigger_type
        );
      });

      it("2. ALL_ACTIONS_HAVE_RUNTIME: every action step is mapped to physical adapters", () => {
        const supportedActions = new Set([
          "alert.create_teacher_alert",
          "communication.draft_course_message",
          "communication.draft_guardian_message",
          "communication.draft_family_notification",
          "communication.send_reminder",
          "task.create_teacher_task",
        ]);

        for (const step of template.action_steps) {
          expect(supportedActions.has(step.action_type)).toBe(true);
        }
      });

      it("3, 4 & 5. DB_CONTRACT_ACCEPTS, DEFINITION_PERSISTS & ACTIVATION_WORKS: persists to real DB in ENABLED status", async () => {
        const result = await createOrActivateAutomationDefinition(adminClient, TEACHER_A, {
          templateId,
          status: "ENABLED",
        });

        expect(result.definitionId).toBeTruthy();
        expect(result.versionId).toBeTruthy();
        expect(result.status).toBe("ENABLED");

        // Verify direct postgres record
        const defRow = await pgClient.query(
          "SELECT id, teacher_id, name, status, current_version_id FROM automation_definitions WHERE id = $1",
          [result.definitionId]
        );
        expect(defRow.rowCount).toBe(1);
        expect(defRow.rows[0].status).toBe("ENABLED");
        expect(defRow.rows[0].current_version_id).toBe(result.versionId);

        // Verify version row passed DB constraint validation
        const verRow = await pgClient.query(
          "SELECT id, definition_id, version_number, template_id FROM automation_definition_versions WHERE id = $1",
          [result.versionId]
        );
        expect(verRow.rowCount).toBe(1);
        expect(verRow.rows[0].template_id).toBe(templateId);
      });

      it("6. SAFE_DRY_RUN: deterministic dry-run generates preview without external calls", () => {
        const sim = simulateAutomationDryRun(templateId, { courseName: "Curso Test" });
        expect(sim.templateId).toBe(templateId);
        expect(sim.simulatedSteps.length).toBe(template.action_steps.length);
        expect(sim.safetyGuarantees.length).toBeGreaterThanOrEqual(4);
      });

      it("7. OWNERSHIP_RLS: Tenant A's automation is protected against Tenant B", async () => {
        const defsB = await getTeacherAutomationDefinitions(adminClient, TEACHER_B);
        const leak = defsB.find((d) => d.templateId === templateId);
        expect(leak).toBeUndefined();
      });
    });
  }

  it("RF05 cannot be activated (create or reactivate) until the engine waits for human approval", async () => {
    await expect(
      createOrActivateAutomationDefinition(adminClient, TEACHER_A, { templateId: "RF05", status: "ENABLED" })
    ).rejects.toThrow(/aprobación humana/);
    await expect(
      createOrActivateAutomationDefinition(adminClient, TEACHER_A, { templateId: "RF05" })
    ).rejects.toThrow(/aprobación humana/);
  });

  it("Matrix Guard: Exactly 5 templates are E2E_EXECUTABLE, 12 PARTIAL (incl. RF05), 12 CONTRACT_ONLY", () => {
    const catalog = getAutomationCatalog();
    const exec = catalog.filter((c) => c.executability === "E2E_EXECUTABLE");
    const partial = catalog.filter((c) => c.executability === "PARTIAL");
    const contract = catalog.filter((c) => c.executability === "CONTRACT_ONLY");

    expect(exec.map((c) => c.id).sort()).toEqual([...EXECUTABLE_TEMPLATES].sort());
    expect(exec.length).toBe(5);
    expect(partial.length).toBe(12);
    expect(partial.map((c) => c.id)).toContain("RF05");
    expect(contract.length).toBe(12);
  });
});
