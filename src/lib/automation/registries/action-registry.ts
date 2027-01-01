/**
 * PROFE A+ — Action Registry
 * Frozen Architecture Reference: A00V15R1
 * Canonical Inventory: INVENTORIES/automation_action_catalog.json
 */

import {
  ActionType,
  ActionTypeV1,
  ActionTypeV2,
  ActionLifecycleStatus,
  ApprovalPreference,
} from '../types';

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

export const ACTION_REGISTRY: Record<ActionType, ActionMetadataRecord> = ({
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
        },
        "course_id": {
          "type": "string"
        },
        "student_id": {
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
}) as unknown as Record<ActionType, ActionMetadataRecord>;

// ── V2 Action Types (Prompt Maestro v18 §129) ──────────────

export const ACTION_REGISTRY_V2: Record<ActionTypeV2, ActionMetadataRecord> = {
  "communication.draft_course_message": {
    "action_type": "communication.draft_course_message",
    "action_version": "2.0.0",
    "functional_domain": "Communications",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "PARTIAL_MESSAGES_TS",
    "current_source_support_status": "NEEDS_EXTENSION",
    "domain_service_boundary": "src/lib/domains/communications/communication-service.ts",
    "required_context": ["course_context", "template_context"],
    "input_schema": { "type": "object", "properties": { "course_id": { "type": "string" }, "template_id": { "type": "string" }, "channel": { "type": "string" } }, "required": ["course_id"], "additionalProperties": false },
    "proposal_schema": { "type": "object", "properties": { "draft_content": { "type": "string" }, "recipients": { "type": "array" } }, "required": ["draft_content"] },
    "commit_schema": { "type": "object", "properties": { "message_id": { "type": "string" } }, "required": ["message_id"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R1_REVERSIBLE_MUTATION",
    "minimum_approval_policy": "POLICY_OPTIONAL",
    "supports_prepare": true,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": true,
    "deterministic_output": false,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_DRAFT_KEY",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": ["INPUT_HASH", "OUTPUT_HASH", "PROPOSAL_HASH"],
    "source_evidence": [],
    "description": "V2: Draft course message using templates and AI. Requires preview before send."
  },
  "communication.draft_family_notification": {
    "action_type": "communication.draft_family_notification",
    "action_version": "1.0.0",
    "functional_domain": "Communications",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "PARTIAL_MESSAGES_TS",
    "current_source_support_status": "NEEDS_EXTENSION",
    "domain_service_boundary": "src/lib/domains/communications/communication-service.ts",
    "required_context": ["student_context", "guardian_context"],
    "input_schema": { "type": "object", "properties": { "student_ids": { "type": "array" }, "reason": { "type": "string" } }, "required": ["student_ids"], "additionalProperties": false },
    "proposal_schema": { "type": "object", "properties": { "draft_content": { "type": "string" }, "requires_consent": { "type": "boolean" } }, "required": ["draft_content"] },
    "commit_schema": { "type": "object", "properties": { "notification_id": { "type": "string" } }, "required": ["notification_id"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R2_MANDATORY_APPROVAL",
    "minimum_approval_policy": "ALWAYS_HUMAN_APPROVAL",
    "supports_prepare": true,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": true,
    "uses_ai": true,
    "deterministic_output": false,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_NOTIFICATION_KEY",
    "retryable": false,
    "events_emitted": [],
    "audit_requirements": ["INPUT_HASH", "OUTPUT_HASH", "PROPOSAL_HASH", "APPROVAL_HASH"],
    "source_evidence": [],
    "description": "V2: Draft family notification. ALWAYS requires teacher approval and consent."
  },
  "communication.send_reminder": {
    "action_type": "communication.send_reminder",
    "action_version": "1.0.0",
    "functional_domain": "Communications",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "PARTIAL_MESSAGES_TS",
    "current_source_support_status": "NEEDS_EXTENSION",
    "domain_service_boundary": "src/lib/domains/communications/communication-service.ts",
    "required_context": ["task_context"],
    "input_schema": { "type": "object", "properties": { "task_id": { "type": "string" } }, "required": ["task_id"], "additionalProperties": false },
    "proposal_schema": { "type": "null" },
    "commit_schema": { "type": "object", "properties": { "reminder_id": { "type": "string" } }, "required": ["reminder_id"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R1_REVERSIBLE_MUTATION",
    "minimum_approval_policy": "POLICY_OPTIONAL",
    "supports_prepare": false,
    "supports_commit": true,
    "mutates_product": false,
    "external_side_effect": true,
    "uses_ai": false,
    "deterministic_output": true,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_REMINDER_KEY",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": ["INPUT_HASH"],
    "source_evidence": [],
    "description": "V2: Send task reminder. Subject to consent, quiet hours, frequency caps."
  },
  "test_prep.generate_preparation_material": {
    "action_type": "test_prep.generate_preparation_material",
    "action_version": "1.0.0",
    "functional_domain": "Test Preparation",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "PARTIAL_TEST_PREP_TS",
    "current_source_support_status": "NEEDS_EXTENSION",
    "domain_service_boundary": "src/lib/domains/test-prep/test-prep-service.ts",
    "required_context": ["syllabus_context", "course_context"],
    "input_schema": { "type": "object", "properties": { "syllabus_id": { "type": "string" } }, "required": ["syllabus_id"], "additionalProperties": false },
    "proposal_schema": { "type": "object", "properties": { "material_draft": { "type": "string" } }, "required": ["material_draft"] },
    "commit_schema": { "type": "object", "properties": { "material_id": { "type": "string" } }, "required": ["material_id"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R1_REVERSIBLE_MUTATION",
    "minimum_approval_policy": "POLICY_OPTIONAL",
    "supports_prepare": true,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": true,
    "deterministic_output": false,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_MATERIAL_KEY",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": ["INPUT_HASH", "OUTPUT_HASH"],
    "source_evidence": [],
    "description": "V2: Generate preparation material from syllabus using AI. Draft for teacher review."
  },
  "alert.create_risk_alert": {
    "action_type": "alert.create_risk_alert",
    "action_version": "1.0.0",
    "functional_domain": "Alerts",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "PARTIAL_ALERTS_TS",
    "current_source_support_status": "NEEDS_EXTENSION",
    "domain_service_boundary": "src/lib/domains/alerts/alert-service.ts",
    "required_context": ["student_context", "risk_signal_context"],
    "input_schema": { "type": "object", "properties": { "signal_type": { "type": "string" }, "student_id": { "type": "string" } }, "required": ["signal_type"], "additionalProperties": false },
    "proposal_schema": { "type": "null" },
    "commit_schema": { "type": "object", "properties": { "alert_id": { "type": "string" } }, "required": ["alert_id"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R1_REVERSIBLE_MUTATION",
    "minimum_approval_policy": "POLICY_OPTIONAL",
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
    "audit_requirements": ["INPUT_HASH"],
    "source_evidence": [],
    "description": "V2: Create multi-factor risk alert for teacher dashboard. MF09 combined signal."
  },
  "report.generate_unit_report": {
    "action_type": "report.generate_unit_report",
    "action_version": "1.0.0",
    "functional_domain": "Reports",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "PARTIAL_REPORT_TS",
    "current_source_support_status": "NEEDS_EXTENSION",
    "domain_service_boundary": "src/lib/domains/reports/report-service.ts",
    "required_context": ["unit_context", "course_context"],
    "input_schema": { "type": "object", "properties": { "unit_id": { "type": "string" } }, "required": ["unit_id"], "additionalProperties": false },
    "proposal_schema": { "type": "object", "properties": { "report_draft": { "type": "string" } }, "required": ["report_draft"] },
    "commit_schema": { "type": "object", "properties": { "report_id": { "type": "string" } }, "required": ["report_id"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R2_MANDATORY_APPROVAL",
    "minimum_approval_policy": "ALWAYS_HUMAN_APPROVAL",
    "supports_prepare": true,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": true,
    "deterministic_output": false,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_REPORT_KEY",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": ["INPUT_HASH", "OUTPUT_HASH", "PROPOSAL_HASH"],
    "source_evidence": [],
    "description": "V2: Generate unit report consolidating evaluations, attendance, activities. Draft for approval."
  },
  "report.generate_evidence_report": {
    "action_type": "report.generate_evidence_report",
    "action_version": "1.0.0",
    "functional_domain": "Reports",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "PARTIAL_REPORT_TS",
    "current_source_support_status": "NEEDS_EXTENSION",
    "domain_service_boundary": "src/lib/domains/reports/report-service.ts",
    "required_context": ["evidence_context"],
    "input_schema": { "type": "object", "properties": { "period": { "type": "string" } }, "required": ["period"], "additionalProperties": false },
    "proposal_schema": { "type": "object", "properties": { "report_draft": { "type": "string" } }, "required": ["report_draft"] },
    "commit_schema": { "type": "object", "properties": { "report_id": { "type": "string" } }, "required": ["report_id"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R2_MANDATORY_APPROVAL",
    "minimum_approval_policy": "ALWAYS_HUMAN_APPROVAL",
    "supports_prepare": true,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": true,
    "deterministic_output": false,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_REPORT_KEY",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": ["INPUT_HASH", "OUTPUT_HASH", "PROPOSAL_HASH"],
    "source_evidence": [],
    "description": "V2: Generate periodic evidence/portfolio report. Draft for approval."
  },
  "resource.publish_to_library": {
    "action_type": "resource.publish_to_library",
    "action_version": "1.0.0",
    "functional_domain": "Resources",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "PARTIAL_RESOURCES_TS",
    "current_source_support_status": "NEEDS_EXTENSION",
    "domain_service_boundary": "src/lib/domains/resources/resource-service.ts",
    "required_context": ["resource_context"],
    "input_schema": { "type": "object", "properties": { "resource_id": { "type": "string" } }, "required": ["resource_id"], "additionalProperties": false },
    "proposal_schema": { "type": "null" },
    "commit_schema": { "type": "object", "properties": { "library_entry_id": { "type": "string" } }, "required": ["library_entry_id"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R1_REVERSIBLE_MUTATION",
    "minimum_approval_policy": "POLICY_OPTIONAL",
    "supports_prepare": false,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": false,
    "deterministic_output": true,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_RESOURCE_KEY",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": ["INPUT_HASH"],
    "source_evidence": [],
    "description": "V2: Classify, tag, version and publish resource to internal library."
  },
  "meeting.generate_summary": {
    "action_type": "meeting.generate_summary",
    "action_version": "1.0.0",
    "functional_domain": "Meetings",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "NONE",
    "current_source_support_status": "NEW_V2",
    "domain_service_boundary": "src/lib/domains/meetings/meeting-service.ts",
    "required_context": ["meeting_context"],
    "input_schema": { "type": "object", "properties": { "meeting_id": { "type": "string" } }, "required": ["meeting_id"], "additionalProperties": false },
    "proposal_schema": { "type": "object", "properties": { "summary_draft": { "type": "string" }, "agreements": { "type": "array" } }, "required": ["summary_draft"] },
    "commit_schema": { "type": "object", "properties": { "summary_id": { "type": "string" } }, "required": ["summary_id"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R2_MANDATORY_APPROVAL",
    "minimum_approval_policy": "ALWAYS_HUMAN_APPROVAL",
    "supports_prepare": true,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": true,
    "deterministic_output": false,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_MEETING_KEY",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": ["INPUT_HASH", "OUTPUT_HASH", "PROPOSAL_HASH"],
    "source_evidence": [],
    "description": "V2: Generate meeting summary draft. NEVER invents agreements. Teacher validates."
  },
  "meeting.schedule_followup": {
    "action_type": "meeting.schedule_followup",
    "action_version": "1.0.0",
    "functional_domain": "Meetings",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "NONE",
    "current_source_support_status": "NEW_V2",
    "domain_service_boundary": "src/lib/domains/meetings/meeting-service.ts",
    "required_context": ["meeting_context"],
    "input_schema": { "type": "object", "properties": { "meeting_id": { "type": "string" } }, "required": ["meeting_id"], "additionalProperties": false },
    "proposal_schema": { "type": "null" },
    "commit_schema": { "type": "object", "properties": { "followup_id": { "type": "string" } }, "required": ["followup_id"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R1_REVERSIBLE_MUTATION",
    "minimum_approval_policy": "POLICY_OPTIONAL",
    "supports_prepare": false,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": false,
    "deterministic_output": true,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_FOLLOWUP_KEY",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": ["INPUT_HASH"],
    "source_evidence": [],
    "description": "V2: Schedule follow-up after meeting based on agreements."
  },
  "planning.generate_weekly_package": {
    "action_type": "planning.generate_weekly_package",
    "action_version": "1.0.0",
    "functional_domain": "Planning",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "PARTIAL_MONTHLY_PLANNING_TS",
    "current_source_support_status": "NEEDS_EXTENSION",
    "domain_service_boundary": "src/lib/domains/planning/planning-service.ts",
    "required_context": ["planning_context", "course_context"],
    "input_schema": { "type": "object", "properties": { "month_plan_id": { "type": "string" }, "week": { "type": "number" } }, "required": ["month_plan_id"], "additionalProperties": false },
    "proposal_schema": { "type": "object", "properties": { "weekly_package_draft": { "type": "string" } }, "required": ["weekly_package_draft"] },
    "commit_schema": { "type": "object", "properties": { "package_id": { "type": "string" } }, "required": ["package_id"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R1_REVERSIBLE_MUTATION",
    "minimum_approval_policy": "POLICY_OPTIONAL",
    "supports_prepare": true,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": true,
    "deterministic_output": false,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_WEEK_KEY",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": ["INPUT_HASH", "OUTPUT_HASH"],
    "source_evidence": [],
    "description": "V2: Generate weekly package from monthly planning. Draft for review."
  },
  "assessment.generate_feedback": {
    "action_type": "assessment.generate_feedback",
    "action_version": "1.0.0",
    "functional_domain": "Assessments",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "PARTIAL_GRADING_TS",
    "current_source_support_status": "NEEDS_EXTENSION",
    "domain_service_boundary": "src/lib/domains/assessments/assessment-service.ts",
    "required_context": ["assessment_context", "student_context"],
    "input_schema": { "type": "object", "properties": { "assessment_id": { "type": "string" } }, "required": ["assessment_id"], "additionalProperties": false },
    "proposal_schema": { "type": "object", "properties": { "feedback_draft": { "type": "string" } }, "required": ["feedback_draft"] },
    "commit_schema": { "type": "object", "properties": { "feedback_id": { "type": "string" } }, "required": ["feedback_id"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R2_MANDATORY_APPROVAL",
    "minimum_approval_policy": "ALWAYS_HUMAN_APPROVAL",
    "supports_prepare": true,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": true,
    "deterministic_output": false,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_FEEDBACK_KEY",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": ["INPUT_HASH", "OUTPUT_HASH", "PROPOSAL_HASH", "APPROVAL_HASH"],
    "source_evidence": [],
    "description": "V2: Generate individual/group feedback for assessment. Draft requiring teacher approval."
  },
  "wellbeing.create_referral": {
    "action_type": "wellbeing.create_referral",
    "action_version": "1.0.0",
    "functional_domain": "Wellbeing",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "NONE",
    "current_source_support_status": "NEW_V2",
    "domain_service_boundary": "src/lib/domains/wellbeing/wellbeing-service.ts",
    "required_context": ["student_context", "incident_context"],
    "input_schema": { "type": "object", "properties": { "student_id": { "type": "string" }, "type": { "type": "string" } }, "required": ["student_id"], "additionalProperties": false },
    "proposal_schema": { "type": "object", "properties": { "referral_draft": { "type": "string" } }, "required": ["referral_draft"] },
    "commit_schema": { "type": "object", "properties": { "referral_id": { "type": "string" } }, "required": ["referral_id"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R2_MANDATORY_APPROVAL",
    "minimum_approval_policy": "ALWAYS_HUMAN_APPROVAL",
    "supports_prepare": true,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": false,
    "deterministic_output": true,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_REFERRAL_KEY",
    "retryable": false,
    "events_emitted": [],
    "audit_requirements": ["INPUT_HASH", "OUTPUT_HASH", "APPROVAL_HASH"],
    "source_evidence": [],
    "description": "V2: Create wellbeing referral. R3 PROHIBITION: No clinical/psychological diagnosis."
  },
  "adaptation.generate_differentiated": {
    "action_type": "adaptation.generate_differentiated",
    "action_version": "1.0.0",
    "functional_domain": "Adaptation",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "NONE",
    "current_source_support_status": "NEW_V2",
    "domain_service_boundary": "src/lib/domains/adaptation/adaptation-service.ts",
    "required_context": ["student_context", "nee_context"],
    "input_schema": { "type": "object", "properties": { "need_type": { "type": "string" }, "base_material_id": { "type": "string" } }, "required": ["need_type"], "additionalProperties": false },
    "proposal_schema": { "type": "object", "properties": { "adapted_material": { "type": "string" } }, "required": ["adapted_material"] },
    "commit_schema": { "type": "object", "properties": { "adaptation_id": { "type": "string" } }, "required": ["adaptation_id"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R2_MANDATORY_APPROVAL",
    "minimum_approval_policy": "ALWAYS_HUMAN_APPROVAL",
    "supports_prepare": true,
    "supports_commit": true,
    "mutates_product": true,
    "external_side_effect": false,
    "uses_ai": true,
    "deterministic_output": false,
    "idempotency_supported": true,
    "idempotency_strategy": "DETERMINISTIC_ADAPTATION_KEY",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": ["INPUT_HASH", "OUTPUT_HASH", "PROPOSAL_HASH"],
    "source_evidence": [],
    "description": "V2: Generate differentiated materials for NEE. SAFETY: Never infer disability."
  },
  "export.generate_secure_link": {
    "action_type": "export.generate_secure_link",
    "action_version": "1.0.0",
    "functional_domain": "Exports",
    "V1_status": "DEFERRED_V2",
    "current_source_support": "PARTIAL_TEST_PREP_API",
    "current_source_support_status": "NEEDS_EXTENSION",
    "domain_service_boundary": "src/lib/domains/exports/exports-service.ts",
    "required_context": ["content_context"],
    "input_schema": { "type": "object", "properties": { "content_type": { "type": "string" }, "content_id": { "type": "string" } }, "required": ["content_type"], "additionalProperties": false },
    "proposal_schema": { "type": "null" },
    "commit_schema": { "type": "object", "properties": { "secure_link": { "type": "string" }, "expires_at": { "type": "string" } }, "required": ["secure_link"], "additionalProperties": false },
    "authorization_policy": "TENANT_OWNER_TEACHER",
    "risk_level": "R0_READ_AND_GENERATE_ARTIFACT",
    "minimum_approval_policy": "AUTO_ALLOWED",
    "supports_prepare": false,
    "supports_commit": true,
    "mutates_product": false,
    "external_side_effect": false,
    "uses_ai": false,
    "deterministic_output": false,
    "idempotency_supported": false,
    "idempotency_strategy": "NONE",
    "retryable": true,
    "events_emitted": [],
    "audit_requirements": ["INPUT_HASH"],
    "source_evidence": [],
    "description": "V2: Generate secure expiring link for content sharing."
  }
};

export const FULL_ACTION_REGISTRY: Record<ActionType, ActionMetadataRecord> = {
  ...ACTION_REGISTRY,
  ...ACTION_REGISTRY_V2,
};

export function getActionMetadata(actionType: ActionType | string): ActionMetadataRecord | null {
  return (ACTION_REGISTRY as Record<string, ActionMetadataRecord | undefined>)[actionType]
    || (ACTION_REGISTRY_V2 as Record<string, ActionMetadataRecord | undefined>)[actionType]
    || null;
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
  const metadata = getActionMetadata(actionType);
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
  const metadata = getActionMetadata(actionType);
  if (!metadata) {
    return { valid: false, errors: ['Unknown action type: ' + actionType] };
  }

  return validateJsonSchema(metadata.proposal_schema, proposal);
}

export function validateCommitResult(
  actionType: ActionType,
  commitResult: unknown
): { valid: boolean; errors: string[] } {
  const metadata = getActionMetadata(actionType);
  if (!metadata) {
    return { valid: false, errors: ['Unknown action type: ' + actionType] };
  }

  return validateJsonSchema(metadata.commit_schema, commitResult);
}
