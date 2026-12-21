/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-22: evaluación asistida (grading-persistence.ts) contra Postgres local real, SAFE_OFF (sin IA).
 * Borrador -> revisión docente -> aprobación; sin edición/borrado tras aprobar; aislamiento entre docentes.
 * La consistencia puntaje/nota y atomicidad con libro de notas pertenecen a PROFEA-940/158.
 * Security Sanitized: Local Supabase credentials fetched dynamically via CLI; zero literal secrets, zero env-local reads.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import {
  createGradingRecord,
  getGradingRecord,
  listGradingRecords,
  updateGradingReview,
  approveGradingRecord,
  deleteGradingRecordDraft,
} from "@/app/actions/grading-persistence";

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

describe("PROFEA-22 — registros de evaluación asistida (Postgres real, SAFE_OFF)", () => {
  let adminClient: ReturnType<typeof createSupabaseJsClient>;
  let teacherAId: string;
  let teacherBId: string;
  let clientTeacherA: any;
  let clientTeacherB: any;
  let courseId: string;
  let studentId: string;
  let evaluationId: string;

  async function cleanupGrading() {
    await (adminClient as any).from("grading_records").delete().in("user_id", [teacherAId, teacherBId]);
  }

  beforeAll(async () => {
    const creds = getLocalSupabaseCredentials();
    process.env.NEXT_PUBLIC_SUPABASE_URL = creds.apiUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = creds.serviceRoleKey;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = creds.anonKey;
    adminClient = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const ts = Date.now();
    const pw = "TestPassword123!";
    const emailA = `p22_a_${ts}@test.local`;
    const emailB = `p22_b_${ts}@test.local`;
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
    const student = await (adminClient as any).from("students").insert({ user_id: teacherAId, course_id: courseId, first_name: "Est", last_name: "Uno" }).select("id").single();
    expect(student.error).toBeNull();
    studentId = student.data.id;
    const ev = await (adminClient as any).from("evaluations").insert({ user_id: teacherAId, course_id: courseId, title: "Eval A", max_score: 10 }).select("id").single();
    expect(ev.error).toBeNull();
    evaluationId = ev.data.id;
    const es = await (adminClient as any).from("evaluation_students").insert({ user_id: teacherAId, evaluation_id: evaluationId, student_id: studentId, course_id: courseId });
    expect(es.error).toBeNull();
  });

  afterAll(async () => {
    await cleanupGrading();
    if (adminClient && teacherAId) {
      await (adminClient as any).from("evaluation_students").delete().eq("user_id", teacherAId);
      await (adminClient as any).from("evaluations").delete().eq("user_id", teacherAId);
      await (adminClient as any).from("students").delete().eq("user_id", teacherAId);
      await (adminClient as any).from("courses").delete().eq("user_id", teacherAId);
      await adminClient.auth.admin.deleteUser(teacherAId);
    }
    if (adminClient && teacherBId) await adminClient.auth.admin.deleteUser(teacherBId);
  });

  beforeEach(async () => {
    await cleanupGrading();
  });

  const draftInput = () => ({
    courseId,
    studentId,
    evaluationId,
    inputType: "text",
    aiDraftFeedback: "Borrador sugerido",
    suggestedScore: 7,
  });

  it("crea un borrador propio sin aprobar y lo lista/lee", async () => {
    currentSupabaseClient = clientTeacherA;
    const res = await createGradingRecord(draftInput());
    expect(JSON.stringify(res)).toContain('"ok":true');
    if (!res.ok) return;
    expect(res.data.status).toBe("draft");
    expect(res.data.user_id).toBe(teacherAId);
    expect(res.data.approved_score).toBeNull();
    expect(res.data.approved_at).toBeNull();
    const got = await getGradingRecord(res.data.id);
    expect(got.ok).toBe(true);
    const list = await listGradingRecords({ evaluationId });
    expect(list.ok && list.data.map((g) => g.id)).toContain(res.data.id);
  });

  it("rechaza entradas inválidas sin crear filas", async () => {
    currentSupabaseClient = clientTeacherA;
    const res = await createGradingRecord({ ...draftInput(), courseId: "no-es-uuid" });
    expect(res.ok).toBe(false);
    const rows = await (adminClient as any).from("grading_records").select("id").eq("user_id", teacherAId);
    expect(rows.data).toHaveLength(0);
  });

  it("flujo docente: borrador -> revisado -> aprobado con puntaje; luego no se edita ni se borra", async () => {
    currentSupabaseClient = clientTeacherA;
    const created = await createGradingRecord(draftInput());
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const id = created.data.id;

    // La IA sola no aprueba: aprobar sin retroalimentación del docente falla y queda sin aprobar
    const early = await approveGradingRecord(id, { approvedScore: 7 });
    expect(early.ok).toBe(false);
    const stillDraft = await (adminClient as any).from("grading_records").select("status, approved_score").eq("id", id).single();
    expect(stillDraft.data.status).toBe("draft");
    expect(stillDraft.data.approved_score).toBeNull();

    const reviewed = await updateGradingReview(id, { teacherEditedFeedback: "Buen trabajo, mejorar ortografía." });
    expect(reviewed.ok).toBe(true);
    if (reviewed.ok) expect(reviewed.data.status).toBe("reviewed");

    const approved = await approveGradingRecord(id, { approvedScore: 8 });
    expect(approved.ok).toBe(true);
    const row = await (adminClient as any).from("grading_records").select("status, approved_score, approved_at, teacher_edited_feedback").eq("id", id).single();
    expect(row.data.status).toBe("approved");
    expect(Number(row.data.approved_score)).toBe(8);
    expect(row.data.approved_at).not.toBeNull();
    expect(row.data.teacher_edited_feedback).toBe("Buen trabajo, mejorar ortografía.");

    const edit = await updateGradingReview(id, { teacherEditedFeedback: "Cambio tras aprobar" });
    expect(edit.ok).toBe(false);
    const del = await deleteGradingRecordDraft(id);
    expect(del.ok).toBe(false);
    const intact = await (adminClient as any).from("grading_records").select("teacher_edited_feedback").eq("id", id).single();
    expect(intact.data.teacher_edited_feedback).toBe("Buen trabajo, mejorar ortografía.");
  });

  it("puntaje negativo se rechaza; un borrador sí se puede eliminar", async () => {
    currentSupabaseClient = clientTeacherA;
    const created = await createGradingRecord(draftInput());
    if (!created.ok) throw new Error("not created");
    await updateGradingReview(created.data.id, { teacherEditedFeedback: "Ok" });
    const neg = await approveGradingRecord(created.data.id, { approvedScore: -1 });
    expect(neg.ok).toBe(false);
    const row = await (adminClient as any).from("grading_records").select("status").eq("id", created.data.id).single();
    expect(row.data.status).toBe("reviewed");
    expect((await deleteGradingRecordDraft(created.data.id)).ok).toBe(true);
    const gone = await (adminClient as any).from("grading_records").select("id").eq("id", created.data.id);
    expect(gone.data).toHaveLength(0);
  });

  it("aísla registros entre docentes", async () => {
    currentSupabaseClient = clientTeacherA;
    const created = await createGradingRecord(draftInput());
    if (!created.ok) throw new Error("not created");
    const id = created.data.id;

    currentSupabaseClient = clientTeacherB;
    expect((await getGradingRecord(id)).ok).toBe(false);
    const listB = await listGradingRecords({ evaluationId });
    expect(listB.ok && listB.data.map((g) => g.id)).not.toContain(id);
    expect((await updateGradingReview(id, { teacherEditedFeedback: "Hackeado" })).ok).toBe(false);
    expect((await approveGradingRecord(id, { approvedScore: 10 })).ok).toBe(false);
    expect((await deleteGradingRecordDraft(id)).ok).toBe(false);
    // B tampoco puede crear un registro sobre curso/alumno/evaluación de A
    const forged = await createGradingRecord(draftInput());
    expect(forged.ok).toBe(false);

    const intact = await (adminClient as any).from("grading_records").select("status, teacher_edited_feedback").eq("id", id).single();
    expect(intact.data.status).toBe("draft");
    expect(intact.data.teacher_edited_feedback).toBeNull();
  });
});
