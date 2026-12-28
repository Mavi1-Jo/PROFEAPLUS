/**
 * PROFEA-275 — la base de datos solo deja enlazar una evaluación con una preparación del
 * mismo docente, y borrar la preparación no borra la evaluación.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client as PgClient } from "pg";

const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A = "00000000-0000-4000-a275-000000000001";
const TEACHER_B = "00000000-0000-4000-a275-000000000002";
const COURSE_A = "00000000-0000-4000-a275-000000000101";
const PREP_A = "00000000-0000-4000-a275-000000000201";
const PREP_B = "00000000-0000-4000-a275-000000000202";
const EVAL_A = "00000000-0000-4000-a275-000000000301";

describe("PROFEA-275 Real-DB: enlace evaluación-preparación", () => {
  let pg: PgClient;

  const clean = async () => {
    for (const table of ["evaluations", "test_prep_documents", "courses", "user_entitlements"]) {
      await pg.query(`DELETE FROM public.${table} WHERE user_id IN ($1, $2)`, [TEACHER_A, TEACHER_B]);
    }
    await pg.query(`DELETE FROM auth.users WHERE id IN ($1, $2)`, [TEACHER_A, TEACHER_B]);
  };

  /** Ejecuta como el docente A autenticado, con RLS, y deshace los cambios. */
  const asTeacherA = async (sql: string, params: unknown[]) => {
    await pg.query("BEGIN");
    try {
      await pg.query("SET LOCAL role = 'authenticated'");
      await pg.query(`SET LOCAL "request.jwt.claim.sub" = '${TEACHER_A}'`);
      return await pg.query(sql, params);
    } finally {
      await pg.query("ROLLBACK");
    }
  };

  const insert = (prep: string | null) =>
    asTeacherA(
      `INSERT INTO public.evaluations (user_id, course_id, title, source_test_prep_id)
       VALUES ($1, $2, 'Prueba ficticia', $3) RETURNING source_test_prep_id`,
      [TEACHER_A, COURSE_A, prep],
    );

  beforeAll(async () => {
    pg = new PgClient({ connectionString: DB_URL });
    await pg.connect();
    await clean();
    await pg.query(`INSERT INTO auth.users (id, email) VALUES ($1, 'a275@profea.local'), ($2, 'b275@profea.local')`, [
      TEACHER_A,
      TEACHER_B,
    ]);
    await pg.query(
      `INSERT INTO public.user_entitlements (user_id, plan_key, status) VALUES ($1, 'profea_plus', 'active'), ($2, 'profea_plus', 'active')
       ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active'`,
      [TEACHER_A, TEACHER_B],
    );
    await pg.query(`INSERT INTO public.courses (id, user_id, name, level) VALUES ($1, $2, '4° A', '4° Básico')`, [
      COURSE_A,
      TEACHER_A,
    ]);
    await pg.query(
      `INSERT INTO public.test_prep_documents (id, user_id, title, subject) VALUES ($1, $2, 'Fracciones', 'Matemática'), ($3, $4, 'Ajena', 'Matemática')`,
      [PREP_A, TEACHER_A, PREP_B, TEACHER_B],
    );
  });

  afterAll(async () => {
    await clean();
    await pg.end();
  });

  it("el docente enlaza su propia preparación", async () => {
    expect((await insert(PREP_A)).rows[0].source_test_prep_id).toBe(PREP_A);
  });

  it("no puede enlazar la preparación de otro docente al crear", async () => {
    await expect(insert(PREP_B)).rejects.toThrow(/foreign key/i);
  });

  it("tampoco al editar", async () => {
    await pg.query(
      `INSERT INTO public.evaluations (id, user_id, course_id, title, source_test_prep_id) VALUES ($1, $2, $3, 'Prueba', $4)`,
      [EVAL_A, TEACHER_A, COURSE_A, PREP_A],
    );

    await expect(
      asTeacherA(`UPDATE public.evaluations SET source_test_prep_id = $1 WHERE id = $2`, [PREP_B, EVAL_A]),
    ).rejects.toThrow(/foreign key/i);
  });

  it("borrar la preparación deja la evaluación sin enlace", async () => {
    await pg.query(`DELETE FROM public.test_prep_documents WHERE id = $1`, [PREP_A]);

    const { rows } = await pg.query(`SELECT source_test_prep_id FROM public.evaluations WHERE id = $1`, [EVAL_A]);
    expect(rows).toEqual([{ source_test_prep_id: null }]);
  });
});
