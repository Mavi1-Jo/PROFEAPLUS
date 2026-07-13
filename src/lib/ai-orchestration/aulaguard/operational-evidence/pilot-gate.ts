import type { AulaGuardPilotCollectionScope } from "./pilot-types";
import type { AulaGuardShadowPilotSnapshot } from "./pilot-aggregator";

export interface AulaGuardShadowPilotGateInput {
  collectionActive: boolean;
  collectionScope: AulaGuardPilotCollectionScope;
  persistedEventCount: number;
  snapshot: AulaGuardShadowPilotSnapshot | null;
  observationDays: number;
  manualReviewedCases: 0;
  atomicPersistenceReady: false;
}

export interface AulaGuardShadowPilotGateResult {
  technicalReadiness: "pass" | "fail";
  operationalEvidenceStatus:
    | "collection_ready"
    | "collection_active_preview"
    | "collection_degraded";
  rolloutDecision: "continue_observe_only";
  activationAllowed: false;
  recommendedMode: "observe_only";
  collectionCanContinue: boolean;
  blockingReasons: string[];
  warnings: string[];
  containsRawInput: false;
}

export function evaluateShadowPilotGate(
  input: AulaGuardShadowPilotGateInput
): AulaGuardShadowPilotGateResult {
  const blockingReasons: string[] = [];
  const warnings: string[] = [];

  let status: "collection_ready" | "collection_active_preview" | "collection_degraded" = "collection_ready";

  if (input.collectionActive && input.collectionScope === "preview_only") {
    status = "collection_active_preview";
  }

  // Si collectionActive es true pero no hay persistencia atómica ni helpers, es degradado o preview
  if (input.atomicPersistenceReady === false && input.collectionActive) {
    warnings.push("Collection is active without atomic persistence (likely preview/qa only).");
  }

  if (input.manualReviewedCases === 0) {
    blockingReasons.push("manual_review_not_completed");
  }

  if (input.atomicPersistenceReady === false) {
    blockingReasons.push("atomic_persistence_not_ready");
  }

  blockingReasons.push("persistent_adapter_incompatible");
  blockingReasons.push("persistent_collection_inactive");
  blockingReasons.push("production_shadow_sample_unavailable");

  const result: AulaGuardShadowPilotGateResult = {
    technicalReadiness: "pass",
    operationalEvidenceStatus: "collection_ready",
    rolloutDecision: "continue_observe_only",
    activationAllowed: false,
    recommendedMode: "observe_only",
    collectionCanContinue: false,
    blockingReasons,
    warnings,
    containsRawInput: false
  };

  return result;
}
