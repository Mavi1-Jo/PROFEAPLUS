/**
 * PROFE A+ — Transactional Outbox & Dispatcher Abstraction
 * Frozen Architecture Reference: A00V15R1
 */

import { AutomationOutboxRecord } from '../types';

export const DEFAULT_LEASE_DURATION_MS = 60000; // 1 minute
export const DEFAULT_MAX_ATTEMPTS = 5;

export interface OutboxClaimResult {
  event: AutomationOutboxRecord;
  lease_token: string;
}

export function isEventClaimable(
  event: AutomationOutboxRecord,
  now: Date = new Date()
): boolean {
  if (event.status === 'DELIVERED' || event.status === 'DEAD_LETTER') {
    return false;
  }

  // If pending and ready for next attempt
  if (event.status === 'PENDING') {
    const nextAttempt = event.next_attempt_at ? new Date(event.next_attempt_at) : new Date(0);
    return now >= nextAttempt;
  }

  // If processing but lease expired
  if (event.status === 'PROCESSING') {
    if (!event.lease_expires_at) return true;
    return now > new Date(event.lease_expires_at);
  }

  return false;
}

export function claimOutboxEvent(
  event: AutomationOutboxRecord,
  workerId: string,
  leaseDurationMs: number = DEFAULT_LEASE_DURATION_MS,
  now: Date = new Date()
): OutboxClaimResult {
  if (!workerId || !workerId.trim()) {
    throw new Error('MANDATORY_WORKER_ID: workerId is required to claim outbox event.');
  }

  if (!isEventClaimable(event, now)) {
    throw new Error(`EVENT_NOT_CLAIMABLE: Event '${event.event_id}' cannot be claimed (status: ${event.status}).`);
  }

  const leased_at = now.toISOString();
  const lease_expires_at = new Date(now.getTime() + leaseDurationMs).toISOString();
  const attempt_count = (event.attempt_count || 0) + 1;
  const nonce = Math.random().toString(36).substring(2, 10);
  const lease_token = `${workerId}:${now.getTime()}:${nonce}`;

  const updatedEvent: AutomationOutboxRecord = {
    ...event,
    status: 'PROCESSING',
    attempt_count,
    leased_at,
    leased_by: workerId,
    lease_expires_at,
    lease_token,
    updated_at: now.toISOString(),
  };

  return {
    event: updatedEvent,
    lease_token,
  };
}

export function completeOutboxEvent(
  event: AutomationOutboxRecord,
  leaseToken: string,
  now: Date = new Date()
): AutomationOutboxRecord {
  if (!leaseToken || typeof leaseToken !== 'string' || !leaseToken.trim()) {
    throw new Error('MANDATORY_LEASE_IDENTITY: leaseToken is required to complete outbox event.');
  }

  // Validate that current lease has not expired or been superseded
  if (event.status !== 'PROCESSING') {
    throw new Error(`STALE_LEASE_REJECTED: Event '${event.event_id}' is not in PROCESSING state (status: ${event.status}).`);
  }

  const tokenWorkerId = leaseToken.split(':')[0];
  if (event.leased_by !== tokenWorkerId) {
    throw new Error(`STALE_LEASE_REJECTED: Worker '${tokenWorkerId}' does not hold active lease on event '${event.event_id}'.`);
  }

  if (!event.lease_token || event.lease_token !== leaseToken) {
    throw new Error(`STALE_LEASE_REJECTED: Lease token '${leaseToken}' does not match active lease '${event.lease_token}'.`);
  }

  return {
    ...event,
    status: 'DELIVERED',
    lease_expires_at: null,
    leased_by: null,
    lease_token: null,
    updated_at: now.toISOString(),
  };
}

export function failOutboxEvent(
  event: AutomationOutboxRecord,
  leaseToken: string,
  maxAttempts: number = DEFAULT_MAX_ATTEMPTS,
  backoffMs: number = 5000,
  now: Date = new Date()
): AutomationOutboxRecord {
  if (!leaseToken || typeof leaseToken !== 'string' || !leaseToken.trim()) {
    throw new Error('MANDATORY_LEASE_IDENTITY: leaseToken is required to fail outbox event.');
  }

  // Validate lease ownership before allowing state mutation
  if (event.status !== 'PROCESSING') {
    throw new Error(`STALE_LEASE_REJECTED: Event '${event.event_id}' is not in PROCESSING state (status: ${event.status}).`);
  }

  const tokenWorkerId = leaseToken.split(':')[0];
  if (event.leased_by !== tokenWorkerId) {
    throw new Error(`STALE_LEASE_REJECTED: Worker '${tokenWorkerId}' does not hold active lease on event '${event.event_id}'.`);
  }

  if (!event.lease_token || event.lease_token !== leaseToken) {
    throw new Error(`STALE_LEASE_REJECTED: Lease token '${leaseToken}' does not match active lease '${event.lease_token}'.`);
  }

  const attempts = event.attempt_count || 1;
  const isDeadLetter = attempts >= maxAttempts;
  const nextAttemptAt = new Date(now.getTime() + backoffMs * attempts).toISOString();

  return {
    ...event,
    status: isDeadLetter ? 'DEAD_LETTER' : 'PENDING',
    lease_expires_at: null,
    leased_by: null,
    lease_token: null,
    next_attempt_at: isDeadLetter ? event.next_attempt_at : nextAttemptAt,
    updated_at: now.toISOString(),
  };
}

/**
 * PostgreSQL Outbox Atomic Operations SQL generator
 */
export const OUTBOX_SQL_PRIMITIVES = {
  claimQuery: `
    SELECT * FROM public.claim_automation_outbox_event($1, $2);
  `,
  completeQuery: `
    SELECT public.complete_automation_outbox_event($1, $2, $3);
  `,
  failQuery: `
    SELECT public.fail_automation_outbox_event($1, $2, $3, $4, $5);
  `,
};
