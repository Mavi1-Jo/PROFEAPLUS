import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client as PgClient } from "pg";
import { getPreviousWeekRange } from "@/lib/week-range";

const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A_ID = "00000000-0000-4000-a094-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-a094-000000000002";
const COURSE_A_ID = "00000000-0000-4000-a094-000000000101";
const SUMMARY_A_ID = "00000000-0000-4000-a094-000000000201";

describe("P1-04 Real-DB: Proactive In-App Weekly Summary Prompt Certification", () => {
  let pg: PgClient;
  const prevRange = getPreviousWeekRange();

  beforeAll(async () => {
    pg = new PgClient({ connectionString: DB_URL });
    await pg.connect();

    // Clean any previous test rows
    await pg.query(`DELETE FROM public.weekly_summaries WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.courses WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.user_entitlements WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM auth.users WHERE id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);

    // Seed auth.users
    await pg.query(`
      INSERT INTO auth.users (id, email)
      VALUES 
        ('${TEACHER_A_ID}', 'teacher_proactive_a@profea.local'),
        ('${TEACHER_B_ID}', 'teacher_proactive_b@profea.local')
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

    // Seed Course for Teacher A
    await pg.query(`
      INSERT INTO public.courses (id, user_id, name, level)
      VALUES ('${COURSE_A_ID}', '${TEACHER_A_ID}', 'Curso Historia 8° Básico', '8° Básico')
      ON CONFLICT (id) DO NOTHING;
    `);
  });

  afterAll(async () => {
    await pg.query(`DELETE FROM public.weekly_summaries WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.courses WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.user_entitlements WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM auth.users WHERE id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.end();
  });

  it("1. Teacher A with active courses but no summary has 0 existing weekly_summaries rows", async () => {
    const res = await pg.query(`
      SELECT count(*) FROM public.weekly_summaries 
      WHERE user_id = '${TEACHER_A_ID}' AND week_start = '${prevRange.weekStart}';
    `);
    expect(Number(res.rows[0].count)).toBe(0);
  });

  it("2. Inserting unreviewed draft summary for previous week records correctly in DB", async () => {
    await pg.query(`
      INSERT INTO public.weekly_summaries (
        id, user_id, week_start, week_end, status, summary_text
      ) VALUES (
        '${SUMMARY_A_ID}',
        '${TEACHER_A_ID}',
        '${prevRange.weekStart}',
        '${prevRange.weekEnd}',
        'draft',
        'Resumen preliminar de evaluaciones y tareas.'
      );
    `);

    const res = await pg.query(`
      SELECT id, status, week_start, week_end FROM public.weekly_summaries
      WHERE id = '${SUMMARY_A_ID}' AND user_id = '${TEACHER_A_ID}';
    `);
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0].status).toBe("draft");
  });

  it("3. Updating status to 'reviewed' with reviewed_at timestamp updates state in DB", async () => {
    await pg.query(`
      UPDATE public.weekly_summaries
      SET status = 'reviewed', reviewed_at = NOW(), updated_at = NOW()
      WHERE id = '${SUMMARY_A_ID}' AND user_id = '${TEACHER_A_ID}';
    `);

    const res = await pg.query(`
      SELECT status, reviewed_at FROM public.weekly_summaries
      WHERE id = '${SUMMARY_A_ID}';
    `);
    expect(res.rows[0].status).toBe("reviewed");
    expect(res.rows[0].reviewed_at).not.toBeNull();
  });

  it("4. Archived summary is preserved with archived_at timestamp", async () => {
    await pg.query(`
      UPDATE public.weekly_summaries
      SET status = 'archived', archived_at = NOW(), updated_at = NOW()
      WHERE id = '${SUMMARY_A_ID}' AND user_id = '${TEACHER_A_ID}';
    `);

    const res = await pg.query(`
      SELECT status, archived_at FROM public.weekly_summaries
      WHERE id = '${SUMMARY_A_ID}';
    `);
    expect(res.rows[0].status).toBe("archived");
    expect(res.rows[0].archived_at).not.toBeNull();
  });

  it("5. Cross-Tenant RLS: Teacher B cannot read Teacher A's weekly summary", async () => {
    const clientB = new PgClient({ connectionString: DB_URL });
    await clientB.connect();

    try {
      await clientB.query("BEGIN;");
      await clientB.query(`SET LOCAL role = 'authenticated';`);
      await clientB.query(`SET LOCAL "request.jwt.claim.sub" = '${TEACHER_B_ID}';`);

      const res = await clientB.query(`SELECT * FROM public.weekly_summaries WHERE id = '${SUMMARY_A_ID}';`);
      expect(res.rows).toHaveLength(0);

      const allB = await clientB.query(`SELECT * FROM public.weekly_summaries;`);
      expect(allB.rows).toHaveLength(0);

      await clientB.query("COMMIT;");
    } finally {
      await clientB.end();
    }
  });
});
