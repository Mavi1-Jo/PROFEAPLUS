import { describe, it, expect } from "vitest";
import { resolvePrivatePersistenceDeploymentStatus } from "./private-persistence-resolver";

async function runTests() {
  console.log("Running Private Persistence Resolver Tests...");
  let failed = false;

  const resolution = resolvePrivatePersistenceDeploymentStatus();

  if (!resolution.implementationReady) {
    console.error("❌ Implementation should be ready");
    failed = true;
  }

  // Without VERCEL_ENV="preview" and missing credentials, it must be disabled by default
  if (resolution.schemaDeployed) {
    console.error("❌ Schema should NOT be deployed when ENV is empty");
    failed = true;
  }

  if (resolution.storeAvailable) {
    console.error("❌ Store should NOT be available when ENV is empty");
    failed = true;
  }

  if (resolution.sinkEnabled) {
    console.error("❌ Sink should NOT be enabled when ENV is empty");
    failed = true;
  }

  if (resolution.effectiveSinkKind !== "noop") {
    console.error("❌ Effective sink must be noop when ENV is empty");
    failed = true;
  }

  if (resolution.status !== "persistence_ready_not_deployed") {
    console.error("❌ Status must be persistence_ready_not_deployed when ENV is empty");
    failed = true;
  }

  if (!resolution.reasonCodes.includes("persistence_not_requested")) {
    console.error("❌ Reason codes must include persistence_not_requested when disabled due to empty ENV (missing force_observe_only=true)");
    failed = true;
  }

  if (failed) {
    throw new Error("Test assertion failed via process.exit");
  } else {
    console.log("✅ All Private Persistence Resolver tests passed.");
  }
}

describe("private-persistence", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
