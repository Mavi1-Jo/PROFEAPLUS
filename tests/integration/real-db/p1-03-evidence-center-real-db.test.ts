import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client as PgClient } from "pg";

const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A_ID = "00000000-0000-4000-a093-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-a093-000000000002";
const COURSE_A_ID = "00000000-0000-4000-a093-000000000101";
const COURSE_B_ID = "00000000-0000-4000-a093-000000000102";
const STUDENT_A_ID = "00000000-0000-4000-a093-000000000201";
const EVIDENCE_1_ID = "00000000-0000-4000-a093-000000000301";

describe("P1-03 Real-DB: Evidence Center & Longitudinal Portfolio Certification", () => {
  let pg: PgClient;

  beforeAll(async () => {
    pg = new PgClient({ connectionString: DB_URL });
    await pg.connect();

    // Clean data
    await pg.query(`DELETE FROM public.evidence_items WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.students WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.courses WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.user_entitlements WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM auth.users WHERE id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);

    // Seed users
    await pg.query(`
      INSERT INTO auth.users (id, email)
      VALUES 
        ('${TEACHER_A_ID}', 'teacher_evidence_a@profea.local'),
        ('${TEACHER_B_ID}', 'teacher_evidence_b@profea.local')
      ON CONFLICT (id) DO NOTHING;
    `);

    // Seed entitlements
    await pg.query(`
      INSERT INTO public.user_entitlements (user_id, plan_key, status)
      VALUES 
        ('${TEACHER_A_ID}', 'profea_plus', 'active'),
        ('${TEACHER_B_ID}', 'profea_plus', 'active')
      ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active';
    `);

    // Seed Course A & Student A
    await pg.query(`
      INSERT INTO public.courses (id, user_id, name, level)
      VALUES ('${COURSE_A_ID}', '${TEACHER_A_ID}', 'Lenguaje 5° Básico A', '5° Básico')
      ON CONFLICT (id) DO NOTHING;
    `);

    await pg.query(`
      INSERT INTO public.students (id, user_id, course_id, first_name, last_name)
      VALUES ('${STUDENT_A_ID}', '${TEACHER_A_ID}', '${COURSE_A_ID}', 'Matías', 'González')
      ON CONFLICT (id) DO NOTHING;
    `);

    // Seed Course B (Teacher B)
    await pg.query(`
      INSERT INTO public.courses (id, user_id, name, level)
      VALUES ('${COURSE_B_ID}', '${TEACHER_B_ID}', 'Lenguaje 5° Básico B', '5° Básico')
      ON CONFLICT (id) DO NOTHING;
    `);
  });

  afterAll(async () => {
    await pg.query(`DELETE FROM public.evidence_items WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.students WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.courses WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.user_entitlements WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM auth.users WHERE id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.end();
  });

  it("1. Inserting evidence item into public.evidence_items persists correctly", async () => {
    await pg.query(`
      INSERT INTO public.evidence_items (
        id, user_id, course_id, student_id, title, evidence_type, content, curriculum_alignment, privacy_level
      ) VALUES (
        '${EVIDENCE_1_ID}',
        '${TEACHER_A_ID}',
        '${COURSE_A_ID}',
        '${STUDENT_A_ID}',
        'Observación de fluidez lectora',
        'FORMATIVE_OBSERVATION',
        '{"narrative": "Lectura expresiva fluida con entonación adecuada.", "achievement_level": "ACHIEVED"}'::jsonb,
        '{"oa_ids": ["OA 01"]}'::jsonb,
        'STANDARD'
      );
    `);

    const res = await pg.query(`
      SELECT id, title, evidence_type, curriculum_alignment, privacy_level
      FROM public.evidence_items
      WHERE id = '${EVIDENCE_1_ID}';
    `);

    expect(res.rows).toHaveLength(1);
    expect(res.rows[0].title).toBe("Observación de fluidez lectora");
    expect(res.rows[0].evidence_type).toBe("FORMATIVE_OBSERVATION");
    expect(res.rows[0].curriculum_alignment.oa_ids).toContain("OA 01");
  });

  it("2. Check constraint rejects invalid evidence_type", async () => {
    await expect(
      pg.query(`
        INSERT INTO public.evidence_items (
          user_id, course_id, student_id, title, evidence_type
        ) VALUES (
          '${TEACHER_A_ID}',
          '${COURSE_A_ID}',
          '${STUDENT_A_ID}',
          'Invalid Type',
          'INVALID_TYPE_ENUM'
        );
      `)
    ).rejects.toThrow(/evidence_type_check/);
  });

  it("3. Check constraint rejects invalid privacy_level", async () => {
    await expect(
      pg.query(`
        INSERT INTO public.evidence_items (
          user_id, course_id, student_id, title, evidence_type, privacy_level
        ) VALUES (
          '${TEACHER_A_ID}',
          '${COURSE_A_ID}',
          '${STUDENT_A_ID}',
          'Invalid Privacy',
          'FORMATIVE_OBSERVATION',
          'SUPER_SECRET'
        );
      `)
    ).rejects.toThrow(/privacy_level_check/);
  });

  it("4. Cross-Tenant RLS: Teacher B cannot read Teacher A's evidence items", async () => {
    const clientB = new PgClient({ connectionString: DB_URL });
    await clientB.connect();

    try {
      await clientB.query("BEGIN;");
      await clientB.query(`SET LOCAL role = 'authenticated';`);
      await clientB.query(`SET LOCAL "request.jwt.claim.sub" = '${TEACHER_B_ID}';`);

      const res = await clientB.query(`SELECT * FROM public.evidence_items WHERE id = '${EVIDENCE_1_ID}';`);
      expect(res.rows).toHaveLength(0);

      const allB = await clientB.query(`SELECT * FROM public.evidence_items;`);
      expect(allB.rows).toHaveLength(0);

      await clientB.query("COMMIT;");
    } finally {
      await clientB.end();
    }
  });

  it("5. Cross-Tenant RLS: Teacher B cannot insert evidence into Teacher A's student/course", async () => {
    const clientB = new PgClient({ connectionString: DB_URL });
    await clientB.connect();

    try {
      await clientB.query("BEGIN;");
      await clientB.query(`SET LOCAL role = 'authenticated';`);
      await clientB.query(`SET LOCAL "request.jwt.claim.sub" = '${TEACHER_B_ID}';`);

      // Attempt to insert with Teacher B's auth into Teacher A's course/student
      await expect(
        clientB.query(`
          INSERT INTO public.evidence_items (
            user_id, course_id, student_id, title, evidence_type
          ) VALUES (
            '${TEACHER_B_ID}',
            '${COURSE_A_ID}',
            '${STUDENT_A_ID}',
            'Malicious Cross-Tenant Evidence',
            'FORMATIVE_OBSERVATION'
          );
        `)
      ).rejects.toThrow(/violates row-level security policy/);

      await clientB.query("ROLLBACK;");
    } finally {
      await clientB.end();
    }
  });

  it("6. Cross-Tenant RLS: Teacher B cannot update Teacher A's evidence item", async () => {
    const clientB = new PgClient({ connectionString: DB_URL });
    await clientB.connect();

    try {
      await clientB.query("BEGIN;");
      await clientB.query(`SET LOCAL role = 'authenticated';`);
      await clientB.query(`SET LOCAL "request.jwt.claim.sub" = '${TEACHER_B_ID}';`);

      const updateRes = await clientB.query(`
        UPDATE public.evidence_items
        SET title = 'Hacked by Teacher B'
        WHERE id = '${EVIDENCE_1_ID}';
      `);
      // RLS filters out rows not matching auth.uid() = user_id
      expect(updateRes.rowCount).toBe(0);

      await clientB.query("ROLLBACK;");
    } finally {
      await clientB.end();
    }
  });

  it("7. Cross-Tenant RLS: Teacher B cannot delete Teacher A's evidence item", async () => {
    const clientB = new PgClient({ connectionString: DB_URL });
    await clientB.connect();

    try {
      await clientB.query("BEGIN;");
      await clientB.query(`SET LOCAL role = 'authenticated';`);
      await clientB.query(`SET LOCAL "request.jwt.claim.sub" = '${TEACHER_B_ID}';`);

      const delRes = await clientB.query(`
        DELETE FROM public.evidence_items
        WHERE id = '${EVIDENCE_1_ID}';
      `);
      // RLS filters out rows not matching auth.uid() = user_id
      expect(delRes.rowCount).toBe(0);

      await clientB.query("ROLLBACK;");
    } finally {
      await clientB.end();
    }
  });

  it("8. Foreign Student Binding Attack: RLS rejects inserting evidence when course does not match student's enrolled course", async () => {
    const clientA = new PgClient({ connectionString: DB_URL });
    await clientA.connect();

    try {
      await clientA.query("BEGIN;");
      await clientA.query(`SET LOCAL role = 'authenticated';`);
      await clientA.query(`SET LOCAL "request.jwt.claim.sub" = '${TEACHER_A_ID}';`);

      // Attempt to bind student A to Course B (which belongs to Teacher B)
      await expect(
        clientA.query(`
          INSERT INTO public.evidence_items (
            user_id, course_id, student_id, title, evidence_type
          ) VALUES (
            '${TEACHER_A_ID}',
            '${COURSE_B_ID}',
            '${STUDENT_A_ID}',
            'Mismatched Course Binding',
            'FORMATIVE_OBSERVATION'
          );
        `)
      ).rejects.toThrow(/violates row-level security policy/);

      await clientA.query("ROLLBACK;");
    } finally {
      await clientA.end();
    }
  });

  it("9. Teacher A can delete their own evidence item", async () => {
    await pg.query(`DELETE FROM public.evidence_items WHERE id = '${EVIDENCE_1_ID}' AND user_id = '${TEACHER_A_ID}';`);
    const res = await pg.query(`SELECT count(*) FROM public.evidence_items WHERE id = '${EVIDENCE_1_ID}';`);
    expect(Number(res.rows[0].count)).toBe(0);
  });
});
