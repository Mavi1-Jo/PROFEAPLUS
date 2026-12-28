/**
 * PROFE A+ — Adaptador del recordatorio automático (communication.send_reminder).
 *
 * Guarda el recordatorio como BORRADOR en Mensajes, ligado a la tarea y al alumno, con texto fijo
 * (sin IA, sin costo). Nunca envía nada: el docente lo revisa, lo edita y decide si lo usa.
 * Antes aplica la misma gobernanza de comunicaciones (consentimiento, horarios, frecuencia) que el
 * adaptador general; si la gobernanza lo bloquea, no se guarda borrador.
 */
import { SupabaseClient } from '@supabase/supabase-js';
import { AutomationExecutionPrincipal } from '../types';
import { executeCommunicationActionCommit, type CommunicationCommitResult } from './communication-adapter';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Result =
  | { ok: true; data: Record<string, unknown>; metadata: CommunicationCommitResult }
  | { ok: false; error: string };

type RelacionUno<T> = T | T[] | null;
function uno<T>(v: RelacionUno<T>): T | null {
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

export function buildReminderDraftText(params: { title: string; studentFirstName: string; courseName: string | null }): string {
  const curso = params.courseName ? ` (${params.courseName})` : '';
  return [
    `Asunto: Recordatorio: ${params.title}`,
    '',
    `Estimada familia de ${params.studentFirstName}:`,
    '',
    `Les escribo para retomar un tema pendiente${curso}: «${params.title}». Quedo atenta/o para coordinarlo y apoyar a ${params.studentFirstName} en lo que necesite.`,
    '',
    'Un cordial saludo.',
  ].join('\n');
}

export async function executeReminderDraftCommit(
  supabase: SupabaseClient,
  principal: AutomationExecutionPrincipal,
  rawInput: Record<string, unknown>,
  stepId?: string
): Promise<Result> {
  const taskId = rawInput.task_id;
  if (typeof taskId !== 'string' || !UUID_RE.test(taskId)) {
    return { ok: false, error: 'REMINDER_TASK_UNRESOLVED: el evento no trajo una tarea válida' };
  }

  // 1. Gobernanza comunicacional (consentimiento, horarios, frecuencia).
  const governance = await executeCommunicationActionCommit(supabase, principal, 'communication.send_reminder', { task_id: taskId }, stepId);
  if (!governance.ok) return governance;
  if (governance.metadata.status === 'GOVERNANCE_BLOCKED') return governance;

  // 2. La tarea debe ser del docente (la ejecución corre con permisos de servicio: se verifica la propiedad).
  const { data: taskRaw, error: taskError } = await supabase
    .from('teacher_tasks')
    .select('id, title, student_id, course_id, alert_id, students:student_id(first_name), courses:course_id(name)')
    .eq('id', taskId)
    .eq('user_id', principal.teacher_id)
    .maybeSingle();
  if (taskError) return { ok: false, error: `REMINDER_TASK_QUERY_FAILED: ${taskError.message}` };
  if (!taskRaw) return { ok: false, error: 'REMINDER_TASK_NOT_FOUND' };
  const task = taskRaw as unknown as {
    id: string;
    title: string;
    student_id: string | null;
    course_id: string | null;
    alert_id: string | null;
    students: RelacionUno<{ first_name: string }>;
    courses: RelacionUno<{ name: string }>;
  };
  if (!task.student_id) return { ok: false, error: 'REMINDER_TASK_WITHOUT_STUDENT' };

  // 3. Un solo borrador por tarea: si ya existe uno vigente, se devuelve ese.
  const { data: existing } = await supabase
    .from('messages')
    .select('id')
    .eq('user_id', principal.teacher_id)
    .eq('teacher_task_id', task.id)
    .neq('draft_status', 'discarded')
    .limit(1);
  const already = (existing ?? [])[0] as { id: string } | undefined;
  if (already) {
    return { ok: true, data: { reminder_id: already.id }, metadata: { ...governance.metadata, reminder_id: already.id, status: 'DRAFT_CREATED' } };
  }

  const text = buildReminderDraftText({
    title: task.title,
    studentFirstName: uno(task.students)?.first_name ?? 'su estudiante',
    courseName: uno(task.courses)?.name ?? null,
  });

  const { data: saved, error: saveError } = await supabase
    .from('messages')
    .insert({
      user_id: principal.teacher_id,
      course_id: task.course_id,
      student_id: task.student_id,
      message_type: 'aviso',
      tone: 'neutral',
      prompt_version: 'automation-v1',
      input_context: `Tarea vencida: ${task.title}`,
      output_text: text,
      teacher_task_id: task.id,
      alert_id: task.alert_id,
      source_type: 'task',
      draft_status: 'draft',
    })
    .select('id')
    .single();
  if (saveError || !saved) return { ok: false, error: `REMINDER_DRAFT_SAVE_FAILED: ${saveError?.message ?? 'sin respuesta'}` };

  const id = (saved as { id: string }).id;
  return { ok: true, data: { reminder_id: id }, metadata: { ...governance.metadata, reminder_id: id, status: 'DRAFT_CREATED' } };
}
