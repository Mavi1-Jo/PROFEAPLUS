/**
 * PROFE A+ — Grading Domain Service
 * Encapsulates grading business mutations and atomic outbox coordination.
 */

import { SupabaseClient } from '@supabase/supabase-js';

export interface ApproveAndSyncGradingInput {
  gradingRecordId: string;
  approvedScore: number;
}

export interface ApproveAndSyncGradingOutput {
  grading_record_id: string;
  assessment_submission_id: string;
  evaluation_student_id: string;
  gradebook_entry_id: string;
  status: string;
  grade_numeric: number;
}

export type GradingErrorCode =
  | 'DATABASE_ERROR'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'CONFLICT';

export async function approveAndSyncGradingService(
  supabase: SupabaseClient,
  input: ApproveAndSyncGradingInput
): Promise<{ ok: true; data: ApproveAndSyncGradingOutput } | { ok: false; error: { code: GradingErrorCode; message: string } }> {
  try {
    const { data, error } = await supabase.rpc('approve_and_sync_grading', {
      p_grading_record_id: input.gradingRecordId,
      p_approved_score: input.approvedScore,
    });

    if (error) {
      let code: GradingErrorCode = 'DATABASE_ERROR';
      const msg = error.message || '';
      if (msg.includes('Unauthorized')) code = 'UNAUTHENTICATED';
      else if (msg.includes('Forbidden')) code = 'FORBIDDEN';
      else if (msg.includes('Record not found') || msg.includes('not found')) code = 'NOT_FOUND';
      else if (msg.includes('Score exceeds') || msg.includes('Cannot approve without')) code = 'VALIDATION_ERROR';

      return { ok: false, error: { code, message: msg } };
    }

    return { ok: true, data: data as ApproveAndSyncGradingOutput };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error during approveAndSyncGrading';
    return { ok: false, error: { code: 'DATABASE_ERROR', message: msg } };
  }
}
