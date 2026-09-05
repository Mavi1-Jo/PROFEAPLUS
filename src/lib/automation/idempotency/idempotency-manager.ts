/**
 * PROFE A+ — Structural Idempotency Manager
 * Frozen Architecture Reference: A00V15R1
 */

import { createHash } from 'node:crypto';
import { Trigger, ReceiptPayload } from '../types';
import { CommitIdentity, CommittedStepResult, CommitClaimResult, DurableCommitStore } from '../lifecycle/prepare-approve-commit';

export function buildStructuralIdempotencyKey(
  definitionVersionId: string,
  trigger: Trigger,
  payloadContext?: { event_id?: string; scheduled_occurrence_id?: string; request_id?: string }
): string {
  if (!definitionVersionId) {
    throw new Error('MISSING_DEFINITION_VERSION: definitionVersionId is required for structural idempotency.');
  }

  if (trigger.trigger_type === 'DOMAIN_EVENT') {
    const eventId = payloadContext?.event_id;
    if (!eventId) {
      throw new Error('MISSING_EVENT_ID: event_id is required to construct DOMAIN_EVENT structural idempotency key.');
    }
    return `event:${definitionVersionId}:${trigger.event_type}:${eventId}`;
  }

  if (trigger.trigger_type === 'SCHEDULE') {
    const occurrenceId = payloadContext?.scheduled_occurrence_id;
    if (!occurrenceId) {
      throw new Error('MISSING_OCCURRENCE_ID: scheduled_occurrence_id is required to construct SCHEDULE structural idempotency key.');
    }
    return `schedule:${definitionVersionId}:${occurrenceId}`;
  }

  if (trigger.trigger_type === 'MANUAL') {
    const reqId = payloadContext?.request_id || trigger.manual_request_id;
    if (!reqId) {
      throw new Error('MISSING_REQUEST_ID: manual_request_id is required to construct MANUAL structural idempotency key.');
    }
    return `manual:${definitionVersionId}:${reqId}`;
  }

  const trigType = (trigger as unknown as { trigger_type?: string })?.trigger_type;
  throw new Error(`UNSUPPORTED_TRIGGER_TYPE: Cannot construct idempotency key for trigger '${trigType}'.`);
}

export function buildStepIdempotencyKey(executionId: string, stepId: string, attempt: number): string {
  return `${executionId}:${stepId}:attempt_${attempt}`;
}

export function parseCommitIdentity(identity: CommitIdentity | string): CommitIdentity {
  if (typeof identity === 'object' && identity !== null) {
    return identity;
  }
  const parts = String(identity).split(':');
  return {
    execution_id: parts[0] || '',
    step_id: parts[1] || '',
    action_version: parts[2] || '1.0.0',
    proposal_hash: parts[3] || '',
  };
}

export function hashPayload(payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(payload || {}), 'utf8').digest('hex');
}

export interface PgQueryClient {
  query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
}

export function createPostgresStepCommitStore(client: PgQueryClient): DurableCommitStore {
  return {
    async getStepCommit(identityInput: CommitIdentity | string) {
      const id = parseCommitIdentity(identityInput);

      const res = await client.query(
        `SELECT execution_step_id, action_version, proposal_hash, commit_result, receipt_payload, status
         FROM public.automation_execution_steps
         WHERE execution_id = $1
           AND step_id = $2
           AND action_version = $3
           AND proposal_hash = $4
           AND status = 'COMPLETED'
           AND commit_result IS NOT NULL
         ORDER BY completed_at DESC NULLS LAST, created_at DESC
         LIMIT 1`,
        [id.execution_id, id.step_id, id.action_version, id.proposal_hash]
      );

      if (res.rows && res.rows.length > 0) {
        const row = res.rows[0];
        const payload = row.receipt_payload as ReceiptPayload | null;
        return {
          execution_step_id: String(row.execution_step_id),
          commit_result: row.commit_result as Record<string, unknown>,
          receipt: payload as ReceiptPayload,
          receipt_sha256: payload?.result_hash ? String(payload.result_hash) : '',
        };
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
      const id = parseCommitIdentity(identityInput);
      const executionId = meta?.execution_id || id.execution_id;
      const stepId = meta?.step_id || id.step_id;
      const executionStepId = meta?.execution_step_id;
      const actionVersion = meta?.action_version || id.action_version;
      const proposalHash = meta?.proposal_hash || id.proposal_hash;

      // 1. Check if step already exists and is completed
      const checkRes = await client.query(
        `SELECT execution_step_id, action_version, proposal_hash, commit_result, receipt_payload, status
         FROM public.automation_execution_steps
         WHERE execution_id = $1 AND step_id = $2 AND status = 'COMPLETED' AND commit_result IS NOT NULL
         ORDER BY completed_at DESC NULLS LAST, created_at DESC
         LIMIT 1`,
        [executionId, stepId]
      );

      if (checkRes.rows && checkRes.rows.length > 0) {
        const row = checkRes.rows[0];
        // Exactly matching identity: return existing completed result
        if (row.action_version === actionVersion && row.proposal_hash === proposalHash) {
          const payload = row.receipt_payload as ReceiptPayload | null;
          return {
            acquired: false,
            existing_result: {
              execution_step_id: String(row.execution_step_id),
              commit_result: row.commit_result as Record<string, unknown>,
              receipt: payload as ReceiptPayload,
              receipt_sha256: payload?.result_hash ? String(payload.result_hash) : '',
            },
          };
        }
        // Different proposal_hash or action_version: cannot reuse old result
        return {
          acquired: false,
          existing_result: null,
        };
      }

      // 2. Check if any step for execution_id + step_id is COMMITTING
      const committingRes = await client.query(
        `SELECT execution_step_id, action_version, proposal_hash, status
         FROM public.automation_execution_steps
         WHERE execution_id = $1 AND step_id = $2 AND status = 'COMMITTING'
         LIMIT 1`,
        [executionId, stepId]
      );
      if (committingRes.rows && committingRes.rows.length > 0) {
        return { acquired: false };
      }

      // 3. Atomic claim via conditional UPDATE (matching exact persisted identity without rewriting)
      try {
        let updateQuery: string;
        let updateParams: unknown[];

        if (executionStepId) {
          updateQuery = `
            UPDATE public.automation_execution_steps
            SET status = 'COMMITTING'
            WHERE execution_step_id = $1
              AND execution_id = $2
              AND step_id = $3
              AND action_version = $4
              AND proposal_hash = $5
              AND status IN ('PENDING', 'PREPARED', 'WAITING_APPROVAL')
            RETURNING execution_step_id;
          `;
          updateParams = [executionStepId, executionId, stepId, actionVersion, proposalHash];
        } else {
          updateQuery = `
            UPDATE public.automation_execution_steps
            SET status = 'COMMITTING'
            WHERE execution_id = $1
              AND step_id = $2
              AND action_version = $3
              AND proposal_hash = $4
              AND status IN ('PENDING', 'PREPARED', 'WAITING_APPROVAL')
            RETURNING execution_step_id;
          `;
          updateParams = [executionId, stepId, actionVersion, proposalHash];
        }

        const updateRes = await client.query(updateQuery, updateParams);
        const acquired = Boolean(updateRes.rowCount && updateRes.rowCount > 0);
        return { acquired };
      } catch (err: unknown) {
        if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === '23505') {
          return { acquired: false };
        }
        throw err;
      }
    },

    async saveStepCommit(
      identityInput: CommitIdentity | string,
      result: CommittedStepResult,
      meta?: { execution_step_id?: string }
    ) {
      const id = parseCommitIdentity(identityInput);
      const executionStepId = meta?.execution_step_id || result.execution_step_id;

      let queryText: string;
      let params: unknown[];

      if (executionStepId) {
        queryText = `
          UPDATE public.automation_execution_steps
          SET status = 'COMPLETED',
              commit_result = $6::jsonb,
              receipt_payload = $7::jsonb,
              completed_at = clock_timestamp()
          WHERE execution_step_id = $1
            AND execution_id = $2
            AND step_id = $3
            AND action_version = $4
            AND proposal_hash = $5
            AND status = 'COMMITTING'
        `;
        params = [
          executionStepId,
          id.execution_id,
          id.step_id,
          id.action_version,
          id.proposal_hash,
          JSON.stringify(result.commit_result),
          JSON.stringify(result.receipt),
        ];
      } else {
        queryText = `
          UPDATE public.automation_execution_steps
          SET status = 'COMPLETED',
              commit_result = $5::jsonb,
              receipt_payload = $6::jsonb,
              completed_at = clock_timestamp()
          WHERE execution_id = $1
            AND step_id = $2
            AND action_version = $3
            AND proposal_hash = $4
            AND status = 'COMMITTING'
        `;
        params = [
          id.execution_id,
          id.step_id,
          id.action_version,
          id.proposal_hash,
          JSON.stringify(result.commit_result),
          JSON.stringify(result.receipt),
        ];
      }

      const res = await client.query(queryText, params);
      return { rowCount: res.rowCount ?? 0 };
    },

    async releaseCommitClaim(
      identityInput: CommitIdentity | string,
      meta?: { execution_step_id?: string }
    ) {
      const id = parseCommitIdentity(identityInput);
      const executionStepId = meta?.execution_step_id;

      let queryText: string;
      let params: unknown[];

      if (executionStepId) {
        queryText = `
          UPDATE public.automation_execution_steps
          SET status = 'FAILED'
          WHERE execution_step_id = $1
            AND execution_id = $2
            AND step_id = $3
            AND action_version = $4
            AND proposal_hash = $5
            AND status = 'COMMITTING'
        `;
        params = [executionStepId, id.execution_id, id.step_id, id.action_version, id.proposal_hash];
      } else {
        queryText = `
          UPDATE public.automation_execution_steps
          SET status = 'FAILED'
          WHERE execution_id = $1
            AND step_id = $2
            AND action_version = $3
            AND proposal_hash = $4
            AND status = 'COMMITTING'
        `;
        params = [id.execution_id, id.step_id, id.action_version, id.proposal_hash];
      }

      const res = await client.query(queryText, params);
      return { rowCount: res.rowCount ?? 0 };
    },
  };
}
