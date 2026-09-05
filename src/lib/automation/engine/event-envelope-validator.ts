/**
 * PROFE A+ — Event Envelope Validator
 * Frozen Architecture Reference: A00V15R1
 * Canonical Inventory: INVENTORIES/automation_engine_v1_contract_draft.json
 */

import { AutomationEventEnvelope } from '../types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const FROZEN_ENVELOPE_ALLOWED_KEYS = new Set([
  'event_id',
  'event_type',
  'event_version',
  'schema_version',
  'occurred_at',
  'producer',
  'actor',
  'ownership_scope',
  'aggregate_type',
  'aggregate_id',
  'reference_ids',
  'minimal_facts',
  'metadata',
  'causation_id',
  'correlation_id',
  'origin_automation_execution_id',
  'automation_depth',
]);

const FROZEN_ENVELOPE_REQUIRED_KEYS = [
  'event_id',
  'event_type',
  'event_version',
  'schema_version',
  'occurred_at',
  'producer',
  'ownership_scope',
  'aggregate_type',
  'aggregate_id',
  'reference_ids',
  'minimal_facts',
  'causation_id',
  'correlation_id',
  'origin_automation_execution_id',
  'automation_depth',
];

export function validateEventEnvelope(envelope: unknown): AutomationEventEnvelope {
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    throw new Error('INVALID_EVENT_ENVELOPE: Event envelope must be a non-null object.');
  }

  const env = envelope as Record<string, unknown>;

  // Check additionalProperties: false
  for (const key of Object.keys(env)) {
    if (!FROZEN_ENVELOPE_ALLOWED_KEYS.has(key)) {
      throw new Error(`FORBIDDEN_ENVELOPE_PROPERTY: Additional property '${key}' is not allowed in frozen event envelope.`);
    }
  }

  // Check required keys exist structurally
  for (const reqKey of FROZEN_ENVELOPE_REQUIRED_KEYS) {
    if (!(reqKey in env)) {
      throw new Error(`MISSING_ENVELOPE_REQUIRED_FIELD: Required field '${reqKey}' is missing from event envelope.`);
    }
  }

  // Type validations
  if (typeof env.event_id !== 'string' || !UUID_REGEX.test(env.event_id)) {
    throw new Error(`INVALID_ENVELOPE_EVENT_ID: event_id must be a valid UUID string.`);
  }

  if (typeof env.event_type !== 'string' || !env.event_type.trim()) {
    throw new Error('INVALID_ENVELOPE_EVENT_TYPE: event_type must be a non-empty string.');
  }

  if (typeof env.event_version !== 'string' || !env.event_version.trim()) {
    throw new Error('INVALID_ENVELOPE_EVENT_VERSION: event_version must be a non-empty string.');
  }

  if (typeof env.schema_version !== 'string' || !env.schema_version.trim()) {
    throw new Error('INVALID_ENVELOPE_SCHEMA_VERSION: schema_version must be a non-empty string.');
  }

  if (typeof env.occurred_at !== 'string' || isNaN(Date.parse(env.occurred_at))) {
    throw new Error('INVALID_ENVELOPE_OCCURRED_AT: occurred_at must be a valid ISO-8601 date-time string.');
  }

  if (typeof env.producer !== 'string' || !env.producer.trim()) {
    throw new Error('INVALID_ENVELOPE_PRODUCER: producer must be a non-empty string.');
  }

  if (typeof env.ownership_scope !== 'string' || !env.ownership_scope.trim()) {
    throw new Error('INVALID_ENVELOPE_OWNERSHIP_SCOPE: ownership_scope must be a non-empty string.');
  }

  if (typeof env.aggregate_type !== 'string' || !env.aggregate_type.trim()) {
    throw new Error('INVALID_ENVELOPE_AGGREGATE_TYPE: aggregate_type must be a non-empty string.');
  }

  if (typeof env.aggregate_id !== 'string' || !env.aggregate_id.trim()) {
    throw new Error('INVALID_ENVELOPE_AGGREGATE_ID: aggregate_id must be a non-empty string.');
  }

  if (typeof env.reference_ids !== 'object' || env.reference_ids === null || Array.isArray(env.reference_ids)) {
    throw new Error('INVALID_ENVELOPE_REFERENCE_IDS: reference_ids must be a non-null object.');
  }

  if (typeof env.minimal_facts !== 'object' || env.minimal_facts === null || Array.isArray(env.minimal_facts)) {
    throw new Error('INVALID_ENVELOPE_MINIMAL_FACTS: minimal_facts must be a non-null object.');
  }

  if (env.causation_id !== null && (typeof env.causation_id !== 'string' || !env.causation_id.trim())) {
    throw new Error('INVALID_ENVELOPE_CAUSATION_ID: causation_id must be a string or null.');
  }

  if (typeof env.correlation_id !== 'string' || !env.correlation_id.trim()) {
    throw new Error('INVALID_ENVELOPE_CORRELATION_ID: correlation_id must be a non-empty string.');
  }

  if (env.origin_automation_execution_id !== null && (typeof env.origin_automation_execution_id !== 'string' || !env.origin_automation_execution_id.trim())) {
    throw new Error('INVALID_ENVELOPE_ORIGIN_EXECUTION_ID: origin_automation_execution_id must be a string or null.');
  }

  if (typeof env.automation_depth !== 'number' || !Number.isInteger(env.automation_depth) || env.automation_depth < 0) {
    throw new Error('INVALID_ENVELOPE_AUTOMATION_DEPTH: automation_depth must be a non-negative integer.');
  }

  if (env.actor !== undefined && typeof env.actor !== 'string') {
    throw new Error('INVALID_ENVELOPE_ACTOR: actor must be a string when provided.');
  }

  if (env.metadata !== undefined && (typeof env.metadata !== 'object' || env.metadata === null || Array.isArray(env.metadata))) {
    throw new Error('INVALID_ENVELOPE_METADATA: metadata must be an object when provided.');
  }

  return env as unknown as AutomationEventEnvelope;
}
