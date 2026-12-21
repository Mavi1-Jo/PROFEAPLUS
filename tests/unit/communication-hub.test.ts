/**
 * PROFE A+ — Communication Hub Governance & Adapter Unit Tests
 * Tests runtime capabilities:
 * - Channel capabilities resolution
 * - Consent verification
 * - Quiet hours calculation & non-intrusive scheduling
 * - Fatigue / frequency caps
 * - Preview generation
 * - Communication Action Adapter execution
 */

import { describe, it, expect } from 'vitest';
import {
  getChannelCapabilities,
  validateChannelConsent,
  evaluateQuietHours,
  checkFrequencyCap,
  generateCommunicationPreview,
  createInitialDeliveryRecord,
} from '../../src/lib/communications/communication-hub-service';
import { executeCommunicationActionCommit } from '../../src/lib/automation/adapters/communication-adapter';
import type {
  ConsentRecord,
  QuietHoursPolicy,
  FrequencyCapPolicy,
} from '../../src/lib/communications/communication-hub-types';
import type { AutomationExecutionPrincipal } from '../../src/lib/automation/types';

describe('Communication Hub Governance Service', () => {
  describe('Channel Capabilities', () => {
    it('should resolve IN_APP capabilities with no external side effects and no consent required', () => {
      const caps = getChannelCapabilities('IN_APP');
      expect(caps.channel).toBe('IN_APP');
      expect(caps.requires_consent).toBe(false);
      expect(caps.external_side_effect).toBe(false);
      expect(caps.supports_rich_content).toBe(true);
    });

    it('should resolve WHATSAPP capabilities with external side effect and consent required', () => {
      const caps = getChannelCapabilities('WHATSAPP');
      expect(caps.channel).toBe('WHATSAPP');
      expect(caps.requires_consent).toBe(true);
      expect(caps.external_side_effect).toBe(true);
      expect(caps.requires_institutional_config).toBe(true);
    });
  });

  describe('Consent Validation', () => {
    it('should automatically allow IN_APP without consent record', () => {
      const result = validateChannelConsent('IN_APP', []);
      expect(result.allowed).toBe(true);
    });

    it('should block WHATSAPP when no consent is on file', () => {
      const result = validateChannelConsent('WHATSAPP', []);
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('CONSENT_NOT_GRANTED');
    });

    it('should allow WHATSAPP when GRANTED consent is on file', () => {
      const consentRecords: ConsentRecord[] = [
        {
          recipient_id: 'rec_1',
          channel: 'WHATSAPP',
          status: 'GRANTED',
          granted_at: new Date().toISOString(),
          consent_scope: 'ALL_COMMUNICATIONS',
        },
      ];
      const result = validateChannelConsent('WHATSAPP', consentRecords);
      expect(result.allowed).toBe(true);
    });

    it('should block WHATSAPP when status is REVOKED or DENIED', () => {
      const consentRecords: ConsentRecord[] = [
        {
          recipient_id: 'rec_1',
          channel: 'WHATSAPP',
          status: 'REVOKED',
          revoked_at: new Date().toISOString(),
          consent_scope: 'ALL_COMMUNICATIONS',
        },
      ];
      const result = validateChannelConsent('WHATSAPP', consentRecords);
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('CONSENT_REVOKED');
    });
  });

  describe('Quiet Hours Enforcement', () => {
    const policy: QuietHoursPolicy = {
      enabled: true,
      quiet_start: '22:00',
      quiet_end: '07:00',
      timezone: 'America/Santiago',
      applicable_days: [0, 1, 2, 3, 4, 5, 6],
      on_quiet: 'QUEUE_UNTIL_OPEN',
    };

    it('should allow dispatch during daytime hours', () => {
      const daytime = new Date('2026-09-20T14:00:00Z');
      const result = evaluateQuietHours(daytime, policy);
      expect(result.within_quiet_hours).toBe(false);
      expect(result.scheduled_send_time).toBe(daytime.toISOString());
    });

    it('should detect overnight quiet hours and reschedule to quiet_end', () => {
      // 02:00Z = 23:00 en Santiago (UTC-3, horario de verano desde sept 2026)
      const lateNight = new Date('2026-09-21T02:00:00Z');
      const result = evaluateQuietHours(lateNight, policy);
      expect(result.within_quiet_hours).toBe(true);
      expect(result.block_reason).toBe('QUIET_HOURS_ACTIVE');
      const rescheduled = new Date(result.scheduled_send_time);
      // 07:00 Santiago = 10:00Z
      expect(rescheduled.getUTCHours()).toBe(10);
      expect(rescheduled.getUTCMinutes()).toBe(0);
    });

    it('should bypass quiet hours check when policy is disabled', () => {
      const disabledPolicy: QuietHoursPolicy = {
        ...policy,
        enabled: false,
      };
      const lateNight = new Date('2026-09-20T23:30:00Z');
      const result = evaluateQuietHours(lateNight, disabledPolicy);
      expect(result.within_quiet_hours).toBe(false);
    });
  });

  describe('Frequency Cap / Fatigue Enforcement', () => {
    const capPolicy: FrequencyCapPolicy = {
      enabled: true,
      max_per_window: 5,
      window_hours: 24,
      on_cap_exceeded: 'QUEUE_AND_WARN',
      channel_overrides: {
        WHATSAPP: {
          max_per_window: 2,
          window_hours: 24,
        },
      },
    };

    it('should allow message when below global cap', () => {
      const result = checkFrequencyCap('EMAIL', 3, capPolicy);
      expect(result.allowed).toBe(true);
      expect(result.max_allowed).toBe(5);
    });

    it('should enforce channel override cap for WHATSAPP', () => {
      const result = checkFrequencyCap('WHATSAPP', 2, capPolicy);
      expect(result.allowed).toBe(false);
      expect(result.max_allowed).toBe(2);
      expect(result.block_reason).toBe('FREQUENCY_CAP_EXCEEDED');
    });
  });

  describe('Preview & Traceability Records', () => {
    it('should generate preview packet with correct metadata', () => {
      const preview = generateCommunicationPreview({
        message_id: 'msg_100',
        channel: 'EMAIL',
        raw_content: 'Estimada familia, prueba de ciencias programada.',
        recipient_count: 28,
        attachments: ['https://storage.profea.cl/guia.pdf'],
      });

      expect(preview.preview_id).toBe('prev_msg_100');
      expect(preview.channel).toBe('EMAIL');
      expect(preview.recipient_count).toBe(28);
      expect(preview.attachments.length).toBe(1);
      expect(preview.channel_capabilities.supports_secure_links).toBe(true);
    });

    it('should create initial delivery record with DRAFT status', () => {
      const delivery = createInitialDeliveryRecord({
        delivery_id: 'del_100',
        message_id: 'msg_100',
        channel: 'IN_APP',
        recipient_id: 'user_1',
        recipient_type: 'STUDENT',
      });

      expect(delivery.delivery_id).toBe('del_100');
      expect(delivery.current_status).toBe('DRAFT');
      expect(delivery.attempts.length).toBe(1);
    });
  });

  describe('Communication Action Adapter', () => {
    const mockPrincipal: AutomationExecutionPrincipal = {
      ownership_scope: 'teacher:usr_teacher_1',
      teacher_id: 'usr_teacher_1',
      definition_id: 'def_1',
      definition_version_id: 'ver_1',
      execution_id: 'exec_1',
      trigger_source: 'test_prep.created',
      authorization_policy_version: '1.0.0',
    };

    const mockSupabase = {} as unknown as Parameters<typeof executeCommunicationActionCommit>[0];

    it('should execute draft_course_message commit successfully', async () => {
      const rawInput = {
        course_id: 'course_123',
        template_id: 'MF01',
        channel: 'IN_APP',
      };

      const res = await executeCommunicationActionCommit(
        mockSupabase,
        mockPrincipal,
        'communication.draft_course_message',
        rawInput,
        'step_1',
      );

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.metadata.status).toBe('DRAFT_CREATED');
        expect(res.metadata.channel).toBe('IN_APP');
        expect(res.data.message_id).toContain('msg_auto_usr_teacher_1');
      }
    });

    it('should report governance block if consent is missing for WHATSAPP', async () => {
      const rawInput = {
        course_id: 'course_123',
        template_id: 'MF01',
        channel: 'WHATSAPP',
      };

      const res = await executeCommunicationActionCommit(
        mockSupabase,
        mockPrincipal,
        'communication.draft_course_message',
        rawInput,
        'step_2',
        {
          consentRecords: [], // No consent
        },
      );

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.metadata.status).toBe('GOVERNANCE_BLOCKED');
        expect(res.metadata.governance_note).toContain('No active consent');
      }
    });

    it('should queue message if quiet hours are active', async () => {
      const rawInput = {
        course_id: 'course_123',
        template_id: 'MF01',
        channel: 'IN_APP',
      };

      const res = await executeCommunicationActionCommit(
        mockSupabase,
        mockPrincipal,
        'communication.draft_course_message',
        rawInput,
        'step_3',
        {
          targetSendTime: '2026-09-21T02:00:00Z',
          quietHours: {
            enabled: true,
            quiet_start: '22:00',
            quiet_end: '07:00',
            timezone: 'America/Santiago',
            applicable_days: [0, 1, 2, 3, 4, 5, 6],
            on_quiet: 'QUEUE_UNTIL_OPEN',
          },
        },
      );

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.metadata.status).toBe('QUEUED');
        expect(res.metadata.governance_note).toContain('quiet hours active');
      }
    });
  });
});
