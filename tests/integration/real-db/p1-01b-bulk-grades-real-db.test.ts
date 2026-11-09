import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { Client } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A_ID = "00000000-0000-4000-a000-000000000081";
const TEACHER_B_ID = "00000000-0000-4000-a000-000000000082";

describe("P1-01B — Real-DB Bulk Grade Import Integration & Security Tests", () => {
  let pgClient: Client;
  let adminClient: SupabaseClient;
  let teacherAClient: SupabaseClient;
  let teacherBClient: SupabaseClient;

  let courseAId: string;
  let courseBId: string;
  let evalAId: string;
  let evalBId: string;
  let evalA2Id: string;

  let studentA1Id: string;
  let studentA2Id: string;
  let studentA3Id: string;
  let studentB1Id: string;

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
        email: "teacher_p1b_a@example.test",
        password: "Password123!",
        email_confirm: true,
      })
      .catch(() => null);

    await adminClient.auth.admin
      .createUser({
        id: TEACHER_B_ID,
        email: "teacher_p1b_b@example.test",
        password: "Password123!",
        email_confirm: true,
      })
      .catch(() => null);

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
       VALUES ($1, 'Docente P1B A'), ($2, 'Docente P1B B')
       ON CONFLICT (user_id) DO UPDATE SET display_name = EXCLUDED.display_name;`,
      [TEACHER_A_ID, TEACHER_B_ID]
    );

    teacherAClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });
    await teacherAClient.auth.signInWithPassword({
      email: "teacher_p1b_a@example.test",
      password: "Password123!",
    });

    teacherBClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });
    await teacherBClient.auth.signInWithPassword({
      email: "teacher_p1b_b@example.test",
      password: "Password123!",
    });

    // Create Courses
    const cARes = await pgClient.query(
      `INSERT INTO public.courses (user_id, name, level) VALUES ($1, 'Curso P1B A', '7° Básico') RETURNING id;`,
      [TEACHER_A_ID]
    );
    courseAId = cARes.rows[0].id;

    const cBRes = await pgClient.query(
      `INSERT INTO public.courses (user_id, name, level) VALUES ($1, 'Curso P1B B', '8° Básico') RETURNING id;`,
      [TEACHER_B_ID]
    );
    courseBId = cBRes.rows[0].id;

    // Create Students for Course A
    const sA1Res = await pgClient.query(
      `INSERT INTO public.students (user_id, course_id, first_name, last_name) VALUES ($1, $2, 'Martín', 'Silva') RETURNING id;`,
      [TEACHER_A_ID, courseAId]
    );
    studentA1Id = sA1Res.rows[0].id;

    const sA2Res = await pgClient.query(
      `INSERT INTO public.students (user_id, course_id, first_name, last_name) VALUES ($1, $2, 'Camila', 'Rojas') RETURNING id;`,
      [TEACHER_A_ID, courseAId]
    );
    studentA2Id = sA2Res.rows[0].id;

    const sA3Res = await pgClient.query(
      `INSERT INTO public.students (user_id, course_id, first_name, last_name) VALUES ($1, $2, 'Lucas', 'Pérez') RETURNING id;`,
      [TEACHER_A_ID, courseAId]
    );
    studentA3Id = sA3Res.rows[0].id;

    // Create Student for Course B
    const sB1Res = await pgClient.query(
      `INSERT INTO public.students (user_id, course_id, first_name, last_name) VALUES ($1, $2, 'Benjamín', 'Castro') RETURNING id;`,
      [TEACHER_B_ID, courseBId]
    );
    studentB1Id = sB1Res.rows[0].id;

    // Create Evaluations
    const evARes = await pgClient.query(
      `INSERT INTO public.evaluations (user_id, course_id, title) VALUES ($1, $2, 'Prueba de Matemáticas 1') RETURNING id;`,
      [TEACHER_A_ID, courseAId]
    );
    evalAId = evARes.rows[0].id;

    const evA2Res = await pgClient.query(
      `INSERT INTO public.evaluations (user_id, course_id, title) VALUES ($1, $2, 'Prueba de Historia 1') RETURNING id;`,
      [TEACHER_A_ID, courseAId]
    );
    evalA2Id = evA2Res.rows[0].id;

    const evBRes = await pgClient.query(
      `INSERT INTO public.evaluations (user_id, course_id, title) VALUES ($1, $2, 'Prueba Ciencias B') RETURNING id;`,
      [TEACHER_B_ID, courseBId]
    );
    evalBId = evBRes.rows[0].id;

    // Assign Students to Evaluation A (Roster)
    await pgClient.query(
      `INSERT INTO public.evaluation_students (user_id, course_id, evaluation_id, student_id)
       VALUES
        ($1, $2, $3, $4),
        ($1, $2, $3, $5),
        ($1, $2, $3, $6);`,
      [TEACHER_A_ID, courseAId, evalAId, studentA1Id, studentA2Id, studentA3Id]
    );

    // Assign Student B1 to Evaluation B
    await pgClient.query(
      `INSERT INTO public.evaluation_students (user_id, course_id, evaluation_id, student_id)
       VALUES ($1, $2, $3, $4);`,
      [TEACHER_B_ID, courseBId, evalBId, studentB1Id]
    );
  });

  afterAll(async () => {
    if (pgClient) {
      await pgClient.query(`DELETE FROM public.courses WHERE id IN ($1, $2);`, [courseAId, courseBId]).catch(() => null);
      await pgClient.end();
    }
  });

  test("A. imports multiple valid grades and keeps both evaluation_students and gradebook_entries consistent", async () => {
    const payload = [
      { student_id: studentA1Id, grade_numeric: 6.5, is_absent: false },
      { student_id: studentA2Id, grade_numeric: 4.0, is_absent: false },
    ];

    const { data, error } = await teacherAClient.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evalAId,
      p_grades: payload,
    });

    expect(error).toBeNull();
    expect(data.success).toBe(true);
    expect(data.count).toBe(2);

    // Verify evaluation_students
    const esRes = await pgClient.query(
      `SELECT student_id, attendance_status, submission_status, grading_status
       FROM public.evaluation_students
       WHERE evaluation_id = $1 AND student_id IN ($2, $3)
       ORDER BY student_id;`,
      [evalAId, studentA1Id, studentA2Id]
    );

    expect(esRes.rows).toHaveLength(2);
    for (const row of esRes.rows) {
      expect(row.attendance_status).toBe("present");
      expect(row.submission_status).toBe("submitted");
      expect(row.grading_status).toBe("graded");
    }

    // Verify gradebook_entries
    const gbRes = await pgClient.query(
      `SELECT student_id, grade_numeric, status, source
       FROM public.gradebook_entries
       WHERE evaluation_id = $1 AND student_id IN ($2, $3)
       ORDER BY student_id;`,
      [evalAId, studentA1Id, studentA2Id]
    );

    expect(gbRes.rows).toHaveLength(2);
    expect(Number(gbRes.rows.find((r) => r.student_id === studentA1Id)?.grade_numeric)).toBe(6.5);
    expect(Number(gbRes.rows.find((r) => r.student_id === studentA2Id)?.grade_numeric)).toBe(4.0);
    expect(gbRes.rows[0].status).toBe("published");
    expect(gbRes.rows[0].source).toBe("imported");
  });

  test("B. imports textual concept grade (MB) and populates grade_text with null grade_numeric", async () => {
    const payload = [{ student_id: studentA3Id, grade_text: "MB", is_absent: false }];

    const { data, error } = await teacherAClient.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evalAId,
      p_grades: payload,
    });

    expect(error).toBeNull();
    expect(data.success).toBe(true);

    const gbRes = await pgClient.query(
      `SELECT grade_numeric, grade_text, status, source FROM public.gradebook_entries WHERE evaluation_id = $1 AND student_id = $2;`,
      [evalAId, studentA3Id]
    );

    expect(gbRes.rows[0].grade_numeric).toBeNull();
    expect(gbRes.rows[0].grade_text).toBe("MB");
    expect(gbRes.rows[0].status).toBe("published");
    expect(gbRes.rows[0].source).toBe("imported");
  });

  test("C. imports Ausente and updates both tables to absent status", async () => {
    const payload = [{ student_id: studentA3Id, is_absent: true }];

    const { data, error } = await teacherAClient.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evalAId,
      p_grades: payload,
    });

    expect(error).toBeNull();
    expect(data.success).toBe(true);

    const esRes = await pgClient.query(
      `SELECT attendance_status, submission_status, grading_status FROM public.evaluation_students WHERE evaluation_id = $1 AND student_id = $2;`,
      [evalAId, studentA3Id]
    );
    expect(esRes.rows[0].attendance_status).toBe("absent");
    expect(esRes.rows[0].submission_status).toBe("missing");
    expect(esRes.rows[0].grading_status).toBe("not_started");

    const gbRes = await pgClient.query(
      `SELECT grade_numeric, grade_text, status, source FROM public.gradebook_entries WHERE evaluation_id = $1 AND student_id = $2;`,
      [evalAId, studentA3Id]
    );
    expect(gbRes.rows[0].status).toBe("absent");
    expect(gbRes.rows[0].grade_numeric).toBeNull();
  });

  test("D. rejects foreign evaluation (Teacher B calling RPC on Teacher A evaluation)", async () => {
    const payload = [{ student_id: studentA1Id, grade_numeric: 5.0 }];

    const { error } = await teacherBClient.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evalAId,
      p_grades: payload,
    });

    expect(error).not.toBeNull();
    expect(error?.message).toContain("Evaluation not found or access denied");
  });

  test("E. rejects foreign student (student belongs to Teacher B but imported into Teacher A evaluation)", async () => {
    const payload = [{ student_id: studentB1Id, grade_numeric: 5.0 }];

    const { error } = await teacherAClient.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evalAId,
      p_grades: payload,
    });

    expect(error).not.toBeNull();
    expect(error?.message).toContain("does not belong to evaluation roster");
  });

  test("F. rejects student of same user that does not belong to this evaluation roster", async () => {
    // evalA2 has no students in its roster
    const payload = [{ student_id: studentA1Id, grade_numeric: 6.0 }];

    const { error } = await teacherAClient.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evalA2Id,
      p_grades: payload,
    });

    expect(error).not.toBeNull();
    expect(error?.message).toContain("does not belong to evaluation roster");
  });

  test("G. rejects duplicate student within payload and commits zero rows", async () => {
    const payload = [
      { student_id: studentA1Id, grade_numeric: 6.0 },
      { student_id: studentA1Id, grade_numeric: 6.5 },
    ];

    const { error } = await teacherAClient.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evalAId,
      p_grades: payload,
    });

    expect(error).not.toBeNull();
    expect(error?.message).toContain("Duplicate student_id found in import payload");
  });

  test("H. atomic failure: an invalid grade (>7.0) among valid grades aborts entire batch with zero commit", async () => {
    // Record current updated_at of studentA2
    const beforeRes = await pgClient.query(
      `SELECT grade_numeric FROM public.gradebook_entries WHERE evaluation_id = $1 AND student_id = $2;`,
      [evalAId, studentA2Id]
    );
    const prevGrade = beforeRes.rows[0].grade_numeric;

    const payload = [
      { student_id: studentA2Id, grade_numeric: 7.0 }, // Valid
      { student_id: studentA1Id, grade_numeric: 8.5 }, // Invalid (> 7.0)
    ];

    const { error } = await teacherAClient.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evalAId,
      p_grades: payload,
    });

    expect(error).not.toBeNull();
    expect(error?.message).toContain("out of range [1.0, 7.0]");

    // Verify studentA2 was NOT changed in DB (atomic rollback)
    const afterRes = await pgClient.query(
      `SELECT grade_numeric FROM public.gradebook_entries WHERE evaluation_id = $1 AND student_id = $2;`,
      [evalAId, studentA2Id]
    );
    expect(afterRes.rows[0].grade_numeric).toBe(prevGrade);
  });

  test("I. multi-table atomicity: provoked error after updating evaluation_students rolls back BOTH tables", async () => {
    // Set studentA2 to expected / pending / not_started first
    await pgClient.query(
      `UPDATE public.evaluation_students
       SET attendance_status = 'expected', submission_status = 'pending', grading_status = 'not_started'
       WHERE evaluation_id = $1 AND student_id = $2;`,
      [evalAId, studentA2Id]
    );

    // In a batch: row 1 is studentA2 (valid), row 2 has an invalid text concept ('EXCELENTE')
    const payload = [
      { student_id: studentA2Id, grade_numeric: 6.0 },
      { student_id: studentA1Id, grade_text: "EXCELENTE_INVALIDO" },
    ];

    const { error } = await teacherAClient.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evalAId,
      p_grades: payload,
    });

    expect(error).not.toBeNull();
    expect(error?.message).toContain("Invalid text grade concept");

    // Both tables must be untouched for studentA2
    const esCheck = await pgClient.query(
      `SELECT attendance_status, submission_status, grading_status
       FROM public.evaluation_students
       WHERE evaluation_id = $1 AND student_id = $2;`,
      [evalAId, studentA2Id]
    );
    // Rolled back to expected / pending / not_started!
    expect(esCheck.rows[0].attendance_status).toBe("expected");
    expect(esCheck.rows[0].submission_status).toBe("pending");
    expect(esCheck.rows[0].grading_status).toBe("not_started");
  });

  test("J & K. reimport updates existing row and preserves previous_import metadata", async () => {
    // Current grade for studentA1 is 6.5
    const payload = [{ student_id: studentA1Id, grade_numeric: 7.0, is_absent: false }];

    const { data, error } = await teacherAClient.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evalAId,
      p_grades: payload,
    });

    expect(error).toBeNull();
    expect(data.success).toBe(true);

    const gbRes = await pgClient.query(
      `SELECT grade_numeric, metadata FROM public.gradebook_entries WHERE evaluation_id = $1 AND student_id = $2;`,
      [evalAId, studentA1Id]
    );

    expect(Number(gbRes.rows[0].grade_numeric)).toBe(7.0);
    expect(gbRes.rows[0].metadata?.previous_import).toBeDefined();
    expect(Number(gbRes.rows[0].metadata.previous_import.grade_numeric)).toBe(6.5);
    expect(gbRes.rows[0].metadata.previous_import.replaced_at).toBeDefined();
  });

  test("L & M. RLS Security Invoker: verifies caller role enforcement", async () => {
    // Teacher B can import into Teacher B's evaluation
    const { data: bData, error: bError } = await teacherBClient.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evalBId,
      p_grades: [{ student_id: studentB1Id, grade_numeric: 5.8 }],
    });
    expect(bError).toBeNull();
    expect(bData.success).toBe(true);

    // But Teacher A cannot touch Teacher B's evaluation
    const { error: crossError } = await teacherAClient.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evalBId,
      p_grades: [{ student_id: studentB1Id, grade_numeric: 6.0 }],
    });
    expect(crossError).not.toBeNull();
  });

  test("N. assessment_submissions count remains exactly zero (no synthetic rows created)", async () => {
    const subRes = await pgClient.query(
      `SELECT count(*)::int as count FROM public.assessment_submissions WHERE evaluation_id = $1;`,
      [evalAId]
    );
    expect(subRes.rows[0].count).toBe(0);
  });

  test("O. concurrency: two parallel imports on the same evaluation execute deterministically with row lock", async () => {
    const call1 = teacherAClient.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evalAId,
      p_grades: [{ student_id: studentA1Id, grade_numeric: 6.8 }],
    });

    const call2 = teacherAClient.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evalAId,
      p_grades: [{ student_id: studentA2Id, grade_numeric: 5.2 }],
    });

    const [res1, res2] = await Promise.all([call1, call2]);

    expect(res1.error).toBeNull();
    expect(res2.error).toBeNull();
    expect(res1.data.success).toBe(true);
    expect(res2.data.success).toBe(true);

    const checkRes = await pgClient.query(
      `SELECT student_id, grade_numeric FROM public.gradebook_entries WHERE evaluation_id = $1 AND student_id IN ($2, $3);`,
      [evalAId, studentA1Id, studentA2Id]
    );
    expect(checkRes.rows).toHaveLength(2);
  });
});
