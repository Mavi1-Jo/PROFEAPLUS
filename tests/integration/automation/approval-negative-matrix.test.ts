import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  commitActionStep,
  clearCommittedSideEffectsCache,
  PreparedStepProposal,
  createInMemoryTestCommitStore,
} from '@/lib/automation/lifecycle/prepare-approve-commit';
import { createExecutionPrincipal } from '@/lib/automation/security/execution-principal';
import { AutomationApproval } from '@/lib/automation/types';
import { computeSha256 } from '@/lib/automation/audit/receipt-generator';

describe('Automation Engine V1: 11 Negative Approval Invariants Matrix', () => {
  let testStore: ReturnType<typeof createInMemoryTestCommitStore>;

  beforeEach(() => {
    clearCommittedSideEffectsCache();
    testStore = createInMemoryTestCommitStore();
  });

  const principal = createExecutionPrincipal({
    ownership_scope: 'school_1',
    teacher_id: '11111111-1111-4111-8111-111111111111',
    definition_id: '22222222-2222-4222-8222-222222222222',
    definition_version_id: '33333333-3333-4333-8333-333333333333',
    execution_id: '44444444-4444-4444-8444-444444444444',
    trigger_source: 'DOMAIN_EVENT',
  });

  const mockResolver = {
    resolveTargetOwnership: async () => ({
      resource_type: 'student',
      resource_id: 'res_1',
      teacher_id: principal.teacher_id,
      ownership_scope: principal.ownership_scope,
      definition_id: principal.definition_id,
      definition_version_id: principal.definition_version_id,
      execution_id: principal.execution_id,
      authorization_policy_version: principal.authorization_policy_version,
      resolved_at: new Date().toISOString(),
      resolver_signature: 'sig_valid_123',
    }),
  };

  const resourceRef = { resource_type: 'student', resource_id: 'res_1' };
  const validContext = { student_name: 'Ana Perez', grade: '5to Basico' };
  const validContextHash = computeSha256(validContext);

  const validPreparedProposal: PreparedStepProposal = {
    step_id: 'step_msg_1',
    action_type: 'communication.draft_guardian_message',
    action_version: '1.0.0',
    input_hash: 'hash_in_123',
    context_hash: validContextHash,
    proposal_payload: { draft_body: 'Hello', recipient_name: 'Parent' },
    proposal_hash: 'cb472304d9c490ff67d6928e12419f4a9b6c4b2672323e0dd979d300d8d0c242',
    effective_approval_policy: 'ALWAYS_HUMAN_APPROVAL',
    requires_human_approval: true,
  };

  const baseValidApproval: AutomationApproval = {
    approval_id: '55555555-5555-4555-8555-555555555555',
    execution_id: principal.execution_id,
    execution_step_id: 'step_msg_1',
    definition_version_id: principal.definition_version_id,
    action_type: 'communication.draft_guardian_message',
    action_version: '1.0.0',
    proposal_hash: validPreparedProposal.proposal_hash,
    context_hash: validContextHash,
    teacher_id: principal.teacher_id,
    status: 'APPROVED',
    created_at: new Date(Date.now() - 3600000).toISOString(),
    expires_at: new Date(Date.now() + 86400000).toISOString(),
  };

  it('1. Rejects commit when human approval is mandatory but approval object is missing', async () => {
    const commitExecutor = vi.fn();
    await expect(
      commitActionStep({
        execution_id: principal.execution_id,
        execution_step_id: 'step_msg_1',
        definition_version_id: principal.definition_version_id,
        action_type: 'communication.draft_guardian_message',
        action_version: '1.0.0',
        prepared_proposal: validPreparedProposal,
        current_context_payload: validContext,
        approval: null,
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        attempt: 1,
        durable_store: testStore,
        commit_executor: commitExecutor,
      })
    ).rejects.toThrow(/MISSING_APPROVAL/);
    expect(commitExecutor).toHaveBeenCalledTimes(0);
  });

  it('2. Rejects commit on approval execution_id mismatch', async () => {
    const commitExecutor = vi.fn();
    const badApproval = { ...baseValidApproval, execution_id: '99999999-9999-4999-8999-999999999999' };
    await expect(
      commitActionStep({
        execution_id: principal.execution_id,
        execution_step_id: 'step_msg_1',
        definition_version_id: principal.definition_version_id,
        action_type: 'communication.draft_guardian_message',
        action_version: '1.0.0',
        prepared_proposal: validPreparedProposal,
        current_context_payload: validContext,
        approval: badApproval,
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        attempt: 1,
        durable_store: testStore,
        commit_executor: commitExecutor,
      })
    ).rejects.toThrow(/APPROVAL_EXECUTION_ID_MISMATCH/);
    expect(commitExecutor).toHaveBeenCalledTimes(0);
  });

  it('3. Rejects commit on approval execution_step_id mismatch', async () => {
    const commitExecutor = vi.fn();
    const badApproval = { ...baseValidApproval, execution_step_id: 'foreign_step_99' };
    await expect(
      commitActionStep({
        execution_id: principal.execution_id,
        execution_step_id: 'step_msg_1',
        definition_version_id: principal.definition_version_id,
        action_type: 'communication.draft_guardian_message',
        action_version: '1.0.0',
        prepared_proposal: validPreparedProposal,
        current_context_payload: validContext,
        approval: badApproval,
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        attempt: 1,
        durable_store: testStore,
        commit_executor: commitExecutor,
      })
    ).rejects.toThrow(/APPROVAL_EXECUTION_STEP_ID_MISMATCH/);
    expect(commitExecutor).toHaveBeenCalledTimes(0);
  });

  it('4. Rejects commit on approval definition_version_id mismatch', async () => {
    const commitExecutor = vi.fn();
    const badApproval = { ...baseValidApproval, definition_version_id: '88888888-8888-4888-8888-888888888888' };
    await expect(
      commitActionStep({
        execution_id: principal.execution_id,
        execution_step_id: 'step_msg_1',
        definition_version_id: principal.definition_version_id,
        action_type: 'communication.draft_guardian_message',
        action_version: '1.0.0',
        prepared_proposal: validPreparedProposal,
        current_context_payload: validContext,
        approval: badApproval,
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        attempt: 1,
        durable_store: testStore,
        commit_executor: commitExecutor,
      })
    ).rejects.toThrow(/APPROVAL_DEFINITION_VERSION_ID_MISMATCH/);
    expect(commitExecutor).toHaveBeenCalledTimes(0);
  });

  it('5. Rejects commit on approval action_type mismatch', async () => {
    const commitExecutor = vi.fn();
    const badApproval = { ...baseValidApproval, action_type: 'reinforcement.draft_exercises' };
    await expect(
      commitActionStep({
        execution_id: principal.execution_id,
        execution_step_id: 'step_msg_1',
        definition_version_id: principal.definition_version_id,
        action_type: 'communication.draft_guardian_message',
        action_version: '1.0.0',
        prepared_proposal: validPreparedProposal,
        current_context_payload: validContext,
        approval: badApproval,
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        attempt: 1,
        durable_store: testStore,
        commit_executor: commitExecutor,
      })
    ).rejects.toThrow(/APPROVAL_ACTION_TYPE_MISMATCH/);
    expect(commitExecutor).toHaveBeenCalledTimes(0);
  });

  it('6. Rejects commit on approval action_version mismatch', async () => {
    const commitExecutor = vi.fn();
    const badApproval = { ...baseValidApproval, action_version: '2.0.0' };
    await expect(
      commitActionStep({
        execution_id: principal.execution_id,
        execution_step_id: 'step_msg_1',
        definition_version_id: principal.definition_version_id,
        action_type: 'communication.draft_guardian_message',
        action_version: '1.0.0',
        prepared_proposal: validPreparedProposal,
        current_context_payload: validContext,
        approval: badApproval,
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        attempt: 1,
        durable_store: testStore,
        commit_executor: commitExecutor,
      })
    ).rejects.toThrow(/APPROVAL_ACTION_VERSION_MISMATCH/);
    expect(commitExecutor).toHaveBeenCalledTimes(0);
  });

  it('7. Rejects commit on approval teacher_id mismatch', async () => {
    const commitExecutor = vi.fn();
    const badApproval = { ...baseValidApproval, teacher_id: '77777777-7777-4777-8777-777777777777' };
    await expect(
      commitActionStep({
        execution_id: principal.execution_id,
        execution_step_id: 'step_msg_1',
        definition_version_id: principal.definition_version_id,
        action_type: 'communication.draft_guardian_message',
        action_version: '1.0.0',
        prepared_proposal: validPreparedProposal,
        current_context_payload: validContext,
        approval: badApproval,
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        attempt: 1,
        durable_store: testStore,
        commit_executor: commitExecutor,
      })
    ).rejects.toThrow(/APPROVAL_TEACHER_ID_MISMATCH/);
    expect(commitExecutor).toHaveBeenCalledTimes(0);
  });

  it('8. Rejects commit on approval proposal_hash mismatch', async () => {
    const commitExecutor = vi.fn();
    const badApproval = { ...baseValidApproval, proposal_hash: 'tampered_proposal_hash' };
    await expect(
      commitActionStep({
        execution_id: principal.execution_id,
        execution_step_id: 'step_msg_1',
        definition_version_id: principal.definition_version_id,
        action_type: 'communication.draft_guardian_message',
        action_version: '1.0.0',
        prepared_proposal: validPreparedProposal,
        current_context_payload: validContext,
        approval: badApproval,
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        attempt: 1,
        durable_store: testStore,
        commit_executor: commitExecutor,
      })
    ).rejects.toThrow(/APPROVAL_PROPOSAL_HASH_MISMATCH/);
    expect(commitExecutor).toHaveBeenCalledTimes(0);
  });

  it('9. Rejects commit on approval context_hash drift mismatch', async () => {
    const commitExecutor = vi.fn();
    await expect(
      commitActionStep({
        execution_id: principal.execution_id,
        execution_step_id: 'step_msg_1',
        definition_version_id: principal.definition_version_id,
        action_type: 'communication.draft_guardian_message',
        action_version: '1.0.0',
        prepared_proposal: validPreparedProposal,
        current_context_payload: { modified_context: 'drifted_state' },
        approval: baseValidApproval,
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        attempt: 1,
        durable_store: testStore,
        commit_executor: commitExecutor,
      })
    ).rejects.toThrow(/APPROVAL_CONTEXT_HASH_DRIFT/);
    expect(commitExecutor).toHaveBeenCalledTimes(0);
  });

  it('10. Rejects commit when approval status is REJECTED', async () => {
    const commitExecutor = vi.fn();
    const badApproval = { ...baseValidApproval, status: 'REJECTED' as const };
    await expect(
      commitActionStep({
        execution_id: principal.execution_id,
        execution_step_id: 'step_msg_1',
        definition_version_id: principal.definition_version_id,
        action_type: 'communication.draft_guardian_message',
        action_version: '1.0.0',
        prepared_proposal: validPreparedProposal,
        current_context_payload: validContext,
        approval: badApproval,
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        attempt: 1,
        durable_store: testStore,
        commit_executor: commitExecutor,
      })
    ).rejects.toThrow(/APPROVAL_REJECTED/);
    expect(commitExecutor).toHaveBeenCalledTimes(0);
  });

  it('11. Rejects commit when approval has EXPIRED', async () => {
    const commitExecutor = vi.fn();
    const badApproval = {
      ...baseValidApproval,
      expires_at: new Date(Date.now() - 1000).toISOString(),
    };
    await expect(
      commitActionStep({
        execution_id: principal.execution_id,
        execution_step_id: 'step_msg_1',
        definition_version_id: principal.definition_version_id,
        action_type: 'communication.draft_guardian_message',
        action_version: '1.0.0',
        prepared_proposal: validPreparedProposal,
        current_context_payload: validContext,
        approval: badApproval,
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        attempt: 1,
        durable_store: testStore,
        commit_executor: commitExecutor,
      })
    ).rejects.toThrow(/APPROVAL_EXPIRED/);
    expect(commitExecutor).toHaveBeenCalledTimes(0);
  });
});
