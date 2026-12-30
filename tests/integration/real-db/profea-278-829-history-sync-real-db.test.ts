/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-278 / PROFEA-829: al corregir una nota publicada, el historial del estudiante la refleja y la
 * memoria pedagógica anterior queda marcada como desactualizada. Otro docente no ve nada de esto.
 * Supabase local descartable; sin datos reales.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import { syncEvaluationSubmissions, upsertGradebookEntry, publishGradebookEntry } from "@/app/actions/gradebook";
import { getStudentHistory } from "@/app/actions/memory";
import { memoryIsOutdated } from "@/lib/students/memory-freshness";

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
  } catch {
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

describe("PROFEA-278 / PROFEA-829 — historial al corregir una nota (Postgres real)", () => {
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
    for (const t of ["gradebook_entries", "assessment_submissions"]) {
      await (adminClient as any).from(t).delete().eq("evaluation_id", evaluationId);
    }
  }

  beforeAll(async () => {
    const creds = getLocalSupabaseCredentials();
    process.env.NEXT_PUBLIC_SUPABASE_URL = creds.apiUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = creds.serviceRoleKey;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = creds.anonKey;
    adminClient = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const ts = Date.now();
    const pw = "TestPassword123!";
    const emailA = `p278_a_${ts}@test.local`;
    const emailB = `p278_b_${ts}@test.local`;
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

  it("la nota corregida llega al historial y la memoria anterior queda desactualizada", async () => {
    currentSupabaseClient = clientTeacherA;
    await syncEvaluationSubmissions(evaluationId);
    const save = (grade: number) =>
      upsertGradebookEntry({ evaluationStudentId: esIds[0], evaluationId, courseId, studentId: studentIds[0], gradeNumeric: grade, status: "pending_review" });
    expect((await save(3.5)).success).toBe(true);
    const entry = await (adminClient as any).from("gradebook_entries").select("id").eq("evaluation_student_id", esIds[0]).single();
    expect((await publishGradebookEntry(entry.data.id, evaluationId)).success).toBe(true);

    await new Promise((resolve) => setTimeout(resolve, 1100));
    const memory = await (adminClient as any).from("student_memories").insert({ user_id: teacherAId, student_id: studentIds[0], content_json: { evolution: "Nota 3.5" } }).select("updated_at").single();
    expect(memory.error).toBeNull();

    const before = await getStudentHistory(studentIds[0]);
    if (!before.success) throw new Error(before.error);
    expect(memoryIsOutdated(memory.data.updated_at, before.events)).toBe(false);

    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect((await upsertGradebookEntry({ evaluationStudentId: esIds[0], evaluationId, courseId, studentId: studentIds[0], gradeNumeric: 6.5, status: "published" })).success).toBe(true);

    const after = await getStudentHistory(studentIds[0]);
    if (!after.success) throw new Error(after.error);
    expect(after.assessments).toHaveLength(1);
    expect(after.assessments[0].gradeNumeric).toBe(6.5);
    expect(memoryIsOutdated(memory.data.updated_at, after.events)).toBe(true);

    // el compañero de curso y otro docente quedan fuera
    const classmate = await getStudentHistory(studentIds[1]);
    if (!classmate.success) throw new Error(classmate.error);
    expect(classmate.assessments.every((event) => event.gradeNumeric === undefined)).toBe(true);
    currentSupabaseClient = clientTeacherB;
    expect((await getStudentHistory(studentIds[0])).success).toBe(false);
  });
});
