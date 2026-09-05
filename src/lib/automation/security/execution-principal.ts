/**
 * PROFE A+ — Background Execution Principal Security Model
 * Frozen Architecture Reference: A00V15R1
 */

import { AutomationExecutionPrincipal } from '../types';

export interface ResourceReference {
  resource_type: string;
  resource_id: string;
}

export interface TargetOwnershipProof {
  resource_type: string;
  resource_id: string;
  teacher_id: string;
  ownership_scope: string;
  definition_id: string;
  definition_version_id: string;
  execution_id: string;
  authorization_policy_version: string;
  resolved_at: string;
  resolver_signature: string;
}

export interface TargetOwnershipResolver {
  resolveTargetOwnership(
    resourceRef: ResourceReference,
    context: {
      definition_id: string;
      definition_version_id: string;
      execution_id: string;
    }
  ): Promise<TargetOwnershipProof | null> | (TargetOwnershipProof | null);
}

export function createExecutionPrincipal(params: {
  ownership_scope: string;
  teacher_id: string;
  actor_user_id?: string;
  definition_id: string;
  definition_version_id: string;
  execution_id: string;
  trigger_source: string;
  authorization_policy_version?: string;
}): AutomationExecutionPrincipal {
  if (!params.ownership_scope || !params.ownership_scope.trim()) {
    throw new Error('INVALID_PRINCIPAL: ownership_scope is mandatory and cannot be empty.');
  }
  if (!params.teacher_id || !params.teacher_id.trim()) {
    throw new Error('INVALID_PRINCIPAL: teacher_id is mandatory and cannot be empty.');
  }
  if (!params.definition_id || !params.definition_version_id || !params.execution_id) {
    throw new Error('INVALID_PRINCIPAL: definition_id, definition_version_id, and execution_id are mandatory.');
  }

  return {
    ownership_scope: params.ownership_scope,
    teacher_id: params.teacher_id,
    actor_user_id: params.actor_user_id || params.teacher_id,
    definition_id: params.definition_id,
    definition_version_id: params.definition_version_id,
    execution_id: params.execution_id,
    trigger_source: params.trigger_source,
    authorization_policy_version: params.authorization_policy_version || '1.0.0',
  };
}

export async function resolveAndVerifyTargetOwnership(
  principal: AutomationExecutionPrincipal,
  resourceRef: ResourceReference,
  resolver: TargetOwnershipResolver
): Promise<TargetOwnershipProof> {
  if (!resolver || typeof resolver.resolveTargetOwnership !== 'function') {
    throw new Error('RESOLVER_BOUNDARY_REQUIRED: Target ownership proof must be resolved via an authoritative TargetOwnershipResolver boundary.');
  }

  if (!resourceRef || !resourceRef.resource_id || !resourceRef.resource_type) {
    throw new Error('INVALID_RESOURCE_REFERENCE: Resource reference must contain resource_type and resource_id.');
  }

  const proof = await resolver.resolveTargetOwnership(resourceRef, {
    definition_id: principal.definition_id,
    definition_version_id: principal.definition_version_id,
    execution_id: principal.execution_id,
  });

  if (!proof) {
    throw new Error(`TARGET_RESOURCE_NOT_FOUND: Authoritative resolver could not locate resource '${resourceRef.resource_id}'.`);
  }

  if (!proof.resolver_signature || !proof.resolver_signature.trim()) {
    throw new Error('INVALID_RESOLVER_PROOF: Authoritative proof signature is missing.');
  }

  if (proof.resource_id !== resourceRef.resource_id) {
    throw new Error(`RESOURCE_ID_MISMATCH: Resolved resource '${proof.resource_id}' does not match requested '${resourceRef.resource_id}'.`);
  }

  if (!proof.teacher_id || proof.teacher_id !== principal.teacher_id) {
    throw new Error(
      `TENANT_AUTHORIZATION_VIOLATION: Execution principal teacher '${principal.teacher_id}' does not match target resource owner '${proof.teacher_id}'.`
    );
  }

  if (!proof.ownership_scope || proof.ownership_scope !== principal.ownership_scope) {
    throw new Error(
      `OWNERSHIP_SCOPE_MISMATCH: Execution principal scope '${principal.ownership_scope}' does not match target resource scope '${proof.ownership_scope}'.`
    );
  }

  if (
    proof.definition_id !== principal.definition_id ||
    proof.definition_version_id !== principal.definition_version_id ||
    proof.execution_id !== principal.execution_id
  ) {
    throw new Error(
      'EXECUTION_BINDING_MISMATCH: Target ownership proof execution binding does not match current principal execution context.'
    );
  }

  if (!proof.authorization_policy_version || proof.authorization_policy_version !== principal.authorization_policy_version) {
    throw new Error(
      'AUTHORIZATION_POLICY_VERSION_MISMATCH: Target ownership proof authorization policy version does not match principal.'
    );
  }

  return proof;
}
