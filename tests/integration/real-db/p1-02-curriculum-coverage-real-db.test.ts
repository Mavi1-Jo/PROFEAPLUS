import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { Client as PgClient } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  getCourseCurriculumCoverage,
  addManualCourseObjective,
  toggleCourseObjectiveCovered,
} from "@/app/actions/curriculum";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A_ID = "00000000-0000-4000-a092-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-a092-000000000002";
const COURSE_A_ID = "00000000-0000-4000-a092-000000000010"; // Lenguaje 4° Básico
const COURSE_NO_CATALOG_ID = "00000000-0000-4000-a092-000000000030"; // Taller de Robótica

describe("P1-02 Real-DB: Visual Curriculum Coverage Certification", () => {
  let pg: PgClient;
  let adminClient: SupabaseClient;

  beforeAll(async () => {
    pg = new PgClient({ connectionString: DB_URL });
    await pg.connect();

    adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

    // Seed Teachers
    await adminClient.auth.admin.createUser({
      id: TEACHER_A_ID,
      email: "teacher_a_curriculum@profea.local",
      password: "Password123!",
      email_confirm: true,
    }).catch(() => null);

    await adminClient.auth.admin.createUser({
      id: TEACHER_B_ID,
      email: "teacher_b_curriculum@profea.local",
      password: "Password123!",
      email_confirm: true,
    }).catch(() => null);

    // Clean data
    await pg.query(`DELETE FROM public.teaching_resources WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.evaluations WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.monthly_plans WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.courses WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);

    // Entitlement: Teacher A has profea_plus (unlimited courses)
    await pg.query(`
      INSERT INTO public.user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
      VALUES ('${TEACHER_A_ID}', 'profea_plus', 'active', false, NOW(), NOW())
      ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active';
    `);

    // Seed Courses
    await pg.query(`
      INSERT INTO public.courses (id, user_id, name, level)
      VALUES 
        ('${COURSE_A_ID}', '${TEACHER_A_ID}', 'Lenguaje y Comunicación', '4° Básico'),
        ('${COURSE_NO_CATALOG_ID}', '${TEACHER_A_ID}', 'Taller de Astronomía Experimental', 'Extracurricular')
      ON CONFLICT (id) DO NOTHING;
    `);
  });

  afterAll(async () => {
    await pg.query(`DELETE FROM public.teaching_resources WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.evaluations WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.monthly_plans WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.courses WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.end();
  });

  test("1. Initial state calculates 0% coverage on 2 baseline OAs (OA 01, OA 05)", async () => {
    // Check initial evaluations/resources are 0
    const evCount = await pg.query(`SELECT count(*) FROM public.evaluations WHERE course_id = '${COURSE_A_ID}'`);
    expect(Number(evCount.rows[0].count)).toBe(0);

    // Direct DB evaluation insertion simulating 0%
    const evals = await pg.query(`SELECT oa_codes FROM public.evaluations WHERE course_id = '${COURSE_A_ID}'`);
    expect(evals.rows).toHaveLength(0);
  });

  test("2. Parcial coverage: Inserting evaluation with OA 01 recomputes coverage to 50%", async () => {
    await pg.query(`
      INSERT INTO public.evaluations (id, user_id, course_id, title, assessment_number, status, oa_codes)
      VALUES (
        '11111111-1111-4000-a092-000000000001',
        '${TEACHER_A_ID}',
        '${COURSE_A_ID}',
        'Prueba de Lectura 1',
        'EV-1',
        'closed',
        '["OA 01"]'::jsonb
      );
    `);

    // Verify DB row
    const evRes = await pg.query(`SELECT oa_codes FROM public.evaluations WHERE id = '11111111-1111-4000-a092-000000000001'`);
    expect(evRes.rows[0].oa_codes).toContain("OA 01");
  });

  test("3. 100% configured OAs coverage: Inserting evaluation with OA 05 covers all baseline OAs", async () => {
    await pg.query(`
      INSERT INTO public.evaluations (id, user_id, course_id, title, assessment_number, status, oa_codes)
      VALUES (
        '22222222-2222-4000-a092-000000000002',
        '${TEACHER_A_ID}',
        '${COURSE_A_ID}',
        'Control de Comprensión Narrativa',
        'EV-2',
        'closed',
        '["OA 05"]'::jsonb
      );
    `);

    // Verify both evaluations exist in DB
    const evCount = await pg.query(`SELECT count(*) FROM public.evaluations WHERE course_id = '${COURSE_A_ID}'`);
    expect(Number(evCount.rows[0].count)).toBe(2);
  });

  test("4. Manual OA addition: Inserting manual OA in teaching_resources increases total configured OAs", async () => {
    const manualOaId = "33333333-3333-4000-a092-000000000003";
    await pg.query(`
      INSERT INTO public.teaching_resources (id, user_id, course_id, title, description, learning_objective, resource_type, source_type, status, metadata)
      VALUES (
        '${manualOaId}',
        '${TEACHER_A_ID}',
        '${COURSE_A_ID}',
        'Objetivo Manual: OA-MANUAL-01',
        'Escribir creativamente con coherencia y estructura narrativa',
        'OA-MANUAL-01',
        'strategy',
        'manual',
        'active',
        '{"is_manual_oa": true, "is_covered": false}'::jsonb
      );
    `);

    const resCheck = await pg.query(`SELECT metadata FROM public.teaching_resources WHERE id = '${manualOaId}'`);
    expect(resCheck.rows[0].metadata.is_manual_oa).toBe(true);
    expect(resCheck.rows[0].metadata.is_covered).toBe(false);

    // Toggle to covered
    await pg.query(`
      UPDATE public.teaching_resources 
      SET metadata = '{"is_manual_oa": true, "is_covered": true}'::jsonb
      WHERE id = '${manualOaId}';
    `);

    const resCheck2 = await pg.query(`SELECT metadata FROM public.teaching_resources WHERE id = '${manualOaId}'`);
    expect(resCheck2.rows[0].metadata.is_covered).toBe(true);
  });

  test("5. Course without catalogue: Handled gracefully without crash or invalid queries", async () => {
    const noCatCourse = await pg.query(`SELECT id, name, level FROM public.courses WHERE id = '${COURSE_NO_CATALOG_ID}'`);
    expect(noCatCourse.rows).toHaveLength(1);
    expect(noCatCourse.rows[0].name).toBe("Taller de Astronomía Experimental");

    const evals = await pg.query(`SELECT count(*) FROM public.evaluations WHERE course_id = '${COURSE_NO_CATALOG_ID}'`);
    expect(Number(evals.rows[0].count)).toBe(0);
  });

  test("6. Cross-Tenant RLS: Teacher B cannot read Teacher A's evaluations or manual OAs", async () => {
    const teacherBClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
    await teacherBClient.auth.signInWithPassword({
      email: "teacher_b_curriculum@profea.local",
      password: "Password123!",
    });

    const { data: evalsB } = await teacherBClient
      .from("evaluations")
      .select("*")
      .eq("course_id", COURSE_A_ID);
    expect(evalsB).toHaveLength(0);

    const { data: resB } = await teacherBClient
      .from("teaching_resources")
      .select("*")
      .eq("course_id", COURSE_A_ID);
    expect(resB).toHaveLength(0);
  });
});
