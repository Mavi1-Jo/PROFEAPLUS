/**
 * MF04 "Seguimiento de entregas" — ciclo del motor de punta a punta con base de datos real.
 * Tarea vencida -> evento task.overdue -> flujo activo del docente -> borrador de recordatorio en Mensajes
 * + pendiente de seguimiento. Sin IA, sin envíos. Un docente sin el flujo activo no recibe nada.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client as PgClient } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import crypto from "crypto";
import { runAutomationCycle } from "../../../src/lib/automation/engine/automation-cycle";

const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const SUPABASE_URL = "http://127.0.0.1:54321";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const TEACHER_A = "00000000-0000-4000-a104-000000000001"; // con el flujo MF04 activo
const TEACHER_B = "00000000-0000-4000-a104-000000000002"; // con tareas vencidas pero sin flujo

describe("MF04 — ciclo del motor con base de datos real", () => {
  let pg: PgClient;
  let admin: SupabaseClient;
  const ids = { courseA: "", studentA: "", studentA2: "", courseB: "", studentB: "", overdue: "", overdueNoStudent: "", future: "", done: "", overdueB: "", defA: "" };

  async function insertTask(userId: string, title: string, dueOffsetDays: number, opts: { studentId?: string | null; courseId?: string; status?: string }) {
    const r = await pg.query(
      `INSERT INTO teacher_tasks (user_id, course_id, student_id, task_type, status, title, due_date, dedupe_key)
       VALUES ($1, $2, $3, 'manual', $4, $5, (now() AT TIME ZONE 'America/Santiago')::date + $6::int, $7) RETURNING id`,
      [userId, opts.courseId ?? null, opts.studentId ?? null, opts.status ?? "open", title, dueOffsetDays, `t104:${crypto.randomUUID()}`]
    );
    return r.rows[0].id as string;
  }

  beforeAll(async () => {
    pg = new PgClient({ connectionString: DB_URL });
    await pg.connect();
    admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

    for (const [id, email] of [[TEACHER_A, "mf04_a@profea.local"], [TEACHER_B, "mf04_b@profea.local"]]) {
      await admin.auth.admin.deleteUser(id).catch(() => null);
      await admin.auth.admin.createUser({ id, email, password: "Password123!", email_confirm: true });
    }

    const course = async (u: string, n: string) =>
      (await pg.query(`INSERT INTO courses (id, user_id, name, level, created_at) VALUES ($1,$2,$3,'4° Básico',NOW()) RETURNING id`, [crypto.randomUUID(), u, n])).rows[0].id as string;
    const student = async (u: string, c: string, f: string, l: string) =>
      (await pg.query(`INSERT INTO students (id, user_id, course_id, first_name, last_name, created_at) VALUES ($1,$2,$3,$4,$5,NOW()) RETURNING id`, [crypto.randomUUID(), u, c, f, l])).rows[0].id as string;

    ids.courseA = await course(TEACHER_A, "Matemática 4° (ficticio)");
    ids.studentA = await student(TEACHER_A, ids.courseA, "Bruno", "Inventado");
    ids.studentA2 = await student(TEACHER_A, ids.courseA, "Ana", "Ficticia");
    ids.courseB = await course(TEACHER_B, "Lenguaje 4° (ficticio)");
    ids.studentB = await student(TEACHER_B, ids.courseB, "Carla", "Imaginaria");

    ids.overdue = await insertTask(TEACHER_A, "Entregar guía de fracciones", -3, { studentId: ids.studentA, courseId: ids.courseA });
    ids.overdueNoStudent = await insertTask(TEACHER_A, "Revisar libro de clases", -5, { courseId: ids.courseA });
    ids.future = await insertTask(TEACHER_A, "Entrega futura", 4, { studentId: ids.studentA2, courseId: ids.courseA });
    ids.done = await insertTask(TEACHER_A, "Entrega ya resuelta", -2, { studentId: ids.studentA2, courseId: ids.courseA, status: "done" });
    ids.overdueB = await insertTask(TEACHER_B, "Entrega vencida de otro docente", -4, { studentId: ids.studentB, courseId: ids.courseB });

    // Flujo MF04 activo del docente A (misma forma que la plantilla del catálogo).
    ids.defA = crypto.randomUUID();
    const verId = crypto.randomUUID();
    await pg.query(`INSERT INTO automation_definitions (id, ownership_scope, teacher_id, name, status) VALUES ($1,$2,$3,'Seguimiento de entregas','DRAFT')`, [ids.defA, `teacher:${TEACHER_A}`, TEACHER_A]);
    await pg.query(
      `INSERT INTO automation_definition_versions (id, definition_id, version_number, template_id, template_version, template_registry_version, trigger, condition_tree, action_steps, approval_preference, created_by)
       VALUES ($1,$2,1,'MF04','1.0.0','1.0.0',$3::jsonb,$4::jsonb,$5::jsonb,'POLICY_OPTIONAL',$6)`,
      [
        verId, ids.defA,
        JSON.stringify({ trigger_type: "DOMAIN_EVENT", event_type: "task.overdue" }),
        JSON.stringify({ node_type: "GROUP", operator: "AND", children: [] }),
        JSON.stringify([
          { step_id: "MF04-S1", action_type: "communication.send_reminder", action_version: "1.0.0", input_mapping: { task_id: "auto:task_overdue" }, approval_preference: "POLICY_OPTIONAL", on_failure: "HALT" },
          { step_id: "MF04-S2", action_type: "task.create_teacher_task", action_version: "1.0.0", input_mapping: { task_text: "Seguimiento de entrega pendiente", due_date: "3 days", course_id: "auto:course", student_id: "auto:student" }, on_failure: "CONTINUE" },
        ]),
        TEACHER_A,
      ]
    );
    await pg.query(`UPDATE automation_definitions SET current_version_id = $1, status = 'ENABLED' WHERE id = $2`, [verId, ids.defA]);
  });

  afterAll(async () => {
    await pg.end();
  });

  it("emite un evento solo para la tarea vencida con alumno del docente que tiene el flujo activo", async () => {
    await runAutomationCycle(admin);

    const ev = await pg.query(`SELECT teacher_id, reference_ids, minimal_facts, status FROM automation_events WHERE event_type = 'task.overdue' AND teacher_id IN ($1, $2)`, [TEACHER_A, TEACHER_B]);
    expect(ev.rows).toHaveLength(1);
    expect(ev.rows[0].teacher_id).toBe(TEACHER_A);
    expect(ev.rows[0].reference_ids.task_id).toBe(ids.overdue);
    expect(ev.rows[0].reference_ids.student_id).toBe(ids.studentA);
    expect(ev.rows[0].minimal_facts.days_overdue).toBe(3);
    expect(ev.rows[0].status).toBe("DELIVERED");
  });

  it("deja un borrador de recordatorio para ese alumno y esa tarea, sin enviar nada", async () => {
    const m = await pg.query(`SELECT user_id, student_id, course_id, teacher_task_id, source_type, draft_status, output_text FROM messages WHERE user_id = $1`, [TEACHER_A]);
    expect(m.rows).toHaveLength(1);
    const row = m.rows[0];
    expect(row.student_id).toBe(ids.studentA);
    expect(row.course_id).toBe(ids.courseA);
    expect(row.teacher_task_id).toBe(ids.overdue);
    expect(row.source_type).toBe("task");
    expect(row.draft_status).toBe("draft");
    expect(row.output_text).toContain("Entregar guía de fracciones");
    expect(row.output_text).toContain("Bruno");
  });

  it("crea un pendiente de seguimiento con plazo a 3 días", async () => {
    const t = await pg.query(
      `SELECT title, status, due_date::text AS due, course_id, student_id FROM teacher_tasks WHERE user_id = $1 AND title = 'Seguimiento de entrega pendiente'`,
      [TEACHER_A]
    );
    expect(t.rows).toHaveLength(1);
    expect(t.rows[0].status).toBe("open");
    expect(t.rows[0].due).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // El pendiente queda vinculado al curso y al estudiante de la tarea vencida.
    expect(t.rows[0].course_id).toBe(ids.courseA);
    expect(t.rows[0].student_id).toBe(ids.studentA);
  });

  it("registra la ejecución completada con sus dos pasos", async () => {
    const ex = await pg.query(`SELECT execution_id, status FROM automation_executions WHERE teacher_id = $1`, [TEACHER_A]);
    expect(ex.rows).toHaveLength(1);
    expect(ex.rows[0].status).toBe("COMPLETED");
    const steps = await pg.query(`SELECT step_id, status FROM automation_execution_steps WHERE execution_id = $1 ORDER BY step_id`, [ex.rows[0].execution_id]);
    expect(steps.rows.map((s) => s.step_id)).toEqual(["MF04-S1", "MF04-S2"]);
  });

  it("el docente sin el flujo activo no recibe eventos, borradores ni pendientes", async () => {
    expect((await pg.query(`SELECT 1 FROM automation_events WHERE teacher_id = $1`, [TEACHER_B])).rows).toHaveLength(0);
    expect((await pg.query(`SELECT 1 FROM messages WHERE user_id = $1`, [TEACHER_B])).rows).toHaveLength(0);
    expect((await pg.query(`SELECT 1 FROM teacher_tasks WHERE user_id = $1 AND title = 'Seguimiento de entrega pendiente'`, [TEACHER_B])).rows).toHaveLength(0);
  });

  it("repetir el ciclo el mismo día no duplica eventos, borradores ni pendientes", async () => {
    const res = await runAutomationCycle(admin);
    expect(res.skippedExisting).toBeGreaterThanOrEqual(1);
    expect((await pg.query(`SELECT 1 FROM automation_events WHERE event_type = 'task.overdue' AND teacher_id = $1`, [TEACHER_A])).rows).toHaveLength(1);
    expect((await pg.query(`SELECT 1 FROM messages WHERE user_id = $1`, [TEACHER_A])).rows).toHaveLength(1);
    expect((await pg.query(`SELECT 1 FROM teacher_tasks WHERE user_id = $1 AND title = 'Seguimiento de entrega pendiente'`, [TEACHER_A])).rows).toHaveLength(1);
  });

  it("si el docente pausa el flujo, no se emite nada nuevo", async () => {
    const newTask = await insertTask(TEACHER_A, "Otra entrega vencida", -1, { studentId: ids.studentA2, courseId: ids.courseA });
    await pg.query(`UPDATE automation_definitions SET status = 'PAUSED' WHERE id = $1`, [ids.defA]);
    await runAutomationCycle(admin);
    expect((await pg.query(`SELECT 1 FROM automation_events WHERE reference_ids->>'task_id' = $1`, [newTask])).rows).toHaveLength(0);
  });
});
