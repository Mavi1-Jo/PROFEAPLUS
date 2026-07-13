import type { AulaGuardPrivatePersistenceResolution } from "./private-persistence-types";
import { AULAGUARD_PRIVATE_PERSISTENCE_ENABLED } from "./private-persistence-constants";

export function resolvePrivatePersistenceDeploymentStatus(): AulaGuardPrivatePersistenceResolution {
  // En 18.41, la implementación existe pero el esquema no está desplegado ni activo.
  const isEnabled = AULAGUARD_PRIVATE_PERSISTENCE_ENABLED;
  const isDeployed = false; // hardcoded para 18.41

  const reasonCodes = ["schema_not_deployed", "server_store_not_activated"];

  if (!isEnabled) {
    reasonCodes.push("private_persistence_disabled_by_policy");
  }

  return {
    implementationReady: true,
    schemaDeployed: isDeployed,
    storeAvailable: false,
    sinkEnabled: false,
    effectiveSinkKind: "noop",
    status: "persistence_ready_not_deployed",
    reasonCodes,
    exposedToClient: false
  };
}
