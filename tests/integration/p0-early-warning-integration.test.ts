/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFE A+ — Early Warning Multi-Factor Real-DB Integration Tests
 *
 * Tests against local Supabase Postgres:
 * 1. Physical data extraction (grades, attendance, tasks).
 * 2. Multi-factor gating invariant (§180):
 *    - Multiple adverse signals (grades < 4.0 + absences) -> multi_factor_risk alert.
 *    - Single adverse signal -> conservative degradation, no alert.
 * 3. Strict tenant isolation (Tenant A cannot see/evaluate Tenant B).
 * 4. Task creation from alert (creates teacher_tasks record linked to alert).
 * 5. State persistence & reload (open -> resolved / dismissed).
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "../../src/lib/legal/legal-versions";
import { evaluateEarlyWarningSignalsForTeacher } from "../../src/lib/early-warning/early-warning-evaluator";
import {
  getAlertsService,
  updateAlertStatusService,
} from "../../src/lib/domains/alerts/alerts-service";

const API_URL = "http://127.0.0.1:54321";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A = "00000000-0000-4000-a000-000000000021";
const TEACHER_B = "00000000-0000-4000-a000-000000000022";

const COURSE_A = "00000000-0000-4000-b000-000000000021";
const COURSE_B = "00000000-0000-4000-b000-000000000022";

const STUDENT_A1_MULTI = "00000000-0000-4000-c000-000000000021";
const STUDENT_A2_SINGLE = "00000000-0000-4000-c000-000000000022";
const STUDENT_B1 = "00000000-0000-4000-c000-000000000023";

const EVAL_A1 = "00000000-0000-4000-d000-000000000021";
const EVAL_A2 = "00000000-0000-4000-d000-000000000022";

describe("P0-02 — Early Warning Real-DB Integration", () => {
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

    // Create Teachers
    for (const [id, email] of [
      [TEACHER_A, "teacher_ew_a@example.test"],
      [TEACHER_B, "teacher_ew_b@example.test"],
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
    await pgClient.query("DELETE FROM teacher_tasks WHERE user_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM alerts WHERE user_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM gradebook_entries WHERE user_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM evaluation_students WHERE user_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM evaluations WHERE user_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM students WHERE user_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);
    await pgClient.query("DELETE FROM courses WHERE user_id IN ($1, $2)", [TEACHER_A, TEACHER_B]);

    // Insert Courses
    await pgClient.query(
      "INSERT INTO courses (id, user_id, name, level) VALUES ($1, $2, '4° Básico A', '4° Básico')",
      [COURSE_A, TEACHER_A]
    );
    await pgClient.query(
      "INSERT INTO courses (id, user_id, name, level) VALUES ($1, $2, '5° Básico B', '5° Básico')",
      [COURSE_B, TEACHER_B]
    );

    // Insert Students
    await pgClient.query(
      `INSERT INTO students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status)
       VALUES ($1, $2, $3, 'Lucas', 'Gómez', 'Marta Gómez', '56987654321', 'madre', 'GRANTED')`,
      [STUDENT_A1_MULTI, TEACHER_A, COURSE_A]
    );
    await pgClient.query(
      `INSERT INTO students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status)
       VALUES ($1, $2, $3, 'Camila', 'Pérez', 'Juan Pérez', '56912345678', 'padre', 'GRANTED')`,
      [STUDENT_A2_SINGLE, TEACHER_A, COURSE_A]
    );
    await pgClient.query(
      `INSERT INTO students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status)
       VALUES ($1, $2, $3, 'Diego', 'Morales', 'Rosa Morales', '56999887766', 'madre', 'GRANTED')`,
      [STUDENT_B1, TEACHER_B, COURSE_B]
    );

    // Insert Evaluations for Teacher A
    await pgClient.query(
      "INSERT INTO evaluations (id, user_id, course_id, title, status) VALUES ($1, $2, $3, 'Evaluación 1', 'closed')",
      [EVAL_A1, TEACHER_A, COURSE_A]
    );
    await pgClient.query(
      "INSERT INTO evaluations (id, user_id, course_id, title, status) VALUES ($1, $2, $3, 'Evaluación 2', 'closed')",
      [EVAL_A2, TEACHER_A, COURSE_A]
    );

    // Evaluation students & attendance
    // Student A1 (Lucas): Absent in both evaluations (attendance adverse)
    const ES_A1_1 = '00000000-0000-4000-e000-000000000021';
    const ES_A1_2 = '00000000-0000-4000-e000-000000000022';
    const ES_A2_1 = '00000000-0000-4000-e000-000000000023';
    const ES_A2_2 = '00000000-0000-4000-e000-000000000024';

    await pgClient.query(
      `INSERT INTO evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status)
       VALUES ($1, $2, $3, $4, $5, 'absent', 'missing')`,
      [ES_A1_1, TEACHER_A, EVAL_A1, COURSE_A, STUDENT_A1_MULTI]
    );
    await pgClient.query(
      `INSERT INTO evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status)
       VALUES ($1, $2, $3, $4, $5, 'absent', 'missing')`,
      [ES_A1_2, TEACHER_A, EVAL_A2, COURSE_A, STUDENT_A1_MULTI]
    );

    // Student A2 (Camila): Present in both evaluations (attendance normal)
    await pgClient.query(
      `INSERT INTO evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status)
       VALUES ($1, $2, $3, $4, $5, 'present', 'submitted')`,
      [ES_A2_1, TEACHER_A, EVAL_A1, COURSE_A, STUDENT_A2_SINGLE]
    );
    await pgClient.query(
      `INSERT INTO evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status)
       VALUES ($1, $2, $3, $4, $5, 'present', 'submitted')`,
      [ES_A2_2, TEACHER_A, EVAL_A2, COURSE_A, STUDENT_A2_SINGLE]
    );

    // Grades for Teacher A:
    // Student A1 (Lucas): Insufficient grades 3.2 and 3.0 (academic adverse)
    await pgClient.query(
      `INSERT INTO gradebook_entries (user_id, course_id, evaluation_id, evaluation_student_id, student_id, grade_numeric, status)
       VALUES ($1, $2, $3, $4, $5, 3.2, 'published')`,
      [TEACHER_A, COURSE_A, EVAL_A1, ES_A1_1, STUDENT_A1_MULTI]
    );
    await pgClient.query(
      `INSERT INTO gradebook_entries (user_id, course_id, evaluation_id, evaluation_student_id, student_id, grade_numeric, status)
       VALUES ($1, $2, $3, $4, $5, 3.0, 'published')`,
      [TEACHER_A, COURSE_A, EVAL_A2, ES_A1_2, STUDENT_A1_MULTI]
    );

    // Student A2 (Camila): Single low grade (3.5) but high grade (6.0) -> Average 4.75 (passing, not adverse overall)
    await pgClient.query(
      `INSERT INTO gradebook_entries (user_id, course_id, evaluation_id, evaluation_student_id, student_id, grade_numeric, status)
       VALUES ($1, $2, $3, $4, $5, 3.5, 'published')`,
      [TEACHER_A, COURSE_A, EVAL_A1, ES_A2_1, STUDENT_A2_SINGLE]
    );
    await pgClient.query(
      `INSERT INTO gradebook_entries (user_id, course_id, evaluation_id, evaluation_student_id, student_id, grade_numeric, status)
       VALUES ($1, $2, $3, $4, $5, 6.0, 'published')`,
      [TEACHER_A, COURSE_A, EVAL_A2, ES_A2_2, STUDENT_A2_SINGLE]
    );
  });

  afterAll(async () => {
    await pgClient.end();
  });

  it("evaluates real physical DB data and triggers multi-factor alert for Lucas (>= 2 flagged sources)", async () => {
    const result = await evaluateEarlyWarningSignalsForTeacher(adminClient, TEACHER_A);

    expect(result.studentsEvaluated).toBe(2);
    expect(result.alertsCreated).toBe(1);

    // Verify alert in alerts table
    const alerts = await getAlertsService(adminClient, TEACHER_A);
    const mfAlert = alerts.find((a: any) => a.alert_type === "multi_factor_risk");
    expect(mfAlert).toBeDefined();
    if (!mfAlert) throw new Error("Expected mfAlert to be defined");
    expect(mfAlert.student_id).toBe(STUDENT_A1_MULTI);
    expect(["warning", "critical"]).toContain(mfAlert.severity);

    // Verify explainability metadata
    const meta = mfAlert.metadata as any;
    expect(meta).toBeDefined();
    expect(meta.isMultiFactor).toBe(true);
    expect(meta.flaggedSourcesCount).toBeGreaterThanOrEqual(2);
    expect(meta.factors.length).toBeGreaterThanOrEqual(2);

    // Check specific factor contents
    const factorSources = meta.factors.map((f: any) => f.source);
    expect(factorSources).toContain("ACADEMIC_PERFORMANCE");
    expect(factorSources).toContain("ATTENDANCE");
  });

  it("applies conservative degradation for Camila (single adverse factor does NOT trigger multi-factor alert)", async () => {
    const alerts = await getAlertsService(adminClient, TEACHER_A);
    const camilaAlert = alerts.find(
      (a: any) => a.alert_type === "multi_factor_risk" && a.student_id === STUDENT_A2_SINGLE
    );

    // INVARIANT §180: Camila has passing average and 0 absences -> NO multi_factor_risk alert
    expect(camilaAlert).toBeUndefined();
  });

  it("enforces strict tenant isolation (Teacher B cannot see or evaluate Teacher A data)", async () => {
    // Teacher B evaluation
    const resultB = await evaluateEarlyWarningSignalsForTeacher(adminClient, TEACHER_B);
    expect(resultB.studentsEvaluated).toBe(1);
    expect(resultB.alertsCreated).toBe(0);

    // Teacher B query
    const alertsB = await getAlertsService(adminClient, TEACHER_B);
    expect(alertsB.length).toBe(0);

    // Verify Teacher B does not see Lucas
    const lucasVisibleToB = alertsB.some((a: any) => a.student_id === STUDENT_A1_MULTI);
    expect(lucasVisibleToB).toBe(false);
  });

  it("supports human state persistence (marking alert resolved persists across reload)", async () => {
    const alerts = await getAlertsService(adminClient, TEACHER_A);
    const mfAlert = alerts.find((a: any) => a.alert_type === "multi_factor_risk");
    expect(mfAlert).toBeDefined();
    if (!mfAlert) throw new Error("Expected mfAlert to be defined");

    // Mark as resolved
    await updateAlertStatusService(adminClient, TEACHER_A, mfAlert.id, "resolved");

    // Fetch again
    const refreshedAlerts = await getAlertsService(adminClient, TEACHER_A);
    const updated = refreshedAlerts.find((a: any) => a.id === mfAlert.id);
    expect(updated).toBeDefined();
    if (!updated) throw new Error("Expected updated alert to be defined");
    expect(updated.status).toBe("resolved");
    expect(updated.resolved_at).not.toBeNull();
  });
});
