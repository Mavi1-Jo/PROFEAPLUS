import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { getProductPlaneHash, getControlPlaneHash, getClosureEngineHash } from "./trust-hash.mjs";

const REPO_ROOT = process.cwd();
function sha256(buf) { return crypto.createHash("sha256").update(buf).digest("hex"); }

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "profea-closure-progression-selftest-"));
const casesResults = [];

function recordCase(name, pass, details = "") {
  casesResults.push({ case: name, pass, details });
  if (!pass) {
    throw new Error(`Selftest assertion failed for ${name}: ${details}`);
  }
}

try {
  // 1. Copy real .profea-closure to sandbox
  const realClosure = path.join(REPO_ROOT, ".profea-closure");
  fs.cpSync(realClosure, tmpDir, { recursive: true });

  const env = { ...process.env, CLOSURE_DIR_OVERRIDE: tmpDir };
  const runController = (args) => {
    return execFileSync("node", ["tools/profea-closure/controller.mjs", ...args], {
      cwd: REPO_ROOT,
      env,
      encoding: "utf8"
    });
  };

  const runControllerExpectFail = (args) => {
    try {
      execFileSync("node", ["tools/profea-closure/controller.mjs", ...args], {
        cwd: REPO_ROOT,
        env,
        encoding: "utf8",
        stdio: "pipe"
      });
      return { success: true, stdout: "", stderr: "" };
    } catch (e) {
      return { success: false, stdout: e.stdout?.toString() || "", stderr: e.stderr?.toString() || "" };
    }
  };

  // Helper getters
  const readSandboxReqs = () => JSON.parse(fs.readFileSync(path.join(tmpDir, "MASTER_REQUIREMENTS.json"), "utf8"));
  const readSandboxRoute = () => JSON.parse(fs.readFileSync(path.join(tmpDir, "MASTER_ROUTE.json"), "utf8"));
  const readSandboxState = () => JSON.parse(fs.readFileSync(path.join(tmpDir, "MASTER_STATE.json"), "utf8"));
  const readSandboxCurrentStage = () => JSON.parse(fs.readFileSync(path.join(tmpDir, "CURRENT_STAGE.json"), "utf8"));
  const writeSandboxReqs = (obj) => fs.writeFileSync(path.join(tmpDir, "MASTER_REQUIREMENTS.json"), JSON.stringify(obj, null, 2) + "\n", "utf8");
  const writeSandboxRoute = (obj) => fs.writeFileSync(path.join(tmpDir, "MASTER_ROUTE.json"), JSON.stringify(obj, null, 2) + "\n", "utf8");
  const writeSandboxState = (obj) => fs.writeFileSync(path.join(tmpDir, "MASTER_STATE.json"), JSON.stringify(obj, null, 2) + "\n", "utf8");
  const writeSandboxCurrentStage = (obj) => fs.writeFileSync(path.join(tmpDir, "CURRENT_STAGE.json"), JSON.stringify(obj, null, 2) + "\n", "utf8");

  // Helper to create sandbox bundle and acceptance
  const setupSandboxAcceptance = (stageId, targetReqIds, options = {}) => {
    const stageDir = path.join(tmpDir, "evidence", `stage-${String(stageId).padStart(2, "0")}`);
    fs.mkdirSync(stageDir, { recursive: true });

    const loopEvDir = path.join(tmpDir, ".profea-loop", "evidence");
    const loopGoalsDir = path.join(tmpDir, ".profea-loop", "goals");
    fs.mkdirSync(loopEvDir, { recursive: true });
    fs.mkdirSync(loopGoalsDir, { recursive: true });

    const reqsObj = readSandboxReqs();
    const reqsHash = sha256(JSON.stringify(reqsObj, null, 2) + "\n");
    const loopId = `loop-selftest-${stageId}-${Date.now()}`;
    const receiptId = `acceptance-${stageId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // 1. Goal Contract
    const gcObj = {
      schema: 5,
      title: `Goal Stage ${stageId}`,
      stageContract: {
        stageId: String(stageId),
        targetRequirementIds: targetReqIds
      },
      evidencePolicy: {
        browserAcceptance: {
          mode: "NOT_REQUIRED",
          reason: "Selftest sandbox policy"
        }
      },
      tasks: [
        {
          id: "TASK-01",
          title: "Selftest task",
          allowedFiles: ["tools/profea-closure/**"]
        }
      ]
    };
    const gcRaw = JSON.stringify(gcObj, null, 2) + "\n";
    const gcRel = `.profea-loop/goals/goal-stage-${stageId}.json`;
    const gcAbs = path.join(tmpDir, gcRel);
    fs.writeFileSync(gcAbs, gcRaw, "utf8");
    const gcSha = sha256(gcRaw);

    // 2. Approval Receipt
    const apprRel = `.profea-loop/evidence/approval-selftest-${stageId}.json`;
    const apprObj = {
      schemaVersion: 5,
      receiptId: `approval-${stageId}`,
      loopId,
      stageId: String(stageId),
      planSha256: gcSha,
      targetRequirementIds: targetReqIds,
      productPlaneBaselineSha256: getProductPlaneHash(),
      canonicalControlPlaneBaselineSha256: getControlPlaneHash(),
      canonicalClosureEngineBaselineSha256: getClosureEngineHash(),
      provenance: {
        generatedByController: true
      }
    };
    const apprRaw = JSON.stringify(apprObj, null, 2) + "\n";
    fs.writeFileSync(path.join(tmpDir, apprRel), apprRaw, "utf8");
    const apprSha = sha256(apprRaw);

    // 3. Gate Receipts (4 mandatory commands)
    const gateReceiptRefs = [];
    const gateCmds = [
      { id: "types", cmd: "npm run test:types" },
      { id: "lint", cmd: "npm run lint" },
      { id: "test", cmd: "npm run test:local" },
      { id: "build", cmd: "npm run build" }
    ];
    for (const g of gateCmds) {
      const gRel = `.profea-loop/evidence/receipt-selftest-${stageId}-${g.id}.json`;
      const gObj = {
        schemaVersion: 5,
        receiptId: `receipt-${stageId}-${g.id}`,
        loopId,
        stageId: String(stageId),
        planSha256: gcSha,
        command: g.cmd,
        pass: true,
        exitCode: 0,
        testedContentHash: getProductPlaneHash(),
        productPlaneHashBefore: getProductPlaneHash(),
        productPlaneHashAfter: getProductPlaneHash(),
        provenance: {
          generatedByController: true
        }
      };
      const gRaw = JSON.stringify(gObj, null, 2) + "\n";
      fs.writeFileSync(path.join(tmpDir, gRel), gRaw, "utf8");
      gateReceiptRefs.push({
        receiptId: gObj.receiptId,
        path: gRel,
        sha256: sha256(gRaw)
      });
    }

    // 4. Standard Review Receipt
    const stdRevRel = `.profea-loop/evidence/review-selftest-${stageId}-std.json`;
    const stdRevObj = {
      schemaVersion: 5,
      receiptId: `review-std-${stageId}`,
      loopId,
      stageId: String(stageId),
      planSha256: gcSha,
      reviewer: "standard",
      verdict: "PASS",
      contentHash: getProductPlaneHash(),
      productPlaneHash: getProductPlaneHash(),
      provenance: {
        generatedByController: true
      }
    };
    const stdRaw = JSON.stringify(stdRevObj, null, 2) + "\n";
    fs.writeFileSync(path.join(tmpDir, stdRevRel), stdRaw, "utf8");
    const stdSha = sha256(stdRaw);

    // 5. Security Review Receipt
    const secRevRel = `.profea-loop/evidence/review-selftest-${stageId}-sec.json`;
    const secRevObj = {
      schemaVersion: 5,
      receiptId: `review-sec-${stageId}`,
      loopId,
      stageId: String(stageId),
      planSha256: gcSha,
      reviewer: "security",
      verdict: "PASS",
      contentHash: getProductPlaneHash(),
      productPlaneHash: getProductPlaneHash(),
      provenance: {
        generatedByController: true
      }
    };
    const secRaw = JSON.stringify(secRevObj, null, 2) + "\n";
    fs.writeFileSync(path.join(tmpDir, secRevRel), secRaw, "utf8");
    const secSha = sha256(secRaw);

    // 6. Bundle
    const bundleRel = `.profea-loop/evidence/bundle-selftest-${stageId}.json`;
    const mockBundle = {
      schemaVersion: 5,
      controllerVersion: "6.0.0",
      bundleId: `bundle-${stageId}`,
      loopId,
      stageId: options.wrongBundleStage ? 99 : stageId,
      stageContract: { stageId: String(stageId), targetRequirementIds: targetReqIds },
      planSha256: gcSha,
      goalContractPath: gcRel,
      goalContractSha256: gcSha,
      targetRequirementIds: targetReqIds,
      finalProductPlaneHash: options.wrongProdHash ? "wrong-prod" : getProductPlaneHash(),
      canonicalControlPlaneHash: options.wrongControlHash ? "wrong-control" : getControlPlaneHash(),
      canonicalClosureEngineHash: options.wrongClosureHash ? "wrong-closure" : getClosureEngineHash(),
      requirementsBeforeSha256: options.wrongReqsHash ? "wrong-reqs" : reqsHash,
      approvalReceiptRef: {
        receiptId: apprObj.receiptId,
        path: apprRel,
        sha256: apprSha
      },
      productPlaneBaselineSha256: getProductPlaneHash(),
      finalVerificationReceiptRefs: gateReceiptRefs,
      browserReceiptRefs: [],
      finalStandardReviewReceiptRef: {
        receiptId: stdRevObj.receiptId,
        path: stdRevRel,
        sha256: stdSha
      },
      finalSecurityReviewReceiptRef: {
        receiptId: secRevObj.receiptId,
        path: secRevRel,
        sha256: secSha
      },
      provenance: {
        generatedByController: true
      }
    };

    const bundleRaw = JSON.stringify(mockBundle, null, 2) + "\n";
    fs.writeFileSync(path.join(tmpDir, bundleRel), bundleRaw, "utf8");
    const bundleSha = sha256(bundleRaw);

    const acceptance = {
      schemaVersion: "6.0.0",
      stageId,
      status: "PASSED",
      targetRequirementIds: targetReqIds,
      certified_requirement_ids: targetReqIds,
      requirementsBeforeSha256: options.wrongReqsHash ? "wrong-reqs-hash" : reqsHash,
      productPlaneHash: getProductPlaneHash(),
      certifiedContentHash: getProductPlaneHash(),
      controlPlaneHash: getControlPlaneHash(),
      closureEngineHash: getClosureEngineHash(),
      productionUntouched: true,
      createdAt: options.createdAt || new Date().toISOString(),
      provenance: {
        generatedByController: true,
        sourceLoopId: loopId,
        sourcePlanSha256: gcSha,
        sourceCertificationBundlePath: bundleRel,
        sourceCertificationBundleSha256: options.wrongBundleSha ? "wrong-bundle-sha" : bundleSha,
        receiptId
      },
      approvalReceiptRef: mockBundle.approvalReceiptRef,
      gateReceiptRefs: mockBundle.finalVerificationReceiptRefs,
      finalStandardReviewReceiptRef: mockBundle.finalStandardReviewReceiptRef,
      finalSecurityReviewReceiptRef: mockBundle.finalSecurityReviewReceiptRef
    };

    const accStr = JSON.stringify(acceptance, null, 2) + "\n";
    const accSha = sha256(accStr);
    fs.writeFileSync(path.join(stageDir, "stage-acceptance.json"), accStr, "utf8");

    // Add to journal in sandbox
    const journalPath = path.join(tmpDir, "acceptance-journal.json");
    const journal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
    journal.entries.push({
      receiptId,
      stageId,
      acceptanceSha256: options.wrongJournalSha ? "wrong-journal-sha" : accSha,
      productPlaneHash: acceptance.productPlaneHash,
      createdAt: acceptance.createdAt,
      status: options.journalStatus || "VALID"
    });
    fs.writeFileSync(journalPath, JSON.stringify(journal, null, 2) + "\n", "utf8");

    return { receiptId, accSha };
  };

  // =========================================================================
  // CASE 1: Non-final canonical Stage progression still advances to next Stage
  // =========================================================================
  {
    const route = readSandboxRoute();
    route.current_stage = 5;
    route.stages.forEach(s => { s.status = s.id < 5 ? "PASSED" : "NOT_STARTED"; });
    route.completed_stages = [1, 2, 3, 4];
    writeSandboxRoute(route);

    const mState = readSandboxState();
    mState.current_stage = 5;
    mState.completed_stages = [1, 2, 3, 4];
    writeSandboxState(mState);

    writeSandboxCurrentStage({ stage_id: 5, stage_name: "STAGE 05", status: "NOT_STARTED" });

    setupSandboxAcceptance(5, []);
    runController(["finish-stage", "--stage", "5", "--status", "PASSED"]);

    const routeAfter = readSandboxRoute();
    const stateAfter = readSandboxState();
    const currAfter = readSandboxCurrentStage();

    const pass = (
      routeAfter.current_stage === 6 &&
      stateAfter.current_stage === 6 &&
      currAfter.stage_id === 6 &&
      currAfter.status === "NOT_STARTED" &&
      routeAfter.completed_stages.includes(5)
    );
    recordCase("CASE_1_NON_FINAL_STAGE_ADVANCES", pass, `route=${routeAfter.current_stage}, curr=${currAfter.stage_id}`);
  }

  // =========================================================================
  // CASE 2 & 3: Normal final Stage 12 completion ends at 12 PASSED; NO Stage 13
  // =========================================================================
  {
    const route = readSandboxRoute();
    route.current_stage = 12;
    route.stages.forEach(s => { s.status = s.id < 12 ? "PASSED" : "NOT_STARTED"; });
    route.completed_stages = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    writeSandboxRoute(route);

    const mState = readSandboxState();
    mState.current_stage = 12;
    mState.completed_stages = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    writeSandboxState(mState);

    writeSandboxCurrentStage({ stage_id: 12, stage_name: "FINAL AUDIT 105/105", status: "NOT_STARTED" });

    setupSandboxAcceptance(12, ["R14"]);
    runController(["finish-stage", "--stage", "12", "--status", "PASSED"]);

    const routeAfter = readSandboxRoute();
    const stateAfter = readSandboxState();
    const currAfter = readSandboxCurrentStage();
    const reqsAfter = readSandboxReqs();

    const stage13Route = (routeAfter.stages || []).find(s => s.id === 13);

    const pass2 = (
      routeAfter.current_stage === 12 &&
      stateAfter.current_stage === 12 &&
      currAfter.stage_id === 12 &&
      currAfter.status === "PASSED" &&
      currAfter.stage_name === "FINAL AUDIT 105/105" &&
      Boolean(currAfter.certified_at) &&
      routeAfter.completed_stages.includes(12) &&
      reqsAfter.requirements.find(r => r.id === "R14")?.status === "FULFILLED"
    );
    recordCase("CASE_2_NORMAL_FINAL_STAGE_COMPLETION", pass2, `curr.stage_id=${currAfter.stage_id}, curr.status=${currAfter.status}`);

    const pass3 = (
      !stage13Route &&
      currAfter.stage_id !== 13 &&
      routeAfter.current_stage !== 13 &&
      stateAfter.current_stage !== 13
    );
    recordCase("CASE_3_NO_STAGE13_OBJECT_CREATED", pass3, "No Stage 13 route or current stage created");
  }

  // =========================================================================
  // CASE A & B: Nonexistent Stage 13 & 99 cannot be classified as final
  // =========================================================================
  {
    // Stage 13 nonexistent
    const res13 = runControllerExpectFail(["finish-stage", "--stage", "13", "--status", "PASSED"]);
    const passA = (!res13.success);
    recordCase("CASE_A_NONEXISTENT_STAGE13_NOT_FINAL", passA, "Stage 13 fails closed");

    // Stage 99 nonexistent
    const res99 = runControllerExpectFail(["finish-stage", "--stage", "99", "--status", "PASSED"]);
    const passB = (!res99.success);
    recordCase("CASE_B_NONEXISTENT_STAGE99_NOT_FINAL", passB, "Stage 99 fails closed");
  }

  // =========================================================================
  // CASE 4, 5, C: Known phantom-13 state + valid Stage 12 evidence reconciles
  // =========================================================================
  {
    const reqs = readSandboxReqs();
    const r14 = reqs.requirements.find(r => r.id === "R14");
    r14.status = "FULFILLED";
    const originalR14CertifiedAt = "2026-08-21T21:19:53.000Z";
    r14.certified_at = originalR14CertifiedAt;
    reqs.summary = { fulfilled: 105, partial: 0, failed: 0, unverified: 0, open: 0, total: 105 };
    writeSandboxReqs(reqs);

    const route = readSandboxRoute();
    route.current_stage = 13;
    route.stages.forEach(s => { s.status = "PASSED"; });
    route.completed_stages = [5, 6, 7, 8, 9, 10, 11, 12];
    writeSandboxRoute(route);

    const mState = readSandboxState();
    mState.current_stage = 13;
    mState.completed_stages = [5, 6, 7, 8, 9, 10, 11, 12];
    writeSandboxState(mState);

    writeSandboxCurrentStage({ stage_id: 13, stage_name: "Stage 13", status: "NOT_STARTED" });

    const acceptanceTime = "2026-08-21T21:40:00.000Z";
    setupSandboxAcceptance(12, ["R14"], { createdAt: acceptanceTime });

    runController(["finish-stage", "--stage", "12", "--status", "PASSED"]);

    const routeAfter = readSandboxRoute();
    const stateAfter = readSandboxState();
    const currAfter = readSandboxCurrentStage();
    const reqsAfter = readSandboxReqs();
    const r14After = reqsAfter.requirements.find(r => r.id === "R14");

    const pass4 = (
      routeAfter.current_stage === 12 &&
      stateAfter.current_stage === 12 &&
      currAfter.stage_id === 12 &&
      currAfter.status === "PASSED" &&
      currAfter.stage_name === "FINAL AUDIT 105/105" &&
      currAfter.certified_at === acceptanceTime
    );
    recordCase("CASE_4_PHANTOM13_RECOVERY_TO_STAGE12_PASSED", pass4, `reconciled to stage ${currAfter.stage_id} ${currAfter.status}`);

    const pass5 = (
      r14After.status === "FULFILLED" &&
      r14After.certified_at === originalR14CertifiedAt &&
      reqsAfter.summary.fulfilled === 105 &&
      reqsAfter.summary.open === 0
    );
    recordCase("CASE_5_TARGET_IDEMPOTENCY_PRESERVES_CERTIFIED_AT", pass5, `R14 certified_at unchanged: ${r14After.certified_at}`);
    recordCase("CASE_C_KNOWN_PHANTOM_STAGE_NAME_EXACT", pass4, "Stage 13 stage_name exact match admitted");
  }

  // =========================================================================
  // CASE D: Phantom state with stage_name != "Stage 13" fails closed
  // =========================================================================
  {
    const route = readSandboxRoute();
    route.current_stage = 13;
    writeSandboxRoute(route);

    writeSandboxCurrentStage({ stage_id: 13, stage_name: "Different Stage Name", status: "NOT_STARTED" });
    setupSandboxAcceptance(12, ["R14"]);

    const resD = runControllerExpectFail(["finish-stage", "--stage", "12", "--status", "PASSED"]);
    const passD = (!resD.success && resD.stderr.includes("STAGE_ACCEPTANCE_STAGE_MISMATCH"));
    recordCase("CASE_D_REJECT_IF_PHANTOM_STAGE_NAME_DIFFERS", passD, "Fails closed when stage_name !== 'Stage 13'");

    // Restore stage 12 passed
    const routeFix = readSandboxRoute();
    routeFix.current_stage = 12;
    writeSandboxRoute(routeFix);
    writeSandboxCurrentStage({ stage_id: 12, stage_name: "FINAL AUDIT 105/105", status: "PASSED", certified_at: "2026-08-21T21:40:00.000Z" });
  }

  // =========================================================================
  // CASE E: Recovery summary mismatch fails closed
  // =========================================================================
  {
    const route = readSandboxRoute();
    route.current_stage = 13;
    writeSandboxRoute(route);

    writeSandboxCurrentStage({ stage_id: 13, stage_name: "Stage 13", status: "NOT_STARTED" });

    const reqs = readSandboxReqs();
    reqs.summary.failed = 1;
    reqs.summary.open = 1;
    writeSandboxReqs(reqs);

    setupSandboxAcceptance(12, ["R14"]);

    const resE = runControllerExpectFail(["finish-stage", "--stage", "12", "--status", "PASSED"]);
    const passE = (!resE.success && resE.stderr.includes("STAGE_ACCEPTANCE_STAGE_MISMATCH"));
    recordCase("CASE_E_RECOVERY_SUMMARY_MISMATCH_FAILS_CLOSED", passE, "Fails closed on summary mismatch");

    // Restore reqs
    reqs.summary = { fulfilled: 105, partial: 0, failed: 0, unverified: 0, open: 0, total: 105 };
    writeSandboxReqs(reqs);
    route.current_stage = 12;
    writeSandboxRoute(route);
    writeSandboxCurrentStage({ stage_id: 12, stage_name: "FINAL AUDIT 105/105", status: "PASSED", certified_at: "2026-08-21T21:40:00.000Z" });
  }

  // =========================================================================
  // CASE F & G: Already-correct terminal Stage 12 repeat preserves certified_at EXACTLY
  // =========================================================================
  {
    const frozenTimestamp = "2026-08-21T21:40:00.000Z";
    writeSandboxCurrentStage({ stage_id: 12, stage_name: "FINAL AUDIT 105/105", status: "PASSED", certified_at: frozenTimestamp });

    const reqsBefore = readSandboxReqs();
    const r14Before = reqsBefore.requirements.find(r => r.id === "R14");
    const r14CertifiedAtBefore = r14Before.certified_at;

    setupSandboxAcceptance(12, ["R14"]);
    runController(["finish-stage", "--stage", "12", "--status", "PASSED"]);

    const currAfter = readSandboxCurrentStage();
    const routeAfter = readSandboxRoute();
    const reqsAfter = readSandboxReqs();
    const r14After = reqsAfter.requirements.find(r => r.id === "R14");

    // Exact equality check
    const passF = (
      currAfter.stage_id === 12 &&
      currAfter.status === "PASSED" &&
      currAfter.certified_at === frozenTimestamp &&
      r14After.certified_at === r14CertifiedAtBefore &&
      JSON.stringify(reqsBefore) === JSON.stringify(reqsAfter)
    );
    recordCase("CASE_F_ALREADY_TERMINAL_PRESERVES_CERTIFIED_AT_EXACTLY", passF, `certified_at preserved: ${currAfter.certified_at}`);

    const passG = (
      routeAfter.current_stage === 12 &&
      currAfter.stage_id !== 13 &&
      !routeAfter.stages?.some(s => s.id === 13)
    );
    recordCase("CASE_G_ALREADY_TERMINAL_NO_STAGE13", passG, "Stage 13 not created on repeat");
  }

  // =========================================================================
  // CASE 7: Phantom Stage 13 is REJECTED if Stage 12 is NOT the final stage
  // =========================================================================
  {
    const route = readSandboxRoute();
    route.stages.push({ id: 13, name: "STAGE 13", status: "NOT_STARTED" });
    writeSandboxRoute(route);

    writeSandboxCurrentStage({ stage_id: 13, stage_name: "Stage 13", status: "NOT_STARTED" });
    setupSandboxAcceptance(12, ["R14"]);

    const res = runControllerExpectFail(["finish-stage", "--stage", "12", "--status", "PASSED"]);
    const pass7 = (!res.success && res.stderr.includes("STAGE_ACCEPTANCE_STAGE_MISMATCH"));
    recordCase("CASE_7_REJECT_PHANTOM_IF_NOT_MAX_STAGE", pass7, "Fails closed if not canonical final stage");

    route.stages = route.stages.filter(s => s.id !== 13);
    writeSandboxRoute(route);
  }

  // =========================================================================
  // CASE 8: Phantom 13 is REJECTED if a real Stage 13 route entry exists
  // =========================================================================
  {
    const route = readSandboxRoute();
    route.stages.push({ id: 13, name: "STAGE 13 REAL", status: "NOT_STARTED" });
    writeSandboxRoute(route);

    writeSandboxCurrentStage({ stage_id: 13, stage_name: "Stage 13", status: "NOT_STARTED" });
    setupSandboxAcceptance(12, ["R14"]);

    const res = runControllerExpectFail(["finish-stage", "--stage", "12", "--status", "PASSED"]);
    const pass8 = (!res.success);
    recordCase("CASE_8_REJECT_IF_REAL_STAGE13_EXISTS", pass8, "Fails closed");

    route.stages = route.stages.filter(s => s.id !== 13);
    writeSandboxRoute(route);
  }

  // =========================================================================
  // CASE 9: Phantom 13 is REJECTED if Stage 12 is NOT already PASSED in recovery
  // =========================================================================
  {
    const route = readSandboxRoute();
    const stg12 = route.stages.find(s => s.id === 12);
    stg12.status = "NOT_STARTED";
    writeSandboxRoute(route);

    writeSandboxCurrentStage({ stage_id: 13, stage_name: "Stage 13", status: "NOT_STARTED" });
    setupSandboxAcceptance(12, ["R14"]);

    const res = runControllerExpectFail(["finish-stage", "--stage", "12", "--status", "PASSED"]);
    const pass9 = (!res.success);
    recordCase("CASE_9_REJECT_IF_STAGE12_NOT_PASSED_IN_RECOVERY", pass9, "Fails closed");

    stg12.status = "PASSED";
    writeSandboxRoute(route);
  }

  // =========================================================================
  // CASE 10: Phantom 13 is REJECTED if any requirement is non-FULFILLED in recovery
  // =========================================================================
  {
    const reqs = readSandboxReqs();
    reqs.requirements[0].status = "FAILED";
    reqs.summary.fulfilled = 104;
    reqs.summary.failed = 1;
    reqs.summary.open = 1;
    writeSandboxReqs(reqs);

    writeSandboxCurrentStage({ stage_id: 13, stage_name: "Stage 13", status: "NOT_STARTED" });
    setupSandboxAcceptance(12, ["R14"]);

    const res = runControllerExpectFail(["finish-stage", "--stage", "12", "--status", "PASSED"]);
    const pass10 = (!res.success);
    recordCase("CASE_10_REJECT_IF_NON_FULFILLED_IN_RECOVERY", pass10, "Fails closed");

    reqs.requirements[0].status = "FULFILLED";
    reqs.summary = { fulfilled: 105, partial: 0, failed: 0, unverified: 0, open: 0, total: 105 };
    writeSandboxReqs(reqs);
  }

  // =========================================================================
  // CASE 11: Stale/wrong acceptance SHA fails closed
  // =========================================================================
  {
    writeSandboxCurrentStage({ stage_id: 12, stage_name: "FINAL AUDIT 105/105", status: "NOT_STARTED" });
    setupSandboxAcceptance(12, ["R14"], { wrongJournalSha: true });

    const res = runControllerExpectFail(["finish-stage", "--stage", "12", "--status", "PASSED"]);
    const pass11 = (!res.success && res.stderr.includes("STAGE_ACCEPTANCE_JOURNAL_SHA_MISMATCH"));
    recordCase("CASE_11_STALE_ACCEPTANCE_SHA_FAILS_CLOSED", pass11, "Journal SHA mismatch rejected");
  }

  // =========================================================================
  // CASE 12: Stale/wrong bundle SHA fails closed
  // =========================================================================
  {
    writeSandboxCurrentStage({ stage_id: 12, stage_name: "FINAL AUDIT 105/105", status: "NOT_STARTED" });
    setupSandboxAcceptance(12, ["R14"], { wrongBundleSha: true });

    const res = runControllerExpectFail(["finish-stage", "--stage", "12", "--status", "PASSED"]);
    const pass12 = (!res.success && res.stderr.includes("STAGE_ACCEPTANCE_BUNDLE_SHA_MISMATCH"));
    recordCase("CASE_12_STALE_BUNDLE_SHA_FAILS_CLOSED", pass12, "Bundle SHA mismatch rejected");
  }

  // =========================================================================
  // CASE 13: Wrong target / unrelated stage mismatch fails closed
  // =========================================================================
  {
    writeSandboxCurrentStage({ stage_id: 12, stage_name: "FINAL AUDIT 105/105", status: "NOT_STARTED" });
    const res = runControllerExpectFail(["finish-stage", "--stage", "11", "--status", "PASSED"]);
    const pass13 = (!res.success && res.stderr.includes("STAGE_ACCEPTANCE_STAGE_MISMATCH"));
    recordCase("CASE_13_STAGE_MISMATCH_FAILS_CLOSED", pass13, "Stage mismatch rejected");
  }

  console.log(JSON.stringify({
    result: "CLOSURE_PROGRESSION_SELFTEST_PASS",
    casesRun: casesResults.length,
    cases: casesResults
  }, null, 2));

} catch (err) {
  console.error(JSON.stringify({
    result: "CLOSURE_PROGRESSION_SELFTEST_FAIL",
    error: err.message,
    cases: casesResults
  }, null, 2));
  process.exit(1);
} finally {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
}
