import { describe, it, expect } from 'vitest';
import {
  validateActionInputPayload,
  validateProposalOutput,
  validateCommitResult,
} from '@/lib/automation/registries/action-registry';

describe('Automation Engine V1: Real Action Schema Validation', () => {
  it('validates input schema property types correctly', () => {
    // 1. Valid input for reinforcement.draft_exercises
    const validReinforcement = validateActionInputPayload('reinforcement.draft_exercises', {
      student_id: '11111111-1111-4111-8111-111111111111',
      objective_id: '22222222-2222-4222-8222-222222222222',
    });
    expect(validReinforcement.valid).toBe(true);
    expect(validReinforcement.errors).toHaveLength(0);

    // Negative: wrong input type (number instead of string)
    const wrongType = validateActionInputPayload('reinforcement.draft_exercises', {
      student_id: 12345 as unknown as string,
      objective_id: '22222222-2222-4222-8222-222222222222',
    });
    expect(wrongType.valid).toBe(false);
    expect(wrongType.errors[0]).toMatch(/must be a string/);

    // Negative: missing required field
    const missingReq = validateActionInputPayload('reinforcement.draft_exercises', {
      student_id: '11111111-1111-4111-8111-111111111111',
    });
    expect(missingReq.valid).toBe(false);
    expect(missingReq.errors[0]).toMatch(/Missing required field: objective_id/);

    // Negative: unknown extra input when additionalProperties: false
    const extraInput = validateActionInputPayload('reinforcement.draft_exercises', {
      student_id: '11111111-1111-4111-8111-111111111111',
      objective_id: '22222222-2222-4222-8222-222222222222',
      forbidden_extra: 'should_fail',
    });
    expect(extraInput.valid).toBe(false);
    expect(extraInput.errors[0]).toMatch(/Additional property 'forbidden_extra' is not allowed/);
  });

  it('validates proposal_builder output against proposal_schema', () => {
    // Valid proposal for reinforcement.draft_exercises
    const validProposal = validateProposalOutput('reinforcement.draft_exercises', {
      draft_exercises: [{ id: 'ex_1', prompt: 'Solve 2+2' }],
    });
    expect(validProposal.valid).toBe(true);

    // Negative: wrong proposal shape (string instead of array)
    const wrongShape = validateProposalOutput('reinforcement.draft_exercises', {
      draft_exercises: 'not_an_array' as unknown as Array<Record<string, unknown>>,
    });
    expect(wrongShape.valid).toBe(false);
    expect(wrongShape.errors[0]).toMatch(/must be an array/);

    // Negative: extra proposal field when forbidden
    const extraProp = validateProposalOutput('reinforcement.draft_exercises', {
      draft_exercises: [{ id: 'ex_1' }],
      unauthorized_field: 'leak',
    });
    expect(extraProp.valid).toBe(false);
    expect(extraProp.errors[0]).toMatch(/Additional property 'unauthorized_field' is not allowed/);

    // Null proposal schema validation for alert.create_teacher_alert (requires exact null)
    const nullProposal = validateProposalOutput('alert.create_teacher_alert', null);
    expect(nullProposal.valid).toBe(true);

    // Negative tests for type null schema: reject undefined, {}, "string", 123, true, []
    expect(validateProposalOutput('alert.create_teacher_alert', undefined).valid).toBe(false);
    expect(validateProposalOutput('alert.create_teacher_alert', {}).valid).toBe(false);
    expect(validateProposalOutput('alert.create_teacher_alert', 'string').valid).toBe(false);
    expect(validateProposalOutput('alert.create_teacher_alert', 123).valid).toBe(false);
    expect(validateProposalOutput('alert.create_teacher_alert', true).valid).toBe(false);
    expect(validateProposalOutput('alert.create_teacher_alert', []).valid).toBe(false);
    expect(validateProposalOutput('alert.create_teacher_alert', { surprise: 'data' }).valid).toBe(false);
  });

  it('validates commit_executor result against commit_schema', () => {
    // Valid commit result for reinforcement.draft_exercises
    const validCommit = validateCommitResult('reinforcement.draft_exercises', {
      suggestion_id: 'sug_123',
    });
    expect(validCommit.valid).toBe(true);

    // Negative: wrong commit result shape (missing required suggestion_id)
    const wrongCommit = validateCommitResult('reinforcement.draft_exercises', {
      wrong_key: 'val',
    });
    expect(wrongCommit.valid).toBe(false);
    expect(wrongCommit.errors).toContain('Missing required field: suggestion_id');

    // Negative: extra commit property when additionalProperties: false
    const extraCommit = validateCommitResult('reinforcement.draft_exercises', {
      suggestion_id: 'sug_123',
      extra_side_effect: 'fail',
    });
    expect(extraCommit.valid).toBe(false);
    expect(extraCommit.errors[0]).toMatch(/Additional property 'extra_side_effect' is not allowed/);
  });
});
