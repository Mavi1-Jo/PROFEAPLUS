/**
 * PROFE A+ — Automation Outbox Event Processor
 * Programmatic outbox dispatcher for P1 functional vertical slice.
 * Note: No background daemon or scheduler runs in production; this processor
 * is invoked deterministically via test entrypoints and service dispatchers.
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { createExecutionPrincipal } from '../security/execution-principal';
import { evaluateConditionTree } from './condition-evaluator';
import { executeAlertActionCommit } from '../adapters/alert-adapter';
import { executeCommunicationActionCommit } from '../adapters/communication-adapter';
import { executeTaskActionCommit } from '../adapters/task-adapter';
import { executeReminderDraftCommit } from '../adapters/reminder-draft-adapter';
import { resolveStepInputs } from './step-input-resolver';
import { conditionTreeHasRuntimeData } from './condition-facts';
import { generateExecutionStepReceipt } from '../audit/receipt-generator';
import { ConditionNode, ActionStepDefinition } from '../types';

export interface ProcessEventResult {
  eventId: string;
  matchedDefinitions: number;
  executions: Array<{
    executionId: string;
    definitionId: string;
    status: 'COMPLETED' | 'SKIPPED' | 'FAILED';
    alertsCreated: number;
  }>;
}

function isEmptyConditionGroup(tree: unknown): boolean {
  const node = tree as { node_type?: string; children?: unknown[] } | null;
  return !!node && node.node_type === 'GROUP' && Array.isArray(node.children) && node.children.length === 0;
}

export async function processOutboxEventRecord(
  supabase: SupabaseClient,
  event: Record<string, unknown>
): Promise<ProcessEventResult> {
  const eventId = event.event_id as string;
  const eventType = event.event_type as string;
  const teacherId = event.teacher_id as string;
  const minimalFacts = (event.minimal_facts as Record<string, unknown>) || {};
  const referenceIds = (event.reference_ids as Record<string, unknown>) || {};

  // 1. Find active automation definitions matching this trigger for this teacher
  const { data: definitions, error: defError } = await supabase
    .from('automation_definitions')
    .select('id, current_version_id, status')
    .eq('teacher_id', teacherId)
    .in('status', ['ENABLED', 'ACTIVE']);

  if (defError) {
    throw new Error(`Failed to query definitions: ${defError.message}`);
  }

  const result: ProcessEventResult = {
    eventId,
    matchedDefinitions: 0,
    executions: [],
  };

  if (!definitions || definitions.length === 0) {
    return result;
  }

  // 2. Build condition evaluation facts
  const facts: Record<string, unknown> = {
    'event.score_percentage': minimalFacts.score_percentage,
    'event.score': minimalFacts.score !== undefined ? minimalFacts.score : minimalFacts.approved_score,
    'event.rubric_id': referenceIds.rubric_id || null,
  };

  for (const def of definitions) {
    if (!def.current_version_id) continue;

    const { data: version, error: verError } = await supabase
      .from('automation_definition_versions')
      .select('id, definition_id, version_number, trigger, condition_tree, action_steps')
      .eq('id', def.current_version_id)
      .single();

    if (verError || !version) continue;

    const trigger = version.trigger as { trigger_type: string; event_type?: string };
    if (trigger.trigger_type !== 'DOMAIN_EVENT' || trigger.event_type !== eventType) {
      continue;
    }

    result.matchedDefinitions += 1;

    // 3. Evaluate condition tree if present
    // Un árbol sin condiciones (grupo vacío, como en MF04) significa "siempre": no hay nada que evaluar.
    // Antes el validador lo rechazaba y el flujo terminaba como "condición no cumplida" sin ejecutar nada.
    let conditionPassed = true;
    if (version.condition_tree && !isEmptyConditionGroup(version.condition_tree)) {
      try {
        // Una condición sobre un dato que el motor no alimenta no puede evaluarse bien: falla cerrada.
        if (!conditionTreeHasRuntimeData(version.condition_tree)) {
          throw new Error('CONDITION_FIELD_WITHOUT_RUNTIME_DATA');
        }
        conditionPassed = evaluateConditionTree(
          version.condition_tree as ConditionNode,
          facts,
          eventType
        );
      } catch {
        conditionPassed = false;
      }
    }

    // 4. Create execution record
    const idempotencyKey = `exec:${version.id}:${eventId}`;
    const correlationId = (event.correlation_id as string) || eventId;

    const { data: execution, error: execError } = await supabase
      .from('automation_executions')
      .insert({
        definition_id: def.id,
        definition_version_id: version.id,
        trigger_identity: eventType,
        ownership_scope: `teacher:${teacherId}`,
        teacher_id: teacherId,
        status: conditionPassed ? 'COMMITTING' : 'COMPLETED',
        current_step: 0,
        attempt_count: 1,
        idempotency_key: idempotencyKey,
        correlation_id: correlationId,
      })
      .select('execution_id')
      .single();

    if (execError || !execution) {
      // Ya ejecutada (violación de la clave única de idempotencia): se omite. Cualquier otro error se
      // propaga para que el evento se reintente y no quede como entregado sin haber hecho nada.
      if (execError && execError.code !== '23505') {
        throw new Error(`Failed to create execution: ${execError.message}`);
      }
      continue;
    }

    const executionId = execution.execution_id as string;
    let alertsCreated = 0;

    if (!conditionPassed) {
      result.executions.push({
        executionId,
        definitionId: def.id,
        status: 'SKIPPED',
        alertsCreated: 0,
      });
      continue;
    }

    // Create execution principal for step authorization
    const principal = createExecutionPrincipal({
      ownership_scope: `teacher:${teacherId}`,
      teacher_id: teacherId,
      definition_id: def.id,
      definition_version_id: version.id,
      execution_id: executionId,
      trigger_source: eventType,
    });

    // 5. Execute action steps (P1 supports alert.create_teacher_alert)
    const actionSteps = (version.action_steps as ActionStepDefinition[]) || [];
    // PROFEA-938 (AUT-01): a failed or unsupported step must never end as a COMPLETED execution.
    let executionFailed = false;
    for (const step of actionSteps) {
      if (step.action_type === 'alert.create_teacher_alert') {
        const stepInputs = (step.input_mapping as Record<string, unknown>) || {};
        
        // Execute alert commit
        const commitRes = await executeAlertActionCommit(
          supabase,
          principal,
          stepInputs,
          step.step_id
        );

        if (commitRes.ok) {
          alertsCreated += 1;
          const { receipt } = generateExecutionStepReceipt({
            execution_id: executionId,
            execution_step_id: step.step_id,
            definition_version_id: version.id,
            action_type: step.action_type,
            action_version: step.action_version,
            input_payload: stepInputs,
            context_payload: facts,
            result_payload: commitRes.data,
            attempt: 1,
          });

          await supabase.from('automation_execution_steps').insert({
            execution_id: executionId,
            step_id: step.step_id,
            action_type: step.action_type,
            action_version: step.action_version,
            status: 'COMPLETED',
            attempt: 1,
            input_hash: receipt.input_hash,
            context_hash: receipt.context_hash,
            commit_result: commitRes.data as unknown as Record<string, unknown>,
            receipt_payload: receipt as unknown as Record<string, unknown>,
          });
        } else {
          await supabase.from('automation_execution_steps').insert({
            execution_id: executionId,
            step_id: step.step_id,
            action_type: step.action_type,
            action_version: step.action_version,
            status: 'FAILED',
            attempt: 1,
            input_hash: 'failed',
            context_hash: 'failed',
            failure_metadata: { error: commitRes.error },
          });
          executionFailed = true;
        }
      } else if (step.action_type.startsWith('communication.')) {
        // Los datos del evento reemplazan los 'auto:...' de la plantilla (por ejemplo la tarea vencida).
        const stepInputs = resolveStepInputs((step.input_mapping as Record<string, unknown>) || {}, event).inputs;
        const commitRes =
          step.action_type === 'communication.send_reminder'
            ? await executeReminderDraftCommit(supabase, principal, stepInputs, step.step_id)
            : await executeCommunicationActionCommit(
                supabase,
                principal,
                step.action_type,
                stepInputs,
                step.step_id
              );

        if (commitRes.ok) {
          const { receipt } = generateExecutionStepReceipt({
            execution_id: executionId,
            execution_step_id: step.step_id,
            definition_version_id: version.id,
            action_type: step.action_type,
            action_version: step.action_version,
            input_payload: stepInputs,
            context_payload: facts,
            result_payload: commitRes.data,
            attempt: 1,
          });

          await supabase.from('automation_execution_steps').insert({
            execution_id: executionId,
            step_id: step.step_id,
            action_type: step.action_type,
            action_version: step.action_version,
            status: 'COMPLETED',
            attempt: 1,
            input_hash: receipt.input_hash,
            context_hash: receipt.context_hash,
            commit_result: commitRes.data as unknown as Record<string, unknown>,
            receipt_payload: receipt as unknown as Record<string, unknown>,
          });
        } else {
          await supabase.from('automation_execution_steps').insert({
            execution_id: executionId,
            step_id: step.step_id,
            action_type: step.action_type,
            action_version: step.action_version,
            status: 'FAILED',
            attempt: 1,
            input_hash: 'failed',
            context_hash: 'failed',
            failure_metadata: { error: commitRes.error },
          });
          executionFailed = true;
        }
      } else if (step.action_type === 'task.create_teacher_task') {
        const stepInputs = resolveStepInputs((step.input_mapping as Record<string, unknown>) || {}, event).inputs;
        // La deduplicación es por paso Y por evento: un pendiente de seguimiento por cada tarea vencida,
        // no uno solo por docente para siempre.
        const commitRes = await executeTaskActionCommit(
          supabase,
          principal,
          stepInputs,
          `${step.step_id}:${eventId}`,
          // El pendiente queda asociado al curso y al estudiante de la tarea vencida.
          { course_id: referenceIds.course_id, student_id: referenceIds.student_id }
        );

        if (commitRes.ok) {
          const { receipt } = generateExecutionStepReceipt({
            execution_id: executionId,
            execution_step_id: step.step_id,
            definition_version_id: version.id,
            action_type: step.action_type,
            action_version: step.action_version,
            input_payload: stepInputs,
            context_payload: facts,
            result_payload: commitRes.data,
            attempt: 1,
          });

          await supabase.from('automation_execution_steps').insert({
            execution_id: executionId,
            step_id: step.step_id,
            action_type: step.action_type,
            action_version: step.action_version,
            status: 'COMPLETED',
            attempt: 1,
            input_hash: receipt.input_hash,
            context_hash: receipt.context_hash,
            commit_result: commitRes.data as unknown as Record<string, unknown>,
            receipt_payload: receipt as unknown as Record<string, unknown>,
          });
        } else {
          await supabase.from('automation_execution_steps').insert({
            execution_id: executionId,
            step_id: step.step_id,
            action_type: step.action_type,
            action_version: step.action_version,
            status: 'FAILED',
            attempt: 1,
            input_hash: 'failed',
            context_hash: 'failed',
            failure_metadata: { error: commitRes.error },
          });
          executionFailed = true;
        }
      } else {
        // Unsupported action type: record explicit failed evidence, never skip silently.
        await supabase.from('automation_execution_steps').insert({
          execution_id: executionId,
          step_id: step.step_id,
          action_type: step.action_type,
          action_version: step.action_version,
          status: 'FAILED',
          attempt: 1,
          input_hash: 'failed',
          context_hash: 'failed',
          failure_metadata: { error: 'UNSUPPORTED_ACTION_TYPE' },
        });
        executionFailed = true;
      }
      if (executionFailed) break; // stop at the first failed step: no further side effects
    }

    // Complete execution: COMPLETED only when every step produced integral evidence.
    const finalStatus = executionFailed ? 'FAILED' : 'COMPLETED';
    await supabase
      .from('automation_executions')
      .update({
        status: finalStatus,
        completed_at: new Date().toISOString(),
      })
      .eq('execution_id', executionId);

    result.executions.push({
      executionId,
      definitionId: def.id,
      status: finalStatus,
      alertsCreated,
    });
  }

  return result;
}

export async function processSingleOutboxEvent(
  supabase: SupabaseClient,
  eventId: string
): Promise<ProcessEventResult> {
  const { data: event, error } = await supabase
    .from('automation_events')
    .select('*')
    .eq('event_id', eventId)
    .single();

  if (error || !event) {
    throw new Error(`Event not found: ${error?.message || eventId}`);
  }

  const result = await processOutboxEventRecord(supabase, event);

  // Mark event delivered
  await supabase
    .from('automation_events')
    .update({
      status: 'DELIVERED',
      updated_at: new Date().toISOString(),
    })
    .eq('event_id', eventId);

  return result;
}

export async function drainOutboxForTest(
  supabase: SupabaseClient,
  limit = 10
): Promise<ProcessEventResult[]> {
  const { data: events, error } = await supabase
    .from('automation_events')
    .select('*')
    .eq('status', 'PENDING')
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error || !events) return [];

  const results: ProcessEventResult[] = [];
  for (const ev of events) {
    const res = await processSingleOutboxEvent(supabase, ev.event_id);
    results.push(res);
  }
  return results;
}
