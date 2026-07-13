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

  // 4. Preview permite adapter (si está en la política)
  const resolvedPreview = resolveAulaGuardPilotSink({ deploymentStage: "preview", requestFingerprint: "req_preview" });
  if (resolvedPreview.resolution.sinkKind === "noop") {
    // Si la política está al 100%, preview debería resolver al adapter
    if (AULAGUARD_SHADOW_PILOT_POLICY.enabled && AULAGUARD_SHADOW_PILOT_POLICY.samplePermille === 1000) {
      console.error("❌ Preview should use adapter when fully sampled");
      failed = true;
    }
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
    process.exit(1);
  } else {
    console.log("✅ All Shadow Pilot tests passed.");
  }
}

runTests().catch(e => {
  console.error(e);
  process.exit(1);
});
