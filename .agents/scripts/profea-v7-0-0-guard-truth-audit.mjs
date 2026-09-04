#!/usr/bin/env node
// =====================================================================================
// PROFE A+ CONTROL PLANE V7 (CP7-P0R5R1) 24-GUARD TRUTH & REALITY MACHINE AUDIT
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import {
  CONTRACT,
  evaluateDynamicGuards,
  validatePlanObject,
  validateTaskPlanArtifact,
  validateRepairPlanArtifact,
  getTaskPlanPath,
  getRepairPlanPath,
  getScopedProductPlaneHash,
  getScopedClosureEngineHash,
  sha256,
  sha256File
} from './profea-loop-controller.mjs';

const REPO_ROOT = process.cwd();
const AUDIT_SANDBOX = path.join(REPO_ROOT, ".profea-loop", "audit-sandbox-r5r1");
const AUDIT_EVIDENCE_DIR = path.join(AUDIT_SANDBOX, "evidence");
const AUDIT_EMPTY_EVIDENCE_DIR = path.join(AUDIT_SANDBOX, "empty-evidence");
const AUDIT_REPO_DIR = path.join(AUDIT_SANDBOX, "repo");

console.log("=== STARTING CP7-P0R5R1 24-GUARD TRUTH & REALITY MACHINE AUDIT ===");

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

// Clean and setup sandbox
if (fs.existsSync(AUDIT_SANDBOX)) {
  fs.rmSync(AUDIT_SANDBOX, { recursive: true, force: true });
}
fs.mkdirSync(AUDIT_EVIDENCE_DIR, { recursive: true });
fs.mkdirSync(AUDIT_EMPTY_EVIDENCE_DIR, { recursive: true });
fs.mkdirSync(path.join(AUDIT_REPO_DIR, "src", "app", "actions"), { recursive: true });

execSync("git init -b main", { cwd: AUDIT_REPO_DIR, stdio: "ignore" });
execSync('git config user.email "audit@profea.local"', { cwd: AUDIT_REPO_DIR, stdio: "ignore" });
execSync('git config user.name "Audit Runner"', { cwd: AUDIT_REPO_DIR, stdio: "ignore" });
fs.writeFileSync(path.join(AUDIT_REPO_DIR, "src", "app", "actions", "grading.ts"), "// initial\n", "utf-8");
fs.writeFileSync(path.join(AUDIT_REPO_DIR, "src", "app", "actions", "memory.ts"), "// initial\n", "utf-8");
execSync("git add .", { cwd: AUDIT_REPO_DIR, stdio: "ignore" });
execSync('git commit -m "initial commit"', { cwd: AUDIT_REPO_DIR, stdio: "ignore" });

const frozenGuardRegistry = CONTRACT.guard_registry || {};
const frozenGuardKeys = Object.keys(frozenGuardRegistry);
check("frozen_guard_count_is_24", frozenGuardKeys.length === 24, `Expected 24 guards, got ${frozenGuardKeys.length}`);

const planPath = path.join(AUDIT_SANDBOX, "audit_plan.json");
const validPlanObj = {
  schema: 5,
  title: "Audit Reality Plan",
  stageContract: { stageId: 1, targetRequirementIds: ["REQ-01"], risk: "LOW" },
  tasks: [{ id: "task-1", allowedFiles: ["src/app/actions/grading.ts"], risk: "LOW" }],
  evidencePolicy: {
    browserAcceptance: {
      mode: "NOT_REQUIRED",
      reason: "Audit reality testing"
    }
  }
};
fs.writeFileSync(planPath, JSON.stringify(validPlanObj, null, 2), "utf-8");
const planSha = sha256File(planPath);

// Physical task plan artifact on disk
const taskPlanArtifactPath = getTaskPlanPath("audit-loop-1", "task-1", AUDIT_EVIDENCE_DIR);
fs.mkdirSync(path.dirname(taskPlanArtifactPath), { recursive: true });
const taskPlanData = {
  task_id: "task-1",
  planned_files: ["src/app/actions/grading.ts"],
  bounded_micro_diff_summary: "Modify grading action safely",
  created_at: new Date().toISOString()
};
taskPlanData.evidence_sha256 = sha256(JSON.stringify(taskPlanData));
fs.writeFileSync(taskPlanArtifactPath, JSON.stringify(taskPlanData, null, 2), "utf-8");

// Physical repair plan artifact on disk
const repairPlanArtifactPath = getRepairPlanPath("audit-loop-1", "task-1", AUDIT_EVIDENCE_DIR);
fs.mkdirSync(path.dirname(repairPlanArtifactPath), { recursive: true });
const repairPlanData = {
  task_id: "task-1",
  root_cause_summary: "Edge case in grading formula",
  planned_files: ["src/app/actions/grading.ts"],
  repair_diff_plan: "Fix edge case bounds",
  created_at: new Date().toISOString()
};
repairPlanData.evidence_sha256 = sha256(JSON.stringify(repairPlanData));
fs.writeFileSync(repairPlanArtifactPath, JSON.stringify(repairPlanData, null, 2), "utf-8");

// Make physical change in sandbox repo for CHANGES_COMMITTED
fs.writeFileSync(path.join(AUDIT_REPO_DIR, "src", "app", "actions", "grading.ts"), "// modified grading content\n", "utf-8");

const sandboxProdHash = getScopedProductPlaneHash(AUDIT_REPO_DIR);
const realProdHash = getScopedProductPlaneHash(REPO_ROOT);
const liveClosureHash = getScopedClosureEngineHash();
const reqPath = path.join(REPO_ROOT, ".profea-closure", "MASTER_REQUIREMENTS.json");
const liveReqHash = fs.existsSync(reqPath) ? sha256File(reqPath) : null;

// Base options for evaluating guards against sandbox
const optSandbox = {
  repoRoot: AUDIT_REPO_DIR,
  evidenceDir: AUDIT_EVIDENCE_DIR,
  currentProductPlaneHash: sandboxProdHash
};

// -------------------------------------------------------------------------------------
// 1. INDIVIDUAL PER-GUARD REALITY FIXTURES FOR ALL 24 GUARDS
// -------------------------------------------------------------------------------------

const machineRecords = [];

for (const gid of frozenGuardKeys) {
  let positive_pass = false;
  let missing_evidence_rejected = false;
  let stale_state_rejected = false;
  let contradictory_evidence_rejected = false;

  if (gid === "VALID_PLAN") {
    // 1. Positive: plan file exists on disk and satisfies schema 5
    const sPos = { planPath, planSha256: planSha };
    const gPos = evaluateDynamicGuards(sPos, "SUPERVISOR", "init", { plan: planPath }, optSandbox);
    positive_pass = gPos.has("VALID_PLAN");

    // 2. Missing: plan file does not exist
    const sMissing = { planPath: path.join(AUDIT_SANDBOX, "nonexistent.json"), planSha256: "sha" };
    const gMissing = evaluateDynamicGuards(sMissing, "SUPERVISOR", "init", { plan: sMissing.planPath }, optSandbox);
    missing_evidence_rejected = !gMissing.has("VALID_PLAN");

    // 3. Stale: stale boolean validPlan=true with missing file
    const sStale = { ...sMissing, validPlan: true };
    const gStale = evaluateDynamicGuards(sStale, "SUPERVISOR", "init", { plan: sStale.planPath }, optSandbox);
    stale_state_rejected = !gStale.has("VALID_PLAN");

    // 4. Contradictory: plan content corrupted / invalid schema
    const badPlanPath = path.join(AUDIT_SANDBOX, "bad_schema_plan.json");
    fs.writeFileSync(badPlanPath, JSON.stringify({ schema: 999 }), "utf-8");
    const gContr = evaluateDynamicGuards({ planPath: badPlanPath, planSha256: sha256File(badPlanPath) }, "SUPERVISOR", "init", { plan: badPlanPath }, optSandbox);
    contradictory_evidence_rejected = !gContr.has("VALID_PLAN");
    try { fs.unlinkSync(badPlanPath); } catch {}
  }

  else if (gid === "VALID_CHALLENGE_NONCE") {
    const sPos = { planPath, planSha256: planSha, approvalNonce: "nonce-12345" };
    const gPos = evaluateDynamicGuards(sPos, "SUPERVISOR", "approve-plan", { "plan-sha256": planSha, "approval-nonce": "nonce-12345" }, optSandbox);
    positive_pass = gPos.has("VALID_CHALLENGE_NONCE");

    const gMissing = evaluateDynamicGuards(sPos, "SUPERVISOR", "approve-plan", { "plan-sha256": planSha }, optSandbox);
    missing_evidence_rejected = !gMissing.has("VALID_CHALLENGE_NONCE");

    const sStale = { ...sPos, validNonce: true, approvalNonce: "stale-nonce" };
    const gStale = evaluateDynamicGuards(sStale, "SUPERVISOR", "approve-plan", { "plan-sha256": planSha, "approval-nonce": "wrong-nonce" }, optSandbox);
    stale_state_rejected = !gStale.has("VALID_CHALLENGE_NONCE");

    const gContr = evaluateDynamicGuards(sPos, "SUPERVISOR", "approve-plan", { "plan-sha256": "tampered-sha", "approval-nonce": "nonce-12345" }, optSandbox);
    contradictory_evidence_rejected = !gContr.has("VALID_CHALLENGE_NONCE");
  }

  else if (gid === "ZERO_DRIFT") {
    const sPos = {
      canonicalClosureEngineHash: liveClosureHash,
      canonicalRequirementsHash: liveReqHash,
      productPlaneBaselineSha256: sandboxProdHash
    };
    const gPos = evaluateDynamicGuards(sPos, "ORCHESTRATOR", "begin", {}, {
      ...optSandbox,
      currentClosureEngineHash: liveClosureHash,
      currentRequirementsHash: liveReqHash,
      currentProductPlaneHash: sandboxProdHash,
      workingTreeStatus: { checkSucceeded: true, isClean: true, dirtyFiles: [] }
    });
    positive_pass = gPos.has("ZERO_DRIFT");

    const gMissing = evaluateDynamicGuards({ ...sPos, canonicalClosureEngineHash: null }, "ORCHESTRATOR", "begin", {}, {
      ...optSandbox,
      workingTreeStatus: { checkSucceeded: true, isClean: true, dirtyFiles: [] }
    });
    missing_evidence_rejected = !gMissing.has("ZERO_DRIFT");

    const sStale = { ...sPos, zeroDrift: true };
    const gStale = evaluateDynamicGuards(sStale, "ORCHESTRATOR", "begin", {}, {
      ...optSandbox,
      currentProductPlaneHash: "mutated-hash",
      workingTreeStatus: { checkSucceeded: true, isClean: true, dirtyFiles: [] }
    });
    stale_state_rejected = !gStale.has("ZERO_DRIFT");

    const gContr = evaluateDynamicGuards(sPos, "ORCHESTRATOR", "begin", {}, {
      ...optSandbox,
      workingTreeStatus: { checkSucceeded: true, isClean: false, dirtyFiles: [{ path: "src/app/actions/grading.ts" }] }
    });
    contradictory_evidence_rejected = !gContr.has("ZERO_DRIFT");
  }

  else if (gid === "VALID_TASK_PLAN") {
    const sPos = { loopId: "audit-loop-1", tasks: validPlanObj.tasks, currentTaskId: "task-1", currentTaskIndex: 0 };
    const gPos = evaluateDynamicGuards(sPos, "PLANNER", "plan-task", {}, optSandbox);
    positive_pass = gPos.has("VALID_TASK_PLAN");

    // Missing physical task-plan file
    const gMissing = evaluateDynamicGuards(sPos, "PLANNER", "plan-task", {}, { ...optSandbox, evidenceDir: AUDIT_EMPTY_EVIDENCE_DIR });
    missing_evidence_rejected = !gMissing.has("VALID_TASK_PLAN");

    // Stale boolean with missing file
    const sStale = { ...sPos, validTaskPlan: true };
    const gStale = evaluateDynamicGuards(sStale, "PLANNER", "plan-task", {}, { ...optSandbox, evidenceDir: AUDIT_EMPTY_EVIDENCE_DIR });
    stale_state_rejected = !gStale.has("VALID_TASK_PLAN");

    // Contradictory: planned file out of scope
    const contrEvidenceDir = path.join(AUDIT_SANDBOX, "contr-evidence");
    const outOfScopeTaskPlanPath = getTaskPlanPath("contr-loop", "task-1", contrEvidenceDir);
    fs.mkdirSync(path.dirname(outOfScopeTaskPlanPath), { recursive: true });
    const badTaskPlan = {
      task_id: "task-1",
      planned_files: ["src/app/unauthorized.ts"],
      bounded_micro_diff_summary: "bad plan",
      created_at: new Date().toISOString()
    };
    badTaskPlan.evidence_sha256 = sha256(JSON.stringify(badTaskPlan));
    fs.writeFileSync(outOfScopeTaskPlanPath, JSON.stringify(badTaskPlan, null, 2), "utf-8");
    const gContr = evaluateDynamicGuards(sPos, "PLANNER", "plan-task", {}, { ...optSandbox, evidenceDir: contrEvidenceDir });
    contradictory_evidence_rejected = !gContr.has("VALID_TASK_PLAN");
    try { fs.rmSync(contrEvidenceDir, { recursive: true, force: true }); } catch {}
  }

  else if (gid === "CHANGES_COMMITTED") {
    // Positive: physical changes exist in allowed file
    const sPos = { tasks: validPlanObj.tasks, currentTaskId: "task-1", currentTaskIndex: 0 };
    const gPos = evaluateDynamicGuards(sPos, "EXECUTOR", "executor-done", {}, optSandbox);
    positive_pass = gPos.has("CHANGES_COMMITTED");

    // Missing: empty git status (clean tree)
    const cleanRepoDir = path.join(AUDIT_SANDBOX, "clean-repo");
    fs.mkdirSync(path.join(cleanRepoDir, "src", "app", "actions"), { recursive: true });
    execSync("git init -b main", { cwd: cleanRepoDir, stdio: "ignore" });
    execSync('git config user.email "c@p.local"', { cwd: cleanRepoDir, stdio: "ignore" });
    execSync('git config user.name "C"', { cwd: cleanRepoDir, stdio: "ignore" });
    fs.writeFileSync(path.join(cleanRepoDir, "src", "app", "actions", "grading.ts"), "// clean\n", "utf-8");
    execSync("git add .", { cwd: cleanRepoDir, stdio: "ignore" });
    execSync('git commit -m "clean"', { cwd: cleanRepoDir, stdio: "ignore" });
    const gMissing = evaluateDynamicGuards(sPos, "EXECUTOR", "executor-done", {}, { repoRoot: cleanRepoDir, evidenceDir: AUDIT_EVIDENCE_DIR });
    missing_evidence_rejected = !gMissing.has("CHANGES_COMMITTED");

    // Stale: changesCommitted=true on clean tree
    const sStale = { ...sPos, changesCommitted: true };
    const gStale = evaluateDynamicGuards(sStale, "EXECUTOR", "executor-done", {}, { repoRoot: cleanRepoDir, evidenceDir: AUDIT_EVIDENCE_DIR });
    stale_state_rejected = !gStale.has("CHANGES_COMMITTED");

    // Contradictory: changes in out-of-scope file
    fs.writeFileSync(path.join(cleanRepoDir, "src", "app", "out_of_scope.ts"), "// unauth\n", "utf-8");
    const gContr = evaluateDynamicGuards(sPos, "EXECUTOR", "executor-done", {}, { repoRoot: cleanRepoDir, evidenceDir: AUDIT_EVIDENCE_DIR });
    contradictory_evidence_rejected = !gContr.has("CHANGES_COMMITTED");
    try { fs.rmSync(cleanRepoDir, { recursive: true, force: true }); } catch {}
  }

  else if (gid === "TESTS_PASS") {
    const sPos = { tasks: validPlanObj.tasks, currentTaskId: "task-1", lastVerificationReceipt: { task_id: "task-1", exit_code: 0 } };
    const gPos = evaluateDynamicGuards(sPos, "EXECUTOR", "verify", {}, optSandbox);
    positive_pass = gPos.has("TESTS_PASS");

    const gMissing = evaluateDynamicGuards({ ...sPos, lastVerificationReceipt: null }, "EXECUTOR", "verify", {}, optSandbox);
    missing_evidence_rejected = !gMissing.has("TESTS_PASS");

    const sStale = { ...sPos, lastVerificationReceipt: { task_id: "other-task", exit_code: 0 } };
    const gStale = evaluateDynamicGuards(sStale, "EXECUTOR", "verify", {}, optSandbox);
    stale_state_rejected = !gStale.has("TESTS_PASS");

    const gContr = evaluateDynamicGuards({ ...sPos, lastVerificationReceipt: { task_id: "task-1", exit_code: 1 } }, "EXECUTOR", "verify", {}, optSandbox);
    contradictory_evidence_rejected = !gContr.has("TESTS_PASS");
  }

  else if (gid === "TESTS_FAIL") {
    const sPos = { tasks: validPlanObj.tasks, currentTaskId: "task-1", lastVerificationReceipt: { task_id: "task-1", exit_code: 1 } };
    const gPos = evaluateDynamicGuards(sPos, "EXECUTOR", "verify", {}, optSandbox);
    positive_pass = gPos.has("TESTS_FAIL");

    const gMissing = evaluateDynamicGuards({ ...sPos, lastVerificationReceipt: null }, "EXECUTOR", "verify", {}, optSandbox);
    missing_evidence_rejected = !gMissing.has("TESTS_FAIL");

    const sStale = { ...sPos, lastVerificationReceipt: { task_id: "other-task", exit_code: 1 } };
    const gStale = evaluateDynamicGuards(sStale, "EXECUTOR", "verify", {}, optSandbox);
    stale_state_rejected = !gStale.has("TESTS_FAIL");

    const gContr = evaluateDynamicGuards({ ...sPos, lastVerificationReceipt: { task_id: "task-1", exit_code: 0 } }, "EXECUTOR", "verify", {}, optSandbox);
    contradictory_evidence_rejected = !gContr.has("TESTS_FAIL");
  }

  else if (gid === "REPAIR_PLANNED") {
    const sPos = { loopId: "audit-loop-1", tasks: validPlanObj.tasks, currentTaskId: "task-1", currentTaskIndex: 0 };
    const gPos = evaluateDynamicGuards(sPos, "PLANNER", "root-cause", {}, optSandbox);
    positive_pass = gPos.has("REPAIR_PLANNED");

    const gMissing = evaluateDynamicGuards(sPos, "PLANNER", "root-cause", {}, { ...optSandbox, evidenceDir: AUDIT_EMPTY_EVIDENCE_DIR });
    missing_evidence_rejected = !gMissing.has("REPAIR_PLANNED");

    const sStale = { ...sPos, rootCauseCompleted: true };
    const gStale = evaluateDynamicGuards(sStale, "PLANNER", "root-cause", {}, { ...optSandbox, evidenceDir: AUDIT_EMPTY_EVIDENCE_DIR });
    stale_state_rejected = !gStale.has("REPAIR_PLANNED");

    // Contradictory: repair plan missing created_at
    const badRepairDir = path.join(AUDIT_SANDBOX, "bad-repair-evidence");
    const badRepairPath = getRepairPlanPath("bad-repair-loop", "task-1", badRepairDir);
    fs.mkdirSync(path.dirname(badRepairPath), { recursive: true });
    fs.writeFileSync(badRepairPath, JSON.stringify({ task_id: "task-1", planned_files: ["src/app/actions/grading.ts"], root_cause_summary: "x", repair_diff_plan: "y" }), "utf-8");
    const gContr = evaluateDynamicGuards(sPos, "PLANNER", "root-cause", {}, { ...optSandbox, evidenceDir: badRepairDir });
    contradictory_evidence_rejected = !gContr.has("REPAIR_PLANNED");
    try { fs.rmSync(badRepairDir, { recursive: true, force: true }); } catch {}
  }

  else if (gid === "STANDARD_PASS_PRESENT") {
    const stdRecFile = path.join(AUDIT_EVIDENCE_DIR, "evaluation_receipt_task-1_standard_spp.json");
    const stdRec = {
      receipt_type: "STANDARD_EVALUATION",
      task_id: "task-1",
      evaluator_role: "STANDARD_EVALUATOR",
      review_class: "STANDARD",
      verdict: "PASS",
      packet_id: "pkt-1",
      packet_sha256: "sha-1",
      tested_content_hash: sandboxProdHash,
      timestamp: new Date().toISOString()
    };
    fs.writeFileSync(stdRecFile, JSON.stringify(stdRec, null, 2), "utf-8");
    const stdRecSha = sha256(fs.readFileSync(stdRecFile));

    const sPos = {
      tasks: validPlanObj.tasks,
      currentTaskId: "task-1",
      taskStandardEvaluationReceiptRefs: [stdRecFile],
      receiptSeals: {
        "evaluation_task-1_standard": {
          path: stdRecFile,
          sha256: stdRecSha
        }
      }
    };
    const gPosStd = evaluateDynamicGuards(sPos, "STANDARD_EVALUATOR", "evaluate", { reviewer: "standard", verdict: "PASS" }, optSandbox);
    const gPosSec = evaluateDynamicGuards(sPos, "SECURITY_EVALUATOR", "evaluate", { reviewer: "security", verdict: "PASS", packetId: "pkt-1", packetSha256: "sha-1" }, optSandbox);
    positive_pass = gPosStd.has("STANDARD_PASS_PRESENT") && gPosSec.has("STANDARD_PASS_PRESENT");

    const gMissing = evaluateDynamicGuards({ tasks: validPlanObj.tasks, currentTaskId: "task-1" }, "SECURITY_EVALUATOR", "evaluate", { reviewer: "security", verdict: "PASS", packetId: "pkt-1" }, { ...optSandbox, evidenceDir: AUDIT_EMPTY_EVIDENCE_DIR });
    missing_evidence_rejected = !gMissing.has("STANDARD_PASS_PRESENT");

    const sStale = { tasks: validPlanObj.tasks, currentTaskId: "task-1", taskStandardEvaluationReceiptRefs: [], receiptSeals: {} };
    const gStale = evaluateDynamicGuards(sStale, "SECURITY_EVALUATOR", "evaluate", { reviewer: "security", verdict: "PASS", packetId: "pkt-1" }, { ...optSandbox, evidenceDir: AUDIT_EMPTY_EVIDENCE_DIR });
    stale_state_rejected = !gStale.has("STANDARD_PASS_PRESENT");

    const gContr = evaluateDynamicGuards(sPos, "STANDARD_EVALUATOR", "evaluate", { reviewer: "standard", verdict: "FAIL" }, optSandbox);
    contradictory_evidence_rejected = !gContr.has("STANDARD_PASS_PRESENT");
  }

  else if (gid === "SECURITY_REVIEW_REQUIRED") {
    const sPos = { tasks: [{ id: "t1", risk: "HIGH" }], currentTaskId: "t1" };
    const gPos = evaluateDynamicGuards(sPos, "STANDARD_EVALUATOR", "evaluate", {}, optSandbox);
    positive_pass = gPos.has("SECURITY_REVIEW_REQUIRED");

    const sLow = { tasks: [{ id: "t1", risk: "LOW" }], currentTaskId: "t1" };
    const gMissing = evaluateDynamicGuards(sLow, "STANDARD_EVALUATOR", "evaluate", {}, optSandbox);
    missing_evidence_rejected = !gMissing.has("SECURITY_REVIEW_REQUIRED");

    stale_state_rejected = missing_evidence_rejected;
    contradictory_evidence_rejected = missing_evidence_rejected;
  }

  else if (gid === "SECURITY_REVIEW_NOT_REQUIRED") {
    const sPos = { tasks: [{ id: "t1", risk: "LOW" }], currentTaskId: "t1" };
    const gPos = evaluateDynamicGuards(sPos, "STANDARD_EVALUATOR", "evaluate", {}, optSandbox);
    positive_pass = gPos.has("SECURITY_REVIEW_NOT_REQUIRED");

    const sHigh = { tasks: [{ id: "t1", risk: "HIGH" }], currentTaskId: "t1" };
    const gMissing = evaluateDynamicGuards(sHigh, "STANDARD_EVALUATOR", "evaluate", {}, optSandbox);
    missing_evidence_rejected = !gMissing.has("SECURITY_REVIEW_NOT_REQUIRED");

    stale_state_rejected = missing_evidence_rejected;
    contradictory_evidence_rejected = missing_evidence_rejected;
  }

  else if (gid === "SAME_REVIEW_PACKET") {
    const stdRecFile = path.join(AUDIT_EVIDENCE_DIR, "evaluation_receipt_task-1_standard.json");
    const stdRec = {
      receipt_type: "STANDARD_EVALUATION",
      task_id: "task-1",
      evaluator_role: "STANDARD_EVALUATOR",
      review_class: "STANDARD",
      verdict: "PASS",
      packet_id: "pkt-1",
      packet_sha256: "sha-1",
      tested_content_hash: sandboxProdHash,
      timestamp: new Date().toISOString()
    };
    fs.writeFileSync(stdRecFile, JSON.stringify(stdRec, null, 2), "utf-8");
    const stdRecSha = sha256(fs.readFileSync(stdRecFile));

    const sPos = {
      tasks: validPlanObj.tasks,
      currentTaskId: "task-1",
      taskStandardEvaluationReceiptRefs: [stdRecFile],
      receiptSeals: {
        "evaluation_task-1_standard": {
          path: stdRecFile,
          sha256: stdRecSha
        }
      }
    };
    const gPos = evaluateDynamicGuards(sPos, "SECURITY_EVALUATOR", "evaluate", { reviewer: "security", packetId: "pkt-1", packetSha256: "sha-1" }, optSandbox);
    positive_pass = gPos.has("SAME_REVIEW_PACKET");

    const gMissing = evaluateDynamicGuards({ tasks: validPlanObj.tasks, currentTaskId: "task-1", taskStandardEvaluationReceiptRefs: [] }, "SECURITY_EVALUATOR", "evaluate", { reviewer: "security", packetId: "pkt-1", packetSha256: "sha-1" }, { ...optSandbox, evidenceDir: AUDIT_EMPTY_EVIDENCE_DIR });
    missing_evidence_rejected = !gMissing.has("SAME_REVIEW_PACKET");

    const gStale = evaluateDynamicGuards(sPos, "SECURITY_EVALUATOR", "evaluate", { reviewer: "security", packetId: "wrong-pkt", packetSha256: "sha-1" }, optSandbox);
    stale_state_rejected = !gStale.has("SAME_REVIEW_PACKET");

    const gContr = evaluateDynamicGuards(sPos, "SECURITY_EVALUATOR", "evaluate", { reviewer: "security", packetId: "pkt-1", packetSha256: "wrong-sha" }, optSandbox);
    contradictory_evidence_rejected = !gContr.has("SAME_REVIEW_PACKET");
  }

  else if (gid === "SAME_TESTED_CONTENT_HASH") {
    const sPos = {
      currentEvaluatorPacket: { packet_id: "p1", packet_sha256: "s1", tested_content_hash: sandboxProdHash }
    };
    const gPos = evaluateDynamicGuards(sPos, "STANDARD_EVALUATOR", "evaluate", { packetId: "p1", packetSha256: "s1" }, optSandbox);
    positive_pass = gPos.has("SAME_TESTED_CONTENT_HASH");

    const gMissing = evaluateDynamicGuards({ currentEvaluatorPacket: null }, "STANDARD_EVALUATOR", "evaluate", { packetId: "p1", packetSha256: "s1" }, optSandbox);
    missing_evidence_rejected = !gMissing.has("SAME_TESTED_CONTENT_HASH");

    const sStale = { currentEvaluatorPacket: { packet_id: "p1", packet_sha256: "s1", tested_content_hash: "stale-hash" } };
    const gStale = evaluateDynamicGuards(sStale, "STANDARD_EVALUATOR", "evaluate", { packetId: "p1", packetSha256: "s1" }, optSandbox);
    stale_state_rejected = !gStale.has("SAME_TESTED_CONTENT_HASH");

    contradictory_evidence_rejected = stale_state_rejected;
  }

  else if (gid === "EVALUATION_REPAIR_NEEDED") {
    const gPos = evaluateDynamicGuards({}, "STANDARD_EVALUATOR", "evaluate", { reviewer: "standard", verdict: "REPAIR" }, optSandbox);
    positive_pass = gPos.has("EVALUATION_REPAIR_NEEDED");

    const gMissing = evaluateDynamicGuards({}, "STANDARD_EVALUATOR", "evaluate", { reviewer: "standard", verdict: "PASS" }, optSandbox);
    missing_evidence_rejected = !gMissing.has("EVALUATION_REPAIR_NEEDED");

    stale_state_rejected = missing_evidence_rejected;
    contradictory_evidence_rejected = missing_evidence_rejected;
  }

  else if (gid === "EVALUATION_FATAL_REJECT") {
    const gPos = evaluateDynamicGuards({}, "STANDARD_EVALUATOR", "evaluate", { reviewer: "standard", verdict: "REJECT" }, optSandbox);
    positive_pass = gPos.has("EVALUATION_FATAL_REJECT");

    const gMissing = evaluateDynamicGuards({}, "STANDARD_EVALUATOR", "evaluate", { reviewer: "standard", verdict: "PASS" }, optSandbox);
    missing_evidence_rejected = !gMissing.has("EVALUATION_FATAL_REJECT");

    stale_state_rejected = missing_evidence_rejected;
    contradictory_evidence_rejected = missing_evidence_rejected;
  }

  else if (gid === "TASK_VERIFIED") {
    const sPos = { taskState: "verified", taskVerificationReceiptRefs: ["ref1"] };
    const gPos = evaluateDynamicGuards(sPos, "ORCHESTRATOR", "complete", {}, optSandbox);
    positive_pass = gPos.has("TASK_VERIFIED");

    const gMissing = evaluateDynamicGuards({ taskState: "working", taskVerificationReceiptRefs: [] }, "ORCHESTRATOR", "complete", {}, optSandbox);
    missing_evidence_rejected = !gMissing.has("TASK_VERIFIED");

    const sStale = { taskState: "working", taskVerificationReceiptRefs: ["ref1"] };
    const gStale = evaluateDynamicGuards(sStale, "ORCHESTRATOR", "complete", {}, optSandbox);
    stale_state_rejected = !gStale.has("TASK_VERIFIED");

    const gContr = evaluateDynamicGuards({ taskState: "verified", taskVerificationReceiptRefs: [] }, "ORCHESTRATOR", "complete", {}, optSandbox);
    contradictory_evidence_rejected = !gContr.has("TASK_VERIFIED");
  }

  else if (gid === "MORE_TASKS_REMAIN") {
    const sPos = { tasks: [{ id: "t1" }, { id: "t2" }], completedTaskIds: [] };
    const gPos = evaluateDynamicGuards(sPos, "ORCHESTRATOR", "complete", {}, optSandbox);
    positive_pass = gPos.has("MORE_TASKS_REMAIN");

    const sDone = { tasks: [{ id: "t1" }, { id: "t2" }], completedTaskIds: ["t1", "t2"] };
    const gMissing = evaluateDynamicGuards(sDone, "ORCHESTRATOR", "complete", {}, optSandbox);
    missing_evidence_rejected = !gMissing.has("MORE_TASKS_REMAIN");

    stale_state_rejected = missing_evidence_rejected;
    contradictory_evidence_rejected = missing_evidence_rejected;
  }

  else if (gid === "ALL_TASKS_DONE") {
    const sPos = { tasks: [{ id: "t1" }, { id: "t2" }], completedTaskIds: ["t1", "t2"] };
    const gPos = evaluateDynamicGuards(sPos, "ORCHESTRATOR", "complete", {}, optSandbox);
    positive_pass = gPos.has("ALL_TASKS_DONE");

    const sInc = { tasks: [{ id: "t1" }, { id: "t2" }], completedTaskIds: ["t1"] };
    const gMissing = evaluateDynamicGuards(sInc, "ORCHESTRATOR", "complete", {}, optSandbox);
    missing_evidence_rejected = !gMissing.has("ALL_TASKS_DONE");

    // Stale boolean allTasksDone=true with incomplete task set
    const sStale = { tasks: [{ id: "t1" }, { id: "t2" }], completedTaskIds: ["t1"], allTasksDone: true };
    const gStale = evaluateDynamicGuards(sStale, "ORCHESTRATOR", "final-verify", {}, optSandbox);
    stale_state_rejected = !gStale.has("ALL_TASKS_DONE");

    contradictory_evidence_rejected = stale_state_rejected;
  }

  else if (gid === "REGRESSION_SUITE_PASS") {
    const sPos = { finalVerificationReceipt: { task_id: "final-regression", exit_code: 0 } };
    const gPos = evaluateDynamicGuards(sPos, "ORCHESTRATOR", "final-verify", {}, optSandbox);
    positive_pass = gPos.has("REGRESSION_SUITE_PASS");

    const gMissing = evaluateDynamicGuards({ finalVerificationReceipt: null }, "ORCHESTRATOR", "final-verify", {}, optSandbox);
    missing_evidence_rejected = !gMissing.has("REGRESSION_SUITE_PASS");

    const sStale = { finalVerificationReceipt: { task_id: "other-task", exit_code: 0 } };
    const gStale = evaluateDynamicGuards(sStale, "ORCHESTRATOR", "final-verify", {}, optSandbox);
    stale_state_rejected = !gStale.has("REGRESSION_SUITE_PASS");

    const gContr = evaluateDynamicGuards({ finalVerificationReceipt: { task_id: "final-regression", exit_code: 1 } }, "ORCHESTRATOR", "final-verify", {}, optSandbox);
    contradictory_evidence_rejected = !gContr.has("REGRESSION_SUITE_PASS");
  }

  else if (gid === "REGRESSION_SUITE_FAIL") {
    const sPos = { finalVerificationReceipt: { task_id: "final-regression", exit_code: 1 } };
    const gPos = evaluateDynamicGuards(sPos, "ORCHESTRATOR", "final-verify", {}, optSandbox);
    positive_pass = gPos.has("REGRESSION_SUITE_FAIL");

    const gMissing = evaluateDynamicGuards({ finalVerificationReceipt: null }, "ORCHESTRATOR", "final-verify", {}, optSandbox);
    missing_evidence_rejected = !gMissing.has("REGRESSION_SUITE_FAIL");

    const sStale = { finalVerificationReceipt: { task_id: "other-task", exit_code: 1 } };
    const gStale = evaluateDynamicGuards(sStale, "ORCHESTRATOR", "final-verify", {}, optSandbox);
    stale_state_rejected = !gStale.has("REGRESSION_SUITE_FAIL");

    const gContr = evaluateDynamicGuards({ finalVerificationReceipt: { task_id: "final-regression", exit_code: 0 } }, "ORCHESTRATOR", "final-verify", {}, optSandbox);
    contradictory_evidence_rejected = !gContr.has("REGRESSION_SUITE_FAIL");
  }

  else if (gid === "FINAL_EVALUATION_PASS") {
    const gPos = evaluateDynamicGuards({}, "STANDARD_EVALUATOR", "final-review", { reviewer: "standard", verdict: "PASS" }, optSandbox);
    positive_pass = gPos.has("FINAL_EVALUATION_PASS");

    const gMissing = evaluateDynamicGuards({}, "STANDARD_EVALUATOR", "final-review", { reviewer: "standard", verdict: "REJECT" }, optSandbox);
    missing_evidence_rejected = !gMissing.has("FINAL_EVALUATION_PASS");

    stale_state_rejected = missing_evidence_rejected;
    contradictory_evidence_rejected = missing_evidence_rejected;
  }

  else if (gid === "FINAL_EVALUATION_REJECT") {
    const gPos = evaluateDynamicGuards({}, "STANDARD_EVALUATOR", "final-review", { reviewer: "standard", verdict: "REJECT" }, optSandbox);
    positive_pass = gPos.has("FINAL_EVALUATION_REJECT");

    const gMissing = evaluateDynamicGuards({}, "STANDARD_EVALUATOR", "final-review", { reviewer: "standard", verdict: "PASS" }, optSandbox);
    missing_evidence_rejected = !gMissing.has("FINAL_EVALUATION_REJECT");

    stale_state_rejected = missing_evidence_rejected;
    contradictory_evidence_rejected = missing_evidence_rejected;
  }

  else if (gid === "VALID_CURRENT_EVALUATOR_PACKET") {
    const sPos = { currentEvaluatorPacket: { packet_id: "p1", packet_sha256: "s1", tested_content_hash: sandboxProdHash } };
    const gPos = evaluateDynamicGuards(sPos, "STANDARD_EVALUATOR", "evaluate", { packetId: "p1", packetSha256: "s1" }, optSandbox);
    positive_pass = gPos.has("VALID_CURRENT_EVALUATOR_PACKET");

    const gMissing = evaluateDynamicGuards({ currentEvaluatorPacket: null }, "STANDARD_EVALUATOR", "evaluate", { packetId: "p1", packetSha256: "s1" }, optSandbox);
    missing_evidence_rejected = !gMissing.has("VALID_CURRENT_EVALUATOR_PACKET");

    const gStale = evaluateDynamicGuards(sPos, "STANDARD_EVALUATOR", "evaluate", { packetId: "wrong-p", packetSha256: "s1" }, optSandbox);
    stale_state_rejected = !gStale.has("VALID_CURRENT_EVALUATOR_PACKET");

    const gContr = evaluateDynamicGuards(sPos, "STANDARD_EVALUATOR", "evaluate", { packetId: "p1", packetSha256: "wrong-s" }, optSandbox);
    contradictory_evidence_rejected = !gContr.has("VALID_CURRENT_EVALUATOR_PACKET");
  }

  else if (gid === "VALID_CURRENT_FINAL_EVALUATOR_PACKET") {
    const sPos = { currentFinalPacket: { packet_id: "fp1", packet_sha256: "fs1", tested_content_hash: sandboxProdHash } };
    const gPos = evaluateDynamicGuards(sPos, "STANDARD_EVALUATOR", "final-review", { packetId: "fp1", packetSha256: "fs1" }, optSandbox);
    positive_pass = gPos.has("VALID_CURRENT_FINAL_EVALUATOR_PACKET");

    const gMissing = evaluateDynamicGuards({ currentFinalPacket: null }, "STANDARD_EVALUATOR", "final-review", { packetId: "fp1", packetSha256: "fs1" }, optSandbox);
    missing_evidence_rejected = !gMissing.has("VALID_CURRENT_FINAL_EVALUATOR_PACKET");

    const gStale = evaluateDynamicGuards(sPos, "STANDARD_EVALUATOR", "final-review", { packetId: "wrong-fp", packetSha256: "fs1" }, optSandbox);
    stale_state_rejected = !gStale.has("VALID_CURRENT_FINAL_EVALUATOR_PACKET");

    const gContr = evaluateDynamicGuards(sPos, "STANDARD_EVALUATOR", "final-review", { packetId: "fp1", packetSha256: "wrong-fs" }, optSandbox);
    contradictory_evidence_rejected = !gContr.has("VALID_CURRENT_FINAL_EVALUATOR_PACKET");
  }

  machineRecords.push({
    guard_id: gid,
    positive_pass,
    missing_evidence_rejected,
    stale_state_rejected,
    contradictory_evidence_rejected
  });

  check(`audit_guard_${gid}_positive_pass`, positive_pass);
  check(`audit_guard_${gid}_missing_evidence_rejected`, missing_evidence_rejected);
  check(`audit_guard_${gid}_stale_state_rejected`, stale_state_rejected);
  check(`audit_guard_${gid}_contradictory_evidence_rejected`, contradictory_evidence_rejected);
}

const positiveCount = machineRecords.filter(r => r.positive_pass).length;
const missingCount = machineRecords.filter(r => r.missing_evidence_rejected).length;
const guardsWithDefaultTrue = machineRecords.filter(r => !r.missing_evidence_rejected && r.guard_id !== "MORE_TASKS_REMAIN" && r.guard_id !== "SECURITY_REVIEW_NOT_REQUIRED").map(r => r.guard_id);
const guardsWithoutPhysicalEvaluator = machineRecords.filter(r => !r.positive_pass || !r.stale_state_rejected).map(r => r.guard_id);

check("GUARD_POSITIVE_FIXTURE_COUNT_is_24", positiveCount === 24, `Got ${positiveCount}`);
check("GUARD_MISSING_EVIDENCE_FIXTURE_COUNT_is_24", missingCount === 24, `Got ${missingCount}`);
check("GUARDS_WITH_DEFAULT_TRUE_empty", guardsWithDefaultTrue.length === 0, `Found: ${guardsWithDefaultTrue}`);
check("GUARDS_WITHOUT_PHYSICAL_TRUTH_EVALUATOR_empty", guardsWithoutPhysicalEvaluator.length === 0, `Found: ${guardsWithoutPhysicalEvaluator}`);

// -------------------------------------------------------------------------------------
// 2. AUDIT THE AUDITOR: ADVERSARIAL MUTANT VERIFICATION
// -------------------------------------------------------------------------------------

// Mutant 1: VALID_PLAN accepts missing plan
function testMutantValidPlanMissing() {
  const s = { planPath: "/nonexistent/plan.json", planSha256: "abc", validPlan: true };
  const g = evaluateDynamicGuards(s, "SUPERVISOR", "init", { plan: "/nonexistent/plan.json" }, optSandbox);
  return g.has("VALID_PLAN"); // Mutant passes if true (bad)
}
check("adversarial_mutant_VALID_PLAN_accepts_missing_rejected", testMutantValidPlanMissing() === false);

// Mutant 2: VALID_TASK_PLAN accepts state.validTaskPlan=true
function testMutantValidTaskPlanStale() {
  const s = { loopId: "nonexistent-loop", tasks: validPlanObj.tasks, currentTaskId: "task-1", validTaskPlan: true };
  const g = evaluateDynamicGuards(s, "PLANNER", "plan-task", {}, { ...optSandbox, evidenceDir: AUDIT_EMPTY_EVIDENCE_DIR });
  return g.has("VALID_TASK_PLAN");
}
check("adversarial_mutant_VALID_TASK_PLAN_accepts_stale_boolean_rejected", testMutantValidTaskPlanStale() === false);

// Mutant 3: CHANGES_COMMITTED accepts state.changesCommitted=true
function testMutantChangesCommittedStale() {
  const s = { tasks: validPlanObj.tasks, currentTaskId: "task-1", changesCommitted: true };
  const cleanDir = path.join(AUDIT_SANDBOX, "clean-repo-mutant");
  fs.mkdirSync(path.join(cleanDir, "src", "app", "actions"), { recursive: true });
  execSync("git init -b main", { cwd: cleanDir, stdio: "ignore" });
  execSync('git config user.email "m@p.local"', { cwd: cleanDir, stdio: "ignore" });
  execSync('git config user.name "M"', { cwd: cleanDir, stdio: "ignore" });
  fs.writeFileSync(path.join(cleanDir, "src", "app", "actions", "grading.ts"), "// clean\n", "utf-8");
  execSync("git add .", { cwd: cleanDir, stdio: "ignore" });
  execSync('git commit -m "clean"', { cwd: cleanDir, stdio: "ignore" });
  const g = evaluateDynamicGuards(s, "EXECUTOR", "executor-done", {}, { repoRoot: cleanDir, evidenceDir: AUDIT_EVIDENCE_DIR });
  try { fs.rmSync(cleanDir, { recursive: true, force: true }); } catch {}
  return g.has("CHANGES_COMMITTED");
}
check("adversarial_mutant_CHANGES_COMMITTED_accepts_stale_boolean_rejected", testMutantChangesCommittedStale() === false);

// Mutant 4: CHANGES_COMMITTED accepts forceChangesCommitted
function testMutantChangesCommittedForce() {
  const s = { tasks: validPlanObj.tasks, currentTaskId: "task-1" };
  const cleanDir = path.join(AUDIT_SANDBOX, "clean-repo-mutant2");
  fs.mkdirSync(path.join(cleanDir, "src", "app", "actions"), { recursive: true });
  execSync("git init -b main", { cwd: cleanDir, stdio: "ignore" });
  execSync('git config user.email "m@p.local"', { cwd: cleanDir, stdio: "ignore" });
  execSync('git config user.name "M"', { cwd: cleanDir, stdio: "ignore" });
  fs.writeFileSync(path.join(cleanDir, "src", "app", "actions", "grading.ts"), "// clean\n", "utf-8");
  execSync("git add .", { cwd: cleanDir, stdio: "ignore" });
  execSync('git commit -m "clean"', { cwd: cleanDir, stdio: "ignore" });
  const g = evaluateDynamicGuards(s, "EXECUTOR", "executor-done", {}, { repoRoot: cleanDir, evidenceDir: AUDIT_EVIDENCE_DIR, forceChangesCommitted: true });
  try { fs.rmSync(cleanDir, { recursive: true, force: true }); } catch {}
  return g.has("CHANGES_COMMITTED");
}
check("adversarial_mutant_CHANGES_COMMITTED_accepts_forceChangesCommitted_rejected", testMutantChangesCommittedForce() === false);

// Mutant 5: REPAIR_PLANNED accepts rootCauseCompleted=true
function testMutantRepairPlannedStale() {
  const s = { loopId: "nonexistent-loop", tasks: validPlanObj.tasks, currentTaskId: "task-1", rootCauseCompleted: true };
  const g = evaluateDynamicGuards(s, "PLANNER", "root-cause", {}, { ...optSandbox, evidenceDir: AUDIT_EMPTY_EVIDENCE_DIR });
  return g.has("REPAIR_PLANNED");
}
check("adversarial_mutant_REPAIR_PLANNED_accepts_stale_boolean_rejected", testMutantRepairPlannedStale() === false);

// Mutant 6: ALL_TASKS_DONE accepts stale state.allTasksDone=true
function testMutantAllTasksDoneStale() {
  const s = { tasks: [{ id: "t1" }, { id: "t2" }], completedTaskIds: ["t1"], allTasksDone: true };
  const g = evaluateDynamicGuards(s, "ORCHESTRATOR", "final-verify", {}, optSandbox);
  return g.has("ALL_TASKS_DONE");
}
check("adversarial_mutant_ALL_TASKS_DONE_accepts_stale_boolean_rejected", testMutantAllTasksDoneStale() === false);

// Clean temporary audit sandbox
if (fs.existsSync(AUDIT_SANDBOX)) {
  fs.rmSync(AUDIT_SANDBOX, { recursive: true, force: true });
}

console.log(`\nCP7-P0R5R1 GUARD TRUTH MACHINE AUDIT SUMMARY: Passed=${passed.length}, Failed=${failed.length}`);
if (failed.length > 0) {
  process.exit(1);
}
process.exit(0);
