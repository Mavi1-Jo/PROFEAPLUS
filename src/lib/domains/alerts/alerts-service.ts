/**
 * PROFE A+ — Alert Domain Service
 * Encapsulates teacher alert persistence and querying logic.
 */

import { SupabaseClient } from '@supabase/supabase-js';

export interface CreateTeacherAlertInput {
  userId: string;
  title: string;
  message: string;
  severity?: string;
  dedupeKey?: string;
  alertType?: string;
  description?: string;
  recommendedAction?: string;
  courseId?: string | null;
  studentId?: string | null;
  evaluationId?: string | null;
  evaluationStudentId?: string | null;
  assessmentSubmissionId?: string | null;
  gradebookEntryId?: string | null;
  systemEventId?: string | null;
}

export interface AlertSummary {
  open: number;
  critical: number;
  warning: number;
  byType: Record<string, number>;
}

export interface GetAlertsFilters {
  status?: string;
  courseId?: string;
  evaluationId?: string;
  studentId?: string;
  alertType?: string;
}

export async function createTeacherAlert(
  supabase: SupabaseClient,
  input: CreateTeacherAlertInput
): Promise<{ alertId: string; status: 'created' | 'active' }> {
  const dedupeKey = input.dedupeKey || `teacher_alert:${input.userId}:${Date.now()}:${Math.random()}`;

  const { data: existing } = await supabase
    .from('alerts')
    .select('id, status')
    .eq('user_id', input.userId)
    .eq('dedupe_key', dedupeKey)
    .single();

  if (existing) {
    const status = (existing as { id: string; status: string }).status;
    if (status === 'open' || status === 'in_progress') {
      return { alertId: (existing as { id: string }).id, status: 'active' };
    }
    await supabase
      .from('alerts')
      .update({
        status: 'open',
        resolved_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', (existing as { id: string }).id)
      .eq('user_id', input.userId);
    return { alertId: (existing as { id: string }).id, status: 'created' };
  }

  const row: Record<string, unknown> = {
    user_id: input.userId,
    dedupe_key: dedupeKey,
    alert_type: input.alertType || 'teacher_notification',
    severity: input.severity || 'info',
    status: 'open',
    title: input.title,
    description: input.description ?? input.message ?? null,
    recommended_action: input.recommendedAction ?? null,
    course_id: input.courseId ?? null,
    student_id: input.studentId ?? null,
    evaluation_id: input.evaluationId ?? null,
    evaluation_student_id: input.evaluationStudentId ?? null,
    assessment_submission_id: input.assessmentSubmissionId ?? null,
    gradebook_entry_id: input.gradebookEntryId ?? null,
    system_event_id: input.systemEventId ?? null,
  };

  const { data, error } = await supabase
    .from('alerts')
    .insert(row)
    .select('id')
    .single();

  if (error) {
    if (error.message.includes('duplicate key') || (error as { code?: string }).code === '23505') {
      const { data: winning } = await supabase
        .from('alerts')
        .select('id')
        .eq('user_id', input.userId)
        .eq('dedupe_key', dedupeKey)
        .single();
      const winningId = (winning as { id: string } | null)?.id;
      if (winningId) {
        return { alertId: winningId, status: 'created' };
      }
    }
    throw new Error(error.message);
  }

  const alertId = (data as { id: string } | null)?.id || (existing as { id: string } | null)?.id;
  if (!alertId) {
    throw new Error("Failed to create or retrieve alert: No alert ID resolved");
  }
  return { alertId, status: 'created' };
}

export async function getAlertsService(
  supabase: SupabaseClient,
  userId: string,
  filters?: GetAlertsFilters
) {
  let query = supabase
    .from('alerts')
    .select(
      'id, alert_type, severity, status, title, description, recommended_action, dedupe_key, metadata, resolved_at, created_at, updated_at, course_id, student_id, evaluation_id, evaluation_student_id, assessment_submission_id, gradebook_entry_id, courses:course_id(id, name), students:student_id(id, first_name, last_name), evaluations:evaluation_id(id, title)'
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (filters?.status) query = query.eq('status', filters.status);
  if (filters?.courseId) query = query.eq('course_id', filters.courseId);
  if (filters?.evaluationId) query = query.eq('evaluation_id', filters.evaluationId);
  if (filters?.studentId) query = query.eq('student_id', filters.studentId);
  if (filters?.alertType) query = query.eq('alert_type', filters.alertType);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function updateAlertStatusService(
  supabase: SupabaseClient,
  userId: string,
  alertId: string,
  status: string
) {
  const updates: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
  };

  if (status === 'resolved' || status === 'dismissed') {
    updates.resolved_at = new Date().toISOString();
  }

  const { error } = await supabase
    .from('alerts')
    .update(updates)
    .eq('id', alertId)
    .eq('user_id', userId);

  if (error) throw new Error(error.message);
  return { success: true };
}

export async function getAlertSummaryService(
  supabase: SupabaseClient,
  userId: string
): Promise<AlertSummary> {
  const { data, error } = await supabase
    .from('alerts')
    .select('alert_type, severity, status')
    .eq('user_id', userId);

  if (error) throw new Error(error.message);

  const rows = (data ?? []) as Array<{ alert_type: string; severity: string; status: string }>;
  const open = rows.filter((r) => r.status === 'open').length;
  const critical = rows.filter((r) => r.severity === 'critical' && r.status === 'open').length;
  const warning = rows.filter((r) => r.severity === 'warning' && r.status === 'open').length;

  const byType: Record<string, number> = {};
  for (const r of rows.filter((r) => r.status === 'open')) {
    byType[r.alert_type] = (byType[r.alert_type] ?? 0) + 1;
  }

  return { open, critical, warning, byType };
}
