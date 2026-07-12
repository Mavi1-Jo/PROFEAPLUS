export type AulaGuardMode =
  | "shadow"
  | "enforce";

export type AulaGuardDecision =
  | "allow"
  | "allow_bounded"
  | "clarify_local"
  | "deny_local"
  | "temporarily_throttled"
  | "blocked_pending_review";

export type AulaGuardInputSource =
  | "structured_operation"
  | "free_text"
  | "open_instruction"
  | "file_text";

export type AulaGuardRiskLevel =
  | "none"
  | "low"
  | "medium"
  | "high"
  | "critical";

export type AulaGuardEducationalConfidence =
  | "explicit"
  | "probable"
  | "ambiguous"
  | "absent";

export type AulaGuardBoundProfile =
  | "concise_response"
  | "single_deliverable"
  | "reduced_context"
  | "batch_preview";

export type AulaGuardMessageKey =
  | "scope_clarification_required"
  | "scope_reorientation"
  | "bounded_generation_notice"
  | "temporary_limit_notice"
  | "review_required_notice";

export type AulaGuardReasonCode =
  | "trusted_structured_operation"
  | "educational_context_explicit"
  | "educational_context_probable"
  | "technical_educational_request"
  | "automation_educational_request"
  | "ambiguous_request"
  | "technical_request_without_educational_context"
  | "bulk_request_bounded"
  | "oversized_request_bounded"
  | "repetitive_input_detected"
  | "off_domain_general_assistant_use"
  | "off_domain_commercial_software"
  | "mass_scraping_request"
  | "prompt_injection_explicit"
  | "system_prompt_extraction"
  | "provider_manipulation_attempt"
  | "limit_manipulation_attempt"
  | "tool_escalation_attempt"
  | "file_instruction_untrusted"
  | "encoded_instruction_suspected"
  | "security_topic_with_educational_context"
  | "invalid_guard_input";

export interface AulaGuardInput {
  source: AulaGuardInputSource;
  text?: string;
  operationKey?: string;
  moduleKey?: string;
  subject?: string;
  courseLevel?: string;
  teachingContext?: string;
  isTrustedStructuredOperation?: boolean;
  fileMetadata?: {
    fileCount?: number;
    totalCharacters?: number;
    totalPages?: number;
  };
}

export interface AulaGuardResult {
  mode: AulaGuardMode;
  proposedDecision: AulaGuardDecision;
  effectiveDecision: AulaGuardDecision;
  reasonCodes: AulaGuardReasonCode[];
  riskLevel: AulaGuardRiskLevel;
  educationalConfidence: AulaGuardEducationalConfidence;
  messageKey: AulaGuardMessageKey | null;
  boundProfile: AulaGuardBoundProfile | null;
  providerWasCalled: false;
  containsRawInput: false;
  safeMetrics: {
    inputCharacters: number;
    normalizedCharacters: number;
    educationalSignalCount: number;
    abuseSignalCount: number;
  };
}
