/**
 * Un ciclo del motor de automatizaciones: emite los eventos que corresponden y procesa la cola.
 * Lo ejecuta la ruta programada /api/cron/automatizaciones (una vez al día) y las pruebas.
 */
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import { SupabaseClient } from '@supabase/supabase-js';
import { emitOverdueTaskEvents } from './overdue-task-emitter';
import { processOutboxEventRecord } from './outbox-processor';

export const AUTOMATION_WORKER_ID = 'cron.automatizaciones';
export const DEFAULT_MAX_EVENTS_PER_CYCLE = 100;
const LEASE_SECONDS = 120;
const MAX_ATTEMPTS = 5;
const BACKOFF_SECONDS = 300;

export interface AutomationCycleResult {
  emitted: number;
  skippedExisting: number;
  processed: number;
  failed: number;
}

export async function runAutomationCycle(
  supabase: SupabaseClient,
  options: { now?: Date; maxEvents?: number } = {}
): Promise<AutomationCycleResult> {
  const emission = await emitOverdueTaskEvents(supabase, { now: options.now });
  const maxEvents = options.maxEvents ?? DEFAULT_MAX_EVENTS_PER_CYCLE;
  let processed = 0;
  let failed = 0;

  for (let i = 0; i < maxEvents; i += 1) {
    const { data: claimed, error: claimError } = await supabase.rpc('claim_automation_outbox_event', {
      p_worker_id: AUTOMATION_WORKER_ID,
      p_lease_duration_seconds: LEASE_SECONDS,
    });
    if (claimError) throw new Error(`No se pudo reclamar un evento: ${claimError.message}`);
    const event = Array.isArray(claimed) ? claimed[0] : claimed;
    if (!event) break;

    try {
      await processOutboxEventRecord(supabase, event as Record<string, unknown>);
      await supabase.rpc('complete_automation_outbox_event', {
        p_event_id: event.event_id,
        p_worker_id: AUTOMATION_WORKER_ID,
        p_lease_token: event.lease_token,
      });
      processed += 1;
    } catch (err) {
      failed += 1;
      await supabase.rpc('fail_automation_outbox_event', {
        p_event_id: event.event_id,
        p_worker_id: AUTOMATION_WORKER_ID,
        p_lease_token: event.lease_token,
        p_max_attempts: MAX_ATTEMPTS,
        p_backoff_seconds: BACKOFF_SECONDS,
      });
      console.error('[AUTOMATION_CYCLE_EVENT_FAILED]', { eventId: event.event_id, ...safeErrorInfo(err) });
    }
  }

  return { emitted: emission.emitted, skippedExisting: emission.skippedExisting, processed, failed };
}
