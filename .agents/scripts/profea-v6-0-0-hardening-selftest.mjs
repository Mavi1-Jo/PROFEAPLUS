import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import url from 'node:url';
import { execFileSync } from 'node:child_process';
import { getProductPlaneHash, getControlPlaneHash, getClosureEngineHash } from '../../tools/profea-closure/trust-hash.mjs';

const REPO_ROOT = process.cwd();

export async function runV600RealBehavioralTests(ctrlScriptPath, closureCtrlScriptPath) {
  const ctrlScript = ctrlScriptPath || path.join(REPO_ROOT, ".agents/scripts/profea-loop-controller.mjs");
  const closureCtrlScript = closureCtrlScriptPath || path.join(REPO_ROOT, "tools/profea-closure/controller.mjs");

  const results = {};
  let totalCount = 0;
  let passCount = 0;
  const sha256File = (fp) => fs.existsSync(fp) ? crypto.createHash("sha256").update(fs.readFileSync(fp)).digest("hex") : null;

  async function runTest(name, fn) {
    totalCount++;
    try {
      const ok = await fn();
      results[name] = ok ? "PASS" : "FAIL";
      if (ok) passCount++;
    } catch (err) {
      results[name] = "FAIL";
    }
  }

  function setupTempWorkspace() {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "profea-v6-test-"));
    const agentsDir = path.join(tmp, ".agents/scripts");
    const closureDir = path.join(tmp, "tools/profea-closure");
    const closureDataDir = path.join(tmp, ".profea-closure");
    const docsDir = path.join(tmp, "docs/agent-loops");
    fs.mkdirSync(agentsDir, { recursive: true });
    fs.mkdirSync(closureDir, { recursive: true });
    fs.mkdirSync(closureDataDir, { recursive: true });
    fs.mkdirSync(docsDir, { recursive: true });

    // Copy controllers to temp repo
    fs.copyFileSync(ctrlScript, path.join(agentsDir, "profea-loop-controller.mjs"));
    fs.copyFileSync(closureCtrlScript, path.join(closureDir, "controller.mjs"));
    fs.copyFileSync(path.join(REPO_ROOT, "tools/profea-closure/trust-hash.mjs"), path.join(closureDir, "trust-hash.mjs"));

    // Copy config files
    const configDir = path.join(tmp, ".agents/config");
    fs.mkdirSync(configDir, { recursive: true });
    if (fs.existsSync(path.join(REPO_ROOT, ".agents/config/profea-browser-acceptance.json"))) {
      fs.copyFileSync(path.join(REPO_ROOT, ".agents/config/profea-browser-acceptance.json"), path.join(configDir, "profea-browser-acceptance.json"));
    }

    // Dummy package.json with scripts
    fs.writeFileSync(path.join(tmp, "package.json"), JSON.stringify({
      name: "profea-temp", version: "1.0.0",
      scripts: {
        "test:types": "node -e \"process.exit(0)\"",
        "lint": "node -e \"process.exit(0)\"",
        "test:local": "node -e \"process.exit(0)\"",
        "build": "node -e \"process.exit(0)\""
      }
    }), "utf8");

    // Dummy product plane file
    fs.mkdirSync(path.join(tmp, "src"), { recursive: true });
    fs.writeFileSync(path.join(tmp, "src/dummy.ts"), "export const a = 1;\n", "utf8");

    // Dummy closure state: exactly 60 FULFILLED, 17 PARTIAL, 19 FAILED, 9 UNVERIFIED = 105 TOTAL
    const initialReqs = [
      ...Array.from({ length: 60 }, (_, i) => ({ id: "F" + i, status: "FULFILLED", primary_closure_stage: 1 })),
      ...Array.from({ length: 17 }, (_, i) => ({ id: "P" + i, status: "PARTIAL", primary_closure_stage: 2 })),
      ...Array.from({ length: 17 }, (_, i) => ({ id: "O" + i, status: "FAILED", primary_closure_stage: 3 })),
      { id: "M06", status: "FAILED", primary_closure_stage: 5 },
      { id: "M07", status: "FAILED", primary_closure_stage: 5 },
      { id: "M09", status: "UNVERIFIED", primary_closure_stage: 5 },
      ...Array.from({ length: 8 }, (_, i) => ({ id: "U" + i, status: "UNVERIFIED", primary_closure_stage: 4 }))
    ];

    fs.writeFileSync(path.join(closureDataDir, "CURRENT_STAGE.json"), JSON.stringify({ stage_id: 5, stage_name: "Stage 05", status: "IN_PROGRESS" }), "utf8");
    fs.writeFileSync(path.join(closureDataDir, "MASTER_REQUIREMENTS.json"), JSON.stringify({
      summary: { fulfilled: 60, partial: 17, failed: 19, unverified: 9, open: 45, total: 105 },
      requirements: initialReqs
    }), "utf8");
    fs.writeFileSync(path.join(closureDataDir, "MASTER_ROUTE.json"), JSON.stringify({
      current_stage: 5,
      completed_stages: [1,2,3,4],
      stages: [
        { id: 1, name: "Stage 01", status: "PASSED" },
        { id: 2, name: "Stage 02", status: "PASSED" },
        { id: 3, name: "Stage 03", status: "PASSED" },
        { id: 4, name: "Stage 04", status: "PASSED" },
        { id: 5, name: "Stage 05", status: "IN_PROGRESS" },
        { id: 6, name: "Stage 06 — Commercial Usage", status: "NOT_STARTED" }
      ]
    }), "utf8");
    fs.writeFileSync(path.join(closureDataDir, "MASTER_STATE.json"), JSON.stringify({ current_stage: 5, completed_stages: [1,2,3,4] }), "utf8");
    fs.writeFileSync(path.join(closureDataDir, "acceptance-journal.json"), JSON.stringify({ entries: [] }), "utf8");

    return tmp;
  }

  function runCtrl(tmp, args) {
    try {
      const out = execFileSync(process.execPath, [path.join(tmp, ".agents/scripts/profea-loop-controller.mjs"), ...args], { cwd: tmp, encoding: "utf8" });
      return { code: 0, out };
    } catch (err) {
      return { code: err.status || 1, out: (err.stdout || "") + "\n" + (err.stderr || err.message || "") };
    }
  }

  function runClosure(tmp, args) {
    try {
      const out = execFileSync(process.execPath, [path.join(tmp, "tools/profea-closure/controller.mjs"), ...args], { cwd: tmp, encoding: "utf8" });
      return { code: 0, out };
    } catch (err) {
      return { code: err.status || 1, out: (err.stdout || "") + "\n" + (err.stderr || err.message || "") };
    }
  }

  function setupActiveLoop(tmp, risk = "medium") {
    const p5 = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(p5, JSON.stringify({
      schema: 5, title: "Plan5", risk, stageContract: { stageId: "05", targetRequirementIds: ["M06"] },
      tasks: [{ id: "T01", title: "Task 1", allowedFiles: ["src/dummy.ts"], verify: ['node -e "process.exit(0)"'] }],
      evidencePolicy: { browserAcceptance: { mode: "NOT_REQUIRED", reason: "test" } }
    }));
    const initRes = JSON.parse(runCtrl(tmp, ["init", "--plan", p5]).out);
    runCtrl(tmp, ["approve-plan", "--plan-sha256", initRes.planSha256, "--approval-nonce", initRes.approvalChallengeNonce]);
    runCtrl(tmp, ["begin"]);
    runCtrl(tmp, ["plan-task"]);
    return initRes;
  }

  // Helper for fully linked synthetic stage fixture
  function createFullyLinkedFixture(tmp, targetReqs = ["M06", "M07", "M09"]) {
    const prodHash = getProductPlaneHash(tmp);

    // Goal contract
    const gcPath = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(gcPath, JSON.stringify({ schema: 5, title: "Recertification", risk: "high", stageContract: { stageId: "05", targetRequirementIds: targetReqs } }));
    const gcSha = crypto.createHash("sha256").update(fs.readFileSync(gcPath)).digest("hex");

    // Approval receipt
    const apprId = "approval-fixture-1";
    const apprObj = {
      schemaVersion: 5, receiptId: apprId, generatedBy: "PROFEA_LOOP_CONTROLLER", controllerVersion: "6.0.0",
      provenance: { generatedByController: true }, loopId: "loop-1", planSha256: gcSha, stageId: 5,
      targetRequirementIds: targetReqs, productPlaneBaselineSha256: prodHash, approvalNonceSha256: "nonce-sha", approvedAt: new Date().toISOString()
    };
    fs.mkdirSync(path.join(tmp, ".profea-loop/evidence"), { recursive: true });
    const apprPath = path.join(tmp, ".profea-loop/evidence", apprId + ".json");
    fs.writeFileSync(apprPath, JSON.stringify(apprObj, null, 2) + "\n");
    const apprRef = { receiptId: apprId, path: ".profea-loop/evidence/" + apprId + ".json", sha256: crypto.createHash("sha256").update(fs.readFileSync(apprPath)).digest("hex") };

    // Gate receipts
    const mandatoryCmds = ["npm run test:types", "npm run lint", "npm run test:local", "npm run build"];
    const gateRefs = [];

    for (let i = 0; i < mandatoryCmds.length; i++) {
      const recId = "gate-rec-" + i;
      const rObj = {
        schemaVersion: 5, receiptId: recId, generatedBy: "PROFEA_LOOP_CONTROLLER", controllerVersion: "6.0.0",
        provenance: { generatedByController: true }, loopId: "loop-1", planSha256: gcSha, stageId: 5, taskId: "FINAL",
        command: mandatoryCmds[i], exitCode: 0, timedOut: false, pass: true,
        productPlaneHashBefore: prodHash, productPlaneHashAfter: prodHash, testedContentHash: prodHash
      };
      const rPath = path.join(tmp, ".profea-loop/evidence", recId + ".json");
      fs.writeFileSync(rPath, JSON.stringify(rObj, null, 2) + "\n");
      gateRefs.push({ receiptId: recId, path: ".profea-loop/evidence/" + recId + ".json", sha256: crypto.createHash("sha256").update(fs.readFileSync(rPath)).digest("hex") });
    }

    // Review receipts (Standard & Security for high risk)
    const stdRevId = "review-std-1";
    const stdRevObj = {
      schemaVersion: 5, receiptId: stdRevId, controllerVersion: "6.0.0", provenance: { generatedByController: true },
      loopId: "loop-1", planSha256: gcSha, stageId: 5, taskId: "FINAL",
      reviewer: "standard", verdict: "PASS", packetId: "pkt-1", packetSha256: "pktsha1", contentHash: prodHash, productPlaneHash: prodHash
    };
    const stdRevPath = path.join(tmp, ".profea-loop/evidence", stdRevId + ".json");
    fs.writeFileSync(stdRevPath, JSON.stringify(stdRevObj, null, 2) + "\n");
    const stdRevRef = { receiptId: stdRevId, path: ".profea-loop/evidence/" + stdRevId + ".json", sha256: crypto.createHash("sha256").update(fs.readFileSync(stdRevPath)).digest("hex") };

    const secRevId = "review-sec-1";
    const secRevObj = {
      schemaVersion: 5, receiptId: secRevId, controllerVersion: "6.0.0", provenance: { generatedByController: true },
      loopId: "loop-1", planSha256: gcSha, stageId: 5, taskId: "FINAL",
      reviewer: "security", verdict: "PASS", packetId: "pkt-1", packetSha256: "pktsha1", contentHash: prodHash, productPlaneHash: prodHash
    };
    const secRevPath = path.join(tmp, ".profea-loop/evidence", secRevId + ".json");
    fs.writeFileSync(secRevPath, JSON.stringify(secRevObj, null, 2) + "\n");
    const secRevRef = { receiptId: secRevId, path: ".profea-loop/evidence/" + secRevId + ".json", sha256: crypto.createHash("sha256").update(fs.readFileSync(secRevPath)).digest("hex") };

    // Bundle
    const cpHash = getControlPlaneHash(tmp);
    const ceHash = getClosureEngineHash(tmp);
    const reqsObj = JSON.parse(fs.readFileSync(path.join(tmp, ".profea-closure/MASTER_REQUIREMENTS.json"), "utf8"));
    const reqsHash = crypto.createHash("sha256").update(JSON.stringify(reqsObj, null, 2) + "\n").digest("hex");

    const bundleObj = {
      schemaVersion: 5, controllerVersion: "6.0.0", bundleId: "bundle-1", loopId: "loop-1", planSha256: gcSha,
      goalContractPath: "docs/agent-loops/CURRENT_LOOP.json", goalContractSha256: gcSha,
      stageId: 5, targetRequirementIds: targetReqs, approvalReceiptRef: apprRef,
      productPlaneBaselineSha256: prodHash,
      finalProductPlaneHash: prodHash,
      canonicalControlPlaneHash: cpHash,
      canonicalClosureEngineHash: ceHash,
      requirementsBeforeSha256: reqsHash,
      finalVerificationReceiptRefs: gateRefs,
      browserReceiptRefs: [],
      finalStandardReviewReceiptRef: stdRevRef,
      finalSecurityReviewReceiptRef: secRevRef,
      provenance: { generatedByController: true }
    };
    const bundlePath = path.join(tmp, ".profea-loop/evidence/bundle-1.json");
    fs.writeFileSync(bundlePath, JSON.stringify(bundleObj, null, 2) + "\n");

    return { bundlePath: ".profea-loop/evidence/bundle-1.json", prodHash };
  }

  // Test 1: schema4 init denied
  await runTest("1_schema4_init_denied", () => {
    const tmp = setupTempWorkspace();
    const p4 = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(p4, JSON.stringify({ schema: 4, title: "Plan4", stageId: "05", targetRequirementIds: ["M06"] }));
    const res = runCtrl(tmp, ["init", "--plan", p4]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0;
  });

  // Test 2: canonical schema5 init accepted
  await runTest("2_canonical_schema5_init_accepted", () => {
    const tmp = setupTempWorkspace();
    const p5 = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(p5, JSON.stringify({ schema: 5, title: "Plan5", stageContract: { stageId: "05", targetRequirementIds: ["M06"] }, tasks: [{ id: "T01", title: "T1", allowedFiles: ["src/dummy.ts"] }], evidencePolicy: { browserAcceptance: { mode: "NOT_REQUIRED", reason: "test" } } }));
    const res = runCtrl(tmp, ["init", "--plan", p5]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code === 0 && res.out.includes("INITIALIZED");
  });

  // Test 3: wrong nonce denied
  await runTest("3_wrong_nonce_denied", () => {
    const tmp = setupTempWorkspace();
    const p5 = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(p5, JSON.stringify({ schema: 5, title: "Plan5", stageContract: { stageId: "05", targetRequirementIds: ["M06"] }, tasks: [{ id: "T01", title: "T1", allowedFiles: ["src/dummy.ts"] }], evidencePolicy: { browserAcceptance: { mode: "NOT_REQUIRED", reason: "test" } } }));
    const initRes = JSON.parse(runCtrl(tmp, ["init", "--plan", p5]).out);
    const res = runCtrl(tmp, ["approve-plan", "--plan-sha256", initRes.planSha256, "--approval-nonce", "wrongnonce"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0;
  });

  // Test 4: correct nonce approved
  await runTest("4_correct_nonce_approved", () => {
    const tmp = setupTempWorkspace();
    const p5 = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(p5, JSON.stringify({ schema: 5, title: "Plan5", stageContract: { stageId: "05", targetRequirementIds: ["M06"] }, tasks: [{ id: "T01", title: "T1", allowedFiles: ["src/dummy.ts"] }], evidencePolicy: { browserAcceptance: { mode: "NOT_REQUIRED", reason: "test" } } }));
    const initRes = JSON.parse(runCtrl(tmp, ["init", "--plan", p5]).out);
    const res = runCtrl(tmp, ["approve-plan", "--plan-sha256", initRes.planSha256, "--approval-nonce", initRes.approvalChallengeNonce]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code === 0 && res.out.includes("APPROVED");
  });

  // Test 5: nonce replay denied
  await runTest("5_nonce_replay_denied", () => {
    const tmp = setupTempWorkspace();
    const p5 = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(p5, JSON.stringify({ schema: 5, title: "Plan5", stageContract: { stageId: "05", targetRequirementIds: ["M06"] }, tasks: [{ id: "T01", title: "T1", allowedFiles: ["src/dummy.ts"] }], evidencePolicy: { browserAcceptance: { mode: "NOT_REQUIRED", reason: "test" } } }));
    const initRes = JSON.parse(runCtrl(tmp, ["init", "--plan", p5]).out);
    runCtrl(tmp, ["approve-plan", "--plan-sha256", initRes.planSha256, "--approval-nonce", initRes.approvalChallengeNonce]);
    const res2 = runCtrl(tmp, ["approve-plan", "--plan-sha256", initRes.planSha256, "--approval-nonce", initRes.approvalChallengeNonce]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res2.code !== 0;
  });

  // Test 6: pre-first-execution Product drift denied
  await runTest("6_pre_execution_drift_denied", () => {
    const tmp = setupTempWorkspace();
    const p5 = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(p5, JSON.stringify({ schema: 5, title: "Plan5", stageContract: { stageId: "05", targetRequirementIds: ["M06"] }, tasks: [{ id: "T01", title: "T1", allowedFiles: ["src/dummy.ts"] }], evidencePolicy: { browserAcceptance: { mode: "NOT_REQUIRED", reason: "test" } } }));
    const initRes = JSON.parse(runCtrl(tmp, ["init", "--plan", p5]).out);
    runCtrl(tmp, ["approve-plan", "--plan-sha256", initRes.planSha256, "--approval-nonce", initRes.approvalChallengeNonce]);

    // Drift product plane
    fs.writeFileSync(path.join(tmp, "src/dummy.ts"), "export const a = 2;\n", "utf8");

    const res = runCtrl(tmp, ["begin"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("PRE_EXECUTION_PRODUCT_DRIFT_DETECTED");
  });

  // Test 7: Planner->Executor->Verify lifecycle enforced
  await runTest("7_planner_executor_verify_lifecycle", () => {
    const tmp = setupTempWorkspace();
    const p5 = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(p5, JSON.stringify({
      schema: 5, title: "Plan5", stageContract: { stageId: "05", targetRequirementIds: ["M06"] },
      tasks: [{ id: "T01", title: "Task 1", allowedFiles: ["src/dummy.ts"], verify: ['node -e "process.exit(0)"'] }],
      evidencePolicy: { browserAcceptance: { mode: "NOT_REQUIRED", reason: "test" } }
    }));
    const initRes = JSON.parse(runCtrl(tmp, ["init", "--plan", p5]).out);
    runCtrl(tmp, ["approve-plan", "--plan-sha256", initRes.planSha256, "--approval-nonce", initRes.approvalChallengeNonce]);
    runCtrl(tmp, ["begin"]);

    const plannerRes = runCtrl(tmp, ["planner-packet"]);
    const planRes = runCtrl(tmp, ["plan-task"]);
    const execPacketRes = runCtrl(tmp, ["executor-packet"]);
    const execDoneRes = runCtrl(tmp, ["executor-done"]);

    fs.rmSync(tmp, { recursive: true, force: true });
    return plannerRes.code === 0 && planRes.code === 0 && execPacketRes.code === 0 && execDoneRes.code === 0;
  });

  // Test 8: verify failure enters repair path
  await runTest("8_verify_failure_enters_repair", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);
    runCtrl(tmp, ["executor-done"]);

    const statePath = path.join(tmp, ".profea-loop/state.json");
    const s = JSON.parse(fs.readFileSync(statePath, "utf8"));
    s.tasks[0].verify = ['node -e "process.exit(1)"'];
    fs.writeFileSync(statePath, JSON.stringify(s, null, 2));

    const verifyRes = runCtrl(tmp, ["verify"]);
    const sAfter = JSON.parse(fs.readFileSync(statePath, "utf8"));

    fs.rmSync(tmp, { recursive: true, force: true });
    return verifyRes.code === 0 && sAfter.tasks[0].status === "repair_needed";
  });

  // Test 9: REVISE->repair->reverify works
  await runTest("9_repair_to_working_works", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);
    runCtrl(tmp, ["executor-done"]);

    const statePath = path.join(tmp, ".profea-loop/state.json");
    const s = JSON.parse(fs.readFileSync(statePath, "utf8"));
    s.tasks[0].status = "repair_needed";
    fs.writeFileSync(statePath, JSON.stringify(s, null, 2));

    const repairRes = runCtrl(tmp, ["repair"]);
    const sAfter = JSON.parse(fs.readFileSync(statePath, "utf8"));

    fs.rmSync(tmp, { recursive: true, force: true });
    return repairRes.code === 0 && sAfter.tasks[0].status === "working";
  });

  // Test 10: repair budget exhaustion blocked
  await runTest("10_repair_budget_exhaustion_blocked", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);
    runCtrl(tmp, ["executor-done"]);

    const statePath = path.join(tmp, ".profea-loop/state.json");
    const s = JSON.parse(fs.readFileSync(statePath, "utf8"));
    s.maxRepairsPerTask = 1;
    s.tasks[0].status = "repair_needed";
    s.tasks[0].repairsCount = 1;
    fs.writeFileSync(statePath, JSON.stringify(s, null, 2));

    const repairRes = runCtrl(tmp, ["repair"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return repairRes.code !== 0 && repairRes.out.includes("MAX_REPAIRS_EXHAUSTED");
  });

  // Test 10b: zero repair budget init preservation and first repair rejection
  await runTest("10b_zero_repair_budget_init_and_rejection", () => {
    const tmp = setupTempWorkspace();
    const p5 = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(p5, JSON.stringify({
      schema: 5,
      title: "PlanZeroRepair",
      risk: "critical",
      maxRepairsPerTask: 0,
      stageContract: { stageId: "05", targetRequirementIds: ["M06"] },
      tasks: [{ id: "T01", title: "Task 1", allowedFiles: ["src/dummy.ts"], verify: ['node -e "process.exit(0)"'] }],
      evidencePolicy: { browserAcceptance: { mode: "NOT_REQUIRED", reason: "test" } }
    }));

    const initRun = runCtrl(tmp, ["init", "--plan", p5]);
    if (initRun.code !== 0) {
      fs.rmSync(tmp, { recursive: true, force: true });
      return false;
    }

    const statePath = path.join(tmp, ".profea-loop/state.json");
    const s = JSON.parse(fs.readFileSync(statePath, "utf8"));
    if (s.maxRepairsPerTask !== 0) {
      fs.rmSync(tmp, { recursive: true, force: true });
      return false;
    }

    const initRes = JSON.parse(initRun.out);
    runCtrl(tmp, ["approve-plan", "--plan-sha256", initRes.planSha256, "--approval-nonce", initRes.approvalChallengeNonce]);
    runCtrl(tmp, ["begin"]);
    runCtrl(tmp, ["plan-task"]);
    runCtrl(tmp, ["executor-done"]);

    const sWorking = JSON.parse(fs.readFileSync(statePath, "utf8"));
    sWorking.tasks[0].status = "repair_needed";
    sWorking.tasks[0].repairsCount = 0;
    fs.writeFileSync(statePath, JSON.stringify(sWorking, null, 2));

    const repairRes = runCtrl(tmp, ["repair"]);
    const sAfter = JSON.parse(fs.readFileSync(statePath, "utf8"));
    fs.rmSync(tmp, { recursive: true, force: true });

    return (
      repairRes.code !== 0 &&
      repairRes.out.includes("MAX_REPAIRS_EXHAUSTED") &&
      sAfter.active === false &&
      sAfter.tasks[0].status !== "working"
    );
  });

  // Test 11: evaluate without packet denied
  await runTest("11_evaluate_without_packet_denied", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);
    const res = runCtrl(tmp, ["evaluate"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0;
  });

  // Test 12: wrong packet SHA denied
  await runTest("12_wrong_packet_sha_denied", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);
    runCtrl(tmp, ["executor-done"]);
    runCtrl(tmp, ["verify"]);
    const pktRes = JSON.parse(runCtrl(tmp, ["evaluator-packet"]).out);

    const res = runCtrl(tmp, ["evaluate", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", pktRes.packetId, "--packet-sha256", "wrongsha"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0;
  });

  // Test 13: Security before Standard denied
  await runTest("13_security_before_standard_denied", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp, "high");
    runCtrl(tmp, ["executor-done"]);
    runCtrl(tmp, ["verify"]);
    const pktRes = JSON.parse(runCtrl(tmp, ["evaluator-packet"]).out);

    const res = runCtrl(tmp, ["evaluate", "--reviewer", "security", "--verdict", "PASS", "--packet-id", pktRes.packetId, "--packet-sha256", pktRes.packetSha256]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("SECURITY_REQUIRES_STANDARD_PASS_FIRST");
  });

  // Test 14: complete before valid reviews denied
  await runTest("14_complete_before_reviews_denied", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);
    const res = runCtrl(tmp, ["complete"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0;
  });

  // Test 15: final-verify before all tasks done denied
  await runTest("15_final_verify_before_tasks_done_denied", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);
    const res = runCtrl(tmp, ["final-verify"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0;
  });

  // Test 16: required gate failure blocks final verify
  await runTest("16_gate_failure_blocks_final_verify", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);

    const pkgPath = path.join(tmp, "package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    pkg.scripts["test:types"] = 'node -e "process.exit(1)"';
    fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2));

    const statePath = path.join(tmp, ".profea-loop/state.json");
    const s = JSON.parse(fs.readFileSync(statePath, "utf8"));
    s.tasks[0].status = "done";
    fs.writeFileSync(statePath, JSON.stringify(s, null, 2));

    const res = runCtrl(tmp, ["final-verify"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code === 0 && res.out.includes("FINAL_VERIFY_FAILED");
  });

  // Test 17: gate Product mutation blocks
  await runTest("17_gate_product_mutation_blocks", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);
    runCtrl(tmp, ["executor-done"]);

    const modScript = path.join(tmp, "mod.js");
    fs.writeFileSync(modScript, "const fs = require('fs'); fs.writeFileSync('src/dummy.ts', 'export const a = 99;');", "utf8");

    const statePath = path.join(tmp, ".profea-loop/state.json");
    const s = JSON.parse(fs.readFileSync(statePath, "utf8"));
    s.tasks[0].verify = ['node mod.js'];
    fs.writeFileSync(statePath, JSON.stringify(s, null, 2));

    const verifyRes = runCtrl(tmp, ["verify"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return verifyRes.code === 0 && verifyRes.out.includes("VERIFICATION_FAILED");
  });

  // Test 18: browser-required missing specs invalid
  await runTest("18_browser_required_missing_specs_invalid", () => {
    const tmp = setupTempWorkspace();
    const pInvalid = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(pInvalid, JSON.stringify({
      schema: 5, title: "BadBrowser", stageContract: { stageId: "05", targetRequirementIds: ["M06"] },
      tasks: [{ id: "T1", title: "T1", allowedFiles: ["src/dummy.ts"] }],
      evidencePolicy: { browserAcceptance: { mode: "REQUIRED", specs: [] } }
    }));
    const res = runCtrl(tmp, ["init", "--plan", pInvalid]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0;
  });

  // Test 19: Stage05 M06/M07/M09 resolves NOT_REQUIRED
  await runTest("19_stage05_browser_not_required", async () => {
    const moduleUrl = url.pathToFileURL(ctrlScript).href + "?t=" + Date.now();
    const { resolveBrowserAcceptance } = await import(moduleUrl);
    const pol = resolveBrowserAcceptance({ stageContract: { stageId: "05", targetRequirementIds: ["M06"] } });
    return pol && pol.mode === "NOT_REQUIRED";
  });

  // Test 20: final review without packet denied
  await runTest("20_final_review_without_packet_denied", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);
    const res = runCtrl(tmp, ["final-review"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0;
  });

  // Test 21: final review missing Standard denied
  await runTest("21_final_review_missing_standard_denied", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);
    const statePath = path.join(tmp, ".profea-loop/state.json");
    const s = JSON.parse(fs.readFileSync(statePath, "utf8"));
    s.finalVerificationPass = true;
    fs.writeFileSync(statePath, JSON.stringify(s, null, 2));

    const pktRes = JSON.parse(runCtrl(tmp, ["final-evaluator-packet"]).out);
    const res = runCtrl(tmp, ["final-review", "--reviewer", "security", "--verdict", "PASS", "--packet-id", pktRes.packetId, "--packet-sha256", pktRes.packetSha256]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0;
  });

  // Test 22: HIGH risk contract with Standard PASS alone -> LOOP_COMPLETE = false
  await runTest("22_required_security_missing_denies_bundle", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp, "high");
    const statePath = path.join(tmp, ".profea-loop/state.json");
    const s = JSON.parse(fs.readFileSync(statePath, "utf8"));
    s.finalVerificationPass = true;
    fs.writeFileSync(statePath, JSON.stringify(s, null, 2));

    const pktRes = JSON.parse(runCtrl(tmp, ["final-evaluator-packet"]).out);
    runCtrl(tmp, ["final-review", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", pktRes.packetId, "--packet-sha256", pktRes.packetSha256]);

    const sAfter = JSON.parse(fs.readFileSync(statePath, "utf8"));
    fs.rmSync(tmp, { recursive: true, force: true });
    return sAfter.terminalState !== "LOOP_COMPLETE" && !sAfter.finalCertificationBundlePath;
  });

  // Test 23: fake receipt provenance invalid denies acceptance
  await runTest("23_fake_receipt_denies_acceptance", () => {
    const tmp = setupTempWorkspace();
    const fakeBundle = path.join(tmp, ".profea-loop/evidence/fake-bundle.json");
    fs.mkdirSync(path.dirname(fakeBundle), { recursive: true });
    fs.writeFileSync(fakeBundle, JSON.stringify({ provenance: { generatedByController: false }, stageId: 5 }));
    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", ".profea-loop/evidence/fake-bundle.json"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Certification bundle provenance invalid.");
  });

  // Test 24: wrong receipt SHA denies acceptance
  await runTest("24_wrong_receipt_sha_denies_acceptance", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);

    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    bObj.finalVerificationReceiptRefs[0].sha256 = "wrongsha";
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");

    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Receipt SHA mismatch");
  });

  // Test 25: receipt path traversal denies acceptance
  await runTest("25_receipt_path_traversal_denies_acceptance", () => {
    const tmp = setupTempWorkspace();
    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", "../../../etc/passwd"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0;
  });

  // Test 26: Goal Contract target requirement set mismatch denies acceptance
  await runTest("26_wrong_target_requirement_set_denies_acceptance", () => {
    const tmp = setupTempWorkspace();
    const bundlePath = path.join(tmp, ".profea-loop/evidence/bundle-1.json");
    fs.mkdirSync(path.dirname(bundlePath), { recursive: true });

    const gcPath = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(gcPath, JSON.stringify({ schema: 5, stageContract: { stageId: "05", targetRequirementIds: ["M06"] } }));
    const gcSha = crypto.createHash("sha256").update(fs.readFileSync(gcPath)).digest("hex");

    fs.writeFileSync(bundlePath, JSON.stringify({
      provenance: { generatedByController: true },
      stageId: 5,
      goalContractPath: "docs/agent-loops/CURRENT_LOOP.json",
      goalContractSha256: gcSha,
      planSha256: gcSha,
      targetRequirementIds: ["M07"], // mismatched target requirement ID
      finalProductPlaneHash: getProductPlaneHash(tmp)
    }), "utf8");

    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", ".profea-loop/evidence/bundle-1.json"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Target requirement IDs mismatch with Goal Contract.");
  });

  // Test 27: journal SHA mismatch denies finish-stage
  await runTest("27_journal_sha_mismatch_denies_finish_stage", () => {
    const tmp = setupTempWorkspace();
    const stageDir = path.join(tmp, ".profea-closure/evidence/stage-05");
    fs.mkdirSync(stageDir, { recursive: true });
    const accPath = path.join(stageDir, "stage-acceptance.json");
    fs.writeFileSync(accPath, JSON.stringify({ provenance: { receiptId: "rec-1", generatedByController: true } }));

    const jPath = path.join(tmp, ".profea-closure/acceptance-journal.json");
    fs.writeFileSync(jPath, JSON.stringify({ entries: [{ receiptId: "rec-1", acceptanceSha256: "wrongsha", status: "VALID" }] }));

    const res = runClosure(tmp, ["finish-stage", "--stage", "5", "--status", "PASSED"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_JOURNAL_SHA_MISMATCH");
  });

  // Test 28: stale requirements deny finish-stage
  await runTest("28_stale_requirements_deny_finish_stage", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);
    runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);

    // Alter MASTER_REQUIREMENTS to cause stale requirements SHA
    const reqPath = path.join(tmp, ".profea-closure/MASTER_REQUIREMENTS.json");
    fs.writeFileSync(reqPath, JSON.stringify({ altered: true }));

    const res = runClosure(tmp, ["finish-stage", "--stage", "5", "--status", "PASSED"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_REQUIREMENTS_STALE");
  });

  // Test 29: valid fully-linked TEMP Stage acceptance passes
  await runTest("29_valid_fully_linked_stage_acceptance_passes", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);

    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    const accExists = fs.existsSync(path.join(tmp, ".profea-closure/evidence/stage-05/stage-acceptance.json"));
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code === 0 && accExists;
  });

  // Test 30: valid fully-linked TEMP finish-stage performs COMPLETE formal transition
  await runTest("30_valid_fully_linked_finish_stage_performs_transition", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp, ["M06", "M07", "M09"]);

    runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    const res = runClosure(tmp, ["finish-stage", "--stage", "5", "--status", "PASSED"]);

    const reqs = JSON.parse(fs.readFileSync(path.join(tmp, ".profea-closure/MASTER_REQUIREMENTS.json"), "utf8"));
    const route = JSON.parse(fs.readFileSync(path.join(tmp, ".profea-closure/MASTER_ROUTE.json"), "utf8"));
    const mState = JSON.parse(fs.readFileSync(path.join(tmp, ".profea-closure/MASTER_STATE.json"), "utf8"));
    const curr = JSON.parse(fs.readFileSync(path.join(tmp, ".profea-closure/CURRENT_STAGE.json"), "utf8"));

    fs.rmSync(tmp, { recursive: true, force: true });

    const reqsMatch = reqs.summary.fulfilled === 63 && reqs.summary.partial === 17 && reqs.summary.failed === 17 && reqs.summary.unverified === 8 && reqs.summary.open === 42 && reqs.summary.total === 105;
    const routeMatch = route.current_stage === 6 && JSON.stringify(route.completed_stages) === JSON.stringify([1,2,3,4,5]);
    const currMatch = curr.stage_id === 6 && curr.status === "NOT_STARTED" && curr.stage_name === "Stage 06 — Commercial Usage";

    return res.code === 0 && reqsMatch && routeMatch && currMatch;
  });

  // Test 31: HIGH task with Standard PASS alone -> complete DENIED
  await runTest("31_high_task_standard_alone_complete_denied", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp, "high");
    runCtrl(tmp, ["executor-done"]);
    runCtrl(tmp, ["verify"]);
    const pktRes = JSON.parse(runCtrl(tmp, ["evaluator-packet"]).out);

    runCtrl(tmp, ["evaluate", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", pktRes.packetId, "--packet-sha256", pktRes.packetSha256]);
    const completeRes = runCtrl(tmp, ["complete"]);

    fs.rmSync(tmp, { recursive: true, force: true });
    return completeRes.code !== 0 && completeRes.out.includes("COMPLETE_DENIED");
  });

  // Test 32: HIGH task with Standard PASS + Security PASS for same packet -> complete ALLOWED
  await runTest("32_high_task_standard_and_security_complete_allowed", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp, "high");
    runCtrl(tmp, ["executor-done"]);
    runCtrl(tmp, ["verify"]);
    const pktRes = JSON.parse(runCtrl(tmp, ["evaluator-packet"]).out);

    runCtrl(tmp, ["evaluate", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", pktRes.packetId, "--packet-sha256", pktRes.packetSha256]);
    runCtrl(tmp, ["evaluate", "--reviewer", "security", "--verdict", "PASS", "--packet-id", pktRes.packetId, "--packet-sha256", pktRes.packetSha256]);

    const completeRes = runCtrl(tmp, ["complete"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return completeRes.code === 0 && completeRes.out.includes("TASK_COMPLETED");
  });

  // Test 33: Security PASS referencing different packetId -> DENIED
  await runTest("33_security_different_packet_denied", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp, "high");
    runCtrl(tmp, ["executor-done"]);
    runCtrl(tmp, ["verify"]);
    const pktRes = JSON.parse(runCtrl(tmp, ["evaluator-packet"]).out);

    runCtrl(tmp, ["evaluate", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", pktRes.packetId, "--packet-sha256", pktRes.packetSha256]);
    const secRes = runCtrl(tmp, ["evaluate", "--reviewer", "security", "--verdict", "PASS", "--packet-id", "pkt-different", "--packet-sha256", pktRes.packetSha256]);

    fs.rmSync(tmp, { recursive: true, force: true });
    return secRes.code !== 0;
  });

  // Test 34: Per-file diff evidence beforeSha256 equals actual previous file SHA
  await runTest("34_per_file_diff_baseline_sha", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);

    const dummyPath = path.join(tmp, "src/dummy.ts");
    const baselineSha = crypto.createHash("sha256").update(fs.readFileSync(dummyPath)).digest("hex");

    // Modify file
    fs.writeFileSync(dummyPath, "export const a = 42;\n", "utf8");

    runCtrl(tmp, ["executor-done"]);
    runCtrl(tmp, ["verify"]);
    const pktRes = JSON.parse(runCtrl(tmp, ["evaluator-packet"]).out);

    const diffFile = pktRes.packetBody.diffEvidence.changedFiles.find(f => f.path === "src/dummy.ts");
    fs.rmSync(tmp, { recursive: true, force: true });
    return diffFile && diffFile.beforeSha256 === baselineSha && diffFile.changedLineCount === 1;
  });

  // Test 35: Certification bundle stores verifiable receiptRef objects { receiptId, path, sha256 }
  await runTest("35_bundle_uses_verifiable_receipt_refs", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);
    runCtrl(tmp, ["executor-done"]);
    runCtrl(tmp, ["verify"]);
    const pktRes = JSON.parse(runCtrl(tmp, ["evaluator-packet"]).out);
    runCtrl(tmp, ["evaluate", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", pktRes.packetId, "--packet-sha256", pktRes.packetSha256]);
    runCtrl(tmp, ["complete"]);

    runCtrl(tmp, ["final-verify"]);
    const fpktRes = JSON.parse(runCtrl(tmp, ["final-evaluator-packet"]).out);
    const bundleRes = JSON.parse(runCtrl(tmp, ["final-review", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", fpktRes.packetId, "--packet-sha256", fpktRes.packetSha256]).out);

    const bundlePath = path.join(tmp, bundleRes.bundlePath);
    const bundleObj = JSON.parse(fs.readFileSync(bundlePath, "utf8"));

    const hasApprRef = !!(bundleObj.approvalReceiptRef && bundleObj.approvalReceiptRef.receiptId && bundleObj.approvalReceiptRef.sha256);
    const hasGateRef = Array.isArray(bundleObj.finalVerificationReceiptRefs) && bundleObj.finalVerificationReceiptRefs.length > 0 && !!bundleObj.finalVerificationReceiptRefs[0].sha256;
    const hasRevRef = !!(bundleObj.finalStandardReviewReceiptRef && bundleObj.finalStandardReviewReceiptRef.sha256);

    fs.rmSync(tmp, { recursive: true, force: true });
    return hasApprRef && hasGateRef && hasRevRef;
  });

  // Test 36: Product plane changed after task evaluator packet creation -> evaluate DENIED
  await runTest("36_task_review_content_drift_blocked", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);
    runCtrl(tmp, ["executor-done"]);
    runCtrl(tmp, ["verify"]);
    const pktRes = JSON.parse(runCtrl(tmp, ["evaluator-packet"]).out);

    // Drift product plane after evaluator packet
    fs.writeFileSync(path.join(tmp, "src/dummy.ts"), "export const a = 999;\n", "utf8");

    const evalRes = runCtrl(tmp, ["evaluate", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", pktRes.packetId, "--packet-sha256", pktRes.packetSha256]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return evalRes.code !== 0 && evalRes.out.includes("REVIEW_PACKET_CONTENT_DRIFT");
  });

  // Test 37: Product plane changed after final evaluator packet creation -> final-review DENIED
  await runTest("37_final_review_content_drift_blocked", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);
    runCtrl(tmp, ["executor-done"]);
    runCtrl(tmp, ["verify"]);
    const pktRes = JSON.parse(runCtrl(tmp, ["evaluator-packet"]).out);
    runCtrl(tmp, ["evaluate", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", pktRes.packetId, "--packet-sha256", pktRes.packetSha256]);
    runCtrl(tmp, ["complete"]);

    runCtrl(tmp, ["final-verify"]);
    const fpktRes = JSON.parse(runCtrl(tmp, ["final-evaluator-packet"]).out);

    // Drift product plane after final packet
    fs.writeFileSync(path.join(tmp, "src/dummy.ts"), "export const a = 999;\n", "utf8");

    const revRes = runCtrl(tmp, ["final-review", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", fpktRes.packetId, "--packet-sha256", fpktRes.packetSha256]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return revRes.code !== 0 && revRes.out.includes("REVIEW_PACKET_CONTENT_DRIFT");
  });

  // Test 38: Generating a new task evaluator packet clears previous task review receipts
  await runTest("38_new_task_packet_invalidates_previous_reviews", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp);
    runCtrl(tmp, ["executor-done"]);
    runCtrl(tmp, ["verify"]);
    const pkt1 = JSON.parse(runCtrl(tmp, ["evaluator-packet"]).out);

    runCtrl(tmp, ["evaluate", "--reviewer", "standard", "--verdict", "REVISE", "--packet-id", pkt1.packetId, "--packet-sha256", pkt1.packetSha256]);
    runCtrl(tmp, ["repair"]);
    runCtrl(tmp, ["executor-done"]);
    runCtrl(tmp, ["verify"]);

    // Generate second task packet
    const pkt2 = JSON.parse(runCtrl(tmp, ["evaluator-packet"]).out);
    const state = JSON.parse(fs.readFileSync(path.join(tmp, ".profea-loop/state.json"), "utf8"));

    fs.rmSync(tmp, { recursive: true, force: true });
    return state.taskReviewReceiptRefs.length === 0;
  });

  // Test 39: Generating a new final evaluator packet clears previous final review refs
  await runTest("39_new_final_packet_clears_previous_reviews", () => {
    const tmp = setupTempWorkspace();
    setupActiveLoop(tmp, "high");
    runCtrl(tmp, ["executor-done"]);
    runCtrl(tmp, ["verify"]);
    const pktRes = JSON.parse(runCtrl(tmp, ["evaluator-packet"]).out);
    runCtrl(tmp, ["evaluate", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", pktRes.packetId, "--packet-sha256", pktRes.packetSha256]);
    runCtrl(tmp, ["evaluate", "--reviewer", "security", "--verdict", "PASS", "--packet-id", pktRes.packetId, "--packet-sha256", pktRes.packetSha256]);
    runCtrl(tmp, ["complete"]);

    runCtrl(tmp, ["final-verify"]);
    const fpkt1 = JSON.parse(runCtrl(tmp, ["final-evaluator-packet"]).out);
    runCtrl(tmp, ["final-review", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", fpkt1.packetId, "--packet-sha256", fpkt1.packetSha256]);

    // Generate new final packet
    const fpkt2 = JSON.parse(runCtrl(tmp, ["final-evaluator-packet"]).out);
    const state = JSON.parse(fs.readFileSync(path.join(tmp, ".profea-loop/state.json"), "utf8"));

    fs.rmSync(tmp, { recursive: true, force: true });
    return state.finalStandardReviewReceiptRef === null;
  });

  // Test 40: Receipt ref with mismatched receiptId inside file -> create-stage-acceptance DENIED
  await runTest("40_receipt_ref_receipt_id_mismatch_denied", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);
    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    const gatePath = path.join(tmp, bObj.finalVerificationReceiptRefs[0].path);
    const gateObj = JSON.parse(fs.readFileSync(gatePath, "utf8"));
    gateObj.receiptId = "mismatched-id";
    fs.writeFileSync(gatePath, JSON.stringify(gateObj, null, 2) + "\n");
    bObj.finalVerificationReceiptRefs[0].sha256 = sha256File(gatePath);
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");

    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Receipt ID mismatch");
  });

  // Test 41: Receipt ref with mismatched loopId -> create-stage-acceptance DENIED
  await runTest("41_receipt_ref_loop_id_mismatch_denied", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);
    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    const gatePath = path.join(tmp, bObj.finalVerificationReceiptRefs[0].path);
    const gateObj = JSON.parse(fs.readFileSync(gatePath, "utf8"));
    gateObj.loopId = "mismatched-loop";
    fs.writeFileSync(gatePath, JSON.stringify(gateObj, null, 2) + "\n");
    bObj.finalVerificationReceiptRefs[0].sha256 = sha256File(gatePath);
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");

    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Receipt loopId mismatch");
  });

  // Test 42: Receipt ref with mismatched planSha256 -> create-stage-acceptance DENIED
  await runTest("42_receipt_ref_plan_sha_mismatch_denied", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);
    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    const gatePath = path.join(tmp, bObj.finalVerificationReceiptRefs[0].path);
    const gateObj = JSON.parse(fs.readFileSync(gatePath, "utf8"));
    gateObj.planSha256 = "mismatched-plan-sha";
    fs.writeFileSync(gatePath, JSON.stringify(gateObj, null, 2) + "\n");
    bObj.finalVerificationReceiptRefs[0].sha256 = sha256File(gatePath);
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");

    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Receipt planSha256 mismatch");
  });

  // Test 43: Receipt ref with mismatched stageId -> create-stage-acceptance DENIED
  await runTest("43_receipt_ref_stage_id_mismatch_denied", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);
    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    const gatePath = path.join(tmp, bObj.finalVerificationReceiptRefs[0].path);
    const gateObj = JSON.parse(fs.readFileSync(gatePath, "utf8"));
    gateObj.stageId = 4;
    fs.writeFileSync(gatePath, JSON.stringify(gateObj, null, 2) + "\n");
    bObj.finalVerificationReceiptRefs[0].sha256 = sha256File(gatePath);
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");

    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Receipt stageId mismatch");
  });

  // Test 44: Gate receipt with stale testedContentHash -> create-stage-acceptance DENIED
  await runTest("44_gate_tested_content_hash_stale_denied", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);
    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    const gatePath = path.join(tmp, bObj.finalVerificationReceiptRefs[0].path);
    const gateObj = JSON.parse(fs.readFileSync(gatePath, "utf8"));
    gateObj.testedContentHash = "stalehash";
    fs.writeFileSync(gatePath, JSON.stringify(gateObj, null, 2) + "\n");
    bObj.finalVerificationReceiptRefs[0].sha256 = sha256File(gatePath);
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");

    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Receipt testedContentHash mismatch");
  });

  // Test 45: Standard review receipt with stale Product hash -> create-stage-acceptance DENIED
  await runTest("45_standard_review_product_hash_stale_denied", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);
    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    const stdPath = path.join(tmp, bObj.finalStandardReviewReceiptRef.path);
    const stdObj = JSON.parse(fs.readFileSync(stdPath, "utf8"));
    stdObj.contentHash = "stalehash";
    stdObj.productPlaneHash = "stalehash";
    fs.writeFileSync(stdPath, JSON.stringify(stdObj, null, 2) + "\n");
    bObj.finalStandardReviewReceiptRef.sha256 = sha256File(stdPath);
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");

    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Receipt contentHash mismatch");
  });

  // Test 46: Security review with different packetId than Standard review -> create-stage-acceptance DENIED
  await runTest("46_security_different_content_hash_denied", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);
    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    const secPath = path.join(tmp, bObj.finalSecurityReviewReceiptRef.path);
    const secObj = JSON.parse(fs.readFileSync(secPath, "utf8"));
    secObj.packetId = "different-packet-id";
    fs.writeFileSync(secPath, JSON.stringify(secObj, null, 2) + "\n");
    bObj.finalSecurityReviewReceiptRef.sha256 = sha256File(secPath);
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");

    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Security review packet binding mismatch");
  });

  // Test 47: Certification bundle missing approvalReceiptRef -> create-stage-acceptance DENIED
  await runTest("47_missing_approval_receipt_ref_denied", () => {
    const tmp = setupTempWorkspace();
    const prodHash = getProductPlaneHash(tmp);
    const cpHash = getControlPlaneHash(tmp);
    const ceHash = getClosureEngineHash(tmp);
    const reqsObj = JSON.parse(fs.readFileSync(path.join(tmp, ".profea-closure/MASTER_REQUIREMENTS.json"), "utf8"));
    const reqsHash = crypto.createHash("sha256").update(JSON.stringify(reqsObj, null, 2) + "\n").digest("hex");

    const gcPath = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(gcPath, JSON.stringify({ schema: 5, stageContract: { stageId: "05", targetRequirementIds: ["M06"] } }));
    const gcSha = crypto.createHash("sha256").update(fs.readFileSync(gcPath)).digest("hex");

    const bundlePath = path.join(tmp, ".profea-loop/evidence/bundle-1.json");
    fs.mkdirSync(path.dirname(bundlePath), { recursive: true });
    fs.writeFileSync(bundlePath, JSON.stringify({
      provenance: { generatedByController: true }, stageId: 5, loopId: "loop-1", planSha256: gcSha,
      goalContractPath: "docs/agent-loops/CURRENT_LOOP.json", goalContractSha256: gcSha, targetRequirementIds: ["M06"],
      finalProductPlaneHash: prodHash,
      canonicalControlPlaneHash: cpHash,
      canonicalClosureEngineHash: ceHash,
      requirementsBeforeSha256: reqsHash,
      approvalReceiptRef: null // missing approval receipt
    }), "utf8");

    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", ".profea-loop/evidence/bundle-1.json"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Approval receipt reference missing.");
  });

  // Test 48: Goal Contract missing or SHA mismatch -> create-stage-acceptance DENIED
  await runTest("48_goal_contract_missing_or_sha_mismatch_denied", () => {
    const tmp = setupTempWorkspace();
    const prodHash = getProductPlaneHash(tmp);
    const cpHash = getControlPlaneHash(tmp);
    const ceHash = getClosureEngineHash(tmp);
    const reqsObj = JSON.parse(fs.readFileSync(path.join(tmp, ".profea-closure/MASTER_REQUIREMENTS.json"), "utf8"));
    const reqsHash = crypto.createHash("sha256").update(JSON.stringify(reqsObj, null, 2) + "\n").digest("hex");

    const bundlePath = path.join(tmp, ".profea-loop/evidence/bundle-1.json");
    fs.mkdirSync(path.dirname(bundlePath), { recursive: true });

    fs.writeFileSync(bundlePath, JSON.stringify({
      provenance: { generatedByController: true }, stageId: 5, loopId: "loop-1", planSha256: "wrongsha",
      goalContractPath: "docs/agent-loops/CURRENT_LOOP.json", goalContractSha256: "wrongsha", targetRequirementIds: ["M06"],
      finalProductPlaneHash: prodHash,
      canonicalControlPlaneHash: cpHash,
      canonicalClosureEngineHash: ceHash,
      requirementsBeforeSha256: reqsHash
    }), "utf8");

    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", ".profea-loop/evidence/bundle-1.json"]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Goal Contract file missing");
  });

  // Test 49: Goal contract targeting U02 -> resolveBrowserAcceptance resolves mode: REQUIRED
  await runTest("49_auto_required_requirements_resolves_browser_required", async () => {
    const moduleUrl = url.pathToFileURL(ctrlScript).href + "?t=" + Date.now();
    const { resolveBrowserAcceptance } = await import(moduleUrl);
    const pol = resolveBrowserAcceptance({ stageContract: { stageId: "05", targetRequirementIds: ["U02"] } });
    return pol && pol.mode === "REQUIRED" && pol.source === "AUTO_REQUIRED_REQUIREMENTS";
  });

  // Test 50: Goal contract for Stage 10 -> resolveBrowserAcceptance resolves mode: REQUIRED
  await runTest("50_auto_required_stages_resolves_browser_required", async () => {
    const moduleUrl = url.pathToFileURL(ctrlScript).href + "?t=" + Date.now();
    const { resolveBrowserAcceptance } = await import(moduleUrl);
    const pol = resolveBrowserAcceptance({ stageContract: { stageId: "10", targetRequirementIds: ["M01"] } });
    return pol && pol.mode === "REQUIRED" && pol.source === "AUTO_REQUIRED_STAGES";
  });

  // Test 51: U02 + Goal Contract NOT_REQUIRED + no specs -> init DENIED (BROWSER_ACCEPTANCE_SPECS_REQUIRED)
  await runTest("51_u02_not_required_no_specs_init_denied", () => {
    const tmp = setupTempWorkspace();
    const gcPath = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(gcPath, JSON.stringify({
      schema: 5, title: "Plan U02", stageContract: { stageId: "05", targetRequirementIds: ["U02"] },
      tasks: [{ id: "T01", title: "T1", allowedFiles: ["src/dummy.ts"] }],
      evidencePolicy: { browserAcceptance: { mode: "NOT_REQUIRED", reason: "test" } }
    }));
    const res = runCtrl(tmp, ["init", "--plan", gcPath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("BROWSER_ACCEPTANCE_SPECS_REQUIRED");
  });

  // Test 52: Stage10 + no specs -> init DENIED (BROWSER_ACCEPTANCE_SPECS_REQUIRED)
  await runTest("52_stage10_no_specs_init_denied", () => {
    const tmp = setupTempWorkspace();
    const gcPath = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(gcPath, JSON.stringify({
      schema: 5, title: "Stage 10 Plan", stageContract: { stageId: "10", targetRequirementIds: ["M01"] },
      tasks: [{ id: "T01", title: "T1", allowedFiles: ["src/dummy.ts"] }],
      evidencePolicy: { browserAcceptance: { mode: "NOT_REQUIRED", reason: "test" } }
    }));
    const res = runCtrl(tmp, ["init", "--plan", gcPath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("BROWSER_ACCEPTANCE_SPECS_REQUIRED");
  });

  // Test 53: Explicit browser REQUIRED with valid synthetic local spec -> final-verify executes command and generates receipt
  await runTest("53_browser_required_executes_playwright_spec", () => {
    const tmp = setupTempWorkspace();
    fs.mkdirSync(path.join(tmp, "tests"), { recursive: true });
    fs.writeFileSync(path.join(tmp, "tests/dummy.spec.ts"), "// dummy spec\n");
    const gcPath = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(gcPath, JSON.stringify({
      schema: 5, title: "Browser Required Plan", risk: "medium", stageContract: { stageId: "05", targetRequirementIds: ["M06"] },
      tasks: [{ id: "T01", title: "T1", allowedFiles: ["src/dummy.ts"], verify: ['node -e "process.exit(0)"'] }],
      evidencePolicy: { browserAcceptance: { mode: "REQUIRED", specs: ["tests/dummy.spec.ts"] } }
    }));
    const initRes = JSON.parse(runCtrl(tmp, ["init", "--plan", gcPath]).out);
    runCtrl(tmp, ["approve-plan", "--plan-sha256", initRes.planSha256, "--approval-nonce", initRes.approvalChallengeNonce]);
    runCtrl(tmp, ["begin"]);
    runCtrl(tmp, ["plan-task"]);
    runCtrl(tmp, ["executor-done"]);
    runCtrl(tmp, ["verify"]);
    const pkt = JSON.parse(runCtrl(tmp, ["evaluator-packet"]).out);
    runCtrl(tmp, ["evaluate", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", pkt.packetId, "--packet-sha256", pkt.packetSha256]);
    runCtrl(tmp, ["complete"]);
    const res = runCtrl(tmp, ["final-verify"]);
    const state = JSON.parse(fs.readFileSync(path.join(tmp, ".profea-loop/state.json"), "utf8"));
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code === 0 && state.browserReceiptRefs && state.browserReceiptRefs.length > 0;
  });

  // Test 54: Browser REQUIRED but browser spec fails -> finalVerificationPass=false
  await runTest("54_browser_required_spec_failure_fails_final_verify", () => {
    const tmp = setupTempWorkspace();
    const gcPath = path.join(tmp, "docs/agent-loops/CURRENT_LOOP.json");
    fs.writeFileSync(gcPath, JSON.stringify({
      schema: 5, title: "Browser Plan", risk: "medium", stageContract: { stageId: "05", targetRequirementIds: ["M06"] },
      tasks: [{ id: "T01", title: "T1", allowedFiles: ["src/dummy.ts"], verify: ['node -e "process.exit(0)"'] }],
      evidencePolicy: { browserAcceptance: { mode: "REQUIRED", specs: ["tests/nonexistent.spec.ts"] } }
    }));
    const initRes = JSON.parse(runCtrl(tmp, ["init", "--plan", gcPath]).out);
    runCtrl(tmp, ["approve-plan", "--plan-sha256", initRes.planSha256, "--approval-nonce", initRes.approvalChallengeNonce]);
    runCtrl(tmp, ["begin"]);
    runCtrl(tmp, ["plan-task"]);
    runCtrl(tmp, ["executor-done"]);
    runCtrl(tmp, ["verify"]);
    const pkt = JSON.parse(runCtrl(tmp, ["evaluator-packet"]).out);
    runCtrl(tmp, ["evaluate", "--reviewer", "standard", "--verdict", "PASS", "--packet-id", pkt.packetId, "--packet-sha256", pkt.packetSha256]);
    runCtrl(tmp, ["complete"]);
    runCtrl(tmp, ["final-verify"]);
    const state = JSON.parse(fs.readFileSync(path.join(tmp, ".profea-loop/state.json"), "utf8"));
    fs.rmSync(tmp, { recursive: true, force: true });
    return state.finalVerificationPass === false;
  });

  // Test 55: Browser REQUIRED but bundle browser receipts missing -> create-stage-acceptance DENIED
  await runTest("55_browser_required_missing_bundle_receipts_denied", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp, ["U01"]);
    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    bObj.browserReceiptRefs = [];
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");
    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: REQUIRED browser mode requires at least one browser receipt");
  });

  // Test 56: Standard review receipt productPlaneHash stale without adding fake testedContentHash -> acceptance DENIED
  await runTest("56_standard_review_product_hash_stale_without_tested_content_hash", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);
    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    const stdPath = path.join(tmp, bObj.finalStandardReviewReceiptRef.path);
    const stdObj = JSON.parse(fs.readFileSync(stdPath, "utf8"));
    delete stdObj.testedContentHash;
    stdObj.productPlaneHash = "stalehash";
    stdObj.contentHash = "stalehash";
    fs.writeFileSync(stdPath, JSON.stringify(stdObj, null, 2) + "\n");
    bObj.finalStandardReviewReceiptRef.sha256 = sha256File(stdPath);
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");
    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Receipt contentHash mismatch");
  });

  // Test 57: Security review receipt productPlaneHash/contentHash stale -> acceptance DENIED
  await runTest("57_security_review_product_hash_stale_denied", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);
    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    const secPath = path.join(tmp, bObj.finalSecurityReviewReceiptRef.path);
    const secObj = JSON.parse(fs.readFileSync(secPath, "utf8"));
    secObj.productPlaneHash = "stalehash";
    secObj.contentHash = "stalehash";
    fs.writeFileSync(secPath, JSON.stringify(secObj, null, 2) + "\n");
    bObj.finalSecurityReviewReceiptRef.sha256 = sha256File(secPath);
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");
    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Receipt contentHash mismatch");
  });

  // Test 58: Bundle canonicalControlPlaneHash stale -> acceptance DENIED
  await runTest("58_bundle_control_plane_hash_stale_denied", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);
    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    bObj.canonicalControlPlaneHash = "stale-control-plane-hash";
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");
    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Bundle canonicalControlPlaneHash mismatch");
  });

  // Test 59: Bundle canonicalClosureEngineHash stale -> acceptance DENIED
  await runTest("59_bundle_closure_engine_hash_stale_denied", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);
    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    bObj.canonicalClosureEngineHash = "stale-closure-engine-hash";
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");
    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Bundle canonicalClosureEngineHash mismatch");
  });

  // Test 60: bundle.requirementsBeforeSha256 stale before acceptance -> acceptance DENIED
  await runTest("60_bundle_requirements_before_sha_stale_denied", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);
    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    bObj.requirementsBeforeSha256 = "stale-reqs-sha";
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");
    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Bundle requirementsBeforeSha256 mismatch");
  });

  // Test 61: approvalReceipt.productPlaneBaselineSha256 mismatch -> acceptance DENIED
  await runTest("61_approval_baseline_mismatch_denied", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp);
    const bAbs = path.join(tmp, bundlePath);
    const bObj = JSON.parse(fs.readFileSync(bAbs, "utf8"));
    const apprPath = path.join(tmp, bObj.approvalReceiptRef.path);
    const apprObj = JSON.parse(fs.readFileSync(apprPath, "utf8"));
    apprObj.productPlaneBaselineSha256 = "mismatched-baseline";
    fs.writeFileSync(apprPath, JSON.stringify(apprObj, null, 2) + "\n");
    bObj.approvalReceiptRef.sha256 = sha256File(apprPath);
    fs.writeFileSync(bAbs, JSON.stringify(bObj, null, 2) + "\n");
    const res = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    fs.rmSync(tmp, { recursive: true, force: true });
    return res.code !== 0 && res.out.includes("STAGE_ACCEPTANCE_DENIED: Approval receipt productPlaneBaselineSha256 mismatch");
  });

  // Test 62: Valid fully-linked Stage05 synthetic fixture after all above -> acceptance PASS -> finish-stage exact transition
  await runTest("62_stage05_full_linked_fixture_passes_and_transitions", () => {
    const tmp = setupTempWorkspace();
    const { bundlePath } = createFullyLinkedFixture(tmp, ["M06", "M07", "M09"]);
    const acceptRes = runClosure(tmp, ["create-stage-acceptance", "--stage", "5", "--certification-bundle", bundlePath]);
    if (acceptRes.code !== 0) {
      fs.rmSync(tmp, { recursive: true, force: true });
      return false;
    }
    const finishRes = runClosure(tmp, ["finish-stage", "--stage", "5", "--status", "PASSED"]);
    if (finishRes.code !== 0) {
      fs.rmSync(tmp, { recursive: true, force: true });
      return false;
    }
    const reqsObj = JSON.parse(fs.readFileSync(path.join(tmp, ".profea-closure/MASTER_REQUIREMENTS.json"), "utf8"));
    const currObj = JSON.parse(fs.readFileSync(path.join(tmp, ".profea-closure/CURRENT_STAGE.json"), "utf8"));
    const routeObj = JSON.parse(fs.readFileSync(path.join(tmp, ".profea-closure/MASTER_ROUTE.json"), "utf8"));
    fs.rmSync(tmp, { recursive: true, force: true });

    const s = reqsObj.summary;
    const countCheck = (s.fulfilled === 63 && s.partial === 17 && s.failed === 17 && s.unverified === 8 && s.open === 42 && s.total === 105);
    const stageCheck = (currObj.stage_id === 6 && currObj.status === "NOT_STARTED");
    const routeCheck = JSON.stringify(routeObj.completed_stages) === JSON.stringify([1,2,3,4,5]);

    return countCheck && stageCheck && routeCheck;
  });

  console.log(`v6.0.0 ${totalCount}-Test Real Behavioral Suite Results:`, JSON.stringify(results, null, 2));
  console.log("BEHAVIORAL_TEST_COUNT: " + totalCount);
  console.log("BEHAVIORAL_TEST_PASS_COUNT: " + passCount);
  const allPass = passCount === totalCount;
  console.log("BEHAVIORAL_TEST_SUITE: " + (allPass ? "PASS" : "FAIL"));

  return { pass: allPass, totalCount, passCount };
}

if (process.argv[1] && process.argv[1].endsWith("profea-v6-0-0-hardening-selftest.mjs")) {
  const ctrlPath = process.argv[2];
  const closurePath = process.argv[3];
  runV600RealBehavioralTests(ctrlPath, closurePath).then(res => process.exit(res.pass ? 0 : 1));
}
