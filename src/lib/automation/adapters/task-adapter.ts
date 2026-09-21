/**
 * PROFE A+ — Task Action Adapter
 * Implements Action Adapter for `task.create_teacher_task`.
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { AutomationExecutionPrincipal } from '../types';
import { validateActionInputPayload, validateCommitResult } from '../registries/action-registry';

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
  stepId?: string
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
        due_date: input.due_date ? new Date(input.due_date).toISOString() : null,
        course_id: input.course_id || null,
        student_id: input.student_id || null,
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
