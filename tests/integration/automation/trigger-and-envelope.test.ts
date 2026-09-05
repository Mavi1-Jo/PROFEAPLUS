import { describe, it, expect } from 'vitest';
import { validateRuntimeTrigger } from '@/lib/automation/engine/trigger-validator';
import { validateEventEnvelope } from '@/lib/automation/engine/event-envelope-validator';

describe('Automation Engine V1: Exact Frozen Trigger & Envelope Contracts', () => {
  describe('Trigger Contract Validation', () => {
    it('accepts valid DOMAIN_EVENT trigger with known event type', () => {
      const trigger = validateRuntimeTrigger({
        trigger_type: 'DOMAIN_EVENT',
        event_type: 'assessment.graded',
      });
      expect(trigger.trigger_type).toBe('DOMAIN_EVENT');
    });

    it('rejects DOMAIN_EVENT trigger with unknown event type or extra properties', () => {
      expect(() =>
        validateRuntimeTrigger({
          trigger_type: 'DOMAIN_EVENT',
          event_type: 'custom.unknown_event',
        })
      ).toThrow(/UNKNOWN_DOMAIN_EVENT_TYPE/);

      expect(() =>
        validateRuntimeTrigger({
          trigger_type: 'DOMAIN_EVENT',
          event_type: 'assessment.graded',
          forbidden_prop: 'extra',
        })
      ).toThrow(/FORBIDDEN_TRIGGER_PROPERTY/);
    });

    it('accepts valid SCHEDULE trigger with all 6 frozen fields and exact enums', () => {
      const trigger = validateRuntimeTrigger({
        trigger_type: 'SCHEDULE',
        schedule_policy: {
          expression: '0 8 * * 1',
          timezone: 'America/Santiago',
          dst_semantics: 'WALL_CLOCK_TIME',
          missed_run_policy: 'SKIP_MISSED_RUNS',
          overlap_policy: 'DISCARD_NEW',
          occurrence_identity_strategy: 'SCHEDULED_TIME_BUCKET',
        },
      });
      expect(trigger.trigger_type).toBe('SCHEDULE');
    });

    it('rejects SCHEDULE trigger with missing field, extra field, or invalid enum', () => {
      // Missing field
      expect(() =>
        validateRuntimeTrigger({
          trigger_type: 'SCHEDULE',
          schedule_policy: {
            expression: '0 8 * * 1',
            timezone: 'America/Santiago',
            dst_semantics: 'WALL_CLOCK_TIME',
            missed_run_policy: 'SKIP_MISSED_RUNS',
            overlap_policy: 'DISCARD_NEW',
          },
        })
      ).toThrow(/MISSING_SCHEDULE_POLICY_FIELD/);

      // Extra property
      expect(() =>
        validateRuntimeTrigger({
          trigger_type: 'SCHEDULE',
          schedule_policy: {
            expression: '0 8 * * 1',
            timezone: 'America/Santiago',
            dst_semantics: 'WALL_CLOCK_TIME',
            missed_run_policy: 'SKIP_MISSED_RUNS',
            overlap_policy: 'DISCARD_NEW',
            occurrence_identity_strategy: 'SCHEDULED_TIME_BUCKET',
            unexpected: 123,
          },
        })
      ).toThrow(/FORBIDDEN_SCHEDULE_POLICY_PROPERTY/);

      // Invalid enum
      expect(() =>
        validateRuntimeTrigger({
          trigger_type: 'SCHEDULE',
          schedule_policy: {
            expression: '0 8 * * 1',
            timezone: 'America/Santiago',
            dst_semantics: 'INVALID_ENUM',
            missed_run_policy: 'SKIP_MISSED_RUNS',
            overlap_policy: 'DISCARD_NEW',
            occurrence_identity_strategy: 'SCHEDULED_TIME_BUCKET',
          },
        })
      ).toThrow(/INVALID_DST_SEMANTICS/);
    });

    it('accepts valid MANUAL trigger with UUID format and rejects non-UUID strings', () => {
      const valid = validateRuntimeTrigger({
        trigger_type: 'MANUAL',
        manual_request_id: '11111111-1111-4111-8111-111111111111',
      });
      expect(valid.trigger_type).toBe('MANUAL');

      // Non-UUID string rejection
      expect(() =>
        validateRuntimeTrigger({
          trigger_type: 'MANUAL',
          manual_request_id: 'not-a-uuid-string',
        })
      ).toThrow(/INVALID_MANUAL_REQUEST_ID_UUID/);
    });
  });

  describe('Event Envelope Exact 15-Field Structural Contract', () => {
    const validEnvelope = {
      event_id: '11111111-1111-4111-8111-111111111111',
      event_type: 'assessment.graded',
      event_version: '1.0.0',
      schema_version: '1.0.0',
      occurred_at: '2026-09-04T12:00:00.000Z',
      producer: 'service:grading',
      ownership_scope: 'school_1',
      aggregate_type: 'assessment',
      aggregate_id: '22222222-2222-4222-8222-222222222222',
      reference_ids: { student_id: '33333333-3333-4333-8333-333333333333' },
      minimal_facts: { score: 85 },
      causation_id: null,
      correlation_id: '44444444-4444-4444-8444-444444444444',
      origin_automation_execution_id: null,
      automation_depth: 0,
    };

    it('accepts valid frozen 15-field event envelope', () => {
      const validated = validateEventEnvelope(validEnvelope);
      expect(validated.event_id).toBe(validEnvelope.event_id);
    });

    it('rejects event envelope when required fields are missing', () => {
      const missingCausation = { ...validEnvelope };
      delete (missingCausation as unknown as Record<string, unknown>).causation_id;

      expect(() => validateEventEnvelope(missingCausation)).toThrow(
        /MISSING_ENVELOPE_REQUIRED_FIELD: Required field 'causation_id' is missing/
      );
    });

    it('rejects event envelope when additional non-frozen properties are present', () => {
      const withExtra = {
        ...validEnvelope,
        teacher_id: '55555555-5555-4555-8555-555555555555', // teacher_id is not part of frozen envelope schema
      };

      expect(() => validateEventEnvelope(withExtra)).toThrow(
        /FORBIDDEN_ENVELOPE_PROPERTY: Additional property 'teacher_id' is not allowed/
      );
    });

    it('rejects invalid UUID or non-integer automation depth in envelope', () => {
      expect(() =>
        validateEventEnvelope({
          ...validEnvelope,
          event_id: 'invalid-uuid',
        })
      ).toThrow(/INVALID_ENVELOPE_EVENT_ID/);

      expect(() =>
        validateEventEnvelope({
          ...validEnvelope,
          automation_depth: -1,
        })
      ).toThrow(/INVALID_ENVELOPE_AUTOMATION_DEPTH/);
    });
  });
});
