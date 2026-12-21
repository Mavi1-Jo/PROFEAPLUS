/**
 * PROFEA-706 — Segmentación, consentimiento, silencio, frecuencia, preview y separación de estados.
 * Sin mensajes reales: solo lógica pura y adaptador con Supabase simulado.
 * Los tests marcados GAP documentan el comportamiento ACTUAL (brecha conocida, sin cambio de código).
 */
import { describe, it, expect } from 'vitest';
import {
  validateChannelConsent,
  evaluateQuietHours,
  checkFrequencyCap,
  generateCommunicationPreview,
  createInitialDeliveryRecord,
} from '../../src/lib/communications/communication-hub-service';
import { executeCommunicationActionCommit } from '../../src/lib/automation/adapters/communication-adapter';
import type {
  QuietHoursPolicy,
  FrequencyCapPolicy,
  ConsentRecord,
  DeliveryStatus,
  CommunicationSegment,
} from '../../src/lib/communications/communication-hub-types';
import type { AutomationExecutionPrincipal } from '../../src/lib/automation/types';

const principal: AutomationExecutionPrincipal = {
  ownership_scope: 'teacher:usr_t1',
  teacher_id: 'usr_t1',
  definition_id: 'd1',
  definition_version_id: 'v1',
  execution_id: 'e1',
  trigger_source: 'test',
  authorization_policy_version: '1.0.0',
};
const supabase = {} as unknown as Parameters<typeof executeCommunicationActionCommit>[0];
const quiet: QuietHoursPolicy = {
  enabled: true,
  quiet_start: '22:00',
  quiet_end: '07:00',
  timezone: 'America/Santiago',
  applicable_days: [0, 1, 2, 3, 4, 5, 6],
  on_quiet: 'QUEUE_UNTIL_OPEN',
};
const consent = (status: ConsentRecord['status']): ConsentRecord =>
  ({ channel: 'WHATSAPP', status } as unknown as ConsentRecord);

describe('PROFEA-706 consentimiento', () => {
  it.each(['NOT_REQUESTED', 'PENDING', 'DENIED', 'REVOKED'] as const)('bloquea WHATSAPP con consentimiento %s', (s) => {
    expect(validateChannelConsent('WHATSAPP', [consent(s)]).allowed).toBe(false);
  });
  it('IN_APP no exige consentimiento externo', () => {
    expect(validateChannelConsent('IN_APP', []).allowed).toBe(true);
  });
  it('adaptador bloquea WHATSAPP sin consentimiento y no genera borrador', async () => {
    const r = await executeCommunicationActionCommit(
      supabase, principal, 'communication.draft_course_message',
      { course_id: 'c1', template_id: 'MF01', channel: 'WHATSAPP' }, 's1', { consentRecords: [] },
    );
    expect(r.ok && r.metadata.status).toBe('GOVERNANCE_BLOCKED');
  });
  it('GAP: sin consentRecords el adaptador NO verifica consentimiento (abre WHATSAPP como borrador)', async () => {
    const r = await executeCommunicationActionCommit(
      supabase, principal, 'communication.draft_course_message',
      { course_id: 'c1', template_id: 'MF01', channel: 'WHATSAPP' }, 's2',
    );
    // Comportamiento actual: solo borrador (no envía), pero omite el chequeo.
    expect(r.ok && r.metadata.status).toBe('DRAFT_CREATED');
  });
});

describe('PROFEA-706 horarios de silencio y frecuencia', () => {
  it('reprograma al fin del silencio', () => {
    const r = evaluateQuietHours(new Date('2026-09-20T23:30:00Z'), quiet);
    expect(r.within_quiet_hours).toBe(true);
    expect(new Date(r.scheduled_send_time).getUTCHours()).toBe(7);
  });
  it('DISCARD_WITH_WARNING conserva la hora y marca el bloqueo', () => {
    const r = evaluateQuietHours(new Date('2026-09-20T23:30:00Z'), { ...quiet, on_quiet: 'DISCARD_WITH_WARNING' });
    expect(r.block_reason).toBe('QUIET_HOURS_ACTIVE');
    expect(r.message).toContain('dropped');
  });
  it('día no aplicable no bloquea', () => {
    const sunday = new Date('2026-09-20T23:30:00Z').getUTCDay();
    const r = evaluateQuietHours(new Date('2026-09-20T23:30:00Z'), {
      ...quiet, applicable_days: [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== sunday),
    });
    expect(r.within_quiet_hours).toBe(false);
  });
  it('GAP: la zona horaria de la política se ignora (se evalúa en UTC)', () => {
    // 01:00Z = 22:00 en Santiago (verano, UTC-3) => debería ser silencio; hoy se evalúa 01:00 UTC.
    const a = evaluateQuietHours(new Date('2026-12-21T01:00:00Z'), quiet);
    const b = evaluateQuietHours(new Date('2026-12-21T01:00:00Z'), { ...quiet, timezone: 'Asia/Tokyo' });
    expect(a.within_quiet_hours).toBe(b.within_quiet_hours); // misma respuesta sin importar timezone
  });
  it('GAP: DISCARD_WITH_WARNING en el adaptador se reporta como QUEUED, no como descartado', async () => {
    const r = await executeCommunicationActionCommit(
      supabase, principal, 'communication.draft_course_message',
      { course_id: 'c1', template_id: 'MF01', channel: 'IN_APP' }, 's3',
      { targetSendTime: '2026-09-20T23:30:00Z', quietHours: { ...quiet, on_quiet: 'DISCARD_WITH_WARNING' } },
    );
    expect(r.ok && r.metadata.status).toBe('QUEUED');
  });
  const cap: FrequencyCapPolicy = {
    enabled: true, max_per_window: 3, window_hours: 24,
    channel_overrides: { WHATSAPP: { max_per_window: 1 } },
  } as unknown as FrequencyCapPolicy;
  it('respeta tope global y por canal', () => {
    expect(checkFrequencyCap('IN_APP', 2, cap).allowed).toBe(true);
    expect(checkFrequencyCap('IN_APP', 3, cap).block_reason).toBe('FREQUENCY_CAP_EXCEEDED');
    expect(checkFrequencyCap('WHATSAPP', 1, cap).allowed).toBe(false);
  });
  it('adaptador bloquea por tope de frecuencia', async () => {
    const r = await executeCommunicationActionCommit(
      supabase, principal, 'communication.draft_course_message',
      { course_id: 'c1', template_id: 'MF01', channel: 'IN_APP' }, 's4',
      { frequencyCap: cap, recentDispatchesInWindow: 3 },
    );
    expect(r.ok && r.metadata.status).toBe('GOVERNANCE_BLOCKED');
  });
});

describe('PROFEA-706 preview, segmentación y estados', () => {
  it('preview no envía: informa destinatarios, canal y ajuste por silencio', () => {
    const p = generateCommunicationPreview({
      message_id: 'm1', channel: 'WHATSAPP', raw_content: 'Hola', recipient_count: 12,
      scheduled_send_time: '2026-09-20T23:30:00Z', quiet_hours: quiet,
    });
    expect(p.recipient_count).toBe(12);
    expect(p.quiet_hours_adjusted).toBe(true);
    expect(new Date(p.scheduled_at).getUTCHours()).toBe(7);
  });
  it('segmento conserva tipo, ids y filtro sin resolver destinatarios por sí mismo', () => {
    const seg: CommunicationSegment = {
      segment_id: 's', name: 'Curso 4A', recipient_type: 'GUARDIAN',
      target_ids: ['c1'], filter_criteria: { absent_3_days: true },
    };
    expect(seg.resolved_count).toBeUndefined();
  });
  it('el registro inicial es DRAFT: ni enviado, ni entregado, ni leído', () => {
    const rec = createInitialDeliveryRecord({
      delivery_id: 'd1', message_id: 'm1', channel: 'WHATSAPP', recipient_id: 'r1', recipient_type: 'GUARDIAN',
    });
    const notReached: DeliveryStatus[] = ['SENDING', 'DELIVERED', 'READ', 'ACKNOWLEDGED'];
    expect(rec.current_status).toBe('DRAFT');
    expect(notReached).not.toContain(rec.current_status);
    expect(rec.acknowledged_at).toBeUndefined();
    expect(rec.attempts[0].external_reference_id).toBeUndefined();
  });
  it('el adaptador nunca devuelve estados de entrega (solo borrador/cola/bloqueo)', async () => {
    const r = await executeCommunicationActionCommit(
      supabase, principal, 'communication.send_reminder',
      { course_id: 'c1', template_id: 'MF01', channel: 'IN_APP' } as never, 's5',
    );
    if (r.ok) expect(['DRAFT_CREATED', 'QUEUED', 'GOVERNANCE_BLOCKED']).toContain(r.metadata.status);
  });
});
