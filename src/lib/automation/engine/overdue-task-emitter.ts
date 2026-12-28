/**
 * Emisor del evento `task.overdue` (piloto MF04).
 *
 * Una vez al día, por cada docente que tiene activo un flujo disparado por `task.overdue`, crea UN evento por
 * cada tarea suya vencida que tenga alumno asociado. Nunca repite: la clave `causation_id` incluye la tarea
 * y su fecha de vencimiento. Si ningún docente tiene el flujo activo, no hace nada.
 */
import { SupabaseClient } from '@supabase/supabase-js';

export const OVERDUE_EVENT_TYPE = 'task.overdue';
export const MAX_OVERDUE_TASKS_PER_TEACHER = 50;

/** Fecha de hoy en Chile (AAAA-MM-DD): una tarea vence cuando su fecha es anterior a hoy. */
export function todayInChile(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export async function teachersWithOverdueFlow(supabase: SupabaseClient): Promise<string[]> {
  const { data: defs, error } = await supabase
    .from('automation_definitions')
    .select('teacher_id, current_version_id')
    .in('status', ['ENABLED', 'ACTIVE'])
    .not('current_version_id', 'is', null);
  if (error) throw new Error(`No se pudieron leer las automatizaciones activas: ${error.message}`);
  if (!defs || defs.length === 0) return [];

  const versionIds = defs.map((d) => d.current_version_id as string);
  const { data: versions, error: verError } = await supabase
    .from('automation_definition_versions')
    .select('id, trigger')
    .in('id', versionIds);
  if (verError) throw new Error(`No se pudieron leer las versiones: ${verError.message}`);

  const overdueVersions = new Set(
    (versions ?? [])
      .filter((v) => {
        const t = v.trigger as { trigger_type?: string; event_type?: string } | null;
        return t?.trigger_type === 'DOMAIN_EVENT' && t.event_type === OVERDUE_EVENT_TYPE;
      })
      .map((v) => v.id as string)
  );
  return [...new Set(defs.filter((d) => overdueVersions.has(d.current_version_id as string)).map((d) => d.teacher_id as string))];
}

export async function emitOverdueTaskEvents(
  supabase: SupabaseClient,
  options: { now?: Date } = {}
): Promise<{ teachers: number; emitted: number; skippedExisting: number }> {
  const today = todayInChile(options.now);
  const teachers = await teachersWithOverdueFlow(supabase);
  let emitted = 0;
  let skippedExisting = 0;

  for (const teacherId of teachers) {
    const { data: tasks, error } = await supabase
      .from('teacher_tasks')
      .select('id, student_id, course_id, due_date')
      .eq('user_id', teacherId)
      .in('status', ['open', 'in_progress'])
      .not('student_id', 'is', null)
      .not('due_date', 'is', null)
      .lt('due_date', today)
      .order('due_date', { ascending: true })
      .limit(MAX_OVERDUE_TASKS_PER_TEACHER);
    if (error) throw new Error(`No se pudieron leer las tareas vencidas: ${error.message}`);

    for (const task of tasks ?? []) {
      const causationId = `${OVERDUE_EVENT_TYPE}:${task.id}:${task.due_date}`;
      const { data: already } = await supabase
        .from('automation_events')
        .select('event_id')
        .eq('teacher_id', teacherId)
        .eq('event_type', OVERDUE_EVENT_TYPE)
        .eq('causation_id', causationId)
        .limit(1);
      if (already && already.length > 0) {
        skippedExisting += 1;
        continue;
      }

      const correlationId = crypto.randomUUID();
      const { error: insertError } = await supabase.from('automation_events').insert({
        event_type: OVERDUE_EVENT_TYPE,
        producer: 'cron.automatizaciones',
        actor: { type: 'system' },
        ownership_scope: `teacher:${teacherId}`,
        teacher_id: teacherId,
        aggregate_type: 'teacher_task',
        aggregate_id: task.id,
        reference_ids: { task_id: task.id, student_id: task.student_id, course_id: task.course_id },
        minimal_facts: { days_overdue: daysBetween(task.due_date as string, today) },
        causation_id: causationId,
        correlation_id: correlationId,
      });
      if (insertError) throw new Error(`No se pudo crear el evento: ${insertError.message}`);
      emitted += 1;
    }
  }

  return { teachers: teachers.length, emitted, skippedExisting };
}
