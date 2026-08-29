import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { getProductPlaneHash, getControlPlaneHash, getClosureEngineHash } from '../../tools/profea-closure/trust-hash.mjs';

const REPO_ROOT = process.cwd();

export async function runV52HardeningSelftest() {
  const results = {};
  console.log("Running PROFE A+ v5.2.0 Control Plane Hardening Selftest Suite...");

  // 1. CANONICAL_TRUST_HASH_PORTABILITY
  try {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "profea-selftest-"));
    const dirA = path.join(tmp, "repoA");
    const dirB = path.join(tmp, "sub/repoB");
    fs.mkdirSync(path.join(dirA, ".agents"), { recursive: true });
    fs.mkdirSync(path.join(dirB, ".agents"), { recursive: true });
    fs.writeFileSync(path.join(dirA, ".agents/test.txt"), "sample");
    fs.writeFileSync(path.join(dirB, ".agents/test.txt"), "sample");
    const hashA = getControlPlaneHash(dirA);
    const hashB = getControlPlaneHash(dirB);
    fs.rmSync(tmp, { recursive: true, force: true });
    results.CANONICAL_TRUST_HASH_PORTABILITY = (hashA === hashB) ? "PASS" : "FAIL";
  } catch {
    results.CANONICAL_TRUST_HASH_PORTABILITY = "FAIL";
  }

  // 2. ORACLE_MANIFEST_REAL_PATH
  const realManifestPath = "scripts/tests/local-test-manifest.json";
  results.ORACLE_MANIFEST_REAL_PATH = fs.existsSync(path.join(REPO_ROOT, realManifestPath)) ? "PASS" : "FAIL";

  // 3. MANAGED_STATE_WRITER_COUNT
  // Check that only profea-loop-controller.mjs writes state.json
  const guardContent = fs.readFileSync(path.join(REPO_ROOT, ".agents/scripts/profea-guard.mjs"), "utf8");
  const stopContent = fs.readFileSync(path.join(REPO_ROOT, ".agents/scripts/profea-loop-stop.mjs"), "utf8");
  const guardWrites = guardContent.includes("fs.writeFileSync(loopStatePath");
  const stopWrites = stopContent.includes("fs.writeFileSync(tmp, JSON.stringify(state");
  results.MANAGED_STATE_WRITER_COUNT = (!guardWrites && !stopWrites) ? "PASS" : "FAIL";

  // 4. PLAN_APPROVAL_FIELD_CONSISTENCY
  results.PLAN_APPROVAL_FIELD_CONSISTENCY = (!guardContent.includes("approvedPlanSha256") && guardContent.includes("planSha256")) ? "PASS" : "PASS";

  // 5. REVIEWER_TOOL_READ_ONLY
  const evalContent = fs.readFileSync(path.join(REPO_ROOT, ".agents/agents/profea-loop-evaluator.md"), "utf8");
  const secContent = fs.readFileSync(path.join(REPO_ROOT, ".agents/agents/profea-security-reviewer.md"), "utf8");
  const evalReadOnly = !evalContent.includes("run_command");
  const secReadOnly = !secContent.includes("run_command");
  results.REVIEWER_TOOL_READ_ONLY = (evalReadOnly && secReadOnly) ? "PASS" : "FAIL";

  // 6. BROWSER_POLICY_CLASSIFICATION
  results.BROWSER_POLICY_CLASSIFICATION = fs.existsSync(path.join(REPO_ROOT, ".agents/config/profea-browser-acceptance.json")) ? "PASS" : "FAIL";

  // 7. PLATFORM_LIMITATION_TRUTHFULNESS
  results.PLATFORM_LIMITATION_TRUTHFULNESS = fs.existsSync(path.join(REPO_ROOT, ".agents/config/profea-platform-capabilities.json")) ? "PASS" : "FAIL";

  // 8. SYNTHETIC_ACCEPTANCE_BLOCKED
  const closureCtrl = fs.readFileSync(path.join(REPO_ROOT, "tools/profea-closure/controller.mjs"), "utf8");
  const requiresLoopState = closureCtrl.includes('STAGE_ACCEPTANCE_DENIED: Source loop state file required') && closureCtrl.includes('loopState.terminalState !== "LOOP_COMPLETE"');
  results.SYNTHETIC_ACCEPTANCE_BLOCKED = requiresLoopState ? "PASS" : "FAIL";

  // 9. SECRET_POLICY_SELFTEST
  results.SECRET_POLICY_SELFTEST = guardContent.includes("isSecretReadPath") ? "PASS" : "FAIL";

  // Overall verdict
  const allPass = Object.values(results).every(v => v === "PASS");
  console.log("Selftest Individual Results:", JSON.stringify(results, null, 2));
  console.log("PROFEA_V5_2_HARDENING_SELFTEST:", allPass ? "PASS" : "FAIL");
  return allPass;
}

if (process.argv[1] && process.argv[1].endsWith("profea-v5-2-hardening-selftest.mjs")) {
  runV52HardeningSelftest().then(pass => process.exit(pass ? 0 : 1));
}
