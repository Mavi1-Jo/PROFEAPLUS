/**
 * PROFE A+ — Audit Receipt Generator
 * Frozen Architecture Reference: A00V15R1
 */

import { createHash } from 'node:crypto';
import { ReceiptPayload } from '../types';

export function computeSha256(data: unknown): string {
  const normalized = typeof data === 'string' ? data : JSON.stringify(data || {});
  return createHash('sha256').update(normalized, 'utf8').digest('hex');
}

export function generateExecutionStepReceipt(params: {
  execution_id: string;
  execution_step_id: string;
  definition_version_id: string;
  action_type: string;
  action_version: string;
  input_payload: unknown;
  context_payload: unknown;
  proposal_payload?: unknown | null;
  approval_id?: string | null;
  result_payload: unknown;
  attempt: number;
  previous_receipt_sha256?: string | null;
}): { receipt: ReceiptPayload; receipt_sha256: string } {
  const input_hash = computeSha256(params.input_payload);
  const context_hash = computeSha256(params.context_payload);
  const proposal_hash = params.proposal_payload ? computeSha256(params.proposal_payload) : null;
  const result_hash = computeSha256(params.result_payload);

  const receipt: ReceiptPayload = {
    receipt_version: '1.0.0',
    execution_id: params.execution_id,
    execution_step_id: params.execution_step_id,
    definition_version_id: params.definition_version_id,
    action_type: params.action_type,
    action_version: params.action_version,
    input_hash,
    context_hash,
    proposal_hash,
    approval_id: params.approval_id || null,
    result_hash,
    attempt: params.attempt,
    timestamp: new Date().toISOString(),
    previous_receipt_sha256: params.previous_receipt_sha256 || null,
  };

  const receipt_sha256 = computeSha256(receipt);
  return { receipt, receipt_sha256 };
}
