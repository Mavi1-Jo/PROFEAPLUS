/**
 * PROFE A+ — Alert Action Adapter
 * Implements Action Adapter for `alert.create_teacher_alert`.
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { AutomationExecutionPrincipal } from '../types';
import { validateActionInputPayload, validateCommitResult } from '../registries/action-registry';
import { createTeacherAlert } from '../../domains/alerts/alerts-service';

export interface AlertActionInput {
  title: string;
  message: string;
  severity?: string;
}

export interface AlertCommitResult {
  alert_id: string;
}

export async function executeAlertActionCommit(
  supabase: SupabaseClient,
  principal: AutomationExecutionPrincipal,
  rawInput: Record<string, unknown>,
  stepId?: string
): Promise<{ ok: true; data: AlertCommitResult } | { ok: false; error: string }> {
  // 1. Validate inputs strictly against frozen Action Registry schema
  const validation = validateActionInputPayload('alert.create_teacher_alert', rawInput);
  if (!validation.valid) {
    return { ok: false, error: `VALIDATION_FAILED: ${validation.errors.join(', ')}` };
  }

  const input = rawInput as unknown as AlertActionInput;

  // 2. Execute domain service using teacher principal ownership
  try {
    const dedupeKey = stepId
      ? `auto_alert:${principal.teacher_id}:${stepId}`
      : `auto_alert:${principal.teacher_id}:${Date.now()}`;

    const res = await createTeacherAlert(supabase, {
      userId: principal.teacher_id,
      title: input.title,
      message: input.message,
      severity: input.severity || 'info',
      dedupeKey,
      alertType: 'automation_alert',
    });

    const commitData: AlertCommitResult = {
      alert_id: res.alertId,
    };

    // 3. Validate commit output against schema
    const commitValidation = validateCommitResult('alert.create_teacher_alert', commitData);
    if (!commitValidation.valid) {
      return { ok: false, error: `COMMIT_SCHEMA_INVALID: ${commitValidation.errors.join(', ')}` };
    }

    return { ok: true, data: commitData };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown alert domain error';
    return { ok: false, error: `ALERT_DOMAIN_ERROR: ${msg}` };
  }
}
