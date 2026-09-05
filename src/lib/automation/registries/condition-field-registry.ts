/**
 * PROFE A+ — Condition Field Registry
 * Frozen Architecture Reference: A00V15R1
 * Canonical Inventory: INVENTORIES/automation_condition_field_registry.json
 */

import { ConditionFieldRef, ConditionLeafOperator } from '../types';

export const MAX_CONDITION_TREE_DEPTH = 3;
export const MAX_CONDITION_TREE_NODES = 10;

export interface ConditionFieldMetadata {
  field_ref: ConditionFieldRef;
  source: string;
  value_type: 'number' | 'string' | 'boolean';
  allowed_operators: ConditionLeafOperator[];
  sensitivity: string;
  context_provider: string | null;
  applicable_triggers: string[];
}

export const CONDITION_FIELD_REGISTRY: Record<ConditionFieldRef, ConditionFieldMetadata> = {
  "event.score_percentage": {
    "field_ref": "event.score_percentage",
    "source": "EVENT_FACT",
    "value_type": "number",
    "allowed_operators": [
      "equals",
      "not_equals",
      "greater_than",
      "less_than",
      "greater_than_or_equal",
      "less_than_or_equal"
    ],
    "sensitivity": "CONFIDENTIAL_PEDAGOGICAL",
    "context_provider": null,
    "applicable_triggers": [
      "assessment.graded"
    ]
  },
  "event.score": {
    "field_ref": "event.score",
    "source": "EVENT_FACT",
    "value_type": "number",
    "allowed_operators": [
      "equals",
      "not_equals",
      "greater_than",
      "less_than",
      "greater_than_or_equal",
      "less_than_or_equal"
    ],
    "sensitivity": "CONFIDENTIAL_PEDAGOGICAL",
    "context_provider": null,
    "applicable_triggers": [
      "assessment.graded"
    ]
  },
  "event.rubric_id": {
    "field_ref": "event.rubric_id",
    "source": "EVENT_FACT",
    "value_type": "string",
    "allowed_operators": [
      "equals",
      "not_equals",
      "in",
      "not_in"
    ],
    "sensitivity": "INTERNAL_PEDAGOGICAL",
    "context_provider": null,
    "applicable_triggers": [
      "assessment.graded"
    ]
  },
  "event.month": {
    "field_ref": "event.month",
    "source": "EVENT_FACT",
    "value_type": "number",
    "allowed_operators": [
      "equals",
      "not_equals",
      "greater_than",
      "less_than",
      "in"
    ],
    "sensitivity": "INTERNAL_PEDAGOGICAL",
    "context_provider": null,
    "applicable_triggers": [
      "monthly_plan.approved"
    ]
  },
  "event.year": {
    "field_ref": "event.year",
    "source": "EVENT_FACT",
    "value_type": "number",
    "allowed_operators": [
      "equals",
      "not_equals",
      "greater_than",
      "less_than"
    ],
    "sensitivity": "INTERNAL_PEDAGOGICAL",
    "context_provider": null,
    "applicable_triggers": [
      "monthly_plan.approved"
    ]
  },
  "event.report_type": {
    "field_ref": "event.report_type",
    "source": "EVENT_FACT",
    "value_type": "string",
    "allowed_operators": [
      "equals",
      "not_equals",
      "in"
    ],
    "sensitivity": "HIGHLY_CONFIDENTIAL",
    "context_provider": null,
    "applicable_triggers": [
      "pedagogical_report.approved"
    ]
  },
  "event.subject": {
    "field_ref": "event.subject",
    "source": "EVENT_FACT",
    "value_type": "string",
    "allowed_operators": [
      "equals",
      "not_equals",
      "contains",
      "in"
    ],
    "sensitivity": "INTERNAL_PEDAGOGICAL",
    "context_provider": null,
    "applicable_triggers": [
      "test_prep.generated"
    ]
  },
  "signal.consecutive_low_scores": {
    "field_ref": "signal.consecutive_low_scores",
    "source": "DERIVED_SIGNAL",
    "value_type": "number",
    "allowed_operators": [
      "greater_than",
      "greater_than_or_equal",
      "equals"
    ],
    "sensitivity": "CONFIDENTIAL_PEDAGOGICAL",
    "context_provider": "student_context",
    "applicable_triggers": [
      "assessment.graded"
    ]
  },
  "signal.objective_failure_rate": {
    "field_ref": "signal.objective_failure_rate",
    "source": "DERIVED_SIGNAL",
    "value_type": "number",
    "allowed_operators": [
      "greater_than",
      "greater_than_or_equal"
    ],
    "sensitivity": "CONFIDENTIAL_PEDAGOGICAL",
    "context_provider": "course_context",
    "applicable_triggers": [
      "assessment.graded"
    ]
  },
  "planning.missing_evaluations_count": {
    "field_ref": "planning.missing_evaluations_count",
    "source": "CONTEXT_PROVIDER",
    "value_type": "number",
    "allowed_operators": [
      "greater_than",
      "greater_than_or_equal",
      "equals"
    ],
    "sensitivity": "INTERNAL_PEDAGOGICAL",
    "context_provider": "curriculum_context",
    "applicable_triggers": [
      "SCHEDULE"
    ]
  },
  "student.grade_level": {
    "field_ref": "student.grade_level",
    "source": "CONTEXT_PROVIDER",
    "value_type": "string",
    "allowed_operators": [
      "equals",
      "not_equals",
      "in"
    ],
    "sensitivity": "INTERNAL_PEDAGOGICAL",
    "context_provider": "student_context",
    "applicable_triggers": [
      "assessment.graded",
      "SCHEDULE",
      "MANUAL"
    ]
  },
  "course.subject_name": {
    "field_ref": "course.subject_name",
    "source": "CONTEXT_PROVIDER",
    "value_type": "string",
    "allowed_operators": [
      "equals",
      "not_equals",
      "contains"
    ],
    "sensitivity": "INTERNAL_PEDAGOGICAL",
    "context_provider": "course_context",
    "applicable_triggers": [
      "assessment.graded",
      "monthly_plan.approved",
      "SCHEDULE",
      "MANUAL"
    ]
  },
  "teacher.auto_draft_opt_in": {
    "field_ref": "teacher.auto_draft_opt_in",
    "source": "CONTEXT_PROVIDER",
    "value_type": "boolean",
    "allowed_operators": [
      "equals"
    ],
    "sensitivity": "INTERNAL_CONFIG",
    "context_provider": "teacher_context",
    "applicable_triggers": [
      "assessment.graded",
      "SCHEDULE",
      "MANUAL"
    ]
  },
  "guardian.contact_status": {
    "field_ref": "guardian.contact_status",
    "source": "CONTEXT_PROVIDER",
    "value_type": "string",
    "allowed_operators": [
      "equals",
      "not_equals"
    ],
    "sensitivity": "CONFIDENTIAL_PII",
    "context_provider": "guardian_context",
    "applicable_triggers": [
      "assessment.graded",
      "MANUAL"
    ]
  },
  "report.period_name": {
    "field_ref": "report.period_name",
    "source": "CONTEXT_PROVIDER",
    "value_type": "string",
    "allowed_operators": [
      "equals",
      "not_equals",
      "in"
    ],
    "sensitivity": "INTERNAL_PEDAGOGICAL",
    "context_provider": "report_context",
    "applicable_triggers": [
      "pedagogical_report.approved",
      "MANUAL"
    ]
  }
};

export function getConditionField(fieldRef: ConditionFieldRef): ConditionFieldMetadata | null {
  return CONDITION_FIELD_REGISTRY[fieldRef] || null;
}
