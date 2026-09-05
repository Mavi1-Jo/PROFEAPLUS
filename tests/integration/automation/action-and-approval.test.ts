import { describe, it, expect, beforeEach } from 'vitest';
import {
  ACTION_REGISTRY,
  resolveMonotonicApprovalPolicy,
} from '@/lib/automation/registries/action-registry';
import {
  prepareActionStep,
  commitActionStep,
  clearCommittedSideEffectsCache,
  createInMemoryTestCommitStore,
} from '@/lib/automation/lifecycle/prepare-approve-commit';
import {
  createExecutionPrincipal,
  resolveAndVerifyTargetOwnership,
  TargetOwnershipResolver,
} from '@/lib/automation/security/execution-principal';
import { ActionStepDefinition, AutomationApproval, ActionType } from '@/lib/automation/types';

describe('Automation Engine V1: Action Registry & Monotonic Approval (Unit & Negative)', () => {
  beforeEach(() => {
    clearCommittedSideEffectsCache();
  });

  const principal = createExecutionPrincipal({
    ownership_scope: 'school_1',
    teacher_id: '11111111-1111-4111-8111-111111111111',
    definition_id: '22222222-2222-4222-8222-222222222222',
    definition_version_id: '33333333-3333-4333-8333-333333333333',
    execution_id: '44444444-4444-4444-8444-444444444444',
    trigger_source: 'DOMAIN_EVENT',
  });

  const resourceRef = { resource_type: 'student', resource_id: 'res_1' };

  const mockResolver: TargetOwnershipResolver = {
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

  it('contains exactly 5 ACTIVE_V1 and 1 DEFERRED_V1 actions in registry', () => {
    const keys = Object.keys(ACTION_REGISTRY);
    expect(keys).toHaveLength(6);

    const active = keys.filter((k) => ACTION_REGISTRY[k as ActionType].V1_status === 'ACTIVE_V1');
    const deferred = keys.filter((k) => ACTION_REGISTRY[k as ActionType].V1_status === 'DEFERRED_V1');

    expect(active).toHaveLength(5);
    expect(deferred).toHaveLength(1);
    expect(deferred[0]).toBe('export.generate_signed_pdf_download');
  });

  it('rejects DEFERRED_V1 action on prepare and commit', async () => {
    const testStore = createInMemoryTestCommitStore();
    // 1. Direct prepare rejection
    await expect(
      prepareActionStep({
        step: {
          step_id: 's_exp',
          action_type: 'export.generate_signed_pdf_download',
          action_version: '1.0.0',
          input_mapping: { report_id: 'rep_1' },
        },
        input_payload: { report_id: 'rep_1' },
        context_payload: {},
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        proposal_builder: () => ({}),
      })
    ).rejects.toThrow(/CANNOT_EXECUTE_DEFERRED_ACTION/);

    // 2. Direct commit rejection
    await expect(
      commitActionStep({
        execution_id: principal.execution_id,
        execution_step_id: 'step_exp_1',
        step_id: 's_exp',
        definition_version_id: principal.definition_version_id,
        action_type: 'export.generate_signed_pdf_download',
        action_version: '1.0.0',
        prepared_proposal: {
          step_id: 's_exp',
          action_type: 'export.generate_signed_pdf_download',
          action_version: '1.0.0',
          input_hash: 'h1',
          context_hash: 'h2',
          proposal_payload: {},
          proposal_hash: 'h3',
          effective_approval_policy: 'AUTO_ALLOWED',
          requires_human_approval: false,
        },
        current_context_payload: {},
        approval: null,
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        attempt: 1,
        durable_store: testStore,
        commit_executor: () => ({}),
      })
    ).rejects.toThrow(/CANNOT_EXECUTE_DEFERRED_ACTION/);
  });

  it('rejects commit when durable store is missing (fails closed before execution)', async () => {
    let executorInvoked = false;
    await expect(
      commitActionStep({
        execution_id: principal.execution_id,
        execution_step_id: 'step_no_store_1',
        step_id: 's_no_store',
        definition_version_id: principal.definition_version_id,
        action_type: 'reinforcement.draft_exercises',
        action_version: '1.0.0',
        prepared_proposal: {
          step_id: 's_no_store',
          action_type: 'reinforcement.draft_exercises',
          action_version: '1.0.0',
          input_hash: 'h1',
          context_hash: 'h2',
          proposal_payload: { draft_exercises: [] },
          proposal_hash: 'h3',
          effective_approval_policy: 'AUTO_ALLOWED',
          requires_human_approval: false,
        },
        current_context_payload: {},
        approval: null,
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        attempt: 1,
        durable_store: null as unknown as ReturnType<typeof createInMemoryTestCommitStore>,
        commit_executor: () => {
          executorInvoked = true;
          return {};
        },
      })
    ).rejects.toThrow(/MISSING_DURABLE_COMMIT_STORE/);

    expect(executorInvoked).toBe(false);
  });

  it('rejects commit when durable store lacks atomic claim capability (fails closed before execution)', async () => {
    let executorInvoked = false;
    const storeWithoutClaim = {
      getStepCommit: async () => null,
      saveStepCommit: async () => {},
    };

    await expect(
      commitActionStep({
        execution_id: principal.execution_id,
        execution_step_id: 'step_no_claim_1',
        step_id: 's_no_claim',
        definition_version_id: principal.definition_version_id,
        action_type: 'reinforcement.draft_exercises',
        action_version: '1.0.0',
        prepared_proposal: {
          step_id: 's_no_claim',
          action_type: 'reinforcement.draft_exercises',
          action_version: '1.0.0',
          input_hash: 'h1',
          context_hash: 'h2',
          proposal_payload: { draft_exercises: [] },
          proposal_hash: 'h3',
          effective_approval_policy: 'AUTO_ALLOWED',
          requires_human_approval: false,
        },
        current_context_payload: {},
        approval: null,
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        attempt: 1,
        durable_store: storeWithoutClaim as unknown as ReturnType<typeof createInMemoryTestCommitStore>,
        commit_executor: () => {
          executorInvoked = true;
          return {};
        },
      })
    ).rejects.toThrow(/MISSING_ATOMIC_CLAIM_CAPABILITY/);

    expect(executorInvoked).toBe(false);
  });

  it('enforces monotonic approval policy (cannot downgrade registry minimum)', () => {
    // 1. Mandatory registry minimum ALWAYS_HUMAN_APPROVAL cannot be downgraded to AUTO_ALLOWED
    const policy1 = resolveMonotonicApprovalPolicy('ALWAYS_HUMAN_APPROVAL', 'AUTO_ALLOWED');
    expect(policy1).toBe('ALWAYS_HUMAN_APPROVAL');

    // 2. Mandatory registry minimum ALWAYS_HUMAN_APPROVAL cannot be downgraded to POLICY_OPTIONAL
    const policy2 = resolveMonotonicApprovalPolicy('ALWAYS_HUMAN_APPROVAL', 'POLICY_OPTIONAL');
    expect(policy2).toBe('ALWAYS_HUMAN_APPROVAL');

    // 3. Permissive registry minimum AUTO_ALLOWED can be strengthened to ALWAYS_HUMAN_APPROVAL
    const policy3 = resolveMonotonicApprovalPolicy('AUTO_ALLOWED', 'ALWAYS_HUMAN_APPROVAL');
    expect(policy3).toBe('ALWAYS_HUMAN_APPROVAL');
  });

  it('enforces authoritative target ownership resolver boundary and rejects foreign access', async () => {
    // Foreign teacher rejection
    const foreignTeacherResolver: TargetOwnershipResolver = {
      resolveTargetOwnership: async () => ({
        resource_type: 'student',
        resource_id: 'res_1',
        teacher_id: 'foreign_teacher_id',
        ownership_scope: principal.ownership_scope,
        definition_id: principal.definition_id,
        definition_version_id: principal.definition_version_id,
        execution_id: principal.execution_id,
        authorization_policy_version: principal.authorization_policy_version,
        resolved_at: new Date().toISOString(),
        resolver_signature: 'sig_foreign',
      }),
    };

    await expect(
      resolveAndVerifyTargetOwnership(principal, resourceRef, foreignTeacherResolver)
    ).rejects.toThrow(/TENANT_AUTHORIZATION_VIOLATION/);

    // Foreign scope rejection
    const foreignScopeResolver: TargetOwnershipResolver = {
      resolveTargetOwnership: async () => ({
        resource_type: 'student',
        resource_id: 'res_1',
        teacher_id: principal.teacher_id,
        ownership_scope: 'foreign_school',
        definition_id: principal.definition_id,
        definition_version_id: principal.definition_version_id,
        execution_id: principal.execution_id,
        authorization_policy_version: principal.authorization_policy_version,
        resolved_at: new Date().toISOString(),
        resolver_signature: 'sig_scope',
      }),
    };

    await expect(
      resolveAndVerifyTargetOwnership(principal, resourceRef, foreignScopeResolver)
    ).rejects.toThrow(/OWNERSHIP_SCOPE_MISMATCH/);

    // Resource not found rejection
    const notFoundResolver: TargetOwnershipResolver = {
      resolveTargetOwnership: async () => null,
    };

    await expect(
      resolveAndVerifyTargetOwnership(principal, resourceRef, notFoundResolver)
    ).rejects.toThrow(/TARGET_RESOURCE_NOT_FOUND/);
  });

  it('validates action input schema and rejects missing required fields', async () => {
    // reinforcement.draft_exercises requires student_id and objective_id
    await expect(
      prepareActionStep({
        step: {
          step_id: 's1',
          action_type: 'reinforcement.draft_exercises',
          action_version: '1.0.0',
          input_mapping: { student_id: '11111111-1111-4111-8111-111111111111' }, // missing objective_id
        },
        input_payload: { student_id: '11111111-1111-4111-8111-111111111111' },
        context_payload: {},
        principal,
        resource_ref: resourceRef,
        resolver: mockResolver,
        proposal_builder: () => ({ draft_exercises: [] }),
      })
    ).rejects.toThrow(/Missing required field: objective_id/);
  });

  it('executes Prepare -> Approve -> Commit lifecycle with full approval identity binding', async () => {
    const step: ActionStepDefinition = {
      step_id: 'step_1',
      action_type: 'reinforcement.draft_exercises',
      action_version: '1.0.0',
      input_mapping: {
        student_id: '11111111-1111-4111-8111-111111111111',
        objective_id: '22222222-2222-4222-8222-222222222222',
      },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
    };

    const inputPayload = {
      student_id: '11111111-1111-4111-8111-111111111111',
      objective_id: '22222222-2222-4222-8222-222222222222',
    };
    const contextPayload = { student_name: 'Ana Perez', grade: '5to Basico' };

    // 1. Prepare phase
    const prepared = await prepareActionStep({
      step,
      input_payload: inputPayload,
      context_payload: contextPayload,
      principal,
      resource_ref: resourceRef,
      resolver: mockResolver,
      proposal_builder: () => ({
        draft_exercises: [{ question: 'Solve 2+2' }],
      }),
    });

    expect(prepared.requires_human_approval).toBe(true);
    expect(prepared.proposal_hash).toBeDefined();

    const validApproval: AutomationApproval = {
      approval_id: '66666666-6666-4666-8666-666666666666',
      execution_id: principal.execution_id,
      execution_step_id: '55555555-5555-4555-8555-555555555555',
      definition_version_id: principal.definition_version_id,
      action_type: step.action_type,
      action_version: step.action_version,
      proposal_hash: prepared.proposal_hash,
      context_hash: prepared.context_hash,
      teacher_id: principal.teacher_id,
      status: 'APPROVED',
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 3600000).toISOString(),
    };

    // 2. Commit succeeds with valid approval and generates audit receipt
    const testStore1 = createInMemoryTestCommitStore();
    const commitResult = await commitActionStep({
      execution_id: principal.execution_id,
      execution_step_id: '55555555-5555-4555-8555-555555555555',
      step_id: step.step_id,
      definition_version_id: principal.definition_version_id,
      action_type: step.action_type,
      action_version: step.action_version,
      prepared_proposal: prepared,
      current_context_payload: contextPayload,
      approval: validApproval,
      principal,
      resource_ref: resourceRef,
      resolver: mockResolver,
      attempt: 1,
      durable_store: testStore1,
      commit_executor: () => ({
        suggestion_id: 'sug_101',
      }),
    });

    expect(commitResult.commit_result).toBeDefined();
    expect(commitResult.receipt).toBeDefined();
    expect(commitResult.receipt.result_hash).toBeDefined();
    expect(commitResult.receipt_sha256).toBeDefined();
  });

  it('guarantees commit side-effect idempotency with invocation count = 1 on duplicate calls and retries', async () => {
    const prepared = await prepareActionStep({
      step: {
        step_id: 'step_idem',
        action_type: 'reinforcement.draft_exercises',
        action_version: '1.0.0',
        input_mapping: {
          student_id: '11111111-1111-4111-8111-111111111111',
          objective_id: '22222222-2222-4222-8222-222222222222',
        },
      },
      input_payload: {
        student_id: '11111111-1111-4111-8111-111111111111',
        objective_id: '22222222-2222-4222-8222-222222222222',
      },
      context_payload: {},
      principal,
      resource_ref: resourceRef,
      resolver: mockResolver,
      proposal_builder: () => ({ draft_exercises: [{ q: '1' }] }),
    });

    let executorCallCount = 0;
    const mockExecutor = () => {
      executorCallCount += 1;
      return { suggestion_id: 'sug_001' };
    };

    const testStoreIdem = createInMemoryTestCommitStore();

    // First commit call
    const res1 = await commitActionStep({
      execution_id: principal.execution_id,
      execution_step_id: 'step_idem_001',
      step_id: 'step_idem',
      definition_version_id: principal.definition_version_id,
      action_type: 'reinforcement.draft_exercises',
      action_version: '1.0.0',
      prepared_proposal: prepared,
      current_context_payload: {},
      approval: null,
      principal,
      resource_ref: resourceRef,
      resolver: mockResolver,
      attempt: 1,
      durable_store: testStoreIdem,
      commit_executor: mockExecutor,
    });

    expect(executorCallCount).toBe(1);
    expect(res1.commit_result).toEqual({ suggestion_id: 'sug_001' });

    // Second duplicate commit call with same step
    const res2 = await commitActionStep({
      execution_id: principal.execution_id,
      execution_step_id: 'step_idem_001',
      step_id: 'step_idem',
      definition_version_id: principal.definition_version_id,
      action_type: 'reinforcement.draft_exercises',
      action_version: '1.0.0',
      prepared_proposal: prepared,
      current_context_payload: {},
      approval: null,
      principal,
      resource_ref: resourceRef,
      resolver: mockResolver,
      attempt: 1,
      durable_store: testStoreIdem,
      commit_executor: mockExecutor,
    });

    expect(executorCallCount).toBe(1); // STILL 1
    expect(res2).toEqual(res1);

    // Retry attempt N+1 (attempt = 2)
    const res3 = await commitActionStep({
      execution_id: principal.execution_id,
      execution_step_id: 'step_idem_001',
      step_id: 'step_idem',
      definition_version_id: principal.definition_version_id,
      action_type: 'reinforcement.draft_exercises',
      action_version: '1.0.0',
      prepared_proposal: prepared,
      current_context_payload: {},
      approval: null,
      principal,
      resource_ref: resourceRef,
      resolver: mockResolver,
      attempt: 2,
      durable_store: testStoreIdem,
      commit_executor: mockExecutor,
    });

    expect(executorCallCount).toBe(1); // STILL 1
    expect(res3).toEqual(res1);
  });
});
