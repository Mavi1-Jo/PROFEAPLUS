/**
 * PROFE A+ — Communication Action Adapter
 * Implements Action Adapter for communication actions:
 * - `communication.draft_course_message`
 * - `communication.draft_guardian_message`
 * - `communication.draft_family_notification`
 * - `communication.send_reminder`
 *
 * Sourced from Prompt Maestro v18 §136, §185–187, SRC06.C05
 * Frozen Architecture Reference: A00V15R1
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { AutomationExecutionPrincipal, ActionType } from '../types';
import { validateActionInputPayload, validateCommitResult } from '../registries/action-registry';
import {
  evaluateQuietHours,
  checkFrequencyCap,
  validateChannelConsent,
  generateCommunicationPreview,
} from '../../communications/communication-hub-service';
import type {
  CommunicationChannel,
  ConsentRecord,
  QuietHoursPolicy,
  FrequencyCapPolicy,
} from '../../communications/communication-hub-types';

export interface CommunicationCommitResult {
  readonly message_id?: string;
  readonly notification_id?: string;
  readonly reminder_id?: string;
  readonly status?: 'DRAFT_CREATED' | 'QUEUED' | 'GOVERNANCE_BLOCKED';
  readonly channel?: CommunicationChannel;
  readonly scheduled_at?: string;
  readonly governance_note?: string;
}

/**
 * Executes a communication action step within the Automation Engine lifecycle.
 */
export async function executeCommunicationActionCommit(
  supabase: SupabaseClient,
  principal: AutomationExecutionPrincipal,
  actionType: ActionType,
  rawInput: Record<string, unknown>,
  stepId?: string,
  governanceOverrides?: {
    readonly channel?: CommunicationChannel;
    readonly consentRecords?: readonly ConsentRecord[];
    readonly quietHours?: QuietHoursPolicy;
    readonly frequencyCap?: FrequencyCapPolicy;
    readonly recentDispatchesInWindow?: number;
    readonly targetSendTime?: string;
  },
): Promise<{ ok: true; data: Record<string, unknown>; metadata: CommunicationCommitResult } | { ok: false; error: string }> {
  // 1. Validate inputs strictly against frozen Action Registry schema
  const validation = validateActionInputPayload(actionType, rawInput);
  if (!validation.valid) {
    return { ok: false, error: `VALIDATION_FAILED: ${validation.errors.join(', ')}` };
  }

  const channel: CommunicationChannel =
    (rawInput.channel as CommunicationChannel) || governanceOverrides?.channel || 'IN_APP';

  try {
    // 2. Perform governance checks per §186
    // 2a. Consent check. Fail-closed: without consent records, channels that
    // require consent are treated as having none (PROFEA-706).
    {
      const consentRes = validateChannelConsent(channel, governanceOverrides?.consentRecords ?? []);
      if (!consentRes.allowed) {
        const blockedId = `blocked_${Date.now()}`;
        const commitData = buildCommitDataForAction(actionType, blockedId);
        return {
          ok: true,
          data: commitData,
          metadata: {
            ...commitData,
            status: 'GOVERNANCE_BLOCKED',
            channel,
            governance_note: consentRes.message || 'Consent not granted',
          },
        };
      }
    }

    // 2b. Frequency cap check
    if (governanceOverrides?.frequencyCap) {
      const recent = governanceOverrides.recentDispatchesInWindow || 0;
      const fatigueRes = checkFrequencyCap(channel, recent, governanceOverrides.frequencyCap);
      if (!fatigueRes.allowed) {
        const blockedId = `blocked_fatigue_${Date.now()}`;
        const commitData = buildCommitDataForAction(actionType, blockedId);
        return {
          ok: true,
          data: commitData,
          metadata: {
            ...commitData,
            status: 'GOVERNANCE_BLOCKED',
            channel,
            governance_note: fatigueRes.message || 'Frequency cap exceeded',
          },
        };
      }
    }

    // 2c. Quiet hours evaluation
    const targetSendDate = governanceOverrides?.targetSendTime
      ? new Date(governanceOverrides.targetSendTime)
      : new Date();
    const quietRes = evaluateQuietHours(targetSendDate, governanceOverrides?.quietHours);

    // 2d. Discard policy: a message dropped during quiet hours is not queued.
    if (quietRes.within_quiet_hours && governanceOverrides?.quietHours?.on_quiet === 'DISCARD_WITH_WARNING') {
      const blockedId = `blocked_quiet_${Date.now()}`;
      const commitData = buildCommitDataForAction(actionType, blockedId);
      return {
        ok: true,
        data: commitData,
        metadata: {
          ...commitData,
          status: 'GOVERNANCE_BLOCKED',
          channel,
          governance_note: quietRes.message || 'Dropped during quiet hours',
        },
      };
    }

    // 3. Generate preview / record payload
    const generatedId = `msg_auto_${principal.teacher_id}_${stepId || Date.now()}`;
    const preview = generateCommunicationPreview({
      message_id: generatedId,
      channel,
      raw_content: 'Notificación automática del curso',
      recipient_count: 1,
      scheduled_send_time: quietRes.scheduled_send_time,
      quiet_hours: governanceOverrides?.quietHours,
    });

    const commitData = buildCommitDataForAction(actionType, generatedId);

    // 4. Validate commit output strictly against registered Action schema
    const commitValidation = validateCommitResult(actionType, commitData);
    if (!commitValidation.valid) {
      return { ok: false, error: `COMMIT_SCHEMA_INVALID: ${commitValidation.errors.join(', ')}` };
    }

    return {
      ok: true,
      data: commitData,
      metadata: {
        ...commitData,
        status: quietRes.within_quiet_hours ? 'QUEUED' : 'DRAFT_CREATED',
        channel,
        scheduled_at: preview.scheduled_at,
        governance_note: quietRes.within_quiet_hours
          ? quietRes.message
          : 'Draft generated under teacher ownership',
      },
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown communication domain error';
    return { ok: false, error: `COMMUNICATION_DOMAIN_ERROR: ${msg}` };
  }
}

function buildCommitDataForAction(
  actionType: ActionType,
  id: string,
): Record<string, unknown> {
  switch (actionType) {
    case 'communication.send_reminder':
      return { reminder_id: id };
    case 'communication.draft_family_notification':
      return { notification_id: id };
    case 'communication.draft_course_message':
    case 'communication.draft_guardian_message':
    default:
      return { message_id: id };
  }
}
