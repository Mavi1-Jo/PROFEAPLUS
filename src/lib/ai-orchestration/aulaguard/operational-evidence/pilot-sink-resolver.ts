import type { AulaGuardEvidenceSink } from "./sink";
import type { AulaGuardPilotSinkResolution } from "./pilot-types";
import type { AulaGuardServerDeploymentStage } from "./pilot-environment";
import { AULAGUARD_SHADOW_PILOT_POLICY } from "./pilot-constants";
import { shouldSampleAulaGuardPilot } from "./pilot-sampler";
import { noopEvidenceSink } from "./noop-sink";
import { ExistingMetricsAulaGuardEvidenceSink } from "./persistent-sink";

export interface ResolveAulaGuardPilotSinkInput {
  deploymentStage: AulaGuardServerDeploymentStage;
  requestFingerprint: string;
}

export interface ResolvedAulaGuardPilotSink {
  sink: AulaGuardEvidenceSink;
  resolution: AulaGuardPilotSinkResolution;
}

export function resolveAulaGuardPilotSink(
  input: ResolveAulaGuardPilotSinkInput
): ResolvedAulaGuardPilotSink {
  const policy = AULAGUARD_SHADOW_PILOT_POLICY;

  const noopResolution: AulaGuardPilotSinkResolution = {
    collectionState: "disabled",
    sinkKind: "noop",
    collectionScope: policy.collectionScope,
    sampled: false,
    fallbackToNoop: true,
    reasonCodes: [],
    exposedToClient: false,
  };

  if (!policy.enabled) {
    return {
      sink: noopEvidenceSink,
      resolution: { ...noopResolution, reasonCodes: ["pilot_disabled"] }
    };
  }

  if (input.deploymentStage !== "preview" && input.deploymentStage !== "qa_internal") {
    return {
      sink: noopEvidenceSink,
      resolution: { ...noopResolution, reasonCodes: ["environment_unauthorized"] }
    };
  }

  const isSampled = shouldSampleAulaGuardPilot({
    requestFingerprint: input.requestFingerprint,
    samplePermille: policy.samplePermille
  });

  if (!isSampled) {
    return {
      sink: noopEvidenceSink,
      resolution: { ...noopResolution, reasonCodes: ["not_sampled"] }
    };
  }

  // The existing persistent adapter (ExistingMetricsAulaGuardEvidenceSink) 
  // is contractually incompatible (exige userId crudo y policy RLS con auth.uid()),
  // thus we force Noop and mark the collection as disabled.
  return {
    sink: noopEvidenceSink,
    resolution: {
      collectionState: "disabled",
      sinkKind: "noop",
      collectionScope: policy.collectionScope,
      sampled: true,
      fallbackToNoop: true,
      reasonCodes: ["persistent_adapter_incompatible", "private_persistence_ready_not_deployed"],
      exposedToClient: false,
    }
  };
}
