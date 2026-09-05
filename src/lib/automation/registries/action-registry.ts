/**
 * PROFE A+ — Action Registry
 * Frozen Architecture Reference: A00V15R1
 * Canonical Inventory: INVENTORIES/automation_action_catalog.json
 */

import { ActionType, ActionLifecycleStatus, ApprovalPreference } from '../types';

export interface SourceEvidenceRecord {
  source_path: string;
  source_symbol: string;
  source_start_line: number;
  source_end_line: number;
  source_sha256: string;
  evidence_status: string;
  fact_supported: string;
  confidence: string;
}

export interface JsonSchemaProperty {
  type: string;
  items?: { type: string };
  format?: string;
  enum?: string[];
}

export interface JsonSchemaRecord {
  type: string;
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
  additionalProperties?: boolean;
}

export interface ActionMetadataRecord {
  action_type: ActionType;
  action_version: string;
  functional_domain: string;
  V1_status: ActionLifecycleStatus;
  current_source_support: string;
  current_source_support_status: string;
  domain_service_boundary: string;
  required_context: string[];
  input_schema: JsonSchemaRecord;
  proposal_schema: JsonSchemaRecord | { type: 'null' };
  commit_schema: JsonSchemaRecord;
  authorization_policy: string;
  risk_level: string;
  minimum_approval_policy: ApprovalPreference;
  supports_prepare: boolean;
  supports_commit: boolean;
  mutates_product: boolean;
  external_side_effect: boolean;
  uses_ai: boolean;
  deterministic_output: boolean;
  idempotency_supported: boolean;
  idempotency_strategy: string;
  retryable: boolean;
  events_emitted: string[];
  audit_requirements: string[];
  source_evidence: SourceEvidenceRecord[];
  description: string;
}

export const APPROVAL_POLICY_ORDER: Record<ApprovalPreference, number> = {
  AUTO_ALLOWED: 1,
  POLICY_OPTIONAL: 2,
  ALWAYS_HUMAN_APPROVAL: 3,
};

export const ACTION_REGISTRY: Record<ActionType, ActionMetadataRecord> = {
  "reinforcement.draft_exercises": {
    "action_type": "reinforcement.draft_exercises",
    "action_version": "1.0.0",
    "functional_domain": "Reinforcement",
    "V1_status": "ACTIVE_V1",
    "current_source_support": "CURRENT_RELATED_CAPABILITY",
    "current_source_support_status": "CURRENT_RELATED_OPERATION",
    "domain_service_boundary": "src/lib/domains/reinforcement/reinforcement-service.ts",
    "required_context": [
      "student_context",
      "course_context"
    ],
    "input_schema": {
      "type": "object",
      "properties": {
        "student_id": {
          "type": "string"
        },
        "objective_id": {
          "type": "string"
        }
      },
      "required": [
        "student_id",
        "objective_id"
      ],
      "additionalProperties": false
    },
    "proposal_schema": {
      "type": "object",
      "properties": {
        "draft_exercises": {
          "type": "array",
          "items": {
            "type": "object"
          }
        }
      },
      "required": [
        "draft_exercises"
      ],
      "additionalProperties": false
    },
    "commit_schema": {
      "type": "object",
      "properties": {
        "suggestion_id": {
          "type": "string"
        }
      },
      "required": [
        "suggestion_id"
      ],
      "additionalProperties": false
    },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R1_GENERATE_REVERSIBLE_DRAFT",
    "minimum_approval_policy": "POLICY_OPTIONAL",
    "supports_prepare": true,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": true,
    "deterministic_output": false,
    "idempotency_supported": true,
    "idempotency_strategy": "PERSISTED_PROPOSAL_HASH",
    "retryable": true,
    "events_emitted": [
      "reinforcement.suggested"
    ],
    "audit_requirements": [
      "INPUT_HASH",
      "OUTPUT_HASH",
      "PROPOSAL_HASH"
    ],
    "source_evidence": [
      {
        "source_path": "src/app/actions/reinforcement.ts",
        "source_symbol": "generateReinforcementSuggestion",
        "source_start_line": 300,
        "source_end_line": 335,
        "source_sha256": "ca5cde4bca3ad529457cfffddd503d8589571acf23579405a6ca378ba4a1d385",
        "evidence_status": "CURRENT_RELATED_OPERATION",
        "fact_supported": "Current reinforcement suggestion generation operation in Server Actions",
        "confidence": "HIGH"
      }
    ],
    "description": "Prepares targeted draft reinforcement exercises; commits to reinforcement_suggestions on approval."
  },
  "communication.draft_guardian_message": {
    "action_type": "communication.draft_guardian_message",
    "action_version": "1.0.0",
    "functional_domain": "Teacher Operations",
    "V1_status": "ACTIVE_V1",
    "current_source_support": "REQUIRES_SERVICE_EXTRACTION",
    "current_source_support_status": "CURRENT_RELATED_OPERATION",
    "domain_service_boundary": "src/lib/domains/messages/messages-service.ts",
    "required_context": [
      "student_context",
      "guardian_context"
    ],
    "input_schema": {
      "type": "object",
      "properties": {
        "student_id": {
          "type": "string"
        },
        "topic": {
          "type": "string"
        }
      },
      "required": [
        "student_id",
        "topic"
      ],
      "additionalProperties": false
    },
    "proposal_schema": {
      "type": "object",
      "properties": {
        "draft_body": {
          "type": "string"
        },
        "recipient_name": {
          "type": "string"
        }
      },
      "required": [
        "draft_body"
      ],
      "additionalProperties": false
    },
    "commit_schema": {
      "type": "object",
      "properties": {
        "message_id": {
          "type": "string"
        }
      },
      "required": [
        "message_id"
      ],
      "additionalProperties": false
    },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R1_GENERATE_REVERSIBLE_DRAFT",
    "minimum_approval_policy": "ALWAYS_HUMAN_APPROVAL",
    "supports_prepare": true,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": true,
    "deterministic_output": false,
    "idempotency_supported": true,
    "idempotency_strategy": "PERSISTED_PROPOSAL_HASH",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": [
      "INPUT_HASH",
      "OUTPUT_HASH",
      "PROPOSAL_HASH",
      "APPROVAL_ID"
    ],
    "source_evidence": [
      {
        "source_path": "src/app/actions/messages.ts",
        "source_symbol": "generateMessage",
        "source_start_line": 12,
        "source_end_line": 47,
        "source_sha256": "812a1a1dd62005fb6d4de6f03368b3c253544f6a92023469efc26cf03a3f5578",
        "evidence_status": "CURRENT_RELATED_OPERATION",
        "fact_supported": "AI message draft generation operation in Server Actions",
        "confidence": "HIGH"
      }
    ],
    "description": "Prepares a personalized draft progress note for guardian; requires mandatory teacher approval."
  },
  "test_prep.generate_formative_quiz": {
    "action_type": "test_prep.generate_formative_quiz",
    "action_version": "1.0.0",
    "functional_domain": "Question Bank",
    "V1_status": "ACTIVE_V1",
    "current_source_support": "REQUIRES_SERVICE_EXTRACTION",
    "current_source_support_status": "CURRENT_RELATED_OPERATION",
    "domain_service_boundary": "src/lib/domains/test-prep/test-prep-service.ts",
    "required_context": [
      "course_context",
      "curriculum_context"
    ],
    "input_schema": {
      "type": "object",
      "properties": {
        "course_id": {
          "type": "string"
        },
        "topic": {
          "type": "string"
        }
      },
      "required": [
        "course_id",
        "topic"
      ],
      "additionalProperties": false
    },
    "proposal_schema": {
      "type": "object",
      "properties": {
        "questions": {
          "type": "array"
        }
      },
      "required": [
        "questions"
      ],
      "additionalProperties": false
    },
    "commit_schema": {
      "type": "object",
      "properties": {
        "quiz_document_id": {
          "type": "string"
        }
      },
      "required": [
        "quiz_document_id"
      ],
      "additionalProperties": false
    },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R1_GENERATE_REVERSIBLE_DRAFT",
    "minimum_approval_policy": "POLICY_OPTIONAL",
    "supports_prepare": true,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": true,
    "deterministic_output": false,
    "idempotency_supported": true,
    "idempotency_strategy": "PERSISTED_PROPOSAL_HASH",
    "retryable": true,
    "events_emitted": [
      "test_prep.generated"
    ],
    "audit_requirements": [
      "INPUT_HASH",
      "OUTPUT_HASH",
      "PROPOSAL_HASH"
    ],
    "source_evidence": [
      {
        "source_path": "src/app/actions/test-prep.ts",
        "source_symbol": "generateTestPrepQuestions",
        "source_start_line": 3134,
        "source_end_line": 3169,
        "source_sha256": "7dbcb64f4ac2a5c4f1e2743819193364bd631e827c77954b4990eca494c824bf",
        "evidence_status": "CURRENT_RELATED_OPERATION",
        "fact_supported": "AI test preparation question generation operation in Server Actions",
        "confidence": "HIGH"
      }
    ],
    "description": "Generates a 5-question review quiz in Question Bank targeting weak objectives."
  },
  "alert.create_teacher_alert": {
    "action_type": "alert.create_teacher_alert",
    "action_version": "1.0.0",
    "functional_domain": "Weekly Summary / Dashboard",
    "V1_status": "ACTIVE_V1",
    "current_source_support": "CURRENT_RELATED_CAPABILITY",
    "current_source_support_status": "CURRENT_RELATED_OPERATION",
    "domain_service_boundary": "src/lib/domains/alerts/alerts-service.ts",
    "required_context": [
      "teacher_context"
    ],
    "input_schema": {
      "type": "object",
      "properties": {
        "title": {
          "type": "string"
        },
        "message": {
          "type": "string"
        },
        "severity": {
          "type": "string"
        }
      },
      "required": [
        "title",
        "message"
      ],
      "additionalProperties": false
    },
    "proposal_schema": {
      "type": "null"
    },
    "commit_schema": {
      "type": "object",
      "properties": {
        "alert_id": {
          "type": "string"
        }
      },
      "required": [
        "alert_id"
      ],
      "additionalProperties": false
    },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R2_MODIFY_INTERNAL_PRODUCT_STATE",
    "minimum_approval_policy": "AUTO_ALLOWED",
    "supports_prepare": false,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": false,
    "deterministic_output": true,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_ALERT_KEY",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": [
      "INPUT_HASH",
      "OUTPUT_HASH"
    ],
    "source_evidence": [
      {
        "source_path": "src/app/actions/alerts.ts",
        "source_symbol": "getAlertSummary",
        "source_start_line": 541,
        "source_end_line": 565,
        "source_sha256": "1d81b5c90c0bdb0b310e1bc08b5bde10f14d24ac5779dd3976a4474fa504c2ee",
        "evidence_status": "CURRENT_RELATED_OPERATION",
        "fact_supported": "Teacher alert summary and alert query boundary",
        "confidence": "HIGH"
      }
    ],
    "description": "Creates an internal notification badge in teacher dashboard."
  },
  "task.create_teacher_task": {
    "action_type": "task.create_teacher_task",
    "action_version": "1.0.0",
    "functional_domain": "Weekly Summary / Dashboard",
    "V1_status": "ACTIVE_V1",
    "current_source_support": "COMPLETE",
    "current_source_support_status": "CURRENT_RELATED_OPERATION",
    "domain_service_boundary": "src/lib/domains/tasks/tasks-service.ts",
    "required_context": [
      "teacher_context"
    ],
    "input_schema": {
      "type": "object",
      "properties": {
        "task_text": {
          "type": "string"
        },
        "due_date": {
          "type": "string"
        }
      },
      "required": [
        "task_text"
      ],
      "additionalProperties": false
    },
    "proposal_schema": {
      "type": "null"
    },
    "commit_schema": {
      "type": "object",
      "properties": {
        "task_id": {
          "type": "string"
        }
      },
      "required": [
        "task_id"
      ],
      "additionalProperties": false
    },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R2_MODIFY_INTERNAL_PRODUCT_STATE",
    "minimum_approval_policy": "AUTO_ALLOWED",
    "supports_prepare": false,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": false,
    "deterministic_output": true,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_TASK_KEY",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": [
      "INPUT_HASH",
      "OUTPUT_HASH"
    ],
    "source_evidence": [
      {
        "source_path": "src/app/actions/tasks.ts",
        "source_symbol": "createManualTask",
        "source_start_line": 343,
        "source_end_line": 378,
        "source_sha256": "c3386a60ab1184b676b1400c2c2191e481a9f7f1d27226f5a32063f0568b016d",
        "evidence_status": "CURRENT_RELATED_OPERATION",
        "fact_supported": "Teacher manual task creation operation in Server Actions",
        "confidence": "HIGH"
      }
    ],
    "description": "Creates a pending to-do item in teacher dashboard."
  },
  "export.generate_signed_pdf_download": {
    "action_type": "export.generate_signed_pdf_download",
    "action_version": "1.0.0",
    "functional_domain": "Pedagogical Reports",
    "V1_status": "DEFERRED_V1",
    "current_source_support": "EXISTS_AS_API_ROUTE",
    "current_source_support_status": "EXACT_CURRENT_SYMBOL",
    "domain_service_boundary": "src/lib/domains/exports/exports-service.ts",
    "required_context": [
      "report_context"
    ],
    "input_schema": {
      "type": "object",
      "properties": {
        "report_id": {
          "type": "string"
        }
      },
      "required": [
        "report_id"
      ],
      "additionalProperties": false
    },
    "proposal_schema": {
      "type": "null"
    },
    "commit_schema": {
      "type": "object",
      "properties": {
        "download_url": {
          "type": "string"
        }
      },
      "required": [
        "download_url"
      ],
      "additionalProperties": false
    },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R0_READ_AND_GENERATE_ARTIFACT",
    "minimum_approval_policy": "AUTO_ALLOWED",
    "supports_prepare": false,
    "supports_commit": false,
    "mutates_product": false,
    "external_side_effect": false,
    "uses_ai": false,
    "deterministic_output": false,
    "idempotency_supported": false,
    "idempotency_strategy": "NONE",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": [
      "INPUT_HASH"
    ],
    "source_evidence": [
      {
        "source_path": "src/app/api/exports/report/[id]/route.ts",
        "source_symbol": "GET",
        "source_start_line": 20,
        "source_end_line": 152,
        "source_sha256": "cd48c0fbd643a9af0069b434f1b0ddd99d4ec72ca892418f448134519625858f",
        "evidence_status": "EXACT_CURRENT_SYMBOL",
        "fact_supported": "PDF export streaming endpoint",
        "confidence": "HIGH"
      }
    ],
    "description": "Deferred: Signed download URLs are short-lived expiring tokens best generated on-demand by user interaction rather than persisted by background automations."
  }
};

export function getActionMetadata(actionType: ActionType): ActionMetadataRecord | null {
  return ACTION_REGISTRY[actionType] || null;
}

export function resolveMonotonicApprovalPolicy(
  systemMinimum: ApprovalPreference,
  userPreference?: ApprovalPreference
): ApprovalPreference {
  if (!userPreference) {
    return systemMinimum;
  }
  const minRank = APPROVAL_POLICY_ORDER[systemMinimum];
  const userRank = APPROVAL_POLICY_ORDER[userPreference];
  return userRank >= minRank ? userPreference : systemMinimum;
}

export function validateJsonSchema(
  schema: JsonSchemaRecord | { type: 'null' },
  data: unknown
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (schema.type === 'null') {
    if (data !== null) {
      errors.push(`Expected null for type 'null', received ${data === undefined ? 'undefined' : typeof data}`);
    }
    return { valid: errors.length === 0, errors };
  }

  const objSchema = schema as JsonSchemaRecord;

  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    errors.push('Data must be a non-null object');
    return { valid: false, errors };
  }

  const record = data as Record<string, unknown>;

  // Check required fields
  if (objSchema.required) {
    for (const req of objSchema.required) {
      if (record[req] === undefined || record[req] === null) {
        errors.push('Missing required field: ' + req);
      }
    }
  }

  // Check additional properties
  if (objSchema.additionalProperties === false && objSchema.properties) {
    const allowedKeys = new Set(Object.keys(objSchema.properties));
    for (const key of Object.keys(record)) {
      if (!allowedKeys.has(key)) {
        errors.push("Additional property '" + key + "' is not allowed");
      }
    }
  }

  // Check property types
  if (objSchema.properties) {
    for (const [key, propDef] of Object.entries(objSchema.properties)) {
      const val = record[key];
      if (val === undefined || val === null) {
        continue; // Handled by required check if applicable
      }

      if (propDef.type === 'string') {
        if (typeof val !== 'string') {
          errors.push("Property '" + key + "' must be a string, received " + typeof val);
        }
      } else if (propDef.type === 'number') {
        if (typeof val !== 'number' || isNaN(val)) {
          errors.push("Property '" + key + "' must be a number, received " + typeof val);
        }
      } else if (propDef.type === 'boolean') {
        if (typeof val !== 'boolean') {
          errors.push("Property '" + key + "' must be a boolean, received " + typeof val);
        }
      } else if (propDef.type === 'array') {
        if (!Array.isArray(val)) {
          errors.push("Property '" + key + "' must be an array, received " + typeof val);
        } else if (propDef.items && propDef.items.type === 'object') {
          for (let i = 0; i < val.length; i++) {
            if (typeof val[i] !== 'object' || val[i] === null || Array.isArray(val[i])) {
              errors.push('Item ' + i + " in property '" + key + "' must be an object");
            }
          }
        }
      } else if (propDef.type === 'object') {
        if (typeof val !== 'object' || val === null || Array.isArray(val)) {
          errors.push("Property '" + key + "' must be an object, received " + typeof val);
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function validateActionInputPayload(
  actionType: ActionType,
  payload: Record<string, unknown>
): { valid: boolean; errors: string[] } {
  const metadata = ACTION_REGISTRY[actionType];
  if (!metadata) {
    return { valid: false, errors: ['Unknown action type: ' + actionType] };
  }

  if (metadata.V1_status === 'DEFERRED_V1') {
    return {
      valid: false,
      errors: ['Action ' + actionType + ' is DEFERRED_V1 and cannot be executed in V1 runtime'],
    };
  }

  return validateJsonSchema(metadata.input_schema, payload);
}

export function validateProposalOutput(
  actionType: ActionType,
  proposal: unknown
): { valid: boolean; errors: string[] } {
  const metadata = ACTION_REGISTRY[actionType];
  if (!metadata) {
    return { valid: false, errors: ['Unknown action type: ' + actionType] };
  }

  return validateJsonSchema(metadata.proposal_schema, proposal);
}

export function validateCommitResult(
  actionType: ActionType,
  commitResult: unknown
): { valid: boolean; errors: string[] } {
  const metadata = ACTION_REGISTRY[actionType];
  if (!metadata) {
    return { valid: false, errors: ['Unknown action type: ' + actionType] };
  }

  return validateJsonSchema(metadata.commit_schema, commitResult);
}
