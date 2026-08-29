import { describe, it, expect } from "vitest";
import { shouldSampleAulaGuardPilot } from "./pilot-sampler";

import { resolveAulaGuardPilotSink } from "./pilot-sink-resolver";

import { resolveAulaGuardServerDeploymentStage } from "./pilot-environment";

import { AULAGUARD_SHADOW_PILOT_POLICY } from "./pilot-constants";

async function runTests() {
  console.log("Running AulaGuard Shadow Pilot Tests...");
  let failed = false;

  // 1. samplePermille=0 nunca selecciona
  if (shouldSampleAulaGuardPilot({ requestFingerprint: "req_1", samplePermille: 0 })) {
    console.error("❌ samplePermille=0 must not select");
    failed = true;
  }

  // 2. samplePermille=1000 siempre selecciona
  if (!shouldSampleAulaGuardPilot({ requestFingerprint: "req_1", samplePermille: 1000 })) {
    console.error("❌ samplePermille=1000 must select");
    failed = true;
  }

  // 3. Muestreo determinista
  const a = shouldSampleAulaGuardPilot({ requestFingerprint: "req_test", samplePermille: 500 });
  const b = shouldSampleAulaGuardPilot({ requestFingerprint: "req_test", samplePermille: 500 });
  if (a !== b) {
    console.error("❌ Sampling is not deterministic");
    failed = true;
  }

  // 4. Preview usa NoopEvidenceSink porque el adapter es incompatible
  const resolvedPreview = resolveAulaGuardPilotSink({ deploymentStage: "preview", requestFingerprint: "req_preview" });
  if (resolvedPreview.resolution.sinkKind !== "noop") {
    console.error("❌ Preview should use Noop when adapter is incompatible");
    failed = true;
  }
  if (!resolvedPreview.resolution.fallbackToNoop) {
    console.error("❌ Resolver must indicate fallbackToNoop=true");
    failed = true;
  }
  if (!resolvedPreview.resolution.reasonCodes.includes("private_persistence_disabled")) {
    console.error("❌ Resolver must include private_persistence_disabled reason code");
    failed = true;
  }
  if (!resolvedPreview.resolution.reasonCodes.includes("persistence_not_requested")) {
    console.error("❌ Resolver must include persistence_not_requested reason code when ENV is empty");
    failed = true;
  }
  if (resolvedPreview.resolution.collectionState !== "disabled") {
    console.error("❌ Resolver must indicate collectionState=disabled");
    failed = true;
  }

  // 5. Production fuerza Noop
  const resolvedProd = resolveAulaGuardPilotSink({ deploymentStage: "production", requestFingerprint: "req_prod" });
  if (resolvedProd.resolution.sinkKind !== "noop") {
    console.error("❌ Production must force Noop");
    failed = true;
  }

  // 6. Development fuerza Noop
  const resolvedDev = resolveAulaGuardPilotSink({ deploymentStage: "development", requestFingerprint: "req_dev" });
  if (resolvedDev.resolution.sinkKind !== "noop") {
    console.error("❌ Development must force Noop");
    failed = true;
  }

  // 7. Unknown fuerza Noop
  const resolvedUnk = resolveAulaGuardPilotSink({ deploymentStage: "unknown", requestFingerprint: "req_unk" });
  if (resolvedUnk.resolution.sinkKind !== "noop") {
    console.error("❌ Unknown must force Noop");
    failed = true;
  }

  // Test environment resolution
  if (resolveAulaGuardServerDeploymentStage() !== "unknown") {
    console.error("❌ Environment should resolve to unknown by default for safety");
    failed = true;
  }

  if (failed) {
    throw new Error("Test assertion failed via process.exit");
  } else {
    console.log("✅ All Shadow Pilot tests passed.");
  }
}

describe("shadow-pilot", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
