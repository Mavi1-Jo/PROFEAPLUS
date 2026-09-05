import { describe, it, expect } from 'vitest';
import {
  evaluateConditionTree,
  validateConditionTree,
  validateExecutableDefinition,
  MAX_CONDITION_TREE_DEPTH,
  MAX_CONDITION_TREE_NODES,
} from '@/lib/automation/engine/condition-evaluator';
import { ConditionNode, ActionStepDefinition } from '@/lib/automation/types';

describe('Automation Engine V1: Condition Tree & Executable Definition Evaluator (Unit & Negative)', () => {
  it('evaluates simple LEAF condition correctly', () => {
    const leaf: ConditionNode = {
      node_type: 'LEAF',
      field_ref: 'event.score_percentage',
      operator: 'less_than',
      value: 60,
    };

    expect(evaluateConditionTree(leaf, { 'event.score_percentage': 55 }, 'assessment.graded')).toBe(true);
    expect(evaluateConditionTree(leaf, { 'event.score_percentage': 60 }, 'assessment.graded')).toBe(false);
    expect(evaluateConditionTree(leaf, { 'event.score_percentage': 75 }, 'assessment.graded')).toBe(false);
  });

  it('evaluates GROUP node with AND and OR logic', () => {
    const tree: ConditionNode = {
      node_type: 'GROUP',
      operator: 'AND',
      children: [
        {
          node_type: 'LEAF',
          field_ref: 'event.score_percentage',
          operator: 'less_than',
          value: 60,
        },
        {
          node_type: 'GROUP',
          operator: 'OR',
          children: [
            {
              node_type: 'LEAF',
              field_ref: 'student.grade_level',
              operator: 'equals',
              value: '5to Basico',
            },
            {
              node_type: 'LEAF',
              field_ref: 'signal.consecutive_low_scores',
              operator: 'greater_than_or_equal',
              value: 2,
            },
          ],
        },
      ],
    };

    // Both AND branches pass
    expect(
      evaluateConditionTree(tree, {
        'event.score_percentage': 50,
        'student.grade_level': '5to Basico',
        'signal.consecutive_low_scores': 1,
      }, 'assessment.graded')
    ).toBe(true);

    // Second OR branch passes
    expect(
      evaluateConditionTree(tree, {
        'event.score_percentage': 50,
        'student.grade_level': '6to Basico',
        'signal.consecutive_low_scores': 3,
      }, 'assessment.graded')
    ).toBe(true);

    // First branch fails
    expect(
      evaluateConditionTree(tree, {
        'event.score_percentage': 70,
        'student.grade_level': '5to Basico',
        'signal.consecutive_low_scores': 3,
      }, 'assessment.graded')
    ).toBe(false);
  });

  it('fails closed on unknown condition field ref', () => {
    const invalidLeaf = {
      node_type: 'LEAF',
      field_ref: 'unregistered.custom_field',
      operator: 'equals',
      value: 'foo',
    } as unknown as ConditionNode;

    expect(() => validateConditionTree(invalidLeaf, 'assessment.graded')).toThrow(/UNKNOWN_CONDITION_FIELD/);
  });

  it('fails closed when operator is unsupported for field data type', () => {
    const invalidLeaf = {
      node_type: 'LEAF',
      field_ref: 'teacher.auto_draft_opt_in', // boolean field
      operator: 'greater_than', // invalid for boolean
      value: true,
    } as unknown as ConditionNode;

    expect(() => validateConditionTree(invalidLeaf, 'assessment.graded')).toThrow(/INVALID_OPERATOR_FOR_FIELD/);
  });

  it('fails closed if GROUP node contains leaf properties', () => {
    const invalidGroup = {
      node_type: 'GROUP',
      operator: 'AND',
      field_ref: 'event.score',
      value: 10,
      children: [
        {
          node_type: 'LEAF',
          field_ref: 'event.score',
          operator: 'equals',
          value: 10,
        },
      ],
    } as unknown as ConditionNode;

    expect(() => validateConditionTree(invalidGroup, 'assessment.graded')).toThrow(/INVALID_GROUP_STRUCTURE/);
  });

  it('fails closed if LEAF node contains children', () => {
    const invalidLeaf = {
      node_type: 'LEAF',
      field_ref: 'event.score',
      operator: 'equals',
      value: 10,
      children: [],
    } as unknown as ConditionNode;

    expect(() => validateConditionTree(invalidLeaf, 'assessment.graded')).toThrow(/INVALID_LEAF_STRUCTURE/);
  });

  it('enforces maximum depth limit safeguard of 3', () => {
    expect(MAX_CONDITION_TREE_DEPTH).toBe(3);

    // Build a tree with depth = 4 (exceeds max depth of 3)
    let deepTree: ConditionNode = {
      node_type: 'LEAF',
      field_ref: 'event.score',
      operator: 'equals',
      value: 10,
    };

    for (let d = 0; d < 3; d++) {
      deepTree = {
        node_type: 'GROUP',
        operator: 'AND',
        children: [deepTree],
      };
    }

    expect(() => validateConditionTree(deepTree, 'assessment.graded')).toThrow(/CONDITION_DEPTH_LIMIT_EXCEEDED/);
  });

  it('enforces maximum node count safeguard of 10', () => {
    expect(MAX_CONDITION_TREE_NODES).toBe(10);

    // Build a tree with 11 nodes (1 group + 10 leaves)
    const children: ConditionNode[] = [];
    for (let i = 0; i < 10; i++) {
      children.push({
        node_type: 'LEAF',
        field_ref: 'event.score',
        operator: 'equals',
        value: i,
      });
    }

    const largeTree: ConditionNode = {
      node_type: 'GROUP',
      operator: 'OR',
      children,
    };

    expect(() => validateConditionTree(largeTree, 'assessment.graded')).toThrow(/CONDITION_NODE_LIMIT_EXCEEDED/);
  });

  it('validates trigger-specific field applicability fail-closed', () => {
    const eventScoreLeaf: ConditionNode = {
      node_type: 'LEAF',
      field_ref: 'event.score',
      operator: 'greater_than',
      value: 50,
    };

    // event.score is valid for assessment.graded
    expect(() => validateConditionTree(eventScoreLeaf, 'assessment.graded')).not.toThrow();

    // event.score is invalid for monthly_plan.approved
    expect(() => validateConditionTree(eventScoreLeaf, 'monthly_plan.approved')).toThrow(
      /INCOMPATIBLE_FIELD_TRIGGER/
    );

    const monthLeaf: ConditionNode = {
      node_type: 'LEAF',
      field_ref: 'event.month',
      operator: 'equals',
      value: 9,
    };

    // event.month is valid for monthly_plan.approved
    expect(() => validateConditionTree(monthLeaf, 'monthly_plan.approved')).not.toThrow();

    // event.month is invalid for assessment.graded
    expect(() => validateConditionTree(monthLeaf, 'assessment.graded')).toThrow(
      /INCOMPATIBLE_FIELD_TRIGGER/
    );

    const missingEvalsLeaf: ConditionNode = {
      node_type: 'LEAF',
      field_ref: 'planning.missing_evaluations_count',
      operator: 'greater_than',
      value: 0,
    };

    // planning.missing_evaluations_count is valid only for SCHEDULE
    expect(() => validateConditionTree(missingEvalsLeaf, 'SCHEDULE')).not.toThrow();
    expect(() => validateConditionTree(missingEvalsLeaf, 'assessment.graded')).toThrow(
      /INCOMPATIBLE_FIELD_TRIGGER/
    );
  });

  it('validates LEAF value type against registered field value_type', () => {
    // 1. Number field with string value => reject
    const badNumberLeaf = {
      node_type: 'LEAF',
      field_ref: 'event.score',
      operator: 'equals',
      value: 'not_a_number',
    } as unknown as ConditionNode;

    expect(() => validateConditionTree(badNumberLeaf, 'assessment.graded')).toThrow(
      /INVALID_LEAF_VALUE_TYPE/
    );

    // 2. String field with boolean value => reject
    const badStringLeaf = {
      node_type: 'LEAF',
      field_ref: 'student.grade_level',
      operator: 'equals',
      value: true,
    } as unknown as ConditionNode;

    expect(() => validateConditionTree(badStringLeaf, 'assessment.graded')).toThrow(
      /INVALID_LEAF_VALUE_TYPE/
    );

    // 3. Set operator 'in' with non-array value => reject
    const badSetLeaf = {
      node_type: 'LEAF',
      field_ref: 'student.grade_level',
      operator: 'in',
      value: 'not_an_array',
    } as unknown as ConditionNode;

    expect(() => validateConditionTree(badSetLeaf, 'assessment.graded')).toThrow(
      /INVALID_LEAF_VALUE_TYPE/
    );
  });

  it('routes executable definition validation through single validator fail-closed', () => {
    const validStep: ActionStepDefinition = {
      step_id: 's_1',
      action_type: 'reinforcement.draft_exercises',
      action_version: '1.0.0',
      input_mapping: {
        student_id: '11111111-1111-4111-8111-111111111111',
        objective_id: '22222222-2222-4222-8222-222222222222',
      },
    };

    // Valid executable definition
    const validResult = validateExecutableDefinition({
      trigger: {
        trigger_type: 'DOMAIN_EVENT',
        event_type: 'assessment.graded',
      },
      condition_tree: {
        node_type: 'LEAF',
        field_ref: 'event.score_percentage',
        operator: 'less_than',
        value: 60,
      },
      action_steps: [validStep],
    });

    expect(validResult.triggerIdentity).toBe('assessment.graded');

    // Incompatible condition field with trigger => reject
    expect(() =>
      validateExecutableDefinition({
        trigger: {
          trigger_type: 'DOMAIN_EVENT',
          event_type: 'monthly_plan.approved',
        },
        condition_tree: {
          node_type: 'LEAF',
          field_ref: 'event.score_percentage', // incompatible with monthly_plan.approved
          operator: 'less_than',
          value: 60,
        },
        action_steps: [validStep],
      })
    ).toThrow(/INCOMPATIBLE_FIELD_TRIGGER/);

    // DEFERRED_V1 action in executable definition => reject
    expect(() =>
      validateExecutableDefinition({
        trigger: {
          trigger_type: 'DOMAIN_EVENT',
          event_type: 'assessment.graded',
        },
        action_steps: [
          {
            step_id: 's_exp',
            action_type: 'export.generate_signed_pdf_download',
            action_version: '1.0.0',
            input_mapping: { report_id: 'r_1' },
          },
        ],
      })
    ).toThrow(/FORBIDDEN_DEFERRED_ACTION/);
  });
});
