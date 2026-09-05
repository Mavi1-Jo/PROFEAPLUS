import { describe, it, expect } from 'vitest';
import { buildStructuralIdempotencyKey } from '@/lib/automation/idempotency/idempotency-manager';
import {
  validateCausalityAndDepth,
  detectCycleInCausationChain,
  DEFAULT_MAX_AUTOMATION_DEPTH,
} from '@/lib/automation/causality/cycle-detector';
import { validateRuntimeTrigger } from '@/lib/automation/engine/trigger-validator';
import { validateEventEnvelope } from '@/lib/automation/engine/event-envelope-validator';
import {
  isEventClaimable,
  claimOutboxEvent,
  completeOutboxEvent,
} from '@/lib/automation/outbox/outbox-manager';
import { Trigger } from '@/lib/automation/types';

describe('Automation Engine V1: Idempotency & Causality Safety (Unit & Negative)', () => {
  it('constructs deterministic structural idempotency key for DOMAIN_EVENT without timestamps', () => {
    const trigger: Trigger = {
      trigger_type: 'DOMAIN_EVENT',
      event_type: 'assessment.graded',
    };

    const key1 = buildStructuralIdempotencyKey('ver_123', trigger, { event_id: 'evt_999' });
    const key2 = buildStructuralIdempotencyKey('ver_123', trigger, { event_id: 'evt_999' });

    expect(key1).toBe('event:ver_123:assessment.graded:evt_999');
    expect(key1).toBe(key2);
  });

  it('constructs deterministic structural idempotency key for SCHEDULE and MANUAL', () => {
    const schedTrigger: Trigger = {
      trigger_type: 'SCHEDULE',
      schedule_policy: {
        expression: '0 8 * * 1',
        timezone: 'America/Santiago',
        dst_semantics: 'WALL_CLOCK_TIME',
        missed_run_policy: 'SKIP_MISSED_RUNS',
        overlap_policy: 'DISCARD_NEW',
        occurrence_identity_strategy: 'SCHEDULED_TIME_BUCKET',
      },
    };

    const manualTrigger: Trigger = {
      trigger_type: 'MANUAL',
      manual_request_id: '11111111-1111-4111-8111-111111111111',
    };

    const schedKey = buildStructuralIdempotencyKey('ver_123', schedTrigger, {
      scheduled_occurrence_id: '2026-09-08_08:00',
    });
    const manualKey = buildStructuralIdempotencyKey('ver_123', manualTrigger);

    expect(schedKey).toBe('schedule:ver_123:2026-09-08_08:00');
    expect(manualKey).toBe('manual:ver_123:11111111-1111-4111-8111-111111111111');
  });

  it('detects cycles in causation chain and recursion depth ceilings', () => {
    // 1. Direct cycle
    const currentExec = 'exec_A';
    const chain = ['exec_Root', 'exec_B', 'exec_A'];
    expect(detectCycleInCausationChain(currentExec, chain)).toBe(true);

    // 2. No cycle
    const validChain = ['exec_Root', 'exec_B', 'exec_C'];
    expect(detectCycleInCausationChain(currentExec, validChain)).toBe(false);

    // 3. Depth ceiling enforcement
    expect(() =>
      validateCausalityAndDepth({
        correlation_id: 'corr_1',
        automation_depth: DEFAULT_MAX_AUTOMATION_DEPTH + 1,
      })
    ).toThrow(/RECURSION_DEPTH_EXCEEDED/);

    expect(() =>
      validateCausalityAndDepth({
        correlation_id: '',
        automation_depth: 1,
      })
    ).toThrow(/INVALID_CAUSALITY/);
  });

  it('validates runtime trigger structure and rejects arbitrary code or unknown event types', () => {
    // 1. Valid DOMAIN_EVENT
    expect(() =>
      validateRuntimeTrigger({
        trigger_type: 'DOMAIN_EVENT',
        event_type: 'assessment.graded',
      })
    ).not.toThrow();

    // 2. Unknown event_type
    expect(() =>
      validateRuntimeTrigger({
        trigger_type: 'DOMAIN_EVENT',
        event_type: 'unknown.malicious_event',
      })
    ).toThrow(/UNKNOWN_DOMAIN_EVENT_TYPE/);

    // 3. Forbidden extra property / injection
    expect(() =>
      validateRuntimeTrigger({
        trigger_type: 'DOMAIN_EVENT',
        event_type: 'assessment.graded',
        malicious_exec_code: 'process.exit(1)',
      })
    ).toThrow(/FORBIDDEN_TRIGGER_PROPERTY/);

    // 4. Invalid trigger discriminator
    expect(() =>
      validateRuntimeTrigger({
        trigger_type: 'CUSTOM_INJECTION',
      })
    ).toThrow(/UNKNOWN_TRIGGER_TYPE/);

    // 5. Invalid SCHEDULE structure
    expect(() =>
      validateRuntimeTrigger({
        trigger_type: 'SCHEDULE',
        schedule_policy: { expression: '' },
      })
    ).toThrow(/MISSING_SCHEDULE_POLICY_FIELD/);

    // 6. Invalid MANUAL structure (non-UUID)
    expect(() =>
      validateRuntimeTrigger({
        trigger_type: 'MANUAL',
        manual_request_id: 'not_a_uuid',
      })
    ).toThrow(/INVALID_MANUAL_REQUEST_ID_UUID/);
  });

  it('validates event envelope causality structure and ensures non-negative depth', () => {
    const validEnvelope = {
      event_id: '11111111-1111-4111-8111-111111111111',
      event_type: 'assessment.graded',
      event_version: '1.0.0',
      schema_version: '1.0.0',
      occurred_at: new Date().toISOString(),
      producer: 'eval_service',
      ownership_scope: 'school_1',
      aggregate_type: 'assessment',
      aggregate_id: 'ass_001',
      reference_ids: {},
      minimal_facts: {},
      causation_id: null,
      correlation_id: '22222222-2222-4222-8222-222222222222',
      origin_automation_execution_id: null,
      automation_depth: 0,
    };

    expect(() => validateEventEnvelope(validEnvelope)).not.toThrow();

    // Missing required field
    const incomplete = { ...validEnvelope };
    delete (incomplete as unknown as Record<string, unknown>).correlation_id;
    expect(() => validateEventEnvelope(incomplete)).toThrow(/MISSING_ENVELOPE_REQUIRED_FIELD/);

    // Negative depth
    const negativeDepth = { ...validEnvelope, automation_depth: -1 };
    expect(() => validateEventEnvelope(negativeDepth)).toThrow(/INVALID_ENVELOPE_AUTOMATION_DEPTH/);
  });

  it('manages outbox event lifecycle, atomic leasing, and stale lease rejection including same worker', () => {
    const event: import('@/lib/automation/types').AutomationOutboxRecord = {
      event_id: '11111111-1111-4111-8111-111111111111',
      event_type: 'assessment.graded',
      event_version: '1.0.0',
      schema_version: '1.0.0',
      occurred_at: new Date().toISOString(),
      producer: 'eval_service',
      actor: 'teacher_1',
      ownership_scope: 'school_1',
      teacher_id: 'teacher_1',
      aggregate_type: 'assessment',
      aggregate_id: 'ass_001',
      reference_ids: {},
      minimal_facts: {},
      metadata: {},
      causation_id: null,
      correlation_id: '22222222-2222-4222-8222-222222222222',
      origin_automation_execution_id: null,
      automation_depth: 0,
      status: 'PENDING',
      attempt_count: 0,
      next_attempt_at: new Date(0).toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const now = new Date('2026-09-04T12:00:00Z');

    // 1. Claim by Worker A
    expect(isEventClaimable(event, now)).toBe(true);
    const claimA = claimOutboxEvent(event, 'worker_A', 60000, now);
    expect(claimA.event.status).toBe('PROCESSING');
    expect(claimA.event.attempt_count).toBe(1);
    expect(claimA.event.leased_by).toBe('worker_A');
    expect(claimA.lease_token).toBeDefined();

    // 2. Worker B cannot claim same unexpired event
    const activeLeaseTime = new Date('2026-09-04T12:00:30Z'); // 30s later (within 60s lease)
    expect(isEventClaimable(claimA.event, activeLeaseTime)).toBe(false);
    expect(() => claimOutboxEvent(claimA.event, 'worker_B', 60000, activeLeaseTime)).toThrow(
      /EVENT_NOT_CLAIMABLE/
    );

    // 3. After lease expiration, Worker A (or Worker B) CAN reclaim with a NEW lease token
    const expiredTime = new Date('2026-09-04T12:01:05Z'); // 65s later
    expect(isEventClaimable(claimA.event, expiredTime)).toBe(true);
    const claimA2 = claimOutboxEvent(claimA.event, 'worker_A', 60000, expiredTime);
    expect(claimA2.event.attempt_count).toBe(2);
    expect(claimA2.lease_token).not.toBe(claimA.lease_token);

    // 4. Stale Worker A (using old lease_token from claim 1) CANNOT complete the event
    expect(() => completeOutboxEvent(claimA2.event, claimA.lease_token, expiredTime)).toThrow(
      /STALE_LEASE_REJECTED/
    );

    // 5. Active Worker A (using new lease_token) completes event successfully
    const completed = completeOutboxEvent(claimA2.event, claimA2.lease_token, expiredTime);
    expect(completed.status).toBe('DELIVERED');
    expect(isEventClaimable(completed, expiredTime)).toBe(false);
  });
});
