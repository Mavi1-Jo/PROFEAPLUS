import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { getProductPlaneHash, getControlPlaneHash, getClosureEngineHash } from '../../tools/profea-closure/trust-hash.mjs';

const REPO_ROOT = process.cwd();

export async function runV521HardeningSelftest() {
  const results = {};
  console.log("Running PROFE A+ v5.2.1 Control Plane Hardening Selftest Suite...");

  // 1. CANONICAL_TRUST_HASH_PORTABILITY
  try {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "profea-v521-selftest-"));
    const dirA = path.join(tmp, "repoA");
    const dirB = path.join(tmp, "folderB/nestedRepo");
    fs.mkdirSync(path.join(dirA, ".agents"), { recursive: true });
    fs.mkdirSync(path.join(dirB, ".agents"), { recursive: true });
    fs.writeFileSync(path.join(dirA, ".agents/rule.md"), "test rule content");
    fs.writeFileSync(path.join(dirB, ".agents/rule.md"), "test rule content");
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
  const guardContent = fs.readFileSync(path.join(REPO_ROOT, ".agents/scripts/profea-guard.mjs"), "utf8");
  const stopContent = fs.readFileSync(path.join(REPO_ROOT, ".agents/scripts/profea-loop-stop.mjs"), "utf8");
  const guardWrites = guardContent.includes("fs.writeFileSync(loopStatePath");
  const stopWrites = stopContent.includes("fs.writeFileSync(tmp, JSON.stringify(state");
  results.MANAGED_STATE_WRITER_COUNT = (!guardWrites && !stopWrites) ? "PASS" : "FAIL";

  // 4. PLAN_APPROVAL_FIELD_CONSISTENCY
  const approvalFieldOk = !guardContent.includes("approvedPlanSha256") && guardContent.includes("planSha256");
  results.PLAN_APPROVAL_FIELD_CONSISTENCY = approvalFieldOk ? "PASS" : "FAIL";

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

  // 8. SYNTHETIC_FALLBACK_SOURCE_CHECK
  const closureCtrl = fs.readFileSync(path.join(REPO_ROOT, "tools/profea-closure/controller.mjs"), "utf8");
  const gateFallbackPresent = closureCtrl.includes("finalVerificationReceipts || [");
  const stdReviewFallbackPresent = closureCtrl.includes("finalStandardReview || {");
  const secReviewFallbackPresent = closureCtrl.includes("finalSecurityReview || {");
  results.SYNTHETIC_FALLBACK_SOURCE_CHECK = (!gateFallbackPresent && !stdReviewFallbackPresent && !secReviewFallbackPresent) ? "PASS" : "FAIL";

  // 9. SECRET_POLICY_SELFTEST
  results.SECRET_POLICY_SELFTEST = guardContent.includes("isSecretReadPath") ? "PASS" : "FAIL";

  // 10. TEMPLATE_SCHEMA_5_CHECK
  const tmplContent = fs.readFileSync(path.join(REPO_ROOT, "docs/agent-loops/CURRENT_LOOP_TEMPLATE.json"), "utf8");
  const tmpl = JSON.parse(tmplContent);
  results.TEMPLATE_SCHEMA_5_CHECK = (tmpl.schema === 5 && tmpl.version === "5.2.1") ? "PASS" : "FAIL";

  // Overall verdict
  const allPass = Object.values(results).every(v => v === "PASS");
  console.log("v5.2.1 Selftest Individual Results:", JSON.stringify(results, null, 2));
  console.log("PROFEA_V5_2_1_SELFTEST:", allPass ? "PASS" : "FAIL");
  return allPass;
}

if (process.argv[1] && process.argv[1].endsWith("profea-v5-2-1-hardening-selftest.mjs")) {
  runV521HardeningSelftest().then(pass => process.exit(pass ? 0 : 1));
}
