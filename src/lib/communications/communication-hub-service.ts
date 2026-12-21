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
interface ZonedParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  readonly dayOfWeek: number;
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Wall-clock parts of an instant in an IANA timezone. Falls back to UTC if the zone is invalid. */
function getZonedParts(date: Date, timeZone: string | undefined): ZonedParts {
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || 'UTC',
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      weekday: 'short',
    });
  } catch {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      weekday: 'short',
    });
  }
  const map: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) map[part.type] = part.value;
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    second: Number(map.second),
    dayOfWeek: WEEKDAYS[map.weekday] ?? 0,
  };
}

/** Offset (ms) of the timezone from UTC at a given instant. */
function zoneOffsetMs(date: Date, timeZone: string | undefined): number {
  const p = getZonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** UTC instant for a local wall-clock time in the timezone (DST-aware, two-pass). */
function zonedWallTimeToUtc(
  year: number, month: number, day: number, hour: number, minute: number, timeZone: string | undefined,
): Date {
  const naive = Date.UTC(year, month - 1, day, hour, minute, 0);
  let guess = new Date(naive - zoneOffsetMs(new Date(naive), timeZone));
  guess = new Date(naive - zoneOffsetMs(guess, timeZone));
  return guess;
}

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

  // Quiet hours are expressed in the recipient/policy timezone, not UTC (PROFEA-706).
  const local = getZonedParts(proposedSendTime, policy.timezone);

  // Check if day applies (local day of week)
  if (policy.applicable_days.length > 0 && !policy.applicable_days.includes(local.dayOfWeek)) {
    return {
      within_quiet_hours: false,
      scheduled_send_time: proposedSendTime.toISOString(),
    };
  }

  // Parse quiet hours (format "HH:MM")
  const [startHour, startMinute] = policy.quiet_start.split(':').map(Number);
  const [endHour, endMinute] = policy.quiet_end.split(':').map(Number);

  const currentMinutesTotal = local.hour * 60 + local.minute;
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

    // Queue until the local quiet_end (today if still ahead, otherwise tomorrow)
    let nextAllowed = zonedWallTimeToUtc(local.year, local.month, local.day, endHour, endMinute, policy.timezone);
    if (nextAllowed.getTime() <= proposedSendTime.getTime()) {
      const tomorrow = new Date(Date.UTC(local.year, local.month - 1, local.day + 1));
      nextAllowed = zonedWallTimeToUtc(
        tomorrow.getUTCFullYear(), tomorrow.getUTCMonth() + 1, tomorrow.getUTCDate(), endHour, endMinute, policy.timezone,
      );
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
