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

const TEACHER_ID = "00000000-0000-4000-a000-000000000940";

// PROFEA-940 (EVAL-02 / EVAL-05): guardar una nota escribe en el libro y en la nómina en una sola transacción.
describe("PROFEA-940 — guardado atómico del libro de notas (base real)", () => {
  let pg: Client;
  let teacher: SupabaseClient;
  let ids: { course: string; student: string; evaluation: string; evaluationStudent: string };

  const insert = async (sql: string, params: string[]) => (await pg.query(`${sql} RETURNING id`, params)).rows[0].id as string;
  const save = (grade: number) =>
    teacher.rpc("profea_save_gradebook_entry", {
      p_course_id: ids.course,
      p_student_id: ids.student,
      p_evaluation_id: ids.evaluation,
      p_evaluation_student_id: ids.evaluationStudent,
      p_status: "published",
      p_grade_numeric: grade,
    });
  const read = async () => ({
    entries: (await pg.query("SELECT grade_numeric FROM public.gradebook_entries WHERE evaluation_student_id = $1", [ids.evaluationStudent])).rows,
    status: (await pg.query("SELECT grading_status FROM public.evaluation_students WHERE id = $1", [ids.evaluationStudent])).rows[0].grading_status,
  });
  const dropFault = () =>
    pg.query("DROP TRIGGER IF EXISTS profea_940_fault ON public.evaluation_students; DROP FUNCTION IF EXISTS public.profea_940_fault();");

  beforeAll(async () => {
    pg = new Client({ connectionString: DATABASE_URL });
    await pg.connect();
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    await admin.auth.admin.createUser({ id: TEACHER_ID, email: "teacher_940@example.test", password: "Password123!", email_confirm: true });
    teacher = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    await teacher.auth.signInWithPassword({ email: "teacher_940@example.test", password: "Password123!" });

    const course = await insert("INSERT INTO public.courses (user_id, name) VALUES ($1, 'Curso 940')", [TEACHER_ID]);
    const student = await insert("INSERT INTO public.students (user_id, course_id, first_name, last_name) VALUES ($1, $2, 'Ana', 'Ficticia')", [TEACHER_ID, course]);
    const evaluation = await insert("INSERT INTO public.evaluations (user_id, course_id, title) VALUES ($1, $2, 'Prueba 940')", [TEACHER_ID, course]);
    const evaluationStudent = await insert(
      "INSERT INTO public.evaluation_students (user_id, course_id, evaluation_id, student_id) VALUES ($1, $2, $3, $4)",
      [TEACHER_ID, course, evaluation, student],
    );
    ids = { course, student, evaluation, evaluationStudent };
  });

  afterAll(async () => {
    await dropFault();
    await pg.query("DELETE FROM public.courses WHERE id = $1", [ids?.course]).catch(() => null);
    await pg.end();
  });

  test("si falla la segunda escritura, no queda ningún cambio", async () => {
    const before = await read();
    await pg.query(`
      CREATE FUNCTION public.profea_940_fault() RETURNS trigger LANGUAGE plpgsql AS $f$
      BEGIN IF NEW.id = '${ids.evaluationStudent}' THEN RAISE EXCEPTION 'FALLO_INDUCIDO'; END IF; RETURN NEW; END $f$;
      CREATE TRIGGER profea_940_fault BEFORE UPDATE ON public.evaluation_students
        FOR EACH ROW EXECUTE FUNCTION public.profea_940_fault();`);
    const { error } = await save(5.5);
    await dropFault();
    expect(error?.message).toContain("FALLO_INDUCIDO");
    expect(await read()).toEqual(before);
  });

  test("dos guardados simultáneos dejan una sola nota y la nómina coherente", async () => {
    const results = await Promise.all([save(4), save(6)]);
    expect(results.some((r) => !r.error)).toBe(true);
    const after = await read();
    expect(after.entries).toHaveLength(1);
    expect(after.status).toBe("graded");
  });
});
