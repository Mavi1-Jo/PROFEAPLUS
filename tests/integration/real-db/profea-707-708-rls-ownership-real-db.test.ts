/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-707 / PROFEA-708: aislamiento entre docentes en reuniones y convivencia (Postgres local real).
 * Las filas hijas solo pueden apuntar a reuniones, estudiantes y cursos propios. Datos sintéticos.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import { createMeetingService, saveMinutesDraftService } from "@/lib/domains/meetings/meeting-service";
import { createObservationService } from "@/lib/domains/wellbeing/wellbeing-service";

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

describe("PROFEA-707/708 — owner-only en filas hijas (Postgres real)", () => {
  let adminClient: any;
  let teacherAId: string;
  let teacherBId: string;
  let clientTeacherA: any;
  let clientTeacherB: any;
  let courseA: string;
  let studentA: string;
  let meetingA: string;

  beforeAll(async () => {
    const creds = getLocalSupabaseCredentials();
    process.env.NEXT_PUBLIC_SUPABASE_URL = creds.apiUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = creds.serviceRoleKey;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = creds.anonKey;
    adminClient = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const ts = Date.now();
    const pw = "TestPassword123!";
    const emailA = `p17_a_${ts}@test.local`;
    const emailB = `p17_b_${ts}@test.local`;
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
  });

  beforeAll(async () => {
    courseA = (await adminClient.from("courses").insert({ user_id: teacherAId, name: "Curso A RLS", level: "6° Básico" }).select("id").single()).data.id;
    studentA = (await adminClient.from("students").insert({ user_id: teacherAId, course_id: courseA, first_name: "Ficticia", last_name: "Prueba" }).select("id").single()).data.id;
    meetingA = (await createMeetingService(clientTeacherA, teacherAId, { courseId: courseA, title: "Reunión A", scheduledAt: "2027-03-01T18:00:00.000Z" })).id;
  });

  afterAll(async () => {
    if (teacherAId) await adminClient.auth.admin.deleteUser(teacherAId);
    if (teacherBId) await adminClient.auth.admin.deleteUser(teacherBId);
  });

  it("B no puede ocupar la minuta de una reunión de A", async () => {
    const { error } = await clientTeacherB.from("parent_meeting_minutes").insert({ user_id: teacherBId, meeting_id: meetingA, summary: "intrusa" });
    expect(error?.code).toBe("42501");
    await expect(saveMinutesDraftService(clientTeacherA, teacherAId, { meetingId: meetingA, summary: "Minuta de A", agreements: [] })).resolves.toBeUndefined();
  });

  it("B no puede escribir respuestas sobre la reunión ni el estudiante de A", async () => {
    const { error } = await clientTeacherB.from("parent_meeting_responses").insert({ user_id: teacherBId, meeting_id: meetingA, student_id: studentA, response: "asistira" });
    expect(error?.code).toBe("42501");
  });

  it("B no puede convocar sobre el curso de A", async () => {
    const { error } = await clientTeacherB.from("parent_meetings").insert({ user_id: teacherBId, course_id: courseA, title: "intrusa", scheduled_at: "2027-03-01T18:00:00.000Z" });
    expect(error?.code).toBe("42501");
  });

  it("B no puede registrar observaciones sobre un estudiante de A", async () => {
    const { error } = await clientTeacherB.from("wellbeing_observations").insert({ user_id: teacherBId, student_id: studentA, description: "intrusa" });
    expect(error?.code).toBe("42501");
  });

  it("A registra sobre su propio estudiante y B no lo ve", async () => {
    await expect(createObservationService(clientTeacherA, teacherAId, { studentId: studentA, type: "convivencia", severity: "baja", description: "Hecho observable ficticio." })).resolves.toBeDefined();
    const { data } = await clientTeacherB.from("wellbeing_observations").select("id").eq("student_id", studentA);
    expect(data).toEqual([]);
  });
});
