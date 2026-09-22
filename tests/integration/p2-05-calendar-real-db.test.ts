import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { Client } from "pg";
import {
  getTeacherCalendarEvents,
  exportTeacherCalendarIcsAction,
} from "@/app/actions/calendar";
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

describe("P2-05 Teacher Calendar Real DB & Multi-Domain Integration Tests", () => {
  let client: Client;
  const teacherA = "00000000-0000-0000-0000-0000000000a1";
  const teacherB = "00000000-0000-0000-0000-0000000000a2";
  const courseA = "00000000-0000-0000-0000-0000000000c1";
  const evalA = "00000000-0000-0000-0000-0000000000e1";
  const planA = "00000000-0000-0000-0000-0000000000b1";
  const planWeekA = "00000000-0000-0000-0000-0000000000b2";
  const taskA = "00000000-0000-0000-0000-0000000000f1";

  beforeAll(async () => {
    client = new Client({ connectionString: DB_URL });
    await client.connect();

    // Clean up test data
    await client.query("DELETE FROM public.teacher_tasks WHERE id = $1;", [taskA]);
    await client.query("DELETE FROM public.monthly_plan_weeks WHERE id = $1;", [planWeekA]);
    await client.query("DELETE FROM public.monthly_plans WHERE id = $1;", [planA]);
    await client.query("DELETE FROM public.evaluations WHERE id = $1;", [evalA]);
    await client.query("DELETE FROM public.courses WHERE id = $1;", [courseA]);
    await client.query("DELETE FROM public.profiles WHERE user_id IN ($1, $2);", [teacherA, teacherB]);
    await client.query("DELETE FROM auth.users WHERE id IN ($1, $2);", [teacherA, teacherB]);

    // Insert auth users
    await client.query(`
      INSERT INTO auth.users (id, email, aud, role)
      VALUES 
        ($1, 'calendar.teacherA@profea.cl', 'authenticated', 'authenticated'),
        ($2, 'calendar.teacherB@profea.cl', 'authenticated', 'authenticated')
      ON CONFLICT (id) DO NOTHING;
    `, [teacherA, teacherB]);

    // Insert profiles
    await client.query(`
      INSERT INTO public.profiles (user_id, display_name, country_code, country_source)
      VALUES 
        ($1, 'Docente A', 'CL', 'user_confirmed'),
        ($2, 'Docente B', 'CL', 'user_confirmed')
      ON CONFLICT (user_id) DO NOTHING;
    `, [teacherA, teacherB]);

    // Insert course for Teacher A
    await client.query(`
      INSERT INTO public.courses (id, user_id, name, level, school_name)
      VALUES ($1, $2, '3° Básico A', 'Básica', 'Liceo Bicentenario');
    `, [courseA, teacherA]);

    // Insert evaluation for Teacher A
    await client.query(`
      INSERT INTO public.evaluations (id, user_id, course_id, title, subject, scheduled_date, status)
      VALUES ($1, $2, $3, 'Prueba de Comprensión Lectora', 'Lenguaje', '2026-06-15T11:00:00Z', 'scheduled');
    `, [evalA, teacherA, courseA]);

    // Insert monthly plan and week for Teacher A
    await client.query(`
      INSERT INTO public.monthly_plans (id, user_id, course_id, subject, month_year, status)
      VALUES ($1, $2, $3, 'Lenguaje y Comunicación', '2026-06', 'in_progress');
    `, [planA, teacherA, courseA]);

    await client.query(`
      INSERT INTO public.monthly_plan_weeks (id, plan_id, user_id, week_number, week_label, proposed_objectives, status)
      VALUES ($1, $2, $3, 2, 'Semana 2: Textos no literarios', 'Analizar cartas al director y noticias', 'approved');
    `, [planWeekA, planA, teacherA]);

    // Insert pending teacher task with deadline for Teacher A
    await client.query(`
      INSERT INTO public.teacher_tasks (id, user_id, course_id, task_type, title, description, due_date, priority, status, dedupe_key)
      VALUES ($1, $2, $3, 'manual', 'Preparar material para lectura guiada', 'Imprimir fichas de comprensión', '2026-06-10T15:00:00Z', 'high', 'open', 'task_cal_a1');
    `, [taskA, teacherA, courseA]);
  });

  afterAll(async () => {
    try {
      await client.query("DELETE FROM public.teacher_tasks WHERE id = $1;", [taskA]);
      await client.query("DELETE FROM public.monthly_plan_weeks WHERE id = $1;", [planWeekA]);
      await client.query("DELETE FROM public.monthly_plans WHERE id = $1;", [planA]);
      await client.query("DELETE FROM public.evaluations WHERE id = $1;", [evalA]);
      await client.query("DELETE FROM public.courses WHERE id = $1;", [courseA]);
      await client.query("DELETE FROM public.profiles WHERE user_id IN ($1, $2);", [teacherA, teacherB]);
      await client.query("DELETE FROM auth.users WHERE id IN ($1, $2);", [teacherA, teacherB]);
      await client.end();
    } catch {
      // ignore
    }
  });

  it("retrieves unified calendar events from evaluations, plans, and tasks for authenticated teacher", async () => {
    const testClient = createSupabaseJsClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });
    testClient.auth.getUser = vi.fn().mockResolvedValue({
      data: { user: { id: teacherA, email: "calendar.teacherA@profea.cl" } },
    }) as unknown as typeof testClient.auth.getUser;

    vi.mocked(createClient).mockResolvedValue(
      testClient as unknown as Awaited<ReturnType<typeof createClient>>
    );

    const res = await getTeacherCalendarEvents();

    expect(res.success).toBe(true);
    expect(res.events.length).toBeGreaterThanOrEqual(3);

    const evalEvent = res.events.find((e) => e.category === "EVALUACION");
    expect(evalEvent).toBeDefined();
    expect(evalEvent?.title).toContain("Prueba de Comprensión Lectora");
    expect(evalEvent?.courseName).toBe("3° Básico A");

    const planEvent = res.events.find((e) => e.category === "PLANIFICACION");
    expect(planEvent).toBeDefined();
    expect(planEvent?.title).toContain("Semana 2");

    const taskEvent = res.events.find((e) => e.category === "TAREA");
    expect(taskEvent).toBeDefined();
    expect(taskEvent?.title).toContain("Preparar material para lectura guiada");
    expect(taskEvent?.priority).toBe("high");
  });

  it("exports valid RFC 5545 iCalendar content with events from real database", async () => {
    const testClient = createSupabaseJsClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });
    testClient.auth.getUser = vi.fn().mockResolvedValue({
      data: { user: { id: teacherA, email: "calendar.teacherA@profea.cl" } },
    }) as unknown as typeof testClient.auth.getUser;

    vi.mocked(createClient).mockResolvedValue(
      testClient as unknown as Awaited<ReturnType<typeof createClient>>
    );

    const res = await exportTeacherCalendarIcsAction();

    expect(res.success).toBe(true);
    expect(res.eventCount).toBeGreaterThanOrEqual(3);
    expect(res.content).toContain("BEGIN:VCALENDAR");
    expect(res.content).toContain("VERSION:2.0");
    expect(res.content).toContain("SUMMARY:[Evaluación] Prueba de Comprensión Lectora");
    expect(res.content).toContain("SUMMARY:[Plan] Semana 2: Textos no literarios: Lenguaje y Comunicación");
    expect(res.content).toContain("SUMMARY:[Tarea] Preparar material para lectura guiada");
    expect(res.content).toContain("END:VCALENDAR");
  });

  it("enforces tenant boundary ensuring teacher B sees 0 events from teacher A", async () => {
    const testClient = createSupabaseJsClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });
    testClient.auth.getUser = vi.fn().mockResolvedValue({
      data: { user: { id: teacherB, email: "calendar.teacherB@profea.cl" } },
    }) as unknown as typeof testClient.auth.getUser;

    vi.mocked(createClient).mockResolvedValue(
      testClient as unknown as Awaited<ReturnType<typeof createClient>>
    );

    const res = await getTeacherCalendarEvents();

    expect(res.success).toBe(true);
    expect(res.events).toHaveLength(0);
  });
});
