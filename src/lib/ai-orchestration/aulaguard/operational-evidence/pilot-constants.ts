import type { AulaGuardShadowPilotPolicy } from "./pilot-types";

export const AULAGUARD_SHADOW_PILOT_POLICY: AulaGuardShadowPilotPolicy = {
  enabled: true,
  collectionScope: "preview_only",
  samplePermille: 1000,
  maximumEventsPerRequest: 2,
  maximumWriteAttemptsPerEvent: 1,
  persistTenantFingerprint: false,
  persistRequestFingerprint: true,
  forceObserveOnly: true
};
