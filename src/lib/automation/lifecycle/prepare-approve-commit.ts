/**
 * PROFE A+ — Two-Phase Action Lifecycle (Prepare -> Approve -> Commit)
 * Frozen Architecture Reference: A00V15R1
 */

import {
  ActionStepDefinition,
  ActionType,
  ApprovalPreference,
  AutomationApproval,
  AutomationExecutionPrincipal,
  ReceiptPayload,
} from '../types';
import {
  getActionMetadata,
  resolveMonotonicApprovalPolicy,
  validateActionInputPayload,
  validateProposalOutput,
  validateCommitResult,
} from '../registries/action-registry';
import { computeSha256, generateExecutionStepReceipt } from '../audit/receipt-generator';
import {
  ResourceReference,
  TargetOwnershipResolver,
  resolveAndVerifyTargetOwnership,
} from '../security/execution-principal';

export interface PreparedStepProposal {
  step_id: string;
  action_type: string;
  action_version: string;
  input_hash: string;
  context_hash: string;
  proposal_payload: Record<string, unknown>;
  proposal_hash: string;
  effective_approval_policy: ApprovalPreference;
  requires_human_approval: boolean;
}

export interface PrepareStepParams {
  step: ActionStepDefinition;
  input_payload: Record<string, unknown>;
  context_payload: Record<string, unknown>;
  principal: AutomationExecutionPrincipal;
  resource_ref: ResourceReference;
  resolver: TargetOwnershipResolver;
  proposal_builder: (
    input: Record<string, unknown>,
    context: Record<string, unknown>
  ) => Record<string, unknown>;
}


export async function prepareActionStep(params: PrepareStepParams): Promise<PreparedStepProposal> {
  // 1. Authoritative ownership resolution & verification via resolver boundary
  await resolveAndVerifyTargetOwnership(params.principal, params.resource_ref, params.resolver);

  // 2. Validate action and version in registry
  const actionMeta = getActionMetadata(params.step.action_type);
  if (!actionMeta) {
    throw new Error(`UNKNOWN_ACTION_TYPE: Action '${params.step.action_type}' is not registered.`);
  }
  if (params.step.action_version !== '1.0.0') {
    throw new Error(`UNSUPPORTED_ACTION_VERSION: Action version '${params.step.action_version}' is not supported.`);
  }

  if (actionMeta.V1_status === 'DEFERRED_V1' || !actionMeta.supports_prepare) {
    throw new Error(`CANNOT_EXECUTE_DEFERRED_ACTION: Action '${params.step.action_type}' is deferred in V1 or does not support prepare.`);
  }

  // 3. Validate input payload against input_schema
  const inputValidation = validateActionInputPayload(params.step.action_type, params.input_payload);
  if (!inputValidation.valid) {
    throw new Error(`INVALID_ACTION_INPUT: ${inputValidation.errors.join('; ')}`);
  }

  // 4. Compute hashes
  const input_hash = computeSha256(params.input_payload);
  const context_hash = computeSha256(params.context_payload);

  // 5. Build draft proposal (no side effects)
  const proposal_payload = params.proposal_builder(params.input_payload, params.context_payload);

  // 6. Validate proposal against proposal_schema
  const proposalValidation = validateProposalOutput(params.step.action_type, proposal_payload);
  if (!proposalValidation.valid) {
    throw new Error(`INVALID_PROPOSAL_PAYLOAD: ${proposalValidation.errors.join('; ')}`);
  }

  const proposal_hash = computeSha256(proposal_payload);

  // 7. Monotonic approval resolution
  const effective_approval_policy = resolveMonotonicApprovalPolicy(
    actionMeta.minimum_approval_policy,
    params.step.approval_preference
  );
  const requires_human_approval = effective_approval_policy === 'ALWAYS_HUMAN_APPROVAL';

  return {
    step_id: params.step.step_id,
    action_type: params.step.action_type,
    action_version: params.step.action_version,
    input_hash,
    context_hash,
    proposal_payload,
    proposal_hash,
    effective_approval_policy,
    requires_human_approval,
  };
}

export interface CommitIdentity {
  execution_id: string;
  step_id: string;
  action_version: string;
  proposal_hash: string;
}

export interface CommittedStepResult {
  step_id?: string;
  execution_step_id?: string;
  action_type?: string;
  action_version?: string;
  status?: string;
  commit_result: Record<string, unknown>;
  receipt: ReceiptPayload;
  receipt_sha256?: string;
}

export interface CommitClaimResult {
  acquired: boolean;
  existing_result?: CommittedStepResult | null;
}

export interface DurableCommitStore {
  getStepCommit(identity: CommitIdentity | string): Promise<CommittedStepResult | null> | (CommittedStepResult | null);
  claimCommit(
    identity: CommitIdentity | string,
    meta?: {
      execution_id: string;
      step_id: string;
      execution_step_id: string;
      action_version: string;
      proposal_hash: string;
    }
  ): Promise<CommitClaimResult> | CommitClaimResult;
  saveStepCommit(
    identity: CommitIdentity | string,
    result: CommittedStepResult,
    meta?: { execution_step_id?: string }
  ): Promise<void | { rowCount?: number }> | void | { rowCount?: number };
  releaseCommitClaim?(
    identity: CommitIdentity | string,
    meta?: { execution_step_id?: string }
  ): Promise<void | { rowCount?: number }> | void | { rowCount?: number };
}

export interface CommitStepParams {
  execution_id: string;
  execution_step_id: string;
  step_id?: string;
  definition_version_id: string;
  action_type: string;
  action_version: string;
  prepared_proposal: PreparedStepProposal;
  current_context_payload: Record<string, unknown>;
  approval?: AutomationApproval | null;
  principal: AutomationExecutionPrincipal;
  resource_ref: ResourceReference;
  resolver: TargetOwnershipResolver;
  attempt: number;
  previous_receipt_sha256?: string | null;
  durable_store: DurableCommitStore;
  commit_executor: (
    proposal: Record<string, unknown>,
    context: Record<string, unknown>,
    idempotencyKey?: string
  ) => Record<string, unknown>;
}

// In-memory process cache (non-authoritative optimization around durable DB)
const committedSideEffectsCache = new Map<string, CommittedStepResult>();

export function clearCommittedSideEffectsCache(): void {
  committedSideEffectsCache.clear();
}

export interface InMemoryStepRecord {
  execution_id: string;
  step_id: string;
  execution_step_id: string;
  action_version: string;
  proposal_hash: string;
  status: 'PENDING' | 'PREPARED' | 'WAITING_APPROVAL' | 'COMMITTING' | 'COMPLETED' | 'FAILED';
  commit_result?: Record<string, unknown>;
  receipt?: ReceiptPayload;
  receipt_sha256?: string;
}

export function createInMemoryTestCommitStore(initialRows: InMemoryStepRecord[] = []): DurableCommitStore {
  const records = new Map<string, InMemoryStepRecord>();
  for (const row of initialRows) {
    records.set(row.execution_step_id, { ...row });
  }

  return {
    async getStepCommit(identityInput: CommitIdentity | string) {
      const id =
        typeof identityInput === 'object' && identityInput !== null
          ? identityInput
          : {
              execution_id: String(identityInput).split(':')[0] || '',
              step_id: String(identityInput).split(':')[1] || '',
              action_version: String(identityInput).split(':')[2] || '1.0.0',
              proposal_hash: String(identityInput).split(':')[3] || '',
            };

      for (const rec of records.values()) {
        if (
          rec.execution_id === id.execution_id &&
          rec.step_id === id.step_id &&
          rec.action_version === id.action_version &&
          rec.proposal_hash === id.proposal_hash &&
          rec.status === 'COMPLETED' &&
          rec.commit_result
        ) {
          return {
            execution_step_id: rec.execution_step_id,
            commit_result: rec.commit_result,
            receipt: rec.receipt as ReceiptPayload,
            receipt_sha256: rec.receipt_sha256 || rec.receipt?.result_hash || '',
          };
        }
      }
      return null;
    },

    async claimCommit(
      identityInput: CommitIdentity | string,
      meta?: {
        execution_id: string;
        step_id: string;
        execution_step_id: string;
        action_version: string;
        proposal_hash: string;
      }
    ) {
      const id =
        typeof identityInput === 'object' && identityInput !== null
          ? identityInput
          : {
              execution_id: String(identityInput).split(':')[0] || '',
              step_id: String(identityInput).split(':')[1] || '',
              action_version: String(identityInput).split(':')[2] || '1.0.0',
              proposal_hash: String(identityInput).split(':')[3] || '',
            };

      const executionId = meta?.execution_id || id.execution_id;
      const stepId = meta?.step_id || id.step_id;
      const executionStepId = meta?.execution_step_id;
      const actionVersion = meta?.action_version || id.action_version;
      const proposalHash = meta?.proposal_hash || id.proposal_hash;

      // 1. Check if step is already COMPLETED
      for (const rec of records.values()) {
        if (rec.execution_id === executionId && rec.step_id === stepId && rec.status === 'COMPLETED' && rec.commit_result) {
          if (rec.action_version === actionVersion && rec.proposal_hash === proposalHash) {
            return {
              acquired: false,
              existing_result: {
                execution_step_id: rec.execution_step_id,
                commit_result: rec.commit_result,
                receipt: rec.receipt as ReceiptPayload,
                receipt_sha256: rec.receipt_sha256 || rec.receipt?.result_hash || '',
              },
            };
          }
          // Different proposal or version => reject reuse
          return { acquired: false, existing_result: null };
        }
      }

      // 2. Check if any step for execution_id + step_id is COMMITTING
      for (const rec of records.values()) {
        if (rec.execution_id === executionId && rec.step_id === stepId && rec.status === 'COMMITTING') {
          return { acquired: false };
        }
      }

      // 3. Find candidate row to claim
      let targetRec: InMemoryStepRecord | undefined;
      if (executionStepId && records.has(executionStepId)) {
        const candidate = records.get(executionStepId)!;
        if (
          candidate.execution_id === executionId &&
          candidate.step_id === stepId &&
          candidate.action_version === actionVersion &&
          candidate.proposal_hash === proposalHash &&
          ['PENDING', 'PREPARED', 'WAITING_APPROVAL'].includes(candidate.status)
        ) {
          targetRec = candidate;
        } else {
          return { acquired: false };
        }
      } else {
        for (const candidate of records.values()) {
          if (
            candidate.execution_id === executionId &&
            candidate.step_id === stepId &&
            candidate.action_version === actionVersion &&
            candidate.proposal_hash === proposalHash &&
            ['PENDING', 'PREPARED', 'WAITING_APPROVAL'].includes(candidate.status)
          ) {
            targetRec = candidate;
            break;
          }
        }
      }

      if (targetRec) {
        targetRec.status = 'COMMITTING';
        return { acquired: true };
      }

      if (executionStepId) {
        records.set(executionStepId, {
          execution_id: executionId,
          step_id: stepId,
          execution_step_id: executionStepId,
          action_version: actionVersion,
          proposal_hash: proposalHash,
          status: 'COMMITTING',
        });
        return { acquired: true };
      }

      return { acquired: false };
    },

    async saveStepCommit(
      identityInput: CommitIdentity | string,
      result: CommittedStepResult,
      meta?: { execution_step_id?: string }
    ) {
      const id =
        typeof identityInput === 'object' && identityInput !== null
          ? identityInput
          : {
              execution_id: String(identityInput).split(':')[0] || '',
              step_id: String(identityInput).split(':')[1] || '',
              action_version: String(identityInput).split(':')[2] || '1.0.0',
              proposal_hash: String(identityInput).split(':')[3] || '',
            };
      const executionStepId = meta?.execution_step_id || result.execution_step_id;

      let found = false;
      for (const rec of records.values()) {
        if (
          rec.execution_id === id.execution_id &&
          rec.step_id === id.step_id &&
          rec.action_version === id.action_version &&
          rec.proposal_hash === id.proposal_hash &&
          rec.status === 'COMMITTING' &&
          (!executionStepId || rec.execution_step_id === executionStepId)
        ) {
          rec.status = 'COMPLETED';
          rec.commit_result = result.commit_result;
          rec.receipt = result.receipt;
          rec.receipt_sha256 = result.receipt_sha256;
          found = true;
        }
      }
      return { rowCount: found ? 1 : 0 };
    },

    async releaseCommitClaim(
      identityInput: CommitIdentity | string,
      meta?: { execution_step_id?: string }
    ) {
      const id =
        typeof identityInput === 'object' && identityInput !== null
          ? identityInput
          : {
              execution_id: String(identityInput).split(':')[0] || '',
              step_id: String(identityInput).split(':')[1] || '',
              action_version: String(identityInput).split(':')[2] || '1.0.0',
              proposal_hash: String(identityInput).split(':')[3] || '',
            };
      const executionStepId = meta?.execution_step_id;

      let found = false;
      for (const rec of records.values()) {
        if (
          rec.execution_id === id.execution_id &&
          rec.step_id === id.step_id &&
          rec.action_version === id.action_version &&
          rec.proposal_hash === id.proposal_hash &&
          rec.status === 'COMMITTING' &&
          (!executionStepId || rec.execution_step_id === executionStepId)
        ) {
          rec.status = 'FAILED';
          found = true;
        }
      }
      return { rowCount: found ? 1 : 0 };
    },
  };
}

export async function commitActionStep(params: CommitStepParams): Promise<CommittedStepResult> {
  // Fail closed: durable store is mandatory for Product commit
  if (!params.durable_store) {
    throw new Error('MISSING_DURABLE_COMMIT_STORE: DurableCommitStore is mandatory for commitActionStep execution.');
  }
  if (typeof params.durable_store.claimCommit !== 'function') {
    throw new Error('MISSING_ATOMIC_CLAIM_CAPABILITY: DurableCommitStore must provide atomic claimCommit capability.');
  }

  // 1. Authoritative ownership resolution & verification via resolver boundary
  await resolveAndVerifyTargetOwnership(params.principal, params.resource_ref, params.resolver);

  // 2. Validate action status in registry
  const actionMeta = getActionMetadata(params.action_type as ActionType);
  if (!actionMeta) {
    throw new Error(`UNKNOWN_ACTION_TYPE: Action '${params.action_type}' is not registered.`);
  }
  if (params.action_version !== '1.0.0') {
    throw new Error(`UNSUPPORTED_ACTION_VERSION: Action version '${params.action_version}' is not supported.`);
  }
  if (actionMeta.V1_status === 'DEFERRED_V1' || !actionMeta.supports_commit) {
    throw new Error(`CANNOT_EXECUTE_DEFERRED_ACTION: Action '${params.action_type}' is deferred in V1 or does not support commit.`);
  }

  // 3. Bind Prepared Proposal to step identity, action_type, and action_version
  if (params.step_id && params.prepared_proposal.step_id !== params.step_id) {
    throw new Error(
      `PROPOSAL_STEP_MISMATCH: Prepared proposal step '${params.prepared_proposal.step_id}' does not match commit step '${params.step_id}'.`
    );
  }
  if (params.prepared_proposal.action_type !== params.action_type) {
    throw new Error(
      `PROPOSAL_ACTION_TYPE_MISMATCH: Prepared proposal action type '${params.prepared_proposal.action_type}' does not match commit action type '${params.action_type}'.`
    );
  }
  if (params.prepared_proposal.action_version !== params.action_version) {
    throw new Error(
      `PROPOSAL_ACTION_VERSION_MISMATCH: Prepared proposal action version '${params.prepared_proposal.action_version}' does not match commit action version '${params.action_version}'.`
    );
  }

  // 4. If human approval is required, validate all 11 approval identity bindings
  if (params.prepared_proposal.requires_human_approval) {
    if (!params.approval) {
      throw new Error('MISSING_APPROVAL: Step requires human approval but no approval record was provided.');
    }

    if (params.approval.execution_id !== params.execution_id) {
      throw new Error(`APPROVAL_EXECUTION_ID_MISMATCH: Approval execution_id '${params.approval.execution_id}' does not match '${params.execution_id}'.`);
    }

    if (params.approval.execution_step_id !== params.execution_step_id) {
      throw new Error(`APPROVAL_EXECUTION_STEP_ID_MISMATCH: Approval execution_step_id '${params.approval.execution_step_id}' does not match '${params.execution_step_id}'.`);
    }

    if (params.approval.definition_version_id !== params.definition_version_id) {
      throw new Error(`APPROVAL_DEFINITION_VERSION_ID_MISMATCH: Approval definition_version_id '${params.approval.definition_version_id}' does not match '${params.definition_version_id}'.`);
    }

    if (params.approval.action_type !== params.action_type) {
      throw new Error(`APPROVAL_ACTION_TYPE_MISMATCH: Approval action_type '${params.approval.action_type}' does not match '${params.action_type}'.`);
    }

    if (params.approval.action_version !== params.action_version) {
      throw new Error(`APPROVAL_ACTION_VERSION_MISMATCH: Approval action_version '${params.approval.action_version}' does not match '${params.action_version}'.`);
    }

    if (params.approval.teacher_id !== params.principal.teacher_id) {
      throw new Error(`APPROVAL_TEACHER_ID_MISMATCH: Approval teacher_id '${params.approval.teacher_id}' does not match principal teacher_id '${params.principal.teacher_id}'.`);
    }

    if (params.approval.proposal_hash !== params.prepared_proposal.proposal_hash) {
      throw new Error(
        `APPROVAL_PROPOSAL_HASH_MISMATCH: Approved proposal hash '${params.approval.proposal_hash}' does not match prepared proposal hash '${params.prepared_proposal.proposal_hash}'.`
      );
    }

    // Context hash binding (context drift detection)
    const currentContextHash = computeSha256(params.current_context_payload);
    if (params.approval.context_hash !== currentContextHash) {
      throw new Error(
        `APPROVAL_CONTEXT_HASH_DRIFT: Relevant context changed after teacher approved proposal (Approved: '${params.approval.context_hash}', Current: '${currentContextHash}').`
      );
    }

    if (params.approval.status === 'REJECTED') {
      throw new Error(`APPROVAL_REJECTED: Step approval status is 'REJECTED'.`);
    }

    if (params.approval.status !== 'APPROVED') {
      throw new Error(`APPROVAL_NOT_GRANTED: Step approval status is '${params.approval.status}', expected 'APPROVED'.`);
    }

    if (new Date(params.approval.expires_at).getTime() <= Date.now()) {
      throw new Error('APPROVAL_EXPIRED: Step approval has expired.');
    }
  }

  // 5. Commit side-effect idempotency: Full CommitIdentity binding
  const stepId = params.step_id || params.prepared_proposal.step_id;
  const identity: CommitIdentity = {
    execution_id: params.execution_id,
    step_id: stepId,
    action_version: params.action_version,
    proposal_hash: params.prepared_proposal.proposal_hash,
  };
  const logicalCommitKey = `${identity.execution_id}:${identity.step_id}:${identity.action_version}:${identity.proposal_hash}`;

  // Check durable store
  const persistedCommit = await params.durable_store.getStepCommit(identity);
  if (persistedCommit) {
    committedSideEffectsCache.set(logicalCommitKey, persistedCommit);
    return persistedCommit;
  }

  // Atomic claim on durable store (MANDATORY)
  const claim = await params.durable_store.claimCommit(identity, {
    execution_id: params.execution_id,
    step_id: stepId,
    execution_step_id: params.execution_step_id,
    action_version: params.action_version,
    proposal_hash: params.prepared_proposal.proposal_hash,
  });

  if (!claim.acquired) {
    if (claim.existing_result) {
      committedSideEffectsCache.set(logicalCommitKey, claim.existing_result);
      return claim.existing_result;
    }

    // Wait/poll briefly for concurrent worker to complete
    for (let i = 0; i < 20; i++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      const polled = await params.durable_store.getStepCommit(identity);
      if (polled) {
        committedSideEffectsCache.set(logicalCommitKey, polled);
        return polled;
      }
    }

    throw new Error(
      `CONCURRENT_COMMIT_IN_PROGRESS: Another worker holds the active commit claim for step '${logicalCommitKey}'.`
    );
  }

  try {
    // Execute commit side effect exactly once
    const commit_result = params.commit_executor(
      params.prepared_proposal.proposal_payload,
      params.current_context_payload,
      logicalCommitKey
    );

    // Validate commit result against commit_schema
    const commitValidation = validateCommitResult(params.action_type as ActionType, commit_result);
    if (!commitValidation.valid) {
      throw new Error(`INVALID_COMMIT_RESULT: ${commitValidation.errors.join('; ')}`);
    }

    // Generate audit receipt
    const { receipt, receipt_sha256 } = generateExecutionStepReceipt({
      execution_id: params.execution_id,
      execution_step_id: params.execution_step_id,
      definition_version_id: params.definition_version_id,
      action_type: params.action_type,
      action_version: params.action_version,
      input_payload: params.prepared_proposal.proposal_payload,
      context_payload: params.current_context_payload,
      proposal_payload: params.prepared_proposal.proposal_payload,
      approval_id: params.approval?.approval_id || null,
      result_payload: commit_result,
      attempt: params.attempt,
      previous_receipt_sha256: params.previous_receipt_sha256 || null,
    });

    const result: CommittedStepResult = {
      execution_step_id: params.execution_step_id,
      commit_result,
      receipt,
      receipt_sha256,
    };

    await params.durable_store.saveStepCommit(identity, result, { execution_step_id: params.execution_step_id });
    committedSideEffectsCache.set(logicalCommitKey, result);
    return result;
  } catch (err) {
    if (typeof params.durable_store.releaseCommitClaim === 'function') {
      await params.durable_store.releaseCommitClaim(identity, { execution_step_id: params.execution_step_id });
    }
    throw err;
  }
}
