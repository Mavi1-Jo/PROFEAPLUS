export type AulaGuardRolloutStage =
  | "off"
  | "shadow_internal"
  | "shadow_all"
  | "enforce_internal"
  | "enforce_limited"
  | "enforce_all";

export const DEFAULT_AULAGUARD_ROLLOUT_STAGE: AulaGuardRolloutStage = "shadow_all";

export const AULAGUARD_FORCE_OBSERVE_ONLY = true;
