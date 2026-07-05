import {
  AiProviderExecutionDecisionInput,
  AiProviderExecutionDecisionResult,
  AiProviderExecutionDecision,
  AiProviderExecutionDecisionReason
} from "./types";

export function evaluateAiProviderExecutionDecision(
  input: AiProviderExecutionDecisionInput
): AiProviderExecutionDecisionResult {
  const blockers: string[] = [];
  const warnings: string[] = [];

  let decision: AiProviderExecutionDecision = "allow_next_step";
  let reason: AiProviderExecutionDecisionReason = "real_provider_smoke_confirmed";
  const provider = input.events.length > 0 ? input.events[0].provider : "google_gemini";

  if (!input.productionUntouched) {
    blockers.push("Production safety not confirmed");
    decision = "blocked";
    reason = "production_safety_not_confirmed";
  }

  if (!input.secretsSafe) {
    blockers.push("Secrets safety not confirmed");
    decision = "blocked";
    if (decision !== "blocked") reason = "secret_safety_not_confirmed";
    else reason = "secret_safety_not_confirmed";
  }

  if (!input.testsPassed && decision !== "blocked") {
    warnings.push("Tests not passed");
    decision = "hold";
    reason = "tests_not_confirmed";
  }

  if (!input.humanApproved && decision === "allow_next_step") {
    warnings.push("Human approval missing");
    decision = "requires_human_review";
    reason = "manual_approval_missing";
  }

  // Check events for real_smoke_succeeded
  const hasRealSmokeSucceeded = input.events.some(e => e.eventType === "real_smoke_succeeded");
  const hasDummyKeyFailSafe = input.events.some(e => e.eventType === "dummy_key_fail_safe_validated");

  if (decision === "allow_next_step") {
    if (!hasRealSmokeSucceeded) {
      if (hasDummyKeyFailSafe) {
        decision = "hold";
        reason = "dummy_key_only";
      } else {
        decision = "hold";
        reason = "real_provider_smoke_not_confirmed";
      }
    }
  } else if (decision === "hold" || decision === "requires_human_review") {
     if (!hasRealSmokeSucceeded) {
        if (reason !== "tests_not_confirmed" && reason !== "manual_approval_missing") {
           if (hasDummyKeyFailSafe) {
              reason = "dummy_key_only";
           } else {
              reason = "real_provider_smoke_not_confirmed";
           }
        }
     }
  }

  return {
    decision,
    reason,
    provider,
    allowedForProductIntegration: false,
    summary: `Decision: ${decision}, Reason: ${reason}`,
    blockers,
    warnings
  };
}
