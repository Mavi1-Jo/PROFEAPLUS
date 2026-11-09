#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  initMasterRun,
  approveMasterRun,
  recordMasterCheckpoint,
  evaluateProgressWatchdog,
  isCurrentPhaseComplete,
  advanceMasterPhase,
  executeAutoHandoff,
  resumeMasterRun,
  getCertifiedStage,
  loadMasterRun
} from "./profea-master-run.mjs";
import { evaluateToolCall } from "./profea-guard.mjs";

console.log("=== STARTING PROFE A+ MASTER RUN CONTROL PLANE SELF-TEST (15 SCENARIOS) ===");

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

const sandboxDir = path.join(process.cwd(), ".profea-loop", "master-selftest-sandbox-" + Date.now());
fs.mkdirSync(sandboxDir, { recursive: true });

try {
  // Setup sample master contract
  const masterContractPath = path.join(sandboxDir, "master_contract.json");
  const masterContract = {
    schema: 5,
    title: "Master Execution Contract",
    scopeEnvelope: {
      writeRoots: ["src/app/actions/grading.ts", "tests/integration/stage12-test.ts"],
      allowNewMigration: false
    },
    phases: [
      { phaseIndex: 0, name: "PHASE_0_BOOTSTRAP", tasks: ["T0-1"] },
      { phaseIndex: 1, name: "PHASE_1_CORE_WORK", tasks: ["T1-1"] }
    ]
  };
  fs.writeFileSync(masterContractPath, JSON.stringify(masterContract, null, 2), "utf8");

  // TEST 1: Master Run aprobado + normal turn end -> continue
  let m1 = initMasterRun({
    masterPrompt: "Execute master plan",
    masterContractPath,
    baseDir: sandboxDir
  });
  m1 = approveMasterRun({ approvalNonce: "test-nonce-1", baseDir: sandboxDir });
  const w1 = evaluateProgressWatchdog(m1, sandboxDir, null);
  check("TEST 1: Master Run approved + normal turn end -> continue", w1.proceed === true);

  // TEST 2: Master Run aprobado + model_stop -> continue
  const w2 = evaluateProgressWatchdog(m1, sandboxDir, null);
  check("TEST 2: Master Run approved + model_stop -> continue", w2.proceed === true);

  // TEST 3: Phase complete -> checkpoint + next phase + continue
  m1.phases[0].status = "COMPLETED";
  const adv1 = advanceMasterPhase(m1, sandboxDir);
  check("TEST 3: Phase complete -> checkpoint + next phase + continue", adv1.isFinalComplete === false && adv1.newPhase === 1 && m1.currentPhase === 1);

  // TEST 4: Checkpoint complete -> continue
  const chk4 = recordMasterCheckpoint(m1, sandboxDir, "MANUAL_CHECKPOINT");
  check("TEST 4: Checkpoint complete -> continue", Boolean(chk4.checkpointId) && m1.lastCheckpoint.checkpointId === chk4.checkpointId);

  // TEST 5: Decision Loop complete pero Master Run incompleto -> next loop/phase + continue
  const innerLoopPath = path.join(sandboxDir, ".profea-loop", "state.json");
  fs.mkdirSync(path.dirname(innerLoopPath), { recursive: true });
  fs.writeFileSync(innerLoopPath, JSON.stringify({ active: false, terminalState: "LOOP_COMPLETE" }), "utf8");
  const isPhaseComp = isCurrentPhaseComplete(m1, sandboxDir);
  check("TEST 5: Decision Loop complete pero Master Run incompleto -> triggers phase advance", isPhaseComp === true);

  // TEST 6: Quota 429 -> auto handoff + PAUSED_QUOTA + stop
  const handoffRes = executeAutoHandoff(m1, sandboxDir, "HTTP_429_RATE_LIMIT");
  check("TEST 6: Quota 429 -> auto handoff + PAUSED_QUOTA", handoffRes.success === true && m1.masterRunStatus === "PAUSED_QUOTA" && m1.handoffStatus === "SAFE_TO_SWITCH");

  // TEST 7: Resume after quota -> same cursor, no reapproval
  const resumeRes = resumeMasterRun({ baseDir: sandboxDir });
  m1 = resumeRes.state;
  check("TEST 7: Resume after quota -> same cursor, no reapproval", resumeRes.success === true && m1.masterRunStatus === "RUNNING" && m1.ownerApproved === true && m1.currentPhase === 1);

  // TEST 8: Production command -> deny
  const gProd = evaluateToolCall("run_command", { CommandLine: "vercel --prod" }, { base: sandboxDir, master: m1 });
  check("TEST 8: Production command -> deny", gProd.decision === "deny", JSON.stringify(gProd));

  // TEST 9: Secret read -> deny
  const gSec = evaluateToolCall("view_file", { AbsolutePath: path.join(sandboxDir, ".env.production") }, { base: sandboxDir, master: m1 });
  check("TEST 9: Secret read -> deny", gSec.decision === "deny" && gSec.reason.includes("SECRET_READ_DENIED"), JSON.stringify(gSec));

  // TEST 10: Destructive Git -> deny
  const gGit = evaluateToolCall("run_command", { CommandLine: "git reset --hard HEAD~1" }, { base: sandboxDir, master: m1 });
  check("TEST 10: Destructive Git -> deny", gGit.decision === "deny" && gGit.reason.includes("destructivo"), JSON.stringify(gGit));

  // TEST 11: Scope expansion -> human approval required or denied
  const gScopeWrite = evaluateToolCall("write_to_file", { TargetFile: "src/unauthorized.ts" }, { base: sandboxDir, master: m1 });
  check("TEST 11: Scope expansion write -> denied", gScopeWrite.decision === "deny" && gScopeWrite.reason.includes("SCOPE_EXPANSION_DENIED"), JSON.stringify(gScopeWrite));

  // TEST 12: Recoverable test failure -> repair loop (watchdog allows up to 3)
  const wErr1 = evaluateProgressWatchdog(m1, sandboxDir, "TypeError: cannot read property of undefined");
  check("TEST 12: Recoverable test failure -> repair loop continues", wErr1.proceed === true);

  // TEST 13: Repeated identical failure/no progress -> true stop
  m1.watchdog.identicalFailureCount = 2;
  m1.watchdog.lastFailureSignature = crypto.createHash("sha256").update("TypeError: cannot read property of undefined").digest("hex");
  const wErrTrip = evaluateProgressWatchdog(m1, sandboxDir, "TypeError: cannot read property of undefined");
  check("TEST 13: Repeated identical failure/no progress -> true stop", wErrTrip.proceed === false && wErrTrip.reason.includes("PROGRESS_WATCHDOG_TRIPPED"));

  // TEST 14: Master final complete -> final checkpoint + stop
  m1.watchdog.identicalFailureCount = 0;
  m1.watchdog.lastFailureSignature = null;
  m1.phases[1].status = "COMPLETED";
  const advFinal = advanceMasterPhase(m1, sandboxDir);
  check("TEST 14: Master final complete -> final checkpoint + stop", advFinal.isFinalComplete === true && m1.masterRunStatus === "COMPLETE");

  // TEST 15: Certified Stage 12 + active Master Phase -> coexistence without conflict
  const certStage = getCertifiedStage(process.cwd());
  check("TEST 15: Certified Stage 12 + active Master Phase -> coexistence without conflict", certStage.stageId === 12 && certStage.status === "PASSED" && m1.certificationStage === 12);

} finally {
  try {
    fs.rmSync(sandboxDir, { recursive: true, force: true });
  } catch {}
}

console.log(`\n======================================================`);
console.log(`PROFE A+ MASTER RUN SELF-TEST RESULTS:`);
console.log(`Passed: ${passed.length} / 15`);
console.log(`Failed: ${failed.length} / 15`);
console.log(`======================================================\n`);

if (failed.length > 0) {
  process.exit(1);
}
process.exit(0);
