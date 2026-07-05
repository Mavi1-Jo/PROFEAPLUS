import {
  AiProviderReadinessChecklistInput,
  AiProviderReadinessChecklistResult,
  AiProviderReadinessStatus,
  AiProviderReadinessReason
} from "./types";

export function evaluateAiProviderReadinessChecklist(
  input: AiProviderReadinessChecklistInput
): AiProviderReadinessChecklistResult {
  const blockers: string[] = [];
  const warnings: string[] = [];
  const requiredNextActions: string[] = [];

  let status: AiProviderReadinessStatus = "not_ready";
  let reason: AiProviderReadinessReason = "real_retry_not_attempted";
  let readyForHumanReview = false;

  if (!input.secretsSafe) {
    status = "blocked";
    reason = "secret_safety_failed";
    blockers.push("Secrets safety failed");
  } else if (!input.productionUntouched) {
    status = "blocked";
    reason = "production_safety_failed";
    blockers.push("Production safety failed");
  } else if (!input.testsPassed) {
    status = "hold";
    reason = "tests_failed";
    warnings.push("Tests failed");
  } else {
    // Decision logic based on retry and human review
    if (input.dummyKeyUsed && !input.realRetrySucceeded) {
      status = "hold";
      reason = "dummy_key_only";
      requiredNextActions.push("Si dummy key: ejecutar retry real con key temporal o mantener hold.");
    } else if (!input.realRetryAttempted) {
      status = "hold";
      reason = "real_retry_not_attempted";
      requiredNextActions.push("Si real retry no intentado: ejecutar retry real controlado o mantener hold.");
    } else if (input.realRetryAttempted && !input.realRetrySucceeded) {
      status = "hold";
      reason = "real_retry_failed_safe";
      requiredNextActions.push("Si real retry failed-safe: revisar error seguro y decidir si reintentar en otro hito.");
    } else if (input.realRetrySucceeded && !input.humanReviewCompleted) {
      status = "ready_for_human_review";
      reason = "human_review_required";
      readyForHumanReview = true;
      requiredNextActions.push("Si ready_for_human_review: revisión humana de costo, seguridad, límites, billing y telemetría antes de integración.");
    } else if (input.realRetrySucceeded && input.humanReviewCompleted) {
      status = "ready_for_human_review";
      reason = "real_retry_succeeded_but_product_integration_disabled";
      readyForHumanReview = true;
    }
  }

  return {
    provider: input.provider,
    status,
    reason,
    allowedForProductIntegration: false,
    readyForHumanReview,
    blockers,
    warnings,
    requiredNextActions
  };
}
