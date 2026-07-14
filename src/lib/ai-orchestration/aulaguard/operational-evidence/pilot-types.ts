export type AulaGuardPilotCollectionScope =
  | "disabled"
  | "preview_only"
  | "qa_internal";

export type AulaGuardPilotCollectionState =
  | "disabled"
  | "active"
  | "failed_safe";

export type AulaGuardPilotSinkKind =
  | "noop"
  | "existing_metrics_adapter"
  | "private_shadow_store";

export interface AulaGuardShadowPilotPolicy {
  enabled: boolean;
  collectionScope: AulaGuardPilotCollectionScope;
  samplePermille: number;
  maximumEventsPerRequest: 2;
  maximumWriteAttemptsPerEvent: 1;
  persistTenantFingerprint: false;
  persistRequestFingerprint: true;
  forceObserveOnly: true;
}

export interface AulaGuardPilotSinkResolution {
  collectionState: AulaGuardPilotCollectionState;
  sinkKind: AulaGuardPilotSinkKind;
  collectionScope: AulaGuardPilotCollectionScope;
  sampled: boolean;
  fallbackToNoop: boolean;
  reasonCodes: string[];
  exposedToClient: false;
}
