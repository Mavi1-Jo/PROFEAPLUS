import type { AulaGuardPrivatePersistenceResolution } from "./private-persistence-types";
import { getAulaGuardServerConfig } from "./private-persistence-config.server";

export function resolvePrivatePersistenceDeploymentStatus(): AulaGuardPrivatePersistenceResolution {
  let config;
  try {
    config = getAulaGuardServerConfig();
  } catch (e) {
    // Fail closed if not in server environment or error occurs
    return {
      implementationReady: true,
      schemaDeployed: false,
      storeAvailable: false,
      sinkEnabled: false,
      effectiveSinkKind: "noop",
      status: "persistence_unavailable",
      reasonCodes: ["server_config_failed"],
      exposedToClient: false
    };
  }

  const reasonCodes: string[] = [];

  if (config.disabledReason) {
    reasonCodes.push(config.disabledReason);
  }

  const sinkEnabled = config.effectiveEnabled;

  return {
    implementationReady: true,
    schemaDeployed: config.schemaDeployed,
    storeAvailable: sinkEnabled,
    sinkEnabled: sinkEnabled,
    effectiveSinkKind: sinkEnabled ? "private_shadow_store" : "noop",
    status: sinkEnabled ? "collection_active_preview" : "persistence_ready_not_deployed",
    reasonCodes,
    exposedToClient: false
  };
}
