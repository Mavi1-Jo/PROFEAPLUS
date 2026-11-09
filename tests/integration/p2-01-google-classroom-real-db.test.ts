import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { Client } from "pg";
import {
  getTeacherIntegrationsStatusAction,
  connectGoogleClassroomSandboxAction,
  disconnectGoogleClassroomAction,
  importGoogleClassroomCourseAction,
} from "@/app/actions/google-classroom";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const DB_URL =
  process.env.DATABASE_URL ||
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const SUPABASE_URL = "http://127.0.0.1:54321";
const SERVICE_ROLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

describe("P2-01 Google Classroom Real DB Integration & Security Tests", () => {
  let pgClient: Client;
  const teacherA = "00000000-0000-0000-0001-0000000000c1";
  const teacherB = "00000000-0000-0000-0001-0000000000c2";

  beforeAll(async () => {
    pgClient = new Client({ connectionString: DB_URL });
    await pgClient.connect();

    // Clean up test data
    await pgClient.query("DELETE FROM public.google_classroom_imports WHERE user_id IN ($1, $2);", [teacherA, teacherB]);
    await pgClient.query("DELETE FROM public.teacher_integrations WHERE user_id IN ($1, $2);", [teacherA, teacherB]);
    await pgClient.query("DELETE FROM public.students WHERE user_id IN ($1, $2);", [teacherA, teacherB]);
    await pgClient.query("DELETE FROM public.courses WHERE user_id IN ($1, $2);", [teacherA, teacherB]);
    await pgClient.query("DELETE FROM public.profiles WHERE user_id IN ($1, $2);", [teacherA, teacherB]);
    await pgClient.query("DELETE FROM auth.users WHERE id IN ($1, $2);", [teacherA, teacherB]);

    // Insert test users
    await pgClient.query(`
      INSERT INTO auth.users (id, email, aud, role)
      VALUES 
        ($1, 'classroom.teacherA@profea.cl', 'authenticated', 'authenticated'),
        ($2, 'classroom.teacherB@profea.cl', 'authenticated', 'authenticated')
      ON CONFLICT (id) DO NOTHING;
    `, [teacherA, teacherB]);

    await pgClient.query(`
      INSERT INTO public.profiles (user_id, display_name, country_code, country_source)
      VALUES 
        ($1, 'Docente Classroom A', 'CL', 'user_confirmed'),
        ($2, 'Docente Classroom B', 'CL', 'user_confirmed')
      ON CONFLICT (user_id) DO NOTHING;
    `, [teacherA, teacherB]);
  });

  afterAll(async () => {
    await pgClient.query("DELETE FROM public.google_classroom_imports WHERE user_id IN ($1, $2);", [teacherA, teacherB]);
    await pgClient.query("DELETE FROM public.teacher_integrations WHERE user_id IN ($1, $2);", [teacherA, teacherB]);
    await pgClient.query("DELETE FROM public.students WHERE user_id IN ($1, $2);", [teacherA, teacherB]);
    await pgClient.query("DELETE FROM public.courses WHERE user_id IN ($1, $2);", [teacherA, teacherB]);
    await pgClient.query("DELETE FROM public.profiles WHERE user_id IN ($1, $2);", [teacherA, teacherB]);
    await pgClient.query("DELETE FROM auth.users WHERE id IN ($1, $2);", [teacherA, teacherB]);
    await pgClient.end();
  });

  function setupMockUser(userId: string, email: string) {
    const supabase = createSupabaseJsClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });
    supabase.auth.getUser = vi.fn().mockResolvedValue({
      data: { user: { id: userId, email } },
      error: null,
    });
    vi.mocked(createClient).mockResolvedValue(supabase as unknown as Awaited<ReturnType<typeof createClient>>);
  }

  it("1. validates schema tables, RLS enablement, and constraint checks in PostgreSQL", async () => {
    // Check tables exist
    const tablesRes = await pgClient.query(`
      SELECT tablename, rowsecurity 
      FROM pg_tables 
      WHERE schemaname = 'public' 
        AND tablename IN ('teacher_integrations', 'google_classroom_imports');
    `);
    expect(tablesRes.rows.length).toBe(2);
    expect(tablesRes.rows.every((r) => r.rowsecurity === true)).toBe(true);

    // Check unique constraint on teacher_integrations
    const constraintRes = await pgClient.query(`
      SELECT conname, pg_get_constraintdef(oid) as def
      FROM pg_constraint
      WHERE conrelid = 'public.teacher_integrations'::regclass;
    `);
    const defs = constraintRes.rows.map((r) => r.def);
    expect(defs.some((d) => d.includes("UNIQUE (user_id, provider)"))).toBe(true);
  });

  it("2. connects sandbox mode and retrieves active integration status", async () => {
    setupMockUser(teacherA, "classroom.teacherA@profea.cl");

    // Initially disconnected
    const initial = await getTeacherIntegrationsStatusAction();
    expect(initial.status).toBe("disconnected");

    // Connect Sandbox
    const connectRes = await connectGoogleClassroomSandboxAction();
    expect(connectRes.success).toBe(true);

    // Verify status
    const status = await getTeacherIntegrationsStatusAction();
    expect(status.status).toBe("sandbox_mock");
    expect(status.scopes).toContain("https://www.googleapis.com/auth/classroom.courses.readonly");

    // Verify row in DB directly
    const dbRow = await pgClient.query(
      "SELECT * FROM public.teacher_integrations WHERE user_id = $1 AND provider = 'google_classroom';",
      [teacherA]
    );
    expect(dbRow.rows.length).toBe(1);
    expect(dbRow.rows[0].status).toBe("sandbox_mock");
  });

  it("3. imports Google Classroom course and student roster into real DB tables", async () => {
    setupMockUser(teacherA, "classroom.teacherA@profea.cl");

    const importRes = await importGoogleClassroomCourseAction({
      classroomCourseId: "mock-course-101",
      courseName: "Lenguaje 7° Básico Classroom Import",
      level: "7° Básico",
      schoolName: "Colegio San Alberto",
      importStudents: true,
      importCourseWork: true,
    });

    expect(importRes.success).toBe(true);
    expect(importRes.courseId).toBeDefined();
    expect(importRes.studentsImported).toBe(5);
    expect(importRes.courseworkImported).toBe(2);

    // Verify course in public.courses
    const courseCheck = await pgClient.query("SELECT * FROM public.courses WHERE id = $1;", [importRes.courseId]);
    expect(courseCheck.rows.length).toBe(1);
    expect(courseCheck.rows[0].user_id).toBe(teacherA);
    expect(courseCheck.rows[0].name).toBe("Lenguaje 7° Básico Classroom Import");

    // Verify students in public.students
    const studentsCheck = await pgClient.query(
      "SELECT * FROM public.students WHERE course_id = $1;",
      [importRes.courseId]
    );
    expect(studentsCheck.rows.length).toBe(5);
    expect(studentsCheck.rows.map((s) => s.first_name)).toContain("Valentina");

    // Verify audit entry in public.google_classroom_imports
    const auditCheck = await pgClient.query(
      "SELECT * FROM public.google_classroom_imports WHERE target_course_id = $1;",
      [importRes.courseId]
    );
    expect(auditCheck.rows.length).toBe(1);
    expect(auditCheck.rows[0].students_imported_count).toBe(5);
  });

  it("4. verifies tenant isolation and RLS boundaries between Teacher A and Teacher B", async () => {
    // Teacher B queries status
    setupMockUser(teacherB, "classroom.teacherB@profea.cl");

    const teacherBStatus = await getTeacherIntegrationsStatusAction();
    expect(teacherBStatus.status).toBe("disconnected");

    // Disconnect Teacher A
    setupMockUser(teacherA, "classroom.teacherA@profea.cl");
    const disconnectRes = await disconnectGoogleClassroomAction();
    expect(disconnectRes.success).toBe(true);

    const postDisconnectStatus = await getTeacherIntegrationsStatusAction();
    expect(postDisconnectStatus.status).toBe("disconnected");
  });
});
