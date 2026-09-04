#!/usr/bin/env node
// =====================================================================================
// PROFE A+ CONTROL PLANE V7 (CP7-P0R5R1) OPERATIONAL LIFECYCLE SUITE (LAYER C)
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync, execFileSync } from 'node:child_process';
import {
  CONTRACT,
  LOOP_VERSION,
  executeOperationalAction,
  executeBrowserAcceptance,
  executeFinalRegression,
  deriveExpectedReceiptIdentities,
  buildCertificationBundle,
  loadState,
  saveState,
  getTaskPlanPath,
  getRepairPlanPath,
  getScopedProductPlaneHash,
  getScopedClosureEngineHash,
  sha256File,
  sha256,
  validateReceipt,
  validatePacket
} from './profea-loop-controller.mjs';

const REPO_ROOT = process.cwd();
const TEST_ENV_DIR = path.join(REPO_ROOT, ".profea-loop", "operational-test-env-r5r1");
const TEST_STATE_PATH = path.join(TEST_ENV_DIR, "state.json");
const TEST_EVIDENCE_DIR = path.join(TEST_ENV_DIR, "evidence");
const TEST_REPO_DIR = path.join(TEST_ENV_DIR, "repo");

console.log("=== STARTING CP7-P0R5R1 OPERATIONAL LIFECYCLE & INTEGRATION SUITE (LAYER C) ===");

const passed = [];
const failed = [];

function check(name, condition, errorDetails = "") {
  if (condition) {
    console.log(` [PASS] ${name}`);
    passed.push(name);
  } else {
    console.error(` [FAIL] ${name}: ${errorDetails}`);
    failed.push({ name, error: errorDetails });
  }
}

// Clean and setup sandbox environment
if (fs.existsSync(TEST_ENV_DIR)) {
  fs.rmSync(TEST_ENV_DIR, { recursive: true, force: true });
}
fs.mkdirSync(TEST_EVIDENCE_DIR, { recursive: true });
fs.mkdirSync(path.join(TEST_REPO_DIR, "src", "app", "actions"), { recursive: true });

const reqDir = path.join(TEST_REPO_DIR, ".profea-closure");
fs.mkdirSync(reqDir, { recursive: true });
fs.writeFileSync(path.join(reqDir, "MASTER_REQUIREMENTS.json"), fs.readFileSync(path.join(REPO_ROOT, ".profea-closure", "MASTER_REQUIREMENTS.json")));

execSync("git init -b main", { cwd: TEST_REPO_DIR, stdio: "ignore" });
execSync('git config user.email "op@profea.local"', { cwd: TEST_REPO_DIR, stdio: "ignore" });
execSync('git config user.name "Op Runner"', { cwd: TEST_REPO_DIR, stdio: "ignore" });
fs.writeFileSync(path.join(TEST_REPO_DIR, "src", "app", "actions", "grading.ts"), "// initial grading\n", "utf-8");
fs.writeFileSync(path.join(TEST_REPO_DIR, "src", "app", "actions", "memory.ts"), "// initial memory\n", "utf-8");

const pkgJson = {
  name: "profea-test-sandbox",
  version: "1.0.0",
  scripts: {
    "test:types": "node -e \"process.exit(0)\"",
    "lint": "node -e \"process.exit(0)\"",
    "test:local": "node -e \"process.exit(0)\"",
    "build": "node -e \"process.exit(0)\""
  }
};
fs.writeFileSync(path.join(TEST_REPO_DIR, "package.json"), JSON.stringify(pkgJson, null, 2), "utf-8");

execSync("git add .", { cwd: TEST_REPO_DIR, stdio: "ignore" });
execSync('git commit -m "initial commit"', { cwd: TEST_REPO_DIR, stdio: "ignore" });

const testPlanPath = path.join(TEST_ENV_DIR, "operational_two_task_plan.json");
const twoTaskPlanObj = {
  schema: 5,
  title: "CP7-P0R5R1 Operational Integration Two-Task Plan",
  stageContract: {
    stageId: 1,
    targetRequirementIds: ["REQ-01", "REQ-02"],
    risk: "HIGH"
  },
  tasks: [
    {
      id: "task-1",
      allowedFiles: ["src/app/actions/grading.ts"],
      risk: "LOW",
      testCommand: "node -e \"process.exit(0)\""
    },
    {
      id: "task-2",
      allowedFiles: ["src/app/actions/memory.ts"],
      risk: "HIGH",
      testCommand: "node -e \"process.exit(0)\""
    }
  ],
  regressionCommand: "npm run test:types && npm run lint",
  evidencePolicy: {
    browserAcceptance: { mode: "NOT_REQUIRED", reason: "Backend operational test" }
  }
};
fs.writeFileSync(testPlanPath, JSON.stringify(twoTaskPlanObj, null, 2), "utf-8");

const optBase = {
  repoRoot: TEST_REPO_DIR,
  evidenceDir: TEST_EVIDENCE_DIR,
  workingTreeStatus: { checkSucceeded: true, isClean: true, dirtyFiles: [] }
};

let state = loadState(TEST_STATE_PATH);

// -------------------------------------------------------------------------------------
// 1. TASK 1: LOW-RISK OPERATIONAL PATH WITH REAL INTERNAL TASK PLAN ARTIFACT
// -------------------------------------------------------------------------------------

// Step 1: Supervisor init
const rInit = executeOperationalAction(state, "SUPERVISOR", "init", { plan: testPlanPath }, optBase);
check("operational_init_success", rInit.success === true && state.loopState === "INITIALIZED");

// Step 2: Supervisor approve-plan
const rApprove = executeOperationalAction(state, "SUPERVISOR", "approve-plan", {
  "plan-sha256": rInit.planSha256,
  "approval-nonce": rInit.approvalNonce
}, optBase);
check("operational_approve_plan_success", rApprove.success === true && state.loopState === "APPROVED");

// Step 3: Orchestrator begin
const rBegin = executeOperationalAction(state, "ORCHESTRATOR", "begin", {}, optBase);
check("operational_begin_success", rBegin.success === true && state.loopState === "ACTIVE" && state.taskState === "planning_pending");

// Step 4: Planner task-plan generation & persistence
const rPlannerPkt = executeOperationalAction(state, "PLANNER", "planner-packet", {}, optBase);
check("operational_planner_packet_success", rPlannerPkt.success === true && rPlannerPkt.packet.task_id === "task-1");

// Create physical internal task-plan artifact on disk with ISO-8601 created_at
const task1PlanPath = getTaskPlanPath(state.loopId, "task-1", TEST_EVIDENCE_DIR);
fs.mkdirSync(path.dirname(task1PlanPath), { recursive: true });
const task1PlanData = {
  task_id: "task-1",
  planned_files: ["src/app/actions/grading.ts"],
  bounded_micro_diff_summary: "Task 1 safe implementation diff plan",
  created_at: new Date().toISOString()
};
task1PlanData.evidence_sha256 = sha256(JSON.stringify(task1PlanData));
fs.writeFileSync(task1PlanPath, JSON.stringify(task1PlanData, null, 2), "utf-8");

// Step 5: plan-task
const rPlanTask = executeOperationalAction(state, "PLANNER", "plan-task", {}, optBase);
check("operational_plan_task1_success", rPlanTask.success === true && state.taskState === "working");

// Step 6: Executor packet
const rExecPkt = executeOperationalAction(state, "EXECUTOR", "executor-packet", {}, optBase);
check("operational_executor_packet_success", rExecPkt.success === true && rExecPkt.packet.task_id === "task-1");

// Physical edit to allowed file in sandbox repo
fs.writeFileSync(path.join(TEST_REPO_DIR, "src/app/actions/grading.ts"), "// updated grading logic\n", "utf-8");

// Step 7: executor-done
const rExecDone = executeOperationalAction(state, "EXECUTOR", "executor-done", {}, optBase);
check("operational_executor_done1_success", rExecDone.success === true && state.taskState === "verification_pending");

// Step 8: verify
const rVerify = executeOperationalAction(state, "EXECUTOR", "verify", {}, optBase);
check("operational_verify_task1_success", rVerify.success === true && state.taskState === "evaluation_pending");
check("operational_verification_receipt_persisted", fs.existsSync(state.taskVerificationReceiptRefs[0]));

// Step 9: evaluator-packet
const rEvalPkt = executeOperationalAction(state, "STANDARD_EVALUATOR", "evaluator-packet", {}, {
  ...optBase,
  taskDiff: "--- a/src/app/actions/grading.ts\n+++ b/src/app/actions/grading.ts\n@@ -1 +1 @@\n+// updated grading logic\n",
  modifiedFiles: ["src/app/actions/grading.ts"]
});
check("operational_evaluator_packet_success", rEvalPkt.success === true && Boolean(state.currentEvaluatorPacket));

// Step 10: evaluate Standard PASS Task 1 (Low Risk -> verified)
const rEvalStd = executeOperationalAction(state, "STANDARD_EVALUATOR", "evaluate", {
  reviewer: "standard",
  verdict: "PASS",
  "packet-id": state.currentEvaluatorPacket.packet_id,
  "packet-sha256": state.currentEvaluatorPacket.packet_sha256
}, optBase);
check("operational_evaluate_standard_task1_success", rEvalStd.success === true && state.taskState === "verified");

// Step 11: complete Task 1 (Advance to Task 2)
const rComplete1 = executeOperationalAction(state, "ORCHESTRATOR", "complete", {}, optBase);
check("operational_complete_task1_advances_to_task2", rComplete1.success === true && state.currentTaskId === "task-2" && state.taskState === "pending");

// Commit task-1 changes in sandbox repo so repo is clean for task-2
execSync("git add .", { cwd: TEST_REPO_DIR, stdio: "ignore" });
execSync('git commit -m "completed task 1"', { cwd: TEST_REPO_DIR, stdio: "ignore" });

const task2ProdHash = getScopedProductPlaneHash(TEST_REPO_DIR);
optBase.currentProductPlaneHash = task2ProdHash;
state.productPlaneBaselineSha256 = task2ProdHash;

// Step 12: Orchestrator begin Task 2
const rBegin2 = executeOperationalAction(state, "ORCHESTRATOR", "begin", {}, optBase);
check("operational_begin_task2_success", rBegin2.success === true && state.taskState === "planning_pending");

// Step 13: Planner task-plan for Task 2
const task2PlanPath = getTaskPlanPath(state.loopId, "task-2", TEST_EVIDENCE_DIR);
const task2PlanData = {
  task_id: "task-2",
  planned_files: ["src/app/actions/memory.ts"],
  bounded_micro_diff_summary: "Task 2 memory update plan",
  created_at: new Date().toISOString()
};
task2PlanData.evidence_sha256 = sha256(JSON.stringify(task2PlanData));
fs.writeFileSync(task2PlanPath, JSON.stringify(task2PlanData, null, 2), "utf-8");

const rPlanTask2Init = executeOperationalAction(state, "PLANNER", "plan-task", {}, optBase);
check("operational_plan_task2_init_success", rPlanTask2Init.success === true && state.taskState === "working");

// Step 13: Simulated test failure -> verify fails -> repair_needed
fs.writeFileSync(path.join(TEST_REPO_DIR, "src/app/actions/memory.ts"), "// buggy memory update\n", "utf-8");
const rExecDoneFail = executeOperationalAction(state, "EXECUTOR", "executor-done", {}, optBase);
const rVerifyFail = executeOperationalAction(state, "EXECUTOR", "verify", {}, {
  ...optBase,
  verifyCommand: "node -e \"process.exit(1)\""
});
check("operational_verify_failure_triggers_repair_needed", rVerifyFail.success === true && state.taskState === "repair_needed");

// Step 14: Planner root-cause repair plan artifact
const repairPlanPath = getRepairPlanPath(state.loopId, "task-2", TEST_EVIDENCE_DIR);
fs.mkdirSync(path.dirname(repairPlanPath), { recursive: true });
const repairPlanData = {
  task_id: "task-2",
  root_cause_summary: "Off by one error in memory buffer",
  planned_files: ["src/app/actions/memory.ts"],
  repair_diff_plan: "Fix memory buffer indexing",
  created_at: new Date().toISOString()
};
repairPlanData.evidence_sha256 = sha256(JSON.stringify(repairPlanData));
fs.writeFileSync(repairPlanPath, JSON.stringify(repairPlanData, null, 2), "utf-8");

const rRootCause = executeOperationalAction(state, "PLANNER", "root-cause", {}, optBase);
check("operational_root_cause_success", rRootCause.success === true && state.taskState === "working");

// Step 15: Fix memory action in sandbox repo
fs.writeFileSync(path.join(TEST_REPO_DIR, "src/app/actions/memory.ts"), "// fixed memory update\n", "utf-8");
const rExecDone2 = executeOperationalAction(state, "EXECUTOR", "executor-done", {}, optBase);
check("operational_executor_done2_success", rExecDone2.success === true && state.taskState === "verification_pending");

// Step 16: verify Task 2 PASS
const rVerify2 = executeOperationalAction(state, "EXECUTOR", "verify", {}, optBase);
check("operational_verify_task2_success", rVerify2.success === true && state.taskState === "evaluation_pending");

// Step 17: evaluator-packet Task 2
const rEvalPkt2 = executeOperationalAction(state, "STANDARD_EVALUATOR", "evaluator-packet", {}, {
  ...optBase,
  taskDiff: "--- a/src/app/actions/memory.ts\n+++ b/src/app/actions/memory.ts\n@@ -1 +1 @@\n+// fixed memory update\n",
  modifiedFiles: ["src/app/actions/memory.ts"]
});
check("operational_evaluator_packet_task2_success", rEvalPkt2.success === true && state.currentEvaluatorPacket.task_id === "task-2");

// Step 18: evaluate Standard PASS Task 2 (High Risk -> standard_review_passed)
const rEvalStd2 = executeOperationalAction(state, "STANDARD_EVALUATOR", "evaluate", {
  reviewer: "standard",
  verdict: "PASS",
  "packet-id": state.currentEvaluatorPacket.packet_id,
  "packet-sha256": state.currentEvaluatorPacket.packet_sha256
}, optBase);
check("operational_evaluate_standard_task2_success", rEvalStd2.success === true && state.taskState === "standard_review_passed");

// Step 19: evaluate Security PASS Task 2 (reusing exact same evaluator packet -> verified)
const rEvalSec2 = executeOperationalAction(state, "SECURITY_EVALUATOR", "evaluate", {
  reviewer: "security",
  verdict: "PASS",
  "packet-id": state.currentEvaluatorPacket.packet_id,
  "packet-sha256": state.currentEvaluatorPacket.packet_sha256
}, optBase);
check("operational_evaluate_security_task2_success", rEvalSec2.success === true && state.taskState === "verified");

// Step 20: complete Task 2 (All tasks complete -> done)
const rComplete2 = executeOperationalAction(state, "ORCHESTRATOR", "complete", {}, optBase);
check("operational_complete_task2_marks_all_tasks_done", rComplete2.success === true && state.taskState === "done" && state.completedTaskIds.length === 2);

execSync("git add .", { cwd: TEST_REPO_DIR, stdio: "ignore" });
execSync('git commit -m "completed task 2"', { cwd: TEST_REPO_DIR, stdio: "ignore" });

// -------------------------------------------------------------------------------------
// 3. FINAL REGRESSION & MANDATORY GATES MANIFEST VERIFICATION
// -------------------------------------------------------------------------------------

// Step 21: final-verify
const rFinalVerify = executeOperationalAction(state, "ORCHESTRATOR", "final-verify", {}, optBase);
check("operational_final_verify_success", rFinalVerify.success === true && state.loopState === "FINAL_REVIEW_PENDING");

const manifestFile = state.finalRegressionGateManifestRef;
check("final_regression_gate_manifest_exists", fs.existsSync(manifestFile));
const manifestData = JSON.parse(fs.readFileSync(manifestFile, "utf-8"));
check("final_regression_gate_manifest_has_at_least_4_gates", Array.isArray(manifestData) && manifestData.length >= 4);
const expectedMandatoryNames = ["test:types", "lint", "test:local", "build"];
const allMandatoryPresent = expectedMandatoryNames.every(name => manifestData.some(g => g.gate === name && g.exit_code === 0));
check("all_4_mandatory_gates_present_and_passed", allMandatoryPresent);

// Step 22: final-evaluator-packet
const rFinalPkt = executeOperationalAction(state, "STANDARD_EVALUATOR", "final-evaluator-packet", {}, optBase);
check("operational_final_evaluator_packet_success", rFinalPkt.success === true && Boolean(state.currentFinalPacket));

// Step 23: final-review Standard PASS
const rFinalStd = executeOperationalAction(state, "STANDARD_EVALUATOR", "final-review", {
  reviewer: "standard",
  verdict: "PASS",
  "packet-id": state.currentFinalPacket.packet_id,
  "packet-sha256": state.currentFinalPacket.packet_sha256
}, optBase);
check("operational_final_review_standard_success", rFinalStd.success === true && state.loopState === "FINAL_STANDARD_REVIEW_PASSED");

// Step 24: final-review Security PASS -> LOOP_COMPLETE + Complete Certification Bundle Seal
const rFinalSec = executeOperationalAction(state, "SECURITY_EVALUATOR", "final-review", {
  reviewer: "security",
  verdict: "PASS",
  "packet-id": state.currentFinalPacket.packet_id,
  "packet-sha256": state.currentFinalPacket.packet_sha256
}, optBase);
check("operational_final_review_security_success", rFinalSec.success === true && state.loopState === "LOOP_COMPLETE");
check("operational_certification_bundle_created", Boolean(state.certificationBundle && state.certificationBundle.final_verdict === "CERTIFIED_PASS"));

// Verify all derived expected identities exist
const derivedExpected = deriveExpectedReceiptIdentities(state);
check("operational_bundle_expected_identities_count", derivedExpected.length >= 8, `Expected >= 8, got ${derivedExpected.length}`);

// -------------------------------------------------------------------------------------
// 4. ADVERSARIAL CERTIFICATION BUNDLE REJECTION TESTS
// -------------------------------------------------------------------------------------

// Adversarial 1: Missing approval receipt
let threwMissingApproval = false;
try {
  const tamperedState = { ...state, approvalReceiptRef: null };
  buildCertificationBundle(tamperedState, optBase);
} catch (e) {
  threwMissingApproval = e.message.includes("Missing required receipt for expected identity 'approval_");
}
check("bundle_seal_rejects_missing_approval_receipt", threwMissingApproval);

// Adversarial 2: Missing security review receipt when risk is HIGH
let threwMissingSecurity = false;
try {
  const tamperedState = { ...state, taskSecurityEvaluationReceiptRefs: [], securityFinalReviewReceiptRef: null };
  buildCertificationBundle(tamperedState, optBase);
} catch (e) {
  threwMissingSecurity = e.message.includes("Missing required receipt");
}
check("bundle_seal_rejects_missing_required_security_review", threwMissingSecurity);

// Adversarial 3: Tampered receipt schema on disk
let threwTamperedSchema = false;
const tamperedRecPath = path.join(TEST_EVIDENCE_DIR, "tampered_receipt.json");
fs.writeFileSync(tamperedRecPath, JSON.stringify({ receipt_type: "UNKNOWN_TYPE" }), "utf-8");
try {
  const tamperedState = { ...state, approvalReceiptRef: tamperedRecPath };
  buildCertificationBundle(tamperedState, optBase);
} catch (e) {
  threwTamperedSchema = e.message.includes("failed schema validation") || e.message.includes("Missing required receipt");
}
check("bundle_seal_rejects_invalid_receipt_schema", threwTamperedSchema);
try { fs.unlinkSync(tamperedRecPath); } catch {}

// Adversarial 4: Duplicate receipt mapped to multiple expected identities
let threwDuplicateReceipt = false;
try {
  const tamperedState = {
    ...state,
    taskVerificationReceiptRefs: [state.approvalReceiptRef] // Mapping approval receipt as verification receipt
  };
  buildCertificationBundle(tamperedState, optBase);
} catch (e) {
  threwDuplicateReceipt = e.message.includes("Missing required receipt") || e.message.includes("Duplicate receipt");
}
check("bundle_seal_rejects_duplicate_or_mismatched_receipt_mapping", threwDuplicateReceipt);

// Adversarial 5: Missing physical file referenced in state
let threwMissingFile = false;
try {
  const tamperedState = { ...state, approvalReceiptRef: path.join(TEST_EVIDENCE_DIR, "nonexistent.json") };
  buildCertificationBundle(tamperedState, optBase);
} catch (e) {
  threwMissingFile = e.message.includes("Missing required receipt");
}
check("bundle_seal_rejects_nonexistent_receipt_file", threwMissingFile);

// Adversarial 6: Tampered receipt content after verification
let threwTamperedReceiptData = false;
const originalRecContent = fs.readFileSync(state.finalVerificationReceiptRef, "utf-8");
fs.writeFileSync(state.finalVerificationReceiptRef, JSON.stringify({ ...JSON.parse(originalRecContent), exit_code: 1 }), "utf-8");
try {
  buildCertificationBundle(state, optBase);
} catch (e) {
  threwTamperedReceiptData = e.message.includes("Missing required receipt") || e.message.includes("tampered on disk") || e.message.includes("FAIL_CLOSED");
}
check("bundle_seal_rejects_receipt_with_failed_verdict_or_exit_code", threwTamperedReceiptData);
// Restore receipt
fs.writeFileSync(state.finalVerificationReceiptRef, originalRecContent, "utf-8");

// -------------------------------------------------------------------------------------
// 5. REAL PLAYWRIGHT REQUIRED BROWSER ACCEPTANCE TEST
// -------------------------------------------------------------------------------------

console.log("Running real Playwright acceptance execution on tests/e2e/stage11-completion-15.spec.ts...");
const realBrowserReceipt = executeBrowserAcceptance("task-browser-real", "REQUIRED", ["tests/e2e/stage11-completion-15.spec.ts"]);
check("real_playwright_required_generates_valid_receipt", realBrowserReceipt.mode === "REQUIRED" && realBrowserReceipt.screenshot_hashes.length >= 1);
check("real_playwright_screenshot_hashes_are_sha256_hex", realBrowserReceipt.screenshot_hashes.every(h => /^[a-f0-9]{64}$/.test(h)));

// Adversarial: Metacharacter in spec rejected
let threwMetachar = false;
try {
  executeBrowserAcceptance("task-bad-spec", "REQUIRED", ["tests/spec;rm -rf.ts"]);
} catch (e) {
  threwMetachar = e.message.includes("Shell metacharacters rejected");
}
check("browser_acceptance_rejects_shell_metacharacters", threwMetachar);

// Clean up test environment
if (fs.existsSync(TEST_ENV_DIR)) {
  fs.rmSync(TEST_ENV_DIR, { recursive: true, force: true });
}

console.log(`\nCP7-P0R5R1 LAYER C OPERATIONAL SUMMARY: Passed=${passed.length}, Failed=${failed.length}`);
if (failed.length > 0) {
  process.exit(1);
}
process.exit(0);
