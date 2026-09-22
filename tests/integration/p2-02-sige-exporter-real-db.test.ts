import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "pg";
import {
  exportEvaluationToSigeAction,
  exportCourseAttendanceToSigeAction,
} from "@/app/actions/sige-export";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { vi } from "vitest";

const DB_URL =
  process.env.DATABASE_URL ||
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const SUPABASE_URL = "http://127.0.0.1:54321";
const SERVICE_ROLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

describe("P2-02 SIGE Exporter Real DB & Integration Tests", () => {
  let client: Client;
  const teacherId = "00000000-0000-0000-0002-0000000000f1";
  const otherTeacherId = "00000000-0000-0000-0002-0000000000f2";
  const courseId = "00000000-0000-0000-0002-0000000000c1";
  const evaluationId = "00000000-0000-0000-0002-0000000000e1";
  const student1Id = "00000000-0000-0000-0002-0000000000a1";
  const student2Id = "00000000-0000-0000-0002-0000000000a2";
  const evalStudent1Id = "00000000-0000-0000-0002-0000000000b1";
  const evalStudent2Id = "00000000-0000-0000-0002-0000000000b2";

  beforeAll(async () => {
    client = new Client({ connectionString: DB_URL });
    await client.connect();

    // Clean up any prior test rows
    await client.query("DELETE FROM public.gradebook_entries WHERE evaluation_id = $1;", [evaluationId]);
    await client.query("DELETE FROM public.evaluation_students WHERE evaluation_id = $1;", [evaluationId]);
    await client.query("DELETE FROM public.evaluations WHERE id = $1;", [evaluationId]);
    await client.query("DELETE FROM public.students WHERE id IN ($1, $2);", [student1Id, student2Id]);
    await client.query("DELETE FROM public.courses WHERE id = $1;", [courseId]);
    await client.query("DELETE FROM public.profiles WHERE user_id IN ($1, $2);", [teacherId, otherTeacherId]);
    await client.query("DELETE FROM auth.users WHERE id IN ($1, $2);", [teacherId, otherTeacherId]);

    // Insert auth users
    await client.query(`
      INSERT INTO auth.users (id, email, aud, role)
      VALUES 
        ($1, 'sige.teacher1@profea.cl', 'authenticated', 'authenticated'),
        ($2, 'sige.teacher2@profea.cl', 'authenticated', 'authenticated')
      ON CONFLICT (id) DO NOTHING;
    `, [teacherId, otherTeacherId]);

    // Insert profiles
    await client.query(`
      INSERT INTO public.profiles (user_id, display_name, country_code, country_source)
      VALUES 
        ($1, 'Profe SIGE 1', 'CL', 'user_confirmed'),
        ($2, 'Profe SIGE 2', 'CL', 'user_confirmed')
      ON CONFLICT (user_id) DO NOTHING;
    `, [teacherId, otherTeacherId]);

    // Insert course
    await client.query(`
      INSERT INTO public.courses (id, user_id, name, level, school_name)
      VALUES ($1, $2, '1° Medio B', 'Enseñanza Media', 'Colegio San Gabriel');
    `, [courseId, teacherId]);

    // Insert students (Student 1 has valid Chilean RUT in notes, Student 2 has none)
    await client.query(`
      INSERT INTO public.students (id, user_id, course_id, first_name, last_name, notes)
      VALUES 
        ($1, $3, $4, 'Matías', 'Fernández González', 'RUT: 11.111.111-1'),
        ($2, $3, $4, 'Carla', 'Pinto Soto', NULL);
    `, [student1Id, student2Id, teacherId, courseId]);

    // Insert evaluation
    await client.query(`
      INSERT INTO public.evaluations (id, user_id, course_id, title, status, subject)
      VALUES ($1, $2, $3, 'Prueba de Diagnóstico', 'closed', 'Historia y Geografía');
    `, [evaluationId, teacherId, courseId]);

    // Insert evaluation_students
    await client.query(`
      INSERT INTO public.evaluation_students (id, user_id, evaluation_id, student_id, course_id)
      VALUES 
        ($1, $3, $4, $5, $7),
        ($2, $3, $4, $6, $7);
    `, [evalStudent1Id, evalStudent2Id, teacherId, evaluationId, student1Id, student2Id, courseId]);

    // Insert gradebook entry for student 1 (grade 6.2) and student 2 (grade 3.7)
    await client.query(`
      INSERT INTO public.gradebook_entries (id, user_id, course_id, evaluation_id, student_id, evaluation_student_id, grade_numeric, status)
      VALUES 
        (gen_random_uuid(), $1, $2, $3, $4, $5, 6.2, 'published'),
        (gen_random_uuid(), $1, $2, $3, $6, $7, 3.7, 'published');
    `, [teacherId, courseId, evaluationId, student1Id, evalStudent1Id, student2Id, evalStudent2Id]);
  });

  afterAll(async () => {
    try {
      await client.query("DELETE FROM public.gradebook_entries WHERE evaluation_id = $1;", [evaluationId]);
      await client.query("DELETE FROM public.evaluation_students WHERE evaluation_id = $1;", [evaluationId]);
      await client.query("DELETE FROM public.evaluations WHERE id = $1;", [evaluationId]);
      await client.query("DELETE FROM public.students WHERE id IN ($1, $2);", [student1Id, student2Id]);
      await client.query("DELETE FROM public.courses WHERE id = $1;", [courseId]);
      await client.query("DELETE FROM public.profiles WHERE user_id IN ($1, $2);", [teacherId, otherTeacherId]);
      await client.query("DELETE FROM auth.users WHERE id IN ($1, $2);", [teacherId, otherTeacherId]);
      await client.end();
    } catch {
      // ignore
    }
  });

  it("exports official SIGE gradebook CSV loading real data from database", async () => {
    const testClient = createSupabaseJsClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });
    testClient.auth.getUser = vi.fn().mockResolvedValue({
      data: { user: { id: teacherId, email: "sige.teacher1@profea.cl" } },
    }) as unknown as typeof testClient.auth.getUser;

    vi.mocked(createClient).mockResolvedValue(
      testClient as unknown as Awaited<ReturnType<typeof createClient>>
    );

    const result = await exportEvaluationToSigeAction(evaluationId);

    expect(result.success).toBe(true);
    expect(result.rowCount).toBe(2);
    expect(result.validRutsCount).toBe(1); // Student 1
    expect(result.invalidRutsCount).toBe(1); // Student 2 has no RUT

    expect(result.content).toContain("11111111;1;\"Fernández\";\"González\";\"Matías\"");
    expect(result.content).toContain("6,2;APROBADO");
    expect(result.content).toContain("3,7;REPROBADO");
  });

  it("exports official SIGE attendance CSV loading real students from database", async () => {
    const testClient = createSupabaseJsClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });
    testClient.auth.getUser = vi.fn().mockResolvedValue({
      data: { user: { id: teacherId, email: "sige.teacher1@profea.cl" } },
    }) as unknown as typeof testClient.auth.getUser;

    vi.mocked(createClient).mockResolvedValue(
      testClient as unknown as Awaited<ReturnType<typeof createClient>>
    );

    const result = await exportCourseAttendanceToSigeAction(courseId, 5, 2026);

    expect(result.success).toBe(true);
    expect(result.rowCount).toBe(2);
    expect(result.content).toContain("RUN;DV;APELLIDO_PATERNO;APELLIDO_MATERNO;NOMBRES;CURSO;MES;DIAS_HABILES;DIAS_ASISTIDOS;PORCENTAJE_ASISTENCIA");
    expect(result.content).toContain("11111111;1;\"Fernández\";\"González\";\"Matías\";\"1° Medio B\";5;20;20;100%");
  });

  it("enforces tenant boundary rejecting export of another teacher's evaluation", async () => {
    const testClient = createSupabaseJsClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });
    testClient.auth.getUser = vi.fn().mockResolvedValue({
      data: { user: { id: otherTeacherId, email: "sige.teacher2@profea.cl" } },
    }) as unknown as typeof testClient.auth.getUser;

    vi.mocked(createClient).mockResolvedValue(
      testClient as unknown as Awaited<ReturnType<typeof createClient>>
    );

    const result = await exportEvaluationToSigeAction(evaluationId);

    expect(result.success).toBe(false);
    expect(result.issues[0]?.message).toMatch(/no encontrada/i);
  });
});
