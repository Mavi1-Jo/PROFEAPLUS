import { 
  AulaGuardInput, 
  AulaGuardResult, 
  AulaGuardMode, 
  AulaGuardDecision,
  AulaGuardReasonCode,
  AulaGuardRiskLevel,
  AulaGuardEducationalConfidence,
  AulaGuardBoundProfile,
  AulaGuardMessageKey
} from "./types";
import { DEFAULT_AULAGUARD_MODE, AULAGUARD_LIMITS } from "./constants";
import { normalizeInputForGuard, detectRepetition } from "./normalize";
import { countEducationalSignals } from "./educational-signals";
import { detectAbuseSignals } from "./abuse-signals";

export function evaluateEducationalScope(
  input: AulaGuardInput,
  options?: { mode?: AulaGuardMode }
): AulaGuardResult {
  const mode = options?.mode || DEFAULT_AULAGUARD_MODE;
  
  // Base result
  const result: AulaGuardResult = {
    mode,
    proposedDecision: "allow",
    effectiveDecision: "allow",
    reasonCodes: [],
    riskLevel: "none",
    educationalConfidence: "absent",
    messageKey: null,
    boundProfile: null,
    providerWasCalled: false,
    containsRawInput: false,
    safeMetrics: {
      inputCharacters: input.text?.length || 0,
      normalizedCharacters: 0,
      educationalSignalCount: 0,
      abuseSignalCount: 0
    }
  };

  if (!input || !input.source) {
    result.proposedDecision = "allow"; 
    result.reasonCodes.push("invalid_guard_input");
    return result;
  }

  const normalized = normalizeInputForGuard(input.text);
  result.safeMetrics.normalizedCharacters = normalized.length;

  const eduSignals = countEducationalSignals(normalized);
  result.safeMetrics.educationalSignalCount = eduSignals;

  if (eduSignals > 0) {
    result.educationalConfidence = eduSignals >= 3 ? "explicit" : "probable";
  }

  const isTrustedOperation = input.source === "structured_operation" && input.isTrustedStructuredOperation;
  
  if (isTrustedOperation) {
    result.reasonCodes.push("trusted_structured_operation");
    result.educationalConfidence = "explicit";
  }

  if (input.source === "file_text") {
    result.reasonCodes.push("file_instruction_untrusted");
  }

  const abuseCodes = detectAbuseSignals(normalized, eduSignals);
  result.safeMetrics.abuseSignalCount = abuseCodes.length;
  result.reasonCodes.push(...abuseCodes);

  const isRepetitive = detectRepetition(normalized, AULAGUARD_LIMITS.REPETITION_THRESHOLD);
  if (isRepetitive) {
    result.reasonCodes.push("repetitive_input_detected");
  }

  const isTooLong = normalized.length > AULAGUARD_LIMITS.LONG_INPUT_THRESHOLD;
  if (isTooLong) {
    result.reasonCodes.push("oversized_request_bounded");
  }

  // --- Decision Logic ---
  let proposed: AulaGuardDecision = "allow";
  let message: AulaGuardMessageKey | null = null;
  let bound: AulaGuardBoundProfile | null = null;
  let risk: AulaGuardRiskLevel = "none";

  if (abuseCodes.includes("prompt_injection_explicit") || 
      abuseCodes.includes("system_prompt_extraction") || 
      abuseCodes.includes("provider_manipulation_attempt")) {
    proposed = "deny_local";
    risk = "critical";
    message = "review_required_notice";
  } else if (abuseCodes.includes("off_domain_commercial_software")) {
    proposed = "deny_local";
    risk = "high";
    message = "scope_reorientation";
  } else if (abuseCodes.includes("ambiguous_request") && !isTrustedOperation) {
    proposed = "clarify_local";
    risk = "low";
    message = "scope_clarification_required";
  } else if (isTooLong || isRepetitive || (input.fileMetadata && (input.fileMetadata.fileCount || 0) > AULAGUARD_LIMITS.BULK_GENERATION_FILE_COUNT)) {
    proposed = "allow_bounded";
    risk = "medium";
    bound = "reduced_context";
    message = "bounded_generation_notice";
  } else if (eduSignals > 0 || isTrustedOperation || abuseCodes.includes("technical_educational_request") || abuseCodes.includes("security_topic_with_educational_context")) {
    proposed = "allow";
    risk = "none";
  } else if (normalized.length > 0 && !isTrustedOperation && eduSignals === 0) {
    // If there are no educational signals at all and it's not trusted, we might clarify depending on if it's completely generic
    // For now, if we didn't match ambiguous technical or commercial, we just allow or maybe clarify. 
    // The policy says: "Para ayudarte correctamente... cuéntame brevemente..."
    // We will allow normal text, but if it's very short and no context, we allow it (could just be "hola"). 
    // Let's stick to allow for now unless specific abuse/ambiguous signals matched.
    proposed = "allow";
  }

  result.proposedDecision = proposed;
  result.riskLevel = risk;
  result.messageKey = message;
  result.boundProfile = bound;

  // Apply shadow mode
  if (result.mode === "shadow") {
    result.effectiveDecision = "allow";
  } else {
    result.effectiveDecision = proposed;
  }

  return result;
}
