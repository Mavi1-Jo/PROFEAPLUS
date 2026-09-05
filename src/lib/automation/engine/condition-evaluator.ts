/**
 * PROFE A+ — Condition Tree & Executable Definition Evaluator
 * Frozen Architecture Reference: A00V15R1
 */

import {
  ConditionNode,
  ConditionGroupNode,
  ConditionLeafNode,
  Trigger,
  ActionStepDefinition,
  ConditionFieldRef,
  ConditionLeafOperator,
} from '../types';
import {
  MAX_CONDITION_TREE_DEPTH,
  MAX_CONDITION_TREE_NODES,
  getConditionField,
} from '../registries/condition-field-registry';
import { getActionMetadata } from '../registries/action-registry';
import { validateRuntimeTrigger } from './trigger-validator';

export { MAX_CONDITION_TREE_DEPTH, MAX_CONDITION_TREE_NODES };

export interface ValidationContext {
  nodeCount: number;
  maxDepthEncountered: number;
}

export function deriveTriggerIdentity(trigger: Trigger): string {
  if (trigger.trigger_type === 'DOMAIN_EVENT') {
    return trigger.event_type;
  }
  return trigger.trigger_type; // 'SCHEDULE' or 'MANUAL'
}

export function validateConditionFieldOperator(
  fieldRef: ConditionFieldRef,
  operator: ConditionLeafOperator
): void {
  const metadata = getConditionField(fieldRef);
  if (!metadata) {
    throw new Error(`UNKNOWN_CONDITION_FIELD: Field '${fieldRef}' is not registered in condition field registry.`);
  }

  if (!metadata.allowed_operators.includes(operator)) {
    throw new Error(
      `INVALID_OPERATOR_FOR_FIELD: Operator '${operator}' is not allowed for field '${fieldRef}'. Allowed operators: ${metadata.allowed_operators.join(', ')}.`
    );
  }
}

export function validateFieldTriggerCompatibility(
  fieldRef: ConditionFieldRef,
  triggerIdentity: string
): void {
  const metadata = getConditionField(fieldRef);
  if (!metadata) {
    throw new Error(`UNKNOWN_CONDITION_FIELD: Field '${fieldRef}' is not registered in condition field registry.`);
  }

  if (!metadata.applicable_triggers.includes(triggerIdentity)) {
    throw new Error(
      `INCOMPATIBLE_FIELD_TRIGGER: Field '${fieldRef}' is only applicable to triggers [${metadata.applicable_triggers.join(', ')}], but evaluated against '${triggerIdentity}'.`
    );
  }
}

export function validateLeafValueType(leaf: ConditionLeafNode): void {
  const metadata = getConditionField(leaf.field_ref);
  if (!metadata) {
    throw new Error(`UNKNOWN_CONDITION_FIELD: Field '${leaf.field_ref}' is not registered in condition field registry.`);
  }

  if (leaf.value === undefined || leaf.value === null) {
    throw new Error(`MISSING_LEAF_VALUE: Leaf node for field '${leaf.field_ref}' must specify a non-null comparison value.`);
  }

  const isSetOperator = leaf.operator === 'in' || leaf.operator === 'not_in';

  if (metadata.value_type === 'number') {
    if (isSetOperator) {
      if (!Array.isArray(leaf.value) || leaf.value.length === 0 || !leaf.value.every((v) => typeof v === 'number' && !isNaN(v))) {
        throw new Error(`INVALID_LEAF_VALUE_TYPE: Field '${leaf.field_ref}' operator '${leaf.operator}' requires a non-empty array of numbers.`);
      }
    } else {
      if (typeof leaf.value !== 'number' || isNaN(leaf.value)) {
        throw new Error(`INVALID_LEAF_VALUE_TYPE: Field '${leaf.field_ref}' requires a number value, received ${typeof leaf.value}.`);
      }
    }
  } else if (metadata.value_type === 'string') {
    if (isSetOperator) {
      if (!Array.isArray(leaf.value) || leaf.value.length === 0 || !leaf.value.every((v) => typeof v === 'string')) {
        throw new Error(`INVALID_LEAF_VALUE_TYPE: Field '${leaf.field_ref}' operator '${leaf.operator}' requires a non-empty array of strings.`);
      }
    } else {
      if (typeof leaf.value !== 'string') {
        throw new Error(`INVALID_LEAF_VALUE_TYPE: Field '${leaf.field_ref}' requires a string value, received ${typeof leaf.value}.`);
      }
    }
  } else if (metadata.value_type === 'boolean') {
    if (typeof leaf.value !== 'boolean') {
      throw new Error(`INVALID_LEAF_VALUE_TYPE: Field '${leaf.field_ref}' requires a boolean value, received ${typeof leaf.value}.`);
    }
  }
}

export function validateConditionTree(
  node: ConditionNode,
  triggerIdentity: string,
  currentDepth = 1,
  ctx?: ValidationContext
): void {
  const context: ValidationContext = ctx || { nodeCount: 0, maxDepthEncountered: 0 };
  context.nodeCount += 1;
  context.maxDepthEncountered = Math.max(context.maxDepthEncountered, currentDepth);

  if (currentDepth > MAX_CONDITION_TREE_DEPTH) {
    throw new Error(
      `CONDITION_DEPTH_LIMIT_EXCEEDED: Condition tree depth (${currentDepth}) exceeds maximum allowed depth of ${MAX_CONDITION_TREE_DEPTH}.`
    );
  }

  if (context.nodeCount > MAX_CONDITION_TREE_NODES) {
    throw new Error(
      `CONDITION_NODE_LIMIT_EXCEEDED: Condition tree total nodes (${context.nodeCount}) exceeds maximum allowed limit of ${MAX_CONDITION_TREE_NODES}.`
    );
  }

  if (!node || typeof node !== 'object') {
    throw new Error('INVALID_CONDITION_NODE: Condition node must be a non-null object.');
  }

  if (node.node_type === 'GROUP') {
    const group = node as ConditionGroupNode;
    if (group.operator !== 'AND' && group.operator !== 'OR') {
      throw new Error(`INVALID_GROUP_OPERATOR: Group node operator must be 'AND' or 'OR', received '${group.operator}'.`);
    }
    if (!Array.isArray(group.children) || group.children.length === 0) {
      throw new Error('INVALID_GROUP_CHILDREN: Group node must contain an array of at least 1 child condition.');
    }
    if ('field_ref' in group || 'value' in group) {
      throw new Error('INVALID_GROUP_STRUCTURE: Group node must not contain leaf properties field_ref or value.');
    }
    for (const child of group.children) {
      validateConditionTree(child, triggerIdentity, currentDepth + 1, context);
    }
  } else if (node.node_type === 'LEAF') {
    const leaf = node as ConditionLeafNode;
    if ('children' in leaf) {
      throw new Error('INVALID_LEAF_STRUCTURE: Leaf node must not contain children.');
    }
    if (!leaf.field_ref) {
      throw new Error('INVALID_LEAF_FIELD: Leaf node must specify a field_ref.');
    }

    // Verify field and operator in registry
    validateConditionFieldOperator(leaf.field_ref, leaf.operator);

    // Mandatory trigger compatibility check
    validateFieldTriggerCompatibility(leaf.field_ref, triggerIdentity);

    // Value presence and type check
    validateLeafValueType(leaf);
  } else {
    const nodeType = (node as unknown as { node_type?: string })?.node_type;
    throw new Error(`INVALID_CONDITION_NODE_TYPE: Node type must be 'GROUP' or 'LEAF', received '${nodeType}'.`);
  }
}

export interface ExecutableDefinitionInput {
  trigger: unknown;
  condition_tree?: ConditionNode | null;
  action_steps: ActionStepDefinition[];
}

export function validateExecutableDefinition(def: ExecutableDefinitionInput): {
  trigger: Trigger;
  triggerIdentity: string;
} {
  if (!def || typeof def !== 'object') {
    throw new Error('INVALID_DEFINITION: Definition must be a non-null object.');
  }

  // 1. Validate Trigger
  const validatedTrigger = validateRuntimeTrigger(def.trigger);
  const triggerIdentity = deriveTriggerIdentity(validatedTrigger);

  // 2. Validate Condition Tree with derived trigger identity
  if (def.condition_tree) {
    validateConditionTree(def.condition_tree, triggerIdentity);
  }

  // 3. Validate Action Steps
  if (!Array.isArray(def.action_steps) || def.action_steps.length === 0) {
    throw new Error('INVALID_ACTION_STEPS: Executable definition must contain at least 1 action step.');
  }

  for (const step of def.action_steps) {
    if (!step.step_id || typeof step.step_id !== 'string') {
      throw new Error('INVALID_STEP_ID: Action step must specify a string step_id.');
    }
    const meta = getActionMetadata(step.action_type);
    if (!meta) {
      throw new Error(`UNKNOWN_ACTION_TYPE: Action type '${step.action_type}' is not recognized in action registry.`);
    }
    if (meta.V1_status === 'DEFERRED_V1') {
      throw new Error(`FORBIDDEN_DEFERRED_ACTION: Action '${step.action_type}' is DEFERRED_V1 and cannot be used in executable definitions.`);
    }
    if (step.action_version !== '1.0.0') {
      throw new Error(`UNSUPPORTED_ACTION_VERSION: Action version '${step.action_version}' is not supported. Expected '1.0.0'.`);
    }
    if (!step.input_mapping || typeof step.input_mapping !== 'object' || Array.isArray(step.input_mapping)) {
      throw new Error(`INVALID_INPUT_MAPPING: Action step '${step.step_id}' must specify an input_mapping object.`);
    }

    // Check required inputs are present in mapping
    if (meta.input_schema.required) {
      for (const reqField of meta.input_schema.required) {
        if (!(reqField in step.input_mapping) || step.input_mapping[reqField] === undefined || step.input_mapping[reqField] === null) {
          throw new Error(`MISSING_REQUIRED_INPUT_MAPPING: Action step '${step.step_id}' is missing required input '${reqField}'.`);
        }
      }
    }
  }

  return { trigger: validatedTrigger, triggerIdentity };
}

export function evaluateConditionTree(
  node: ConditionNode,
  facts: Record<string, unknown>,
  triggerIdentity: string
): boolean {
  // First ensure structure and trigger compatibility pass validation
  validateConditionTree(node, triggerIdentity);

  if (node.node_type === 'GROUP') {
    const group = node as ConditionGroupNode;
    if (group.operator === 'AND') {
      return group.children.every((child) => evaluateConditionTree(child, facts, triggerIdentity));
    } else if (group.operator === 'OR') {
      return group.children.some((child) => evaluateConditionTree(child, facts, triggerIdentity));
    }
    return false;
  }

  if (node.node_type === 'LEAF') {
    const leaf = node as ConditionLeafNode;
    const actualValue = facts[leaf.field_ref];
    const targetValue = leaf.value;

    switch (leaf.operator) {
      case 'equals':
        return actualValue === targetValue;
      case 'not_equals':
        return actualValue !== targetValue;
      case 'greater_than':
        return typeof actualValue === 'number' && typeof targetValue === 'number' && actualValue > targetValue;
      case 'less_than':
        return typeof actualValue === 'number' && typeof targetValue === 'number' && actualValue < targetValue;
      case 'greater_than_or_equal':
        return typeof actualValue === 'number' && typeof targetValue === 'number' && actualValue >= targetValue;
      case 'less_than_or_equal':
        return typeof actualValue === 'number' && typeof targetValue === 'number' && actualValue <= targetValue;
      case 'contains':
        if (typeof actualValue === 'string' && typeof targetValue === 'string') {
          return actualValue.toLowerCase().includes(targetValue.toLowerCase());
        }
        if (Array.isArray(actualValue)) {
          return actualValue.includes(targetValue);
        }
        return false;
      case 'in':
        return Array.isArray(targetValue) && targetValue.includes(actualValue);
      case 'not_in':
        return Array.isArray(targetValue) && !targetValue.includes(actualValue);
      default:
        throw new Error(`UNSUPPORTED_LEAF_OPERATOR: Operator '${leaf.operator}' evaluation not implemented.`);
    }
  }

  return false;
}
