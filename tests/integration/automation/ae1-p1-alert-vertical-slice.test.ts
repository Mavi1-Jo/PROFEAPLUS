/**
 * PROFE A+ — AE1-P1 Alert Vertical Slice Integration Suite
 * Verifies the first safe functional vertical slice:
 * assessment.graded -> condition (score_percentage < 60) -> alert.create_teacher_alert
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SupabaseClient } from '@supabase/supabase-js';
import { executeAlertActionCommit } from '@/lib/automation/adapters/alert-adapter';
import { createExecutionPrincipal } from '@/lib/automation/security/execution-principal';
import { validateActionInputPayload } from '@/lib/automation/registries/action-registry';
import { evaluateConditionTree } from '@/lib/automation/engine/condition-evaluator';
import { processOutboxEventRecord } from '@/lib/automation/engine/outbox-processor';
import { ConditionLeafNode } from '@/lib/automation/types';

describe('AE1-P1: Alert Action Adapter & Vertical Slice', () => {
  const teacherId = '11111111-1111-4111-a111-111111111111';
  const principal = createExecutionPrincipal({
    ownership_scope: `teacher:${teacherId}`,
    teacher_id: teacherId,
    definition_id: 'def-test',
    definition_version_id: 'ver-test',
    execution_id: 'exec-test',
    trigger_source: 'assessment.graded',
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates action input strictly and rejects missing required fields', () => {
    // Missing message
    const invalid1 = validateActionInputPayload('alert.create_teacher_alert', { title: 'Test Alert' });
    expect(invalid1.valid).toBe(false);
    expect(invalid1.errors).toContain("Missing required field: message");

    // Missing title
    const invalid2 = validateActionInputPayload('alert.create_teacher_alert', { message: 'Some details' });
    expect(invalid2.valid).toBe(false);
    expect(invalid2.errors).toContain("Missing required field: title");

    // Valid inputs
    const valid = validateActionInputPayload('alert.create_teacher_alert', {
      title: 'Nota Baja Detectada',
      message: 'El alumno obtuvo 45% en la evaluación.',
      severity: 'warning',
    });
    expect(valid.valid).toBe(true);
    expect(valid.errors).toHaveLength(0);
  });

  it('adapter does not synthesize missing required inputs', async () => {
    const mockSupabase = {
      from: vi.fn(),
    } as unknown as SupabaseClient;

    const res = await executeAlertActionCommit(mockSupabase, principal, { title: 'Missing Message' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain('VALIDATION_FAILED');
    }
  });

  it('evaluates condition tree: TRUE when score_percentage < 60', () => {
    const conditionLeaf: ConditionLeafNode = {
      node_type: 'LEAF',
      field_ref: 'event.score_percentage',
      operator: 'less_than',
      value: 60,
    };

    const lowScoreFacts = {
      'event.score_percentage': 45.5,
      'event.score': 18,
      'event.rubric_id': 'rubric-123',
    };

    const passed = evaluateConditionTree(conditionLeaf, lowScoreFacts, 'assessment.graded');
    expect(passed).toBe(true);
  });

  it('evaluates condition tree: FALSE when score_percentage >= 60', () => {
    const conditionLeaf: ConditionLeafNode = {
      node_type: 'LEAF',
      field_ref: 'event.score_percentage',
      operator: 'less_than',
      value: 60,
    };

    const highScoreFacts = {
      'event.score_percentage': 85.0,
      'event.score': 34,
      'event.rubric_id': 'rubric-123',
    };

    const passed = evaluateConditionTree(conditionLeaf, highScoreFacts, 'assessment.graded');
    expect(passed).toBe(false);
  });

  it('processes outbox event: condition TRUE commits alert exactly once with audit receipt', async () => {
    const insertedRows: Array<Record<string, unknown>> = [];
    const executionRows: Array<Record<string, unknown>> = [];
    const stepRows: Array<Record<string, unknown>> = [];

    const mockSupabase = {
      from: (table: string) => {
        if (table === 'automation_definitions') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => Promise.resolve({
                  data: [{ id: 'def-1', current_version_id: 'ver-1', status: 'ACTIVE' }],
                  error: null,
                }),
                in: () => Promise.resolve({
                  data: [{ id: 'def-1', current_version_id: 'ver-1', status: 'ACTIVE' }],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'automation_definition_versions') {
          return {
            select: () => ({
              eq: () => ({
                single: () => Promise.resolve({
                  data: {
                    id: 'ver-1',
                    definition_id: 'def-1',
                    version: '1.0.0',
                    trigger: { trigger_type: 'DOMAIN_EVENT', event_type: 'assessment.graded' },
                    condition_tree: {
                      node_type: 'LEAF',
                      field_ref: 'event.score_percentage',
                      operator: 'less_than',
                      value: 60,
                    },
                    action_steps: [
                      {
                        step_id: 'step-1',
                        action_type: 'alert.create_teacher_alert',
                        action_version: '1.0.0',
                        input_mapping: {
                          title: 'Alerta Automática',
                          message: 'Estudiante con puntaje inferior al 60%',
                          severity: 'warning',
                        },
                      },
                    ],
                    status: 'ACTIVE',
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'automation_executions') {
          return {
            insert: (row: Record<string, unknown>) => {
              executionRows.push(row);
              return {
                select: () => ({
                  single: () => Promise.resolve({ data: { execution_id: 'exec-101' }, error: null }),
                }),
              };
            },
            update: () => ({
              eq: () => Promise.resolve({ data: null, error: null }),
            }),
          };
        }
        if (table === 'automation_execution_steps') {
          return {
            insert: (row: Record<string, unknown>) => {
              stepRows.push(row);
              return Promise.resolve({ data: null, error: null });
            },
          };
        }
        if (table === 'alerts') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  single: () => Promise.resolve({ data: null, error: null }),
                }),
              }),
            }),
            insert: (row: Record<string, unknown>) => {
              insertedRows.push(row);
              return {
                select: () => ({
                  single: () => Promise.resolve({ data: { id: 'alert-created-101' }, error: null }),
                }),
              };
            },
          };
        }
        return {
          select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }),
        };
      },
    } as unknown as SupabaseClient;

    const event = {
      event_id: 'evt-1',
      event_type: 'assessment.graded',
      teacher_id: teacherId,
      correlation_id: 'grading-rec-1',
      minimal_facts: {
        score_percentage: 45.0,
        score: 18,
        approved_score: 18,
        max_score: 40,
        status: 'approved',
      },
      reference_ids: {
        grading_record_id: 'grading-rec-1',
        course_id: 'course-1',
        student_id: 'student-1',
        rubric_id: 'rubric-1',
      },
    };

    const res = await processOutboxEventRecord(mockSupabase, event);

    expect(res.matchedDefinitions).toBe(1);
    expect(res.executions[0].status).toBe('COMPLETED');
    expect(res.executions[0].alertsCreated).toBe(1);

    // Verify alert committed
    expect(insertedRows).toHaveLength(1);
    expect(insertedRows[0].user_id).toBe(teacherId);
    expect(insertedRows[0].title).toBe('Alerta Automática');

    // Verify audit receipt generated in execution steps
    expect(stepRows).toHaveLength(1);
    expect(stepRows[0].status).toBe('COMPLETED');
    expect(stepRows[0].receipt_payload).toBeDefined();
    const receiptPayload = stepRows[0].receipt_payload as Record<string, unknown>;
    expect(receiptPayload.action_type).toBe('alert.create_teacher_alert');
  });

  it('processes outbox event: condition FALSE skips alert commit', async () => {
    const insertedAlerts: Array<Record<string, unknown>> = [];
    const executionRows: Array<Record<string, unknown>> = [];

    const mockSupabase = {
      from: (table: string) => {
        if (table === 'automation_definitions') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => Promise.resolve({
                  data: [{ id: 'def-1', current_version_id: 'ver-1', status: 'ACTIVE' }],
                  error: null,
                }),
                in: () => Promise.resolve({
                  data: [{ id: 'def-1', current_version_id: 'ver-1', status: 'ACTIVE' }],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'automation_definition_versions') {
          return {
            select: () => ({
              eq: () => ({
                single: () => Promise.resolve({
                  data: {
                    id: 'ver-1',
                    definition_id: 'def-1',
                    version: '1.0.0',
                    trigger: { trigger_type: 'DOMAIN_EVENT', event_type: 'assessment.graded' },
                    condition_tree: {
                      node_type: 'LEAF',
                      field_ref: 'event.score_percentage',
                      operator: 'less_than',
                      value: 60,
                    },
                    action_steps: [
                      {
                        step_id: 'step-1',
                        action_type: 'alert.create_teacher_alert',
                        action_version: '1.0.0',
                        input_mapping: { title: 'Alerta', message: 'Nota baja' },
                      },
                    ],
                    status: 'ACTIVE',
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'automation_executions') {
          return {
            insert: (row: Record<string, unknown>) => {
              executionRows.push(row);
              return {
                select: () => ({
                  single: () => Promise.resolve({ data: { execution_id: 'exec-102' }, error: null }),
                }),
              };
            },
          };
        }
        if (table === 'alerts') {
          return {
            insert: (row: Record<string, unknown>) => {
              insertedAlerts.push(row);
              return Promise.resolve({ data: null, error: null });
            },
          };
        }
        return {};
      },
    } as unknown as SupabaseClient;

    const eventHighScore = {
      event_id: 'evt-2',
      event_type: 'assessment.graded',
      teacher_id: teacherId,
      correlation_id: 'grading-rec-2',
      minimal_facts: {
        score_percentage: 90.0,
        score: 36,
        max_score: 40,
        status: 'approved',
      },
      reference_ids: {
        grading_record_id: 'grading-rec-2',
      },
    };

    const res = await processOutboxEventRecord(mockSupabase, eventHighScore);

    expect(res.matchedDefinitions).toBe(1);
    expect(res.executions[0].status).toBe('SKIPPED');
    expect(res.executions[0].alertsCreated).toBe(0);
    expect(insertedAlerts).toHaveLength(0);
  });
});
