/**
 * PROFE A+ — Runtime Trigger Validator
 * Frozen Architecture Reference: A00V15R1
 * Canonical Inventory: INVENTORIES/automation_engine_v1_contract_draft.json
 */

import { Trigger, DomainEventType } from '../types';

export const VALID_DOMAIN_EVENTS: DomainEventType[] = [
  'assessment.graded',
  'monthly_plan.approved',
  'pedagogical_report.approved',
  'test_prep.generated',
  'reinforcement.suggested',
];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_DST_SEMANTICS = ['WALL_CLOCK_TIME', 'UTC_OFFSET'];
const VALID_MISSED_RUN_POLICIES = ['SKIP_MISSED_RUNS', 'CATCH_UP_LATEST'];
const VALID_OVERLAP_POLICIES = ['DISCARD_NEW', 'ENQUEUE'];
const VALID_OCCURRENCE_STRATEGIES = ['SCHEDULED_TIME_BUCKET', 'SEQUENCE_TICK'];

export function validateRuntimeTrigger(trigger: unknown): Trigger {
  if (!trigger || typeof trigger !== 'object' || Array.isArray(trigger)) {
    throw new Error('INVALID_TRIGGER: Trigger must be a non-null object.');
  }

  const trig = trigger as Record<string, unknown>;

  if (!('trigger_type' in trig) || typeof trig.trigger_type !== 'string') {
    throw new Error('INVALID_TRIGGER_DISCRIMINATOR: Trigger must contain a string trigger_type discriminator.');
  }

  switch (trig.trigger_type) {
    case 'DOMAIN_EVENT': {
      const allowedKeys = new Set(['trigger_type', 'event_type']);
      for (const key of Object.keys(trig)) {
        if (!allowedKeys.has(key)) {
          throw new Error(`FORBIDDEN_TRIGGER_PROPERTY: Additional property '${key}' is not allowed in DOMAIN_EVENT trigger.`);
        }
      }

      if (!('event_type' in trig) || typeof trig.event_type !== 'string') {
        throw new Error('MISSING_EVENT_TYPE: DOMAIN_EVENT trigger must specify event_type.');
      }
      if (!VALID_DOMAIN_EVENTS.includes(trig.event_type as DomainEventType)) {
        throw new Error(`UNKNOWN_DOMAIN_EVENT_TYPE: Domain event '${trig.event_type}' is not recognized in frozen catalog.`);
      }
      return trig as unknown as Trigger;
    }

    case 'SCHEDULE': {
      const allowedKeys = new Set(['trigger_type', 'schedule_policy']);
      for (const key of Object.keys(trig)) {
        if (!allowedKeys.has(key)) {
          throw new Error(`FORBIDDEN_TRIGGER_PROPERTY: Additional property '${key}' is not allowed in SCHEDULE trigger.`);
        }
      }

      if (!('schedule_policy' in trig) || typeof trig.schedule_policy !== 'object' || trig.schedule_policy === null || Array.isArray(trig.schedule_policy)) {
        throw new Error('INVALID_SCHEDULE_POLICY: SCHEDULE trigger must specify a valid schedule_policy object.');
      }

      const policy = trig.schedule_policy as Record<string, unknown>;
      const allowedPolicyKeys = new Set([
        'expression',
        'timezone',
        'dst_semantics',
        'missed_run_policy',
        'overlap_policy',
        'occurrence_identity_strategy',
      ]);

      for (const key of Object.keys(policy)) {
        if (!allowedPolicyKeys.has(key)) {
          throw new Error(`FORBIDDEN_SCHEDULE_POLICY_PROPERTY: Additional property '${key}' is not allowed in schedule_policy.`);
        }
      }

      for (const reqKey of allowedPolicyKeys) {
        if (!(reqKey in policy) || policy[reqKey] === undefined || policy[reqKey] === null) {
          throw new Error(`MISSING_SCHEDULE_POLICY_FIELD: Required field '${reqKey}' is missing in schedule_policy.`);
        }
      }

      if (typeof policy.expression !== 'string' || !policy.expression.trim()) {
        throw new Error('INVALID_SCHEDULE_EXPRESSION: Schedule expression is required and must be a non-empty string.');
      }
      if (typeof policy.timezone !== 'string' || !policy.timezone.trim()) {
        throw new Error('INVALID_SCHEDULE_TIMEZONE: Schedule timezone is required and must be a non-empty string.');
      }
      if (typeof policy.dst_semantics !== 'string' || !VALID_DST_SEMANTICS.includes(policy.dst_semantics)) {
        throw new Error(`INVALID_DST_SEMANTICS: dst_semantics must be one of: ${VALID_DST_SEMANTICS.join(', ')}.`);
      }
      if (typeof policy.missed_run_policy !== 'string' || !VALID_MISSED_RUN_POLICIES.includes(policy.missed_run_policy)) {
        throw new Error(`INVALID_MISSED_RUN_POLICY: missed_run_policy must be one of: ${VALID_MISSED_RUN_POLICIES.join(', ')}.`);
      }
      if (typeof policy.overlap_policy !== 'string' || !VALID_OVERLAP_POLICIES.includes(policy.overlap_policy)) {
        throw new Error(`INVALID_OVERLAP_POLICY: overlap_policy must be one of: ${VALID_OVERLAP_POLICIES.join(', ')}.`);
      }
      if (typeof policy.occurrence_identity_strategy !== 'string' || !VALID_OCCURRENCE_STRATEGIES.includes(policy.occurrence_identity_strategy)) {
        throw new Error(`INVALID_OCCURRENCE_STRATEGY: occurrence_identity_strategy must be one of: ${VALID_OCCURRENCE_STRATEGIES.join(', ')}.`);
      }

      return trig as unknown as Trigger;
    }

    case 'MANUAL': {
      const allowedKeys = new Set(['trigger_type', 'manual_request_id']);
      for (const key of Object.keys(trig)) {
        if (!allowedKeys.has(key)) {
          throw new Error(`FORBIDDEN_TRIGGER_PROPERTY: Additional property '${key}' is not allowed in MANUAL trigger.`);
        }
      }

      if (!('manual_request_id' in trig) || typeof trig.manual_request_id !== 'string') {
        throw new Error('MISSING_MANUAL_REQUEST_ID: MANUAL trigger must specify manual_request_id string.');
      }
      if (!UUID_REGEX.test(trig.manual_request_id)) {
        throw new Error(`INVALID_MANUAL_REQUEST_ID_UUID: manual_request_id '${trig.manual_request_id}' must be a valid UUID format.`);
      }

      return trig as unknown as Trigger;
    }

    default:
      throw new Error(`UNKNOWN_TRIGGER_TYPE: Unrecognized trigger type '${trig.trigger_type}'.`);
  }
}
