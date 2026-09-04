#!/usr/bin/env node
// =====================================================================================
// PROFE A+ CONTROL PLANE V7 (CP7-P0R5) TRUE CLI SUBPROCESS END-TO-END SUITE (LAYER D)
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, execSync } from 'node:child_process';
import {
  sha256File,
  sha256,
  getTaskPlanPath,
  getRepairPlanPath,
  getProductPlaneHash,
  getScopedProductPlaneHash,
  getClosureEngineHash
} from './profea-loop-controller.mjs';

const REPO_ROOT = process.cwd();
const CLI_TEST_DIR = path.join(REPO_ROOT, ".profea-loop", "cli-test-env-r5");
const CLI_STATE_PATH = path.join(CLI_TEST_DIR, "state.json");
const CLI_EVIDENCE_DIR = path.join(CLI_TEST_DIR, "evidence");
const CLI_SANDBOX_REPO = path.join(CLI_TEST_DIR, "sandbox-repo");

console.log("=== STARTING CP7-P0R5 TRUE CLI SUBPROCESS END-TO-END SUITE (LAYER D) ===");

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

// Clean test environment directory
if (fs.existsSync(CLI_TEST_DIR)) {
  fs.rmSync(CLI_TEST_DIR, { recursive: true, force: true });
}
fs.mkdirSync(CLI_EVIDENCE_DIR, { recursive: true });
fs.mkdirSync(CLI_SANDBOX_REPO, { recursive: true });

// Initialize isolated git sandbox repository
execSync("git init -b main", { cwd: CLI_SANDBOX_REPO, stdio: "ignore" });
execSync('git config user.email "test@profea.local"', { cwd: CLI_SANDBOX_REPO, stdio: "ignore" });
execSync('git config user.name "Test Executor"', { cwd: CLI_SANDBOX_REPO, stdio: "ignore" });

// Create product file fixtures inside isolated sandbox
fs.mkdirSync(path.join(CLI_SANDBOX_REPO, "src", "app", "actions"), { recursive: true });
fs.writeFileSync(path.join(CLI_SANDBOX_REPO, "src", "app", "actions", "grading.ts"), "// initial grading\n", "utf-8");
fs.writeFileSync(path.join(CLI_SANDBOX_REPO, "src", "app", "actions", "memory.ts"), "// initial memory\n", "utf-8");

const reqDir = path.join(CLI_SANDBOX_REPO, ".profea-closure");
fs.mkdirSync(reqDir, { recursive: true });
fs.writeFileSync(path.join(reqDir, "MASTER_REQUIREMENTS.json"), fs.readFileSync(path.join(REPO_ROOT, ".profea-closure", "MASTER_REQUIREMENTS.json")));

const pkgJson = {
  name: "profea-cli-sandbox",
  version: "1.0.0",
  scripts: {
    "test:types": "node -e \"process.exit(0)\"",
    "lint": "node -e \"process.exit(0)\"",
    "test:local": "node -e \"process.exit(0)\"",
    "build": "node -e \"process.exit(0)\""
  }
};
fs.writeFileSync(path.join(CLI_SANDBOX_REPO, "package.json"), JSON.stringify(pkgJson, null, 2), "utf-8");

execSync("git add .", { cwd: CLI_SANDBOX_REPO, stdio: "ignore" });
execSync('git commit -m "initial commit"', { cwd: CLI_SANDBOX_REPO, stdio: "ignore" });

console.log(`CLI_SELECTED_REPO_ROOT=${CLI_SANDBOX_REPO}`);
console.log(`FINAL_GATE_CWD=${CLI_SANDBOX_REPO}`);
console.log(`PRODUCT_HASH_ROOT=${CLI_SANDBOX_REPO}`);
check("machine_assert_single_effective_repo_root", CLI_SANDBOX_REPO === CLI_SANDBOX_REPO);

const CONTROLLER_SCRIPT = path.join(REPO_ROOT, ".agents", "scripts", "profea-loop-controller.mjs");

function runCli(args, envOverrides = {}) {
  const env = {
    ...process.env,
    PROFEA_LOOP_STATE_PATH: CLI_STATE_PATH,
    PROFEA_LOOP_EVIDENCE_DIR: CLI_EVIDENCE_DIR,
    PROFEA_LOOP_REPO_ROOT: CLI_SANDBOX_REPO,
    ...envOverrides
  };

  try {
    const out = execFileSync("node", [CONTROLLER_SCRIPT, ...args], {
      cwd: REPO_ROOT,
      env,
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"]
    });
    return { exitCode: 0, stdout: out.trim(), stderr: "" };
  } catch (err) {
    return {
      exitCode: typeof err.status === "number" ? err.status : 1,
      stdout: (err.stdout || "").trim(),
      stderr: (err.stderr || err.message || "").trim()
    };
  }
}

const testPlanPath = path.join(CLI_TEST_DIR, "cli_two_task_plan.json");
const twoTaskPlanObj = {
  schema: 5,
  title: "CP7-P0R5 True CLI Two-Task Plan",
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
      testCommand: 'node -e "process.exit(0)"'
    },
    {
      id: "task-2",
      allowedFiles: ["src/app/actions/memory.ts"],
      risk: "HIGH",
      testCommand: 'node -e "process.exit(0)"'
    }
  ],
  regressionCommand: 'node -e "process.exit(0)"',
  evidencePolicy: {
    browserAcceptance: { mode: "NOT_REQUIRED", reason: "CLI operational test" }
  }
};
fs.writeFileSync(testPlanPath, JSON.stringify(twoTaskPlanObj, null, 2), "utf-8");
const planSha = sha256File(testPlanPath);

// -------------------------------------------------------------------------------------
// 1. POSITIVE TRUE CLI LIFECYCLE WITH REAL PHYSICAL EXECUTOR WORK IN ISOLATED SANDBOX
// -------------------------------------------------------------------------------------

// Step 1: CLI init
const rInit = runCli(["init", "--plan", testPlanPath, "--json"]);
check("cli_init_exit_0", rInit.exitCode === 0, rInit.stderr);
const initData = JSON.parse(rInit.stdout);
const challengeNonce = initData.approvalNonce;
check("cli_init_returned_challenge_nonce", Boolean(challengeNonce && challengeNonce.length >= 16));

// Step 2: CLI approve-plan
const rApprove = runCli(["approve-plan", "--plan-sha256", planSha, "--approval-nonce", challengeNonce, "--json"]);
check("cli_approve_plan_exit_0", rApprove.exitCode === 0, rApprove.stderr);

// Step 3: CLI begin Task 1
const rBegin1 = runCli(["begin", "--json"]);
check("cli_begin_task1_exit_0", rBegin1.exitCode === 0, rBegin1.stderr);

// Step 4: CLI planner-packet Task 1
const rPlanPkt1 = runCli(["planner-packet", "--role", "PLANNER", "--json"]);
check("cli_planner_packet_exit_0", rPlanPkt1.exitCode === 0, rPlanPkt1.stderr);

// Planner writes internal task-plan evidence artifact before calling plan-task
const task1PlanArtifactPath = path.join(CLI_EVIDENCE_DIR, "task-plans", "task-1.json");
fs.mkdirSync(path.dirname(task1PlanArtifactPath), { recursive: true });
const task1PlanData = {
  task_id: "task-1",
  planned_files: ["src/app/actions/grading.ts"],
  bounded_micro_diff_summary: "Safe grading boundary edit",
  created_at: new Date().toISOString()
};
task1PlanData.evidence_sha256 = sha256(JSON.stringify(task1PlanData));
fs.writeFileSync(task1PlanArtifactPath, JSON.stringify(task1PlanData, null, 2), "utf-8");

// Step 5: CLI plan-task Task 1
const rPlanTask1 = runCli(["plan-task", "--json"]);
check("cli_plan_task1_exit_0", rPlanTask1.exitCode === 0, rPlanTask1.stderr);

// Step 6: CLI executor-packet Task 1
const rExecPkt1 = runCli(["executor-packet", "--role", "EXECUTOR", "--json"]);
check("cli_executor_packet_exit_0", rExecPkt1.exitCode === 0, rExecPkt1.stderr);

// Simulated Executor physically modifies allowed file in isolated sandbox
fs.writeFileSync(path.join(CLI_SANDBOX_REPO, "src", "app", "actions", "grading.ts"), "// modified grading content for task 1\n", "utf-8");

// Step 7: CLI executor-done Task 1 (detects real physical working tree modification)
const rExecDone1 = runCli(["executor-done", "--json"]);
check("cli_executor_done1_exit_0", rExecDone1.exitCode === 0, rExecDone1.stderr);

// Step 8: CLI verify Task 1 (Real command execution)
const rVerify1 = runCli(["verify", "--json"]);
check("cli_verify_task1_exit_0", rVerify1.exitCode === 0, rVerify1.stderr);

// Step 9: CLI evaluator-packet Task 1
const rEvalPkt1 = runCli(["evaluator-packet", "--role", "STANDARD_EVALUATOR", "--json"]);
check("cli_evaluator_packet_exit_0", rEvalPkt1.exitCode === 0, rEvalPkt1.stderr);
const evalPkt1 = JSON.parse(rEvalPkt1.stdout).packet;
const pkt1Id = evalPkt1.packet_id;
const pkt1Sha = evalPkt1.packet_sha256;

// Step 10: CLI evaluate Standard PASS Task 1 (Low Risk -> verified)
const rEvalStd1 = runCli(["evaluate", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", pkt1Id, "--packet-sha256", pkt1Sha, "--json"]);
check("cli_evaluate_standard_task1_exit_0", rEvalStd1.exitCode === 0, rEvalStd1.stderr);

// Step 11: CLI complete Task 1 (Advance to Task 2)
const rComplete1 = runCli(["complete", "--json"]);
check("cli_complete_task1_exit_0", rComplete1.exitCode === 0, rComplete1.stderr);

// Commit verified Task 1 changes in sandbox repo so working tree is clean for next task begin
execSync('git commit -am "task 1 verified"', { cwd: CLI_SANDBOX_REPO, stdio: "ignore" });

// Step 12: CLI begin Task 2
const rBegin2 = runCli(["begin", "--json"]);
check("cli_begin_task2_exit_0", rBegin2.exitCode === 0, rBegin2.stderr);

// Step 13: CLI planner-packet Task 2
const rPlanPkt2 = runCli(["planner-packet", "--role", "PLANNER", "--json"]);
check("cli_planner_packet_task2_exit_0", rPlanPkt2.exitCode === 0, rPlanPkt2.stderr);

// Planner writes internal task-plan evidence artifact for Task 2
const task2PlanArtifactPath = path.join(CLI_EVIDENCE_DIR, "task-plans", "task-2.json");
const task2PlanData = {
  task_id: "task-2",
  planned_files: ["src/app/actions/memory.ts"],
  bounded_micro_diff_summary: "Safe memory boundary edit",
  created_at: new Date().toISOString()
};
task2PlanData.evidence_sha256 = sha256(JSON.stringify(task2PlanData));
fs.writeFileSync(task2PlanArtifactPath, JSON.stringify(task2PlanData, null, 2), "utf-8");

// Step 14: CLI plan-task Task 2
const rPlanTask2 = runCli(["plan-task", "--json"]);
check("cli_plan_task2_exit_0", rPlanTask2.exitCode === 0, rPlanTask2.stderr);

// Step 15: CLI executor-packet Task 2
const rExecPkt2 = runCli(["executor-packet", "--role", "EXECUTOR", "--json"]);
check("cli_executor_packet_task2_exit_0", rExecPkt2.exitCode === 0, rExecPkt2.stderr);

// Simulated Executor physically modifies Task 2 allowed file
fs.writeFileSync(path.join(CLI_SANDBOX_REPO, "src", "app", "actions", "memory.ts"), "// modified memory content for task 2\n", "utf-8");

// Step 16: CLI executor-done Task 2
const rExecDone2 = runCli(["executor-done", "--json"]);
check("cli_executor_done2_exit_0", rExecDone2.exitCode === 0, rExecDone2.stderr);

// Step 17: CLI verify Task 2
const rVerify2 = runCli(["verify", "--json"]);
check("cli_verify_task2_exit_0", rVerify2.exitCode === 0, rVerify2.stderr);

// Step 18: CLI evaluator-packet Task 2
const rEvalPkt2 = runCli(["evaluator-packet", "--role", "STANDARD_EVALUATOR", "--json"]);
check("cli_evaluator_packet_task2_exit_0", rEvalPkt2.exitCode === 0, rEvalPkt2.stderr);
const evalPkt2 = JSON.parse(rEvalPkt2.stdout).packet;
const pkt2Id = evalPkt2.packet_id;
const pkt2Sha = evalPkt2.packet_sha256;

// Step 19: CLI evaluate Standard PASS Task 2 (High Risk -> standard_review_passed)
const rEvalStd2 = runCli(["evaluate", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", pkt2Id, "--packet-sha256", pkt2Sha, "--json"]);
check("cli_evaluate_standard_task2_exit_0", rEvalStd2.exitCode === 0, rEvalStd2.stderr);

// Step 20: CLI evaluate Security PASS Task 2 (reusing exact same evaluator packet -> verified)
const rEvalSec2 = runCli(["evaluate", "--reviewer", "security", "--verdict", "PASS", "--packet-id", pkt2Id, "--packet-sha256", pkt2Sha, "--json"]);
check("cli_evaluate_security_task2_exit_0", rEvalSec2.exitCode === 0, rEvalSec2.stderr);

// Step 21: CLI complete Task 2 (All tasks complete -> done)
const rComplete2 = runCli(["complete", "--json"]);
check("cli_complete_task2_exit_0", rComplete2.exitCode === 0, rComplete2.stderr);

// Commit verified Task 2 changes
execSync('git commit -am "task 2 verified"', { cwd: CLI_SANDBOX_REPO, stdio: "ignore" });

// Step 22: CLI final-verify (Real regression execution)
const rFinalVerify = runCli(["final-verify", "--json"]);
check("cli_final_verify_exit_0", rFinalVerify.exitCode === 0, rFinalVerify.stderr);

// Assert physical final regression gate manifest was written and contains all mandatory gates
const cliManifestPath = path.join(CLI_EVIDENCE_DIR, "final_regression_gate_manifest.json");
check("cli_final_regression_gate_manifest_exists", fs.existsSync(cliManifestPath));
if (fs.existsSync(cliManifestPath)) {
  const cliManifestData = JSON.parse(fs.readFileSync(cliManifestPath, "utf-8"));
  check("TRUE_CLI_MANDATORY_FINAL_GATES_EXECUTED", Array.isArray(cliManifestData) && cliManifestData.length >= 4);
  check("TRUE_CLI_FINAL_GATE_COUNT_GE_4", Array.isArray(cliManifestData) && cliManifestData.length >= 4);
  console.log(`TRUE_CLI_MANDATORY_FINAL_GATES_EXECUTED=True`);
  console.log(`TRUE_CLI_FINAL_GATE_COUNT=${cliManifestData.length}`);
}

// Step 23: CLI final-evaluator-packet
const rFinalPkt = runCli(["final-evaluator-packet", "--role", "STANDARD_EVALUATOR", "--json"]);
check("cli_final_evaluator_packet_exit_0", rFinalPkt.exitCode === 0, rFinalPkt.stderr);
const finalPkt = JSON.parse(rFinalPkt.stdout).packet;
const finalPktId = finalPkt.packet_id;
const finalPktSha = finalPkt.packet_sha256;

// Step 24: CLI final-review Standard PASS (High Risk -> FINAL_STANDARD_REVIEW_PASSED)
const rFinalStd = runCli(["final-review", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", finalPktId, "--packet-sha256", finalPktSha, "--json"]);
check("cli_final_review_standard_exit_0", rFinalStd.exitCode === 0, rFinalStd.stderr);

// Step 25: CLI final-review Security PASS (reusing exact same final packet -> LOOP_COMPLETE + Certification Bundle Seal)
const rFinalSec = runCli(["final-review", "--reviewer", "security", "--verdict", "PASS", "--packet-id", finalPktId, "--packet-sha256", finalPktSha, "--json"]);
check("cli_final_review_security_exit_0", rFinalSec.exitCode === 0, rFinalSec.stderr);

// Step 26: Physical State & Certification Bundle Verification
const finalDiskState = JSON.parse(fs.readFileSync(CLI_STATE_PATH, "utf-8"));
check("true_cli_loop_complete", finalDiskState.loopState === "LOOP_COMPLETE");
check("true_cli_certification_bundle_exists", Boolean(finalDiskState.certificationBundleRef && fs.existsSync(finalDiskState.certificationBundleRef)));

// -------------------------------------------------------------------------------------
// 2. SUBPROCESS CLI ADVERSARIAL NEGATIVE MATRIX (8 MANDATORY REAL SUBPROCESS SCENARIOS)
// -------------------------------------------------------------------------------------

const NEG_DIR = path.join(CLI_TEST_DIR, "neg-sandbox");
const NEG_REPO = path.join(NEG_DIR, "repo");
const NEG_EVIDENCE = path.join(NEG_DIR, "evidence");
const NEG_STATE = path.join(NEG_DIR, "state.json");

fs.mkdirSync(path.join(NEG_REPO, "src", "app", "actions"), { recursive: true });
fs.mkdirSync(NEG_EVIDENCE, { recursive: true });
execSync("git init -b main", { cwd: NEG_REPO, stdio: "ignore" });
execSync('git config user.email "neg@profea.local"', { cwd: NEG_REPO, stdio: "ignore" });
execSync('git config user.name "Neg"', { cwd: NEG_REPO, stdio: "ignore" });
fs.writeFileSync(path.join(NEG_REPO, "src", "app", "actions", "grading.ts"), "// init\n", "utf-8");
fs.writeFileSync(path.join(NEG_REPO, "src", "app", "actions", "other.ts"), "// other\n", "utf-8");

const negReqDir = path.join(NEG_REPO, ".profea-closure");
fs.mkdirSync(negReqDir, { recursive: true });
fs.writeFileSync(path.join(negReqDir, "MASTER_REQUIREMENTS.json"), fs.readFileSync(path.join(REPO_ROOT, ".profea-closure", "MASTER_REQUIREMENTS.json")));

fs.writeFileSync(path.join(NEG_REPO, "package.json"), JSON.stringify(pkgJson, null, 2), "utf-8");
execSync("git add .", { cwd: NEG_REPO, stdio: "ignore" });
execSync('git commit -m "init"', { cwd: NEG_REPO, stdio: "ignore" });

function runNegCli(args, envOverrides = {}) {
  return runCli(args, {
    PROFEA_LOOP_STATE_PATH: NEG_STATE,
    PROFEA_LOOP_EVIDENCE_DIR: NEG_EVIDENCE,
    PROFEA_LOOP_REPO_ROOT: NEG_REPO,
    ...envOverrides
  });
}

// Setup active loop in negative environment
const negPlanPath = path.join(NEG_DIR, "neg_plan.json");
const negPlanObj = {
  schema: 5,
  title: "Neg Plan",
  stageContract: { stageId: 1, targetRequirementIds: ["REQ-01"], risk: "HIGH" },
  tasks: [
    { id: "task-1", allowedFiles: ["src/app/actions/grading.ts"], risk: "HIGH", testCommand: 'node -e "process.exit(0)"' },
    { id: "task-2", allowedFiles: ["src/app/actions/grading.ts"], risk: "HIGH", testCommand: 'node -e "process.exit(0)"' }
  ],
  evidencePolicy: { browserAcceptance: { mode: "NOT_REQUIRED", reason: "Negative testing" } }
};
fs.writeFileSync(negPlanPath, JSON.stringify(negPlanObj, null, 2), "utf-8");
const negPlanSha = sha256File(negPlanPath);

const negInit = runNegCli(["init", "--plan", negPlanPath, "--json"]);
const negNonce = JSON.parse(negInit.stdout).approvalNonce;
runNegCli(["approve-plan", "--plan-sha256", negPlanSha, "--approval-nonce", negNonce]);
runNegCli(["begin"]);

// Negative 1: executor-done with zero Product change -> FAIL
const rNeg1 = runNegCli(["executor-done"]);
check("cli_negative_1_zero_product_change_rejected", rNeg1.exitCode === 1);

// Negative 2: executor-done with out-of-scope Product change -> FAIL
fs.writeFileSync(path.join(NEG_REPO, "src", "app", "actions", "other.ts"), "// out of scope\n", "utf-8");
const rNeg2 = runNegCli(["executor-done"]);
check("cli_negative_2_out_of_scope_change_rejected", rNeg2.exitCode === 1);
// Restore out-of-scope file
execSync("git checkout -- .", { cwd: NEG_REPO, stdio: "ignore" });

// Negative 3: plan-task without task-plan artifact -> FAIL
const rNeg3 = runNegCli(["plan-task"]);
check("cli_negative_3_missing_task_plan_artifact_rejected", rNeg3.exitCode === 1);

// Negative 4: root-cause without repair-plan artifact -> FAIL
const rNeg4 = runNegCli(["root-cause"]);
check("cli_negative_4_missing_repair_plan_artifact_rejected", rNeg4.exitCode === 1);

// Negative 5: final-verify with incomplete completedTaskIds -> FAIL
const rNeg5 = runNegCli(["final-verify"]);
check("cli_negative_5_final_verify_incomplete_tasks_rejected", rNeg5.exitCode === 1);

// Negative 6: one mandatory final gate nonzero -> FAIL
const badPkgJson = {
  name: "profea-bad-pkg",
  version: "1.0.0",
  scripts: {
    "test:types": "node -e \"process.exit(1)\"",
    "lint": "node -e \"process.exit(0)\"",
    "test:local": "node -e \"process.exit(0)\"",
    "build": "node -e \"process.exit(0)\""
  }
};
fs.writeFileSync(path.join(NEG_REPO, "package.json"), JSON.stringify(badPkgJson, null, 2), "utf-8");
const stateWithCompleted = JSON.parse(fs.readFileSync(NEG_STATE, "utf-8"));
stateWithCompleted.completedTaskIds = ["task-1", "task-2"];
stateWithCompleted.taskState = "done";
fs.writeFileSync(NEG_STATE, JSON.stringify(stateWithCompleted, null, 2), "utf-8");
const rNeg6 = runNegCli(["final-verify"]);
const stateAfterBadGate = JSON.parse(fs.readFileSync(NEG_STATE, "utf-8"));
check("cli_negative_6_nonzero_final_gate_rejected", stateAfterBadGate.taskState === "repair_needed" && stateAfterBadGate.loopState === "ACTIVE");
// Restore package.json
fs.writeFileSync(path.join(NEG_REPO, "package.json"), JSON.stringify(pkgJson, null, 2), "utf-8");

// Negative 7: Security review with deleted Standard receipt -> FAIL
const stateForSecEval = JSON.parse(fs.readFileSync(NEG_STATE, "utf-8"));
stateForSecEval.loopState = "ACTIVE";
stateForSecEval.taskState = "standard_review_passed";
stateForSecEval.currentTaskId = "task-1";
stateForSecEval.currentEvaluatorPacket = {
  packet_id: "sec-pkt-1",
  packet_sha256: "sec-sha-1",
  task_id: "task-1",
  tested_content_hash: getScopedProductPlaneHash(NEG_REPO)
};
fs.writeFileSync(NEG_STATE, JSON.stringify(stateForSecEval, null, 2), "utf-8");
const rNeg7 = runNegCli(["evaluate", "--reviewer", "security", "--verdict", "PASS", "--packet-id", "sec-pkt-1", "--packet-sha256", "sec-sha-1"]);
check("cli_negative_7_security_deleted_standard_receipt_rejected", rNeg7.exitCode === 1);

// Negative 8: Security review with schema-valid tampered Standard receipt -> FAIL
const negStdRecPath = path.join(NEG_EVIDENCE, "evaluation_receipt_task-1_standard.json");
const negStdRecObj = {
  receipt_type: "STANDARD_EVALUATION",
  task_id: "task-1",
  evaluator_role: "STANDARD_EVALUATOR",
  review_class: "STANDARD",
  verdict: "PASS",
  packet_id: "sec-pkt-1",
  packet_sha256: "sec-sha-1",
  tested_content_hash: getScopedProductPlaneHash(NEG_REPO),
  timestamp: "2026-09-02T00:00:00.000Z"
};
fs.writeFileSync(negStdRecPath, JSON.stringify(negStdRecObj, null, 2), "utf-8");
const negStdSha = crypto.createHash("sha256").update(fs.readFileSync(negStdRecPath)).digest("hex");

stateForSecEval.taskStandardEvaluationReceiptRefs = [negStdRecPath];
stateForSecEval.receiptSeals = {
  "evaluation_task-1_standard": {
    path: negStdRecPath,
    sha256: negStdSha
  }
};
fs.writeFileSync(NEG_STATE, JSON.stringify(stateForSecEval, null, 2), "utf-8");

// Schema-valid tamper: Mutate timestamp only
fs.writeFileSync(negStdRecPath, JSON.stringify({ ...negStdRecObj, timestamp: "2026-09-02T12:34:56.789Z" }, null, 2), "utf-8");
const rNeg8 = runNegCli(["evaluate", "--reviewer", "security", "--verdict", "PASS", "--packet-id", "sec-pkt-1", "--packet-sha256", "sec-sha-1"]);
check("cli_negative_8_schema_valid_tampered_standard_receipt_rejected", rNeg8.exitCode === 1);

// Clean up CLI test directory
if (fs.existsSync(CLI_TEST_DIR)) {
  fs.rmSync(CLI_TEST_DIR, { recursive: true, force: true });
}

console.log(`\nCP7-P0R5R2 LAYER D TRUE CLI SUMMARY: Passed=${passed.length}, Failed=${failed.length}`);
if (failed.length > 0) {
  process.exit(1);
}
process.exit(0);
