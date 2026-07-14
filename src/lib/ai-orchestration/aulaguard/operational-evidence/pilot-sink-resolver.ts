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
  // thus we now delegate to the private persistence resolver.
  
  // Note: Since this function can be called synchronously in environments where
  // we might not want to synchronously import the store factory, we should ideally
  // have the store passed in, or we do a dynamic import. However, we are required
  // to return a synchronous sink here. The sink itself can lazy load the store when recording.
  // We will import resolvePrivatePersistenceDeploymentStatus.
  const { resolvePrivatePersistenceDeploymentStatus } = require("./private-persistence-resolver");
  const privateStatus = resolvePrivatePersistenceDeploymentStatus();

  if (privateStatus.sinkEnabled) {
    const { createPrivateAulaGuardShadowEvidenceStore } = require("./private-shadow-evidence-store");
    const { PrivateAulaGuardShadowEvidenceSink } = require("./private-persistent-sink");
    
    try {
      const store = createPrivateAulaGuardShadowEvidenceStore();
      const sink = new PrivateAulaGuardShadowEvidenceSink({ store, timeoutMs: 250 });
      return {
        sink,
        resolution: {
          collectionState: "active",
          sinkKind: "private_shadow_store",
          collectionScope: policy.collectionScope,
          sampled: true,
          fallbackToNoop: false,
          reasonCodes: [],
          exposedToClient: false,
        }
      };
    } catch (e) {
      return {
        sink: noopEvidenceSink,
        resolution: {
          collectionState: "disabled",
          sinkKind: "noop",
          collectionScope: policy.collectionScope,
          sampled: true,
          fallbackToNoop: true,
          reasonCodes: ["private_store_factory_failed", ...privateStatus.reasonCodes],
          exposedToClient: false,
        }
      };
    }
  }

  return {
    sink: noopEvidenceSink,
    resolution: {
      collectionState: "disabled",
      sinkKind: "noop",
      collectionScope: policy.collectionScope,
      sampled: true,
      fallbackToNoop: true,
      reasonCodes: ["private_persistence_disabled", ...privateStatus.reasonCodes],
      exposedToClient: false,
    }
  };
}
