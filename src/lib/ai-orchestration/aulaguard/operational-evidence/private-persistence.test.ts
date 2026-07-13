import { resolvePrivatePersistenceDeploymentStatus } from "./private-persistence-resolver";
import { AULAGUARD_PRIVATE_PERSISTENCE_ENABLED } from "./private-persistence-constants";

async function runTests() {
  console.log("Running Private Persistence Resolver Tests...");
  let failed = false;

  const resolution = resolvePrivatePersistenceDeploymentStatus();

  if (!resolution.implementationReady) {
    console.error("❌ Implementation should be ready");
    failed = true;
  }

  if (resolution.schemaDeployed) {
    console.error("❌ Schema should NOT be deployed in 18.41");
    failed = true;
  }

  if (resolution.storeAvailable) {
    console.error("❌ Store should NOT be available in 18.41");
    failed = true;
  }

  if (resolution.sinkEnabled) {
    console.error("❌ Sink should NOT be enabled in 18.41");
    failed = true;
  }

  if (resolution.effectiveSinkKind !== "noop") {
    console.error("❌ Effective sink must be noop");
    failed = true;
  }

  if (resolution.status !== "persistence_ready_not_deployed") {
    console.error("❌ Status must be persistence_ready_not_deployed");
    failed = true;
  }

  if (!resolution.reasonCodes.includes("schema_not_deployed") || !resolution.reasonCodes.includes("server_store_not_activated")) {
    console.error("❌ Reason codes must include schema_not_deployed and server_store_not_activated");
    failed = true;
  }

  if (!AULAGUARD_PRIVATE_PERSISTENCE_ENABLED && !resolution.reasonCodes.includes("private_persistence_disabled_by_policy")) {
    console.error("❌ Reason codes must include private_persistence_disabled_by_policy when disabled");
    failed = true;
  }

  if (failed) {
    process.exit(1);
  } else {
    console.log("✅ All Private Persistence Resolver tests passed.");
  }
}

runTests().catch(e => {
  console.error(e);
  process.exit(1);
});
