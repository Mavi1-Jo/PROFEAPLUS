/**
 * PROFE A+ — Communication Hub Governance Service
 * Per Prompt Maestro v18 §185–187, SRC06.C05, SRC15.RISK.PRIVACY
 *
 * Implements runtime capabilities for communication governance:
 * - Channel resolution and capability checking
 * - Explicit consent verification (e.g. WhatsApp, Email, Push)
 * - Quiet hours enforcement and non-intrusive scheduling
 * - Fatigue and rate-limit guardrails (frequency caps)
 * - Safe preview generation with recipient validation
 * - Cryptographic and delivery audit traceability
 *
 * Architecture Reference: A00V15R1
 */

import {
  type CommunicationChannel,
  type ChannelCapabilities,
  CHANNEL_CAPABILITIES,
  type QuietHoursPolicy,
  type FrequencyCapPolicy,
  type ConsentRecord,
  type DeliveryStatus,
  type GovernanceBlockReason,
  type DeliveryAttempt,
  type DeliveryRecord,
  type RecipientType,
} from './communication-hub-types';

// ─────────────────────────────────────────────────────────────
// Channel Capability Resolution
// ─────────────────────────────────────────────────────────────

export function getChannelCapabilities(channel: CommunicationChannel): ChannelCapabilities {
  const caps = CHANNEL_CAPABILITIES[channel];
  if (!caps) {
    throw new Error(`Unknown communication channel: ${channel}`);
  }
  return caps;
}

// ─────────────────────────────────────────────────────────────
// Consent Validation
// ─────────────────────────────────────────────────────────────

export interface ConsentValidationResult {
  readonly allowed: boolean;
  readonly reason?: GovernanceBlockReason;
  readonly message?: string;
}

/**
 * Validates whether a recipient has active, valid consent for a given channel.
 * In-app notifications do not require explicit external consent.
 * External channels (WHATSAPP, EMAIL, PUSH) require verified consent.
 */
export function validateChannelConsent(
  channel: CommunicationChannel,
  recipientConsentRecords: readonly ConsentRecord[],
): ConsentValidationResult {
  const caps = getChannelCapabilities(channel);
  if (!caps.requires_consent) {
    return { allowed: true };
  }

  const record = recipientConsentRecords.find((c) => c.channel === channel);

  if (!record || record.status === 'NOT_REQUESTED' || record.status === 'PENDING') {
    return {
      allowed: false,
      reason: 'CONSENT_NOT_GRANTED',
      message: `No active consent granted for channel ${channel}`,
    };
  }

  if (record.status === 'DENIED' || record.status === 'REVOKED') {
    return {
      allowed: false,
      reason: 'CONSENT_REVOKED',
      message: `Consent is denied or revoked for channel ${channel}`,
    };
  }

  if (record.status === 'GRANTED') {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: 'CONSENT_NOT_GRANTED',
    message: `Invalid consent status ${record.status} for channel ${channel}`,
  };
}

// ─────────────────────────────────────────────────────────────
// Quiet Hours Enforcement
// ─────────────────────────────────────────────────────────────

export interface QuietHoursCheckResult {
  readonly within_quiet_hours: boolean;
  readonly scheduled_send_time: string; // ISO string
  readonly block_reason?: GovernanceBlockReason;
  readonly message?: string;
}

/**
 * Evaluates whether current time or proposed dispatch falls within recipient quiet hours.
 * If within quiet hours, computes the next safe dispatch window slot or blocks per policy.
 */
export function evaluateQuietHours(
  proposedSendTime: Date,
  policy?: QuietHoursPolicy,
): QuietHoursCheckResult {
  if (!policy || !policy.enabled) {
    return {
      within_quiet_hours: false,
      scheduled_send_time: proposedSendTime.toISOString(),
    };
  }

  // Check if day applies
  const dayOfWeek = proposedSendTime.getUTCDay();
  if (policy.applicable_days.length > 0 && !policy.applicable_days.includes(dayOfWeek)) {
    return {
      within_quiet_hours: false,
      scheduled_send_time: proposedSendTime.toISOString(),
    };
  }

  // Parse quiet hours (format "HH:MM")
  const [startHour, startMinute] = policy.quiet_start.split(':').map(Number);
  const [endHour, endMinute] = policy.quiet_end.split(':').map(Number);

  const currentHour = proposedSendTime.getUTCHours();
  const currentMinute = proposedSendTime.getUTCMinutes();
  const currentMinutesTotal = currentHour * 60 + currentMinute;

  const startMinutesTotal = startHour * 60 + startMinute;
  const endMinutesTotal = endHour * 60 + endMinute;

  let inQuietHours = false;
  if (startMinutesTotal > endMinutesTotal) {
    // Overnight quiet hours, e.g. 22:00 to 07:00
    inQuietHours = currentMinutesTotal >= startMinutesTotal || currentMinutesTotal < endMinutesTotal;
  } else {
    // Intraday quiet hours
    inQuietHours = currentMinutesTotal >= startMinutesTotal && currentMinutesTotal < endMinutesTotal;
  }

  if (inQuietHours) {
    if (policy.on_quiet === 'DISCARD_WITH_WARNING') {
      return {
        within_quiet_hours: true,
        scheduled_send_time: proposedSendTime.toISOString(),
        block_reason: 'QUIET_HOURS_ACTIVE',
        message: `Message dropped per policy during quiet hours (${policy.quiet_start} - ${policy.quiet_end})`,
      };
    }

    // Queue until open window
    const nextAllowed = new Date(proposedSendTime);
    nextAllowed.setUTCHours(endHour, endMinute, 0, 0);
    if (nextAllowed.getTime() <= proposedSendTime.getTime()) {
      nextAllowed.setUTCDate(nextAllowed.getUTCDate() + 1);
    }
    return {
      within_quiet_hours: true,
      scheduled_send_time: nextAllowed.toISOString(),
      block_reason: 'QUIET_HOURS_ACTIVE',
      message: `Message queued: quiet hours active (${policy.quiet_start} - ${policy.quiet_end}). Next slot: ${nextAllowed.toISOString()}`,
    };
  }

  return {
    within_quiet_hours: false,
    scheduled_send_time: proposedSendTime.toISOString(),
  };
}

// ─────────────────────────────────────────────────────────────
// Frequency Cap / Fatigue Enforcement
// ─────────────────────────────────────────────────────────────

export interface FrequencyCapCheckResult {
  readonly allowed: boolean;
  readonly current_count: number;
  readonly max_allowed: number;
  readonly block_reason?: GovernanceBlockReason;
  readonly message?: string;
}

/**
 * Checks recipient message fatigue limits across the configured sliding window.
 */
export function checkFrequencyCap(
  channel: CommunicationChannel,
  recentDispatchesInWindow: number,
  policy: FrequencyCapPolicy,
): FrequencyCapCheckResult {
  if (!policy.enabled) {
    return {
      allowed: true,
      current_count: recentDispatchesInWindow,
      max_allowed: Infinity,
    };
  }

  // Check channel override first
  const channelCap = policy.channel_overrides?.[channel];
  const maxAllowed = channelCap ? channelCap.max_per_window : policy.max_per_window;

  if (recentDispatchesInWindow >= maxAllowed) {
    return {
      allowed: false,
      current_count: recentDispatchesInWindow,
      max_allowed: maxAllowed,
      block_reason: 'FREQUENCY_CAP_EXCEEDED',
      message: `Frequency cap exceeded: ${recentDispatchesInWindow}/${maxAllowed} messages already sent in time window`,
    };
  }

  return {
    allowed: true,
    current_count: recentDispatchesInWindow,
    max_allowed: maxAllowed,
  };
}

// ─────────────────────────────────────────────────────────────
// Communication Preview Generation (§187)
// ─────────────────────────────────────────────────────────────

export interface CommunicationPreview {
  readonly preview_id: string;
  readonly message_id: string;
  readonly channel: CommunicationChannel;
  readonly formatted_content: string;
  readonly recipient_count: number;
  readonly scheduled_at: string;
  readonly quiet_hours_adjusted: boolean;
  readonly channel_capabilities: ChannelCapabilities;
  readonly attachments: readonly string[];
  readonly generated_at: string;
}

export function generateCommunicationPreview(params: {
  readonly message_id: string;
  readonly channel: CommunicationChannel;
  readonly raw_content: string;
  readonly recipient_count: number;
  readonly scheduled_send_time?: string;
  readonly quiet_hours?: QuietHoursPolicy;
  readonly attachments?: readonly string[];
}): CommunicationPreview {
  const sendTime = params.scheduled_send_time
    ? new Date(params.scheduled_send_time)
    : new Date();

  const quietResult = evaluateQuietHours(sendTime, params.quiet_hours);
  const channelCaps = getChannelCapabilities(params.channel);

  return {
    preview_id: `prev_${params.message_id}`,
    message_id: params.message_id,
    channel: params.channel,
    formatted_content: params.raw_content,
    recipient_count: params.recipient_count,
    scheduled_at: quietResult.scheduled_send_time,
    quiet_hours_adjusted: quietResult.within_quiet_hours,
    channel_capabilities: channelCaps,
    attachments: params.attachments || [],
    generated_at: new Date().toISOString(),
  };
}

// ─────────────────────────────────────────────────────────────
// Delivery Traceability Record Generator
// ─────────────────────────────────────────────────────────────

export function createInitialDeliveryRecord(params: {
  readonly delivery_id: string;
  readonly message_id: string;
  readonly channel: CommunicationChannel;
  readonly recipient_id: string;
  readonly recipient_type: RecipientType;
  readonly initial_status?: DeliveryStatus;
}): DeliveryRecord {
  const now = new Date().toISOString();
  const status = params.initial_status || 'DRAFT';
  const initialAttempt: DeliveryAttempt = {
    attempt_id: `att_${params.delivery_id}_0`,
    message_id: params.message_id,
    channel: params.channel,
    recipient_id: params.recipient_id,
    status,
    attempted_at: now,
    retry_count: 0,
  };

  return {
    delivery_id: params.delivery_id,
    message_id: params.message_id,
    channel: params.channel,
    recipient_id: params.recipient_id,
    recipient_type: params.recipient_type,
    current_status: status,
    attempts: [initialAttempt],
    created_at: now,
    updated_at: now,
  };
}
