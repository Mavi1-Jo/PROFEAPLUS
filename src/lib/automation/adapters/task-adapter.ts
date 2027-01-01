/**
 * PROFE A+ — Task Action Adapter
 * Implements Action Adapter for `task.create_teacher_task`.
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { AutomationExecutionPrincipal } from '../types';
import { validateActionInputPayload, validateCommitResult } from '../registries/action-registry';

/**
 * Las plantillas piden plazos relativos como '3 days'. Se convierten en una fecha (AAAA-MM-DD); una fecha
 * ISO se respeta; cualquier otra cosa se ignora (sin plazo) en vez de romper la tarea.
 */
export function resolveDueDate(value: string | undefined, now: Date = new Date()): string | null {
  if (!value) return null;
  const relative = /^\s*(\d{1,3})\s*days?\s*$/i.exec(value);
  if (relative) {
    const d = new Date(now.getTime() + Number(relative[1]) * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un 'auto:...' que el evento no pudo resolver llega como texto: se ignora en vez de romper el insert. */
export function asOptionalUuid(value: unknown): string | null {
  return typeof value === 'string' && UUID_RE.test(value) ? value : null;
}

export interface TaskActionInput {
  task_text: string;
  due_date?: string;
  course_id?: string;
  student_id?: string;
  priority?: string;
}

export interface TaskCommitResult {
  task_id: string;
}

export async function executeTaskActionCommit(
  supabase: SupabaseClient,
  principal: AutomationExecutionPrincipal,
  rawInput: Record<string, unknown>,
  stepId?: string,
  /** Curso y estudiante del evento que disparó el flujo; no forman parte de la entrada congelada de la acción. */
  links?: { course_id?: unknown; student_id?: unknown }
): Promise<{ ok: true; data: TaskCommitResult } | { ok: false; error: string }> {
  // 1. Validate inputs strictly against frozen Action Registry schema
  const validation = validateActionInputPayload('task.create_teacher_task', rawInput);
  if (!validation.valid) {
    return { ok: false, error: `VALIDATION_FAILED: ${validation.errors.join(', ')}` };
  }

  const input = rawInput as unknown as TaskActionInput;

  // 2. Execute task creation under teacher principal ownership
  try {
    const dedupeKey = stepId
      ? `auto_task:${principal.teacher_id}:${stepId}`
      : `auto_task:${principal.teacher_id}:${Date.now()}`;

    // Check existing
    const { data: existing } = await supabase
      .from('teacher_tasks')
      .select('id')
      .eq('user_id', principal.teacher_id)
      .eq('dedupe_key', dedupeKey)
      .maybeSingle();

    if (existing) {
      const commitData: TaskCommitResult = { task_id: existing.id };
      return { ok: true, data: commitData };
    }

    const { data: created, error } = await supabase
      .from('teacher_tasks')
      .insert({
        user_id: principal.teacher_id,
        task_type: 'manual',
        priority: input.priority || 'medium',
        title: input.task_text,
        due_date: resolveDueDate(input.due_date),
        course_id: asOptionalUuid(links?.course_id ?? input.course_id),
        student_id: asOptionalUuid(links?.student_id ?? input.student_id),
        status: 'open',
        dedupe_key: dedupeKey,
      })
      .select('id')
      .single();

    if (error || !created) {
      return { ok: false, error: `TASK_INSERT_FAILED: ${error?.message || 'Unknown error'}` };
    }

    const commitData: TaskCommitResult = {
      task_id: created.id,
    };

    // 3. Validate commit output against schema
    const commitValidation = validateCommitResult('task.create_teacher_task', commitData);
    if (!commitValidation.valid) {
      return { ok: false, error: `COMMIT_SCHEMA_INVALID: ${commitValidation.errors.join(', ')}` };
    }

    return { ok: true, data: commitData };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown task domain error';
    return { ok: false, error: `TASK_DOMAIN_ERROR: ${msg}` };
  }
}
