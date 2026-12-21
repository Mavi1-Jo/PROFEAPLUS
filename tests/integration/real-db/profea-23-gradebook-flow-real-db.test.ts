/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-23: libro de notas (gradebook.ts) contra Postgres local real: flujo funcional.
 * sync de nómina, lectura, edición de entrega, guardado de nota por RPC, publicación y aislamiento.
 * La semántica puntaje/nota (PROFEA-940) y la atomicidad histórica (PROFEA-158) no se validan aquí.
 * Security Sanitized: Local Supabase credentials fetched dynamically via CLI; zero literal secrets, zero env-local reads.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import {
  syncEvaluationSubmissions,
  getEvaluationGradebook,
  updateSubmission,
  upsertGradebookEntry,
  publishGradebookEntry,
} from "@/app/actions/gradebook";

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

describe("PROFEA-23 — libro de notas (Postgres real)", () => {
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
    const emailA = `p23_a_${ts}@test.local`;
    const emailB = `p23_b_${ts}@test.local`;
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

  it("sync crea una entrega y una entrada por alumno de la nómina y es idempotente", async () => {
    currentSupabaseClient = clientTeacherA;
    const first = await syncEvaluationSubmissions(evaluationId);
    expect(first).toEqual({ subsCreated: 2, entriesCreated: 2 });
    const again = await syncEvaluationSubmissions(evaluationId);
    expect(again).toEqual({ subsCreated: 0, entriesCreated: 0 });
    const subs = await (adminClient as any).from("assessment_submissions").select("id").eq("evaluation_id", evaluationId);
    const entries = await (adminClient as any).from("gradebook_entries").select("id, status").eq("evaluation_id", evaluationId);
    expect(subs.data).toHaveLength(2);
    expect(entries.data).toHaveLength(2);

    const book = await getEvaluationGradebook(evaluationId);
    expect(book.status).toBe("COMPLETE");
    expect(book.synced).toBe(true);
    expect(book.rows).toHaveLength(2);
    expect(book.rows.every((r) => r.submission && r.gradebookEntry)).toBe(true);
  });

  it("guarda entrega y nota, y publica: los cambios persisten y el alumno queda 'graded'", async () => {
    currentSupabaseClient = clientTeacherA;
    await syncEvaluationSubmissions(evaluationId);
    const sub = await (adminClient as any).from("assessment_submissions").select("id").eq("evaluation_student_id", esIds[0]).single();

    expect((await updateSubmission({
      submissionId: sub.data.id,
      evaluationId,
      evaluationStudentId: esIds[0],
      submissionStatus: "submitted",
      teacherFeedback: "Entrega completa",
    })).success).toBe(true);
    const subRow = await (adminClient as any).from("assessment_submissions").select("submission_status, teacher_feedback").eq("id", sub.data.id).single();
    expect(subRow.data.submission_status).toBe("submitted");
    expect(subRow.data.teacher_feedback).toBe("Entrega completa");
    const es = await (adminClient as any).from("evaluation_students").select("submission_status").eq("id", esIds[0]).single();
    expect(es.data.submission_status).toBe("submitted");

    expect((await upsertGradebookEntry({
      evaluationStudentId: esIds[0],
      evaluationId,
      courseId,
      studentId: studentIds[0],
      submissionId: sub.data.id,
      gradeNumeric: 6.5,
      status: "pending_review",
      teacherFeedback: "Revisar",
    })).success).toBe(true);
    const entry = await (adminClient as any).from("gradebook_entries").select("id, status, grade_numeric, published_at").eq("evaluation_student_id", esIds[0]).single();
    expect(entry.data.status).toBe("pending_review");
    expect(Number(entry.data.grade_numeric)).toBe(6.5);
    expect(entry.data.published_at ?? null).toBeNull();

    expect((await publishGradebookEntry(entry.data.id, evaluationId)).success).toBe(true);
    const pub = await (adminClient as any).from("gradebook_entries").select("status, published_at").eq("id", entry.data.id).single();
    expect(pub.data.status).toBe("published");
    expect(pub.data.published_at).not.toBeNull();
    const esAfter = await (adminClient as any).from("evaluation_students").select("grading_status").eq("id", esIds[0]).single();
    expect(esAfter.data.grading_status).toBe("graded");
    // el otro alumno no se afecta
    const other = await (adminClient as any).from("gradebook_entries").select("status").eq("evaluation_student_id", esIds[1]).single();
    expect(other.data.status).not.toBe("published");
  });

  it("rechaza estados inválidos sin modificar datos", async () => {
    currentSupabaseClient = clientTeacherA;
    await syncEvaluationSubmissions(evaluationId);
    await expect(upsertGradebookEntry({
      evaluationStudentId: esIds[0], evaluationId, courseId, studentId: studentIds[0], status: "inventado", gradeNumeric: 5,
    })).rejects.toThrow();
    await expect(upsertGradebookEntry({
      evaluationStudentId: esIds[0], evaluationId, courseId, studentId: studentIds[0], source: "inventado", gradeNumeric: 5,
    })).rejects.toThrow();
    const sub = await (adminClient as any).from("assessment_submissions").select("id").eq("evaluation_student_id", esIds[0]).single();
    await expect(updateSubmission({
      submissionId: sub.data.id, evaluationId, evaluationStudentId: esIds[0], submissionStatus: "inventado",
    })).rejects.toThrow();
    const entry = await (adminClient as any).from("gradebook_entries").select("grade_numeric, status").eq("evaluation_student_id", esIds[0]).single();
    expect(entry.data.grade_numeric).toBeNull();
    expect(entry.data.status).toBe("draft");
  });

  it("aísla el libro de notas entre docentes", async () => {
    currentSupabaseClient = clientTeacherA;
    await syncEvaluationSubmissions(evaluationId);
    const entry = await (adminClient as any).from("gradebook_entries").select("id").eq("evaluation_student_id", esIds[0]).single();

    currentSupabaseClient = clientTeacherB;
    await expect(getEvaluationGradebook(evaluationId)).rejects.toThrow();
    await expect(syncEvaluationSubmissions(evaluationId)).rejects.toThrow();
    await expect(upsertGradebookEntry({
      evaluationStudentId: esIds[0], evaluationId, courseId, studentId: studentIds[0], gradeNumeric: 1, status: "published",
    })).rejects.toThrow();
    await expect(publishGradebookEntry(entry.data.id, evaluationId)).rejects.toThrow();

    const intact = await (adminClient as any).from("gradebook_entries").select("status, grade_numeric").eq("id", entry.data.id).single();
    expect(intact.data.status).toBe("draft");
    expect(intact.data.grade_numeric).toBeNull();
  });
});
