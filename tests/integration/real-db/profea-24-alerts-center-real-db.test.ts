/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-24: centro de alertas (alerts.ts) contra Postgres local real.
 * Motor por evaluación (ausente / entrega faltante), deduplicación, estados, resumen, auto-resolución y aislamiento.
 * El cálculo multifactor (PROFEA-69) y el ciclo de intervención (PROFEA-70) se validan en sus tickets.
 * Security Sanitized: Local Supabase credentials fetched dynamically via CLI; zero literal secrets, zero env-local reads.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import {
  runAlertEngineForEvaluation,
  getAlerts,
  updateAlertStatus,
  getAlertSummary,
} from "@/app/actions/alerts";

function getLocalSupabaseCredentials() {
  let apiUrl = "http://127.0.0.1:54321";
  let serviceRoleKey = "";
  let anonKey = "";

  try {
    const cmd = process.platform === "win32" ? "cmd.exe" : "npx";
    const args = process.platform === "win32" ? ["/c", "npx", "supabase", "status", "--output", "json"] : ["supabase", "status", "--output", "json"];
    const raw = execFileSync(cmd, args, { encoding: "utf8", shell: false });
    const jsonStart = raw.indexOf("{");
    const jsonEnd = raw.lastIndexOf("}");
    if (jsonStart !== -1 && jsonEnd !== -1) {
      const parsed = JSON.parse(raw.substring(jsonStart, jsonEnd + 1));
      apiUrl = parsed.API_URL || apiUrl;
      serviceRoleKey = parsed.SERVICE_ROLE_KEY || parsed.SECRET_KEY || "";
      anonKey = parsed.ANON_KEY || parsed.PUBLISHABLE_KEY || "";
    }
  } catch (e) {
    // Fallback if worker context fails
  }

  // Fail-closed security guard: strictly prohibit remote hosts (*.supabase.co)
  const urlObj = new URL(apiUrl);
  if (urlObj.hostname !== "127.0.0.1" && urlObj.hostname !== "localhost") {
    throw new Error(`REMOTE_SUPABASE_FORBIDDEN: Target URL ${apiUrl} is not local. Certification requires LOCAL_ONLY.`);
  }

  if (!serviceRoleKey || !anonKey) {
    throw new Error("LOCAL_SUPABASE_CREDENTIALS_MISSING: Unable to resolve local Supabase keys via CLI.");
  }

  return { apiUrl, serviceRoleKey, anonKey };
}

let currentSupabaseClient: any;

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => currentSupabaseClient,
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

describe("PROFEA-24 — centro de alertas (Postgres real)", () => {
  let adminClient: ReturnType<typeof createSupabaseJsClient>;
  let teacherAId: string;
  let teacherBId: string;
  let clientTeacherA: any;
  let clientTeacherB: any;
  let courseId: string;
  const studentIds: string[] = [];
  let evaluationId: string;
  const esIds: string[] = [];

  async function cleanupRows() {
    await (adminClient as any).from("alerts").delete().in("user_id", [teacherAId, teacherBId]);
    await (adminClient as any).from("system_events").delete().in("user_id", [teacherAId, teacherBId]);
    await (adminClient as any).from("assessment_submissions").delete().eq("evaluation_id", evaluationId);
    await (adminClient as any).from("evaluation_students").update({ attendance_status: "present" }).eq("evaluation_id", evaluationId);
  }

  beforeAll(async () => {
    const creds = getLocalSupabaseCredentials();
    process.env.NEXT_PUBLIC_SUPABASE_URL = creds.apiUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = creds.serviceRoleKey;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = creds.anonKey;
    adminClient = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const ts = Date.now();
    const pw = "TestPassword123!";
    const emailA = `p24_a_${ts}@test.local`;
    const emailB = `p24_b_${ts}@test.local`;
    teacherAId = (await adminClient.auth.admin.createUser({ email: emailA, password: pw, email_confirm: true })).data.user!.id;
    teacherBId = (await adminClient.auth.admin.createUser({ email: emailB, password: pw, email_confirm: true })).data.user!.id;
    const anonA = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });
    const { data: sA } = await anonA.auth.signInWithPassword({ email: emailA, password: pw });
    const anonB = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });
    const { data: sB } = await anonB.auth.signInWithPassword({ email: emailB, password: pw });
    const mk = (token?: string) =>
      createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    clientTeacherA = mk(sA.session?.access_token);
    clientTeacherB = mk(sB.session?.access_token);
    clientTeacherA.auth.getUser = async () => ({ data: { user: { id: teacherAId } }, error: null });
    clientTeacherB.auth.getUser = async () => ({ data: { user: { id: teacherBId } }, error: null });

    const course = await (adminClient as any).from("courses").insert({ user_id: teacherAId, name: "Curso A", level: "1" }).select("id").single();
    expect(course.error).toBeNull();
    courseId = course.data.id;
    for (const n of ["Uno", "Dos"]) {
      const st = await (adminClient as any).from("students").insert({ user_id: teacherAId, course_id: courseId, first_name: "Est", last_name: n }).select("id").single();
      expect(st.error).toBeNull();
      studentIds.push(st.data.id);
    }
    const ev = await (adminClient as any).from("evaluations").insert({ user_id: teacherAId, course_id: courseId, title: "Eval A", max_score: 10 }).select("id").single();
    expect(ev.error).toBeNull();
    evaluationId = ev.data.id;
    for (const sid of studentIds) {
      const es = await (adminClient as any).from("evaluation_students").insert({ user_id: teacherAId, evaluation_id: evaluationId, student_id: sid, course_id: courseId }).select("id").single();
      expect(es.error).toBeNull();
      esIds.push(es.data.id);
    }
  });

  afterAll(async () => {
    if (adminClient && teacherAId) {
      await cleanupRows();
      await (adminClient as any).from("evaluation_students").delete().eq("user_id", teacherAId);
      await (adminClient as any).from("evaluations").delete().eq("user_id", teacherAId);
      await (adminClient as any).from("students").delete().eq("user_id", teacherAId);
      await (adminClient as any).from("courses").delete().eq("user_id", teacherAId);
      await adminClient.auth.admin.deleteUser(teacherAId);
    }
    if (adminClient && teacherBId) await adminClient.auth.admin.deleteUser(teacherBId);
  });

  beforeEach(async () => {
    await cleanupRows();
  });

  async function makeAbsentAndMissing() {
    await (adminClient as any).from("evaluation_students").update({ attendance_status: "absent" }).eq("id", esIds[0]);
    const sub = await (adminClient as any).from("assessment_submissions").insert({
      user_id: teacherAId, evaluation_id: evaluationId, evaluation_student_id: esIds[1], course_id: courseId, student_id: studentIds[1], submission_status: "missing",
    });
    expect(sub.error).toBeNull();
  }

  it("el motor crea alertas de ausencia y entrega faltante, sin duplicar al re-ejecutar", async () => {
    currentSupabaseClient = clientTeacherA;
    await makeAbsentAndMissing();
    const first = await runAlertEngineForEvaluation(evaluationId);
    expect(first.alertsCreated).toBeGreaterThanOrEqual(2);

    const rows = await (adminClient as any).from("alerts").select("alert_type, status, user_id, student_id, dedupe_key").eq("user_id", teacherAId);
    const absent = rows.data.filter((a: any) => a.alert_type === "student_absent");
    const missing = rows.data.filter((a: any) => a.alert_type === "missing_submission");
    expect(absent).toHaveLength(1);
    expect(absent[0].student_id).toBe(studentIds[0]);
    expect(missing).toHaveLength(1);
    expect(missing[0].student_id).toBe(studentIds[1]);
    expect(rows.data.every((a: any) => a.status === "open")).toBe(true);
    const total = rows.data.length;

    const second = await runAlertEngineForEvaluation(evaluationId);
    expect(second.alertsCreated).toBe(0);
    expect(second.alertsExisting).toBeGreaterThanOrEqual(2);
    const after = await (adminClient as any).from("alerts").select("id").eq("user_id", teacherAId);
    expect(after.data).toHaveLength(total);
  });

  it("lista y resume alertas; el docente cambia su estado y resolverla fija la fecha", async () => {
    currentSupabaseClient = clientTeacherA;
    await makeAbsentAndMissing();
    await runAlertEngineForEvaluation(evaluationId);

    const list = await getAlerts({ evaluationId, alertType: "student_absent" });
    expect(list).toHaveLength(1);
    const summary = await getAlertSummary();
    expect(summary.open).toBeGreaterThanOrEqual(2);
    expect(summary.byType.student_absent).toBe(1);
    expect(summary.byType.missing_submission).toBe(1);

    const id = list[0].id as string;
    await updateAlertStatus(id, "in_progress");
    let row = await (adminClient as any).from("alerts").select("status, resolved_at").eq("id", id).single();
    expect(row.data.status).toBe("in_progress");
    expect(row.data.resolved_at).toBeNull();
    await updateAlertStatus(id, "resolved");
    row = await (adminClient as any).from("alerts").select("status, resolved_at").eq("id", id).single();
    expect(row.data.status).toBe("resolved");
    expect(row.data.resolved_at).not.toBeNull();
    expect((await getAlertSummary()).byType.student_absent ?? 0).toBe(0);

    await expect(updateAlertStatus(id, "inventado")).rejects.toThrow("Estado de alerta inválido");
    row = await (adminClient as any).from("alerts").select("status").eq("id", id).single();
    expect(row.data.status).toBe("resolved");
  });

  it("auto-resuelve una alerta cuando la condición desaparece", async () => {
    currentSupabaseClient = clientTeacherA;
    await makeAbsentAndMissing();
    await runAlertEngineForEvaluation(evaluationId);
    await (adminClient as any).from("evaluation_students").update({ attendance_status: "present" }).eq("id", esIds[0]);
    const res = await runAlertEngineForEvaluation(evaluationId);
    expect(res.alertsResolved).toBeGreaterThanOrEqual(1);
    const row = await (adminClient as any).from("alerts").select("status").eq("user_id", teacherAId).eq("alert_type", "student_absent").single();
    expect(row.data.status).toBe("resolved");
  });

  it("aísla alertas entre docentes", async () => {
    currentSupabaseClient = clientTeacherA;
    await makeAbsentAndMissing();
    await runAlertEngineForEvaluation(evaluationId);
    const mine = await getAlerts({});
    const id = mine[0].id as string;

    currentSupabaseClient = clientTeacherB;
    expect(await getAlerts({})).toHaveLength(0);
    expect((await getAlertSummary()).open).toBe(0);
    await expect(runAlertEngineForEvaluation(evaluationId)).rejects.toThrow();
    await updateAlertStatus(id, "dismissed").catch(() => undefined);
    const intact = await (adminClient as any).from("alerts").select("status").eq("id", id).single();
    expect(intact.data.status).toBe("open");
  });
});
