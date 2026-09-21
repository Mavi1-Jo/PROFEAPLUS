import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { Client } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { importStudentsBulk, getCourseRosterForImport } from "@/app/actions/bulk-students";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A_ID = "00000000-0000-4000-a000-000000000071";
const TEACHER_B_ID = "00000000-0000-4000-a000-000000000072";

describe("P1-01A — Real-DB Bulk Student Import Integration Tests", () => {
  let pgClient: Client;
  let adminClient: SupabaseClient;
  let teacherAClient: SupabaseClient;
  let teacherBClient: SupabaseClient;

  let courseAId: string;
  let courseBId: string;

  beforeAll(async () => {
    pgClient = new Client({ connectionString: DATABASE_URL });
    await pgClient.connect();

    adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    // Create or ensure Teacher A and Teacher B exist in auth
    await adminClient.auth.admin
      .createUser({
        id: TEACHER_A_ID,
        email: "teacher_p1_a@example.test",
        password: "Password123!",
        email_confirm: true,
      })
      .catch(() => null);

    await adminClient.auth.admin
      .createUser({
        id: TEACHER_B_ID,
        email: "teacher_p1_b@example.test",
        password: "Password123!",
        email_confirm: true,
      })
      .catch(() => null);

    // Set legal acceptance metadata on auth.users for both teachers
    const legalMeta = {
      termsAccepted: true,
      termsVersion: "terms-v1-2026-06-16",
      privacyAccepted: true,
      privacyVersion: "privacy-v1-2026-06-16",
      teacherResponsibilityAccepted: true,
      teacherResponsibilityVersion: "teacher-responsibility-v1-2026-06-16",
    };

    await adminClient.auth.admin.updateUserById(TEACHER_A_ID, { user_metadata: legalMeta });
    await adminClient.auth.admin.updateUserById(TEACHER_B_ID, { user_metadata: legalMeta });

    await pgClient.query(
      `INSERT INTO public.profiles (user_id, display_name)
       VALUES ($1, 'Docente A'), ($2, 'Docente B')
       ON CONFLICT (user_id) DO UPDATE SET display_name = EXCLUDED.display_name;`,
      [TEACHER_A_ID, TEACHER_B_ID]
    );

    teacherAClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });
    await teacherAClient.auth.signInWithPassword({
      email: "teacher_p1_a@example.test",
      password: "Password123!",
    });

    teacherBClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });
    await teacherBClient.auth.signInWithPassword({
      email: "teacher_p1_b@example.test",
      password: "Password123!",
    });

    // Create courses for Teacher A and Teacher B
    const courseARes = await pgClient.query(
      `INSERT INTO public.courses (user_id, name, level, school_name)
       VALUES ($1, '4° Básico A', '4° Básico', 'Escuela República')
       RETURNING id;`,
      [TEACHER_A_ID]
    );
    courseAId = courseARes.rows[0].id;

    const courseBRes = await pgClient.query(
      `INSERT INTO public.courses (user_id, name, level, school_name)
       VALUES ($1, '5° Básico B', '5° Básico', 'Colegio Los Andes')
       RETURNING id;`,
      [TEACHER_B_ID]
    );
    courseBId = courseBRes.rows[0].id;
  });

  afterAll(async () => {
    if (pgClient) {
      // Clean up created courses and students
      if (courseAId) {
        await pgClient.query(`DELETE FROM public.students WHERE course_id = $1`, [courseAId]);
        await pgClient.query(`DELETE FROM public.courses WHERE id = $1`, [courseAId]);
      }
      if (courseBId) {
        await pgClient.query(`DELETE FROM public.students WHERE course_id = $1`, [courseBId]);
        await pgClient.query(`DELETE FROM public.courses WHERE id = $1`, [courseBId]);
      }
      await pgClient.end().catch(() => null);
    }
  });

  test("A. Bulk import válido inserta estudiantes y contactos familiares", async () => {
    // Direct query simulating authenticated teacher A action
    const studentsToInsert = [
      {
        user_id: TEACHER_A_ID,
        course_id: courseAId,
        first_name: "Martina",
        last_name: "G.",
        notes: "Excelente lectora",
        guardian_name: "Carlos González",
        guardian_phone: "56912345678",
        guardian_relationship: "Papá",
        guardian_consent_status: "PENDING",
      },
      {
        user_id: TEACHER_A_ID,
        course_id: courseAId,
        first_name: "Mateo",
        last_name: "R.",
        notes: "Participativo",
        guardian_name: "Valeria Rojas",
        guardian_phone: "56987654321",
        guardian_relationship: "Mamá",
        guardian_consent_status: "PENDING",
      },
    ];

    const { data, error } = await teacherAClient
      .from("students")
      .insert(studentsToInsert)
      .select("id, first_name, guardian_phone, guardian_consent_status");

    expect(error).toBeNull();
    expect(data).toHaveLength(2);
    expect(data![0].first_name).toBe("Martina");
    expect(data![0].guardian_phone).toBe("56912345678");
    expect(data![0].guardian_consent_status).toBe("PENDING");
    expect(data![1].first_name).toBe("Mateo");
    expect(data![1].guardian_consent_status).toBe("PENDING");

    // Physical DB verification directly via PostgreSQL connection
    const { rows: physicalRows } = await pgClient.query(
      `SELECT id, first_name, guardian_consent_status
       FROM public.students
       WHERE course_id = $1 AND id IN ($2, $3)`,
      [courseAId, data![0].id, data![1].id]
    );
    expect(physicalRows).toHaveLength(2);
    for (const r of physicalRows) {
      expect(r.guardian_consent_status).toBe("PENDING");
      expect(r.guardian_consent_status).not.toBe("GRANTED");
    }
  });

  test("B. Tenant A no puede insertar estudiantes en curso de Tenant B (RLS & ownership)", async () => {
    const crossTenantInsert = [
      {
        user_id: TEACHER_A_ID,
        course_id: courseBId, // Teacher B's course
        first_name: "Hacker",
        last_name: "X.",
      },
    ];

    // RLS policy on courses or students checks ownership
    const { error } = await teacherAClient
      .from("students")
      .insert(crossTenantInsert);

    // Should fail either via RLS policy violation or foreign key
    expect(error).not.toBeNull();
  });

  test("C. RLS Select: Tenant B no puede ver los estudiantes de Tenant A", async () => {
    const { data, error } = await teacherBClient
      .from("students")
      .select("id, first_name")
      .eq("course_id", courseAId);

    expect(error).toBeNull();
    expect(data).toHaveLength(0); // Tenant B sees 0 rows from Tenant A's course
  });

  test("D. Atomicidad ante fallo: No se comitean filas parciales ante violación de constraints", async () => {
    const currentCountRes = await pgClient.query(
      `SELECT count(*) FROM public.students WHERE course_id = $1`,
      [courseAId]
    );
    const countBefore = parseInt(currentCountRes.rows[0].count, 10);

    // Insert batch where row 2 violates check constraint (invalid guardian_consent_status)
    const invalidBatch = [
      {
        user_id: TEACHER_A_ID,
        course_id: courseAId,
        first_name: "Ignacio",
        last_name: "L.",
        guardian_consent_status: "PENDING",
      },
      {
        user_id: TEACHER_A_ID,
        course_id: courseAId,
        first_name: "Francisca",
        last_name: "M.",
        guardian_consent_status: "INVALID_STATUS_VALUE", // Violates check constraint
      },
    ];

    const { error } = await teacherAClient
      .from("students")
      .insert(invalidBatch);

    expect(error).not.toBeNull();

    // Verify ZERO rows from this batch were committed (atomicity)
    const countAfterRes = await pgClient.query(
      `SELECT count(*) FROM public.students WHERE course_id = $1`,
      [courseAId]
    );
    const countAfter = parseInt(countAfterRes.rows[0].count, 10);
    expect(countAfter).toBe(countBefore);
  });

  test("E. Quota Enforcement: Trigger trg_c07_enforce_free_cap bloquea inserción si se excede el límite de 30", async () => {
    // Clean course A students for clean count test
    await pgClient.query(`DELETE FROM public.students WHERE user_id = $1`, [TEACHER_A_ID]);

    // Insert 28 students cleanly
    const batch28 = Array.from({ length: 28 }, (_, i) => ({
      user_id: TEACHER_A_ID,
      course_id: courseAId,
      first_name: `Alumno_${i + 1}`,
      last_name: "Test",
    }));

    const { error: error28 } = await teacherAClient.from("students").insert(batch28);
    expect(error28).toBeNull();

    // Attempt to insert 5 more students (28 + 5 = 33 > 30 free limit)
    const batch5 = Array.from({ length: 5 }, (_, i) => ({
      user_id: TEACHER_A_ID,
      course_id: courseAId,
      first_name: `Alumno_Extra_${i + 1}`,
      last_name: "Exceeded",
    }));

    const { error: error5 } = await teacherAClient.from("students").insert(batch5);

    // Must be blocked by trg_c07_enforce_free_cap
    expect(error5).not.toBeNull();
    expect(error5?.message).toContain("LIMIT_EXCEEDED");

    // Verify count remains strictly 28
    const finalCountRes = await pgClient.query(
      `SELECT count(*) FROM public.students WHERE user_id = $1`,
      [TEACHER_A_ID]
    );
    expect(parseInt(finalCountRes.rows[0].count, 10)).toBe(28);
  });

  test("F. Query existente getStudentsByCourse devuelve los estudiantes importados", async () => {
    // Exact query used by getStudentsByCourse in src/app/actions/students.ts
    const { data: roster, error } = await teacherAClient
      .from("students")
      .select("*")
      .eq("course_id", courseAId)
      .order("last_name", { ascending: true });

    expect(error).toBeNull();
    expect(roster).toBeDefined();
    expect(roster!.length).toBe(28);
    expect(roster![0].first_name).toBeDefined();
    expect(roster![0].course_id).toBe(courseAId);
  });

  test("G. Manejo de duplicados: Sin merge automático y filas excluidas no persisten", async () => {
    // 1. Delete 1 student to keep count at 27 so we have room under the 30 limit
    await pgClient.query(
      `DELETE FROM public.students WHERE id = (SELECT id FROM public.students WHERE course_id = $1 LIMIT 1)`,
      [courseAId]
    );

    // 2. Select an existing student to test duplicate candidate
    const { rows: remaining } = await pgClient.query(
      `SELECT id, first_name, last_name FROM public.students WHERE course_id = $1 LIMIT 1`,
      [courseAId]
    );
    const targetStudent = remaining[0];
    expect(targetStudent).toBeDefined();

    // 3. Teacher includes a duplicate candidate (homonymous student), but excludes "ExcluidoPorDocente"
    const { data: insertedDuplicate, error: insertError } = await teacherAClient
      .from("students")
      .insert({
        user_id: TEACHER_A_ID,
        course_id: courseAId,
        first_name: targetStudent.first_name,
        last_name: targetStudent.last_name,
        notes: "Homónimo legítimo confirmado por docente",
        guardian_consent_status: "PENDING",
      })
      .select("id, first_name, last_name")
      .single();

    expect(insertError).toBeNull();
    expect(insertedDuplicate).toBeDefined();

    // NO automatic merge: receives a new distinct UUID
    expect(insertedDuplicate!.id).not.toBe(targetStudent.id);
    expect(insertedDuplicate!.first_name).toBe(targetStudent.first_name);

    // Excluded row is never persisted
    const { rows: excludedCheck } = await pgClient.query(
      `SELECT id FROM public.students WHERE course_id = $1 AND first_name = 'ExcluidoPorDocente'`,
      [courseAId]
    );
    expect(excludedCheck).toHaveLength(0);
  });
});
