import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { validateIntegrity, loadMasterRequirements } from "./state.mjs";

const REPO_ROOT = process.cwd();

let results = {
  CE01_DYNAMIC_COUNTS: "FAIL",
  CE02_AUTOMATIC_REQUIREMENT_TRANSITION: "FAIL",
  CE03_DYNAMIC_LAST_COMPLETED_TASK: "FAIL",
  CE04_STAGE_ACCEPTANCE_RECEIPT: "FAIL",

  STAGE_ACCEPTANCE_STALE_TEST: "FAIL",
  STAGE_REQUIREMENT_MISMATCH_TEST: "FAIL",
  FAILED_GATE_REJECTION_TEST: "FAIL",
  IDEMPOTENT_STAGE_TRANSITION: "FAIL",
  ATOMIC_STAGE_TRANSITION: "FAIL",

  BASELINE_DYNAMIC_COUNT_TEST: "FAIL",
  STAGE02_SIMULATION: "FAIL",
  STAGES02_TO_12_SIMULATION: "FAIL",
  FINAL_SIMULATED_REQUIREMENTS: "0/105",

  S14_CANONICAL_MODEL: "UNKNOWN",
  S14_FORMAL_STATUS: "UNKNOWN",

  BASELINE_COUNTS: null,
  STAGE02_SIMULATED_COUNTS: null,
  FINAL_SIMULATED_COUNTS: null
};

// 1. Baseline Real State Verification
try {
  const integrity = validateIntegrity();
  const reqsObj = loadMasterRequirements();
  const summary = reqsObj.summary;

  results.BASELINE_COUNTS = `FULFILLED=${summary.fulfilled}, PARTIAL=${summary.partial}, FAILED=${summary.failed}, UNVERIFIED=${summary.unverified}, OPEN=${summary.open}, TOTAL=${reqsObj.requirements.length}`;

  const uniqueIds = new Set(reqsObj.requirements.map(r => r.id));

  if (
    integrity.valid &&
    summary.fulfilled === 42 &&
    summary.partial === 25 &&
    summary.failed === 29 &&
    summary.unverified === 9 &&
    summary.open === 63 &&
    reqsObj.requirements.length === 105 &&
    uniqueIds.size === 105 &&
    summary.fulfilled + summary.partial + summary.failed + summary.unverified === 105 &&
    summary.open === summary.partial + summary.failed + summary.unverified
  ) {
    results.CE01_DYNAMIC_COUNTS = "PASS";
    results.BASELINE_DYNAMIC_COUNT_TEST = "PASS";
  }
} catch (e) {
  console.error("Baseline test error:", e);
}

// Check S14 in real state
try {
  const reqsObj = loadMasterRequirements();
  const s14 = reqsObj.requirements.find(r => r.id === "S14");
  if (s14) {
    results.S14_FORMAL_STATUS = s14.status;
    if (s14.description && s14.description.includes("EPHEMERAL")) {
      results.S14_CANONICAL_MODEL = "EPHEMERAL";
    }
  }
} catch (e) {}

// Sandbox Helper Function
function createSandbox() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "profea-closure-repair-sandbox-"));
  const realClosure = path.join(REPO_ROOT, ".profea-closure");
  fs.cpSync(realClosure, tmpDir, { recursive: true });
  return tmpDir;
}

function runControllerInSandbox(tmpDir, args) {
  const env = { ...process.env, CLOSURE_DIR_OVERRIDE: tmpDir };
  try {
    const stdout = execFileSync("node", ["tools/profea-closure/controller.mjs", ...args], {
      cwd: REPO_ROOT,
      env,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"]
    });
    return { code: 0, stdout };
  } catch (err) {
    return { code: err.status || 1, stderr: err.stderr || err.message, stdout: err.stdout || "" };
  }
}

// 2. Stage 02 Simulation Test
let tmpDir1 = null;
try {
  tmpDir1 = createSandbox();

  // Reset sandbox to post-Stage 1 state
  const route = JSON.parse(fs.readFileSync(path.join(tmpDir1, "MASTER_ROUTE.json"), "utf8"));
  route.current_stage = 2;
  route.stages[0].status = "PASSED";
  route.stages[1].status = "IN_PROGRESS";
  for (let i = 2; i < 12; i++) route.stages[i].status = "NOT_STARTED";
  fs.writeFileSync(path.join(tmpDir1, "MASTER_ROUTE.json"), JSON.stringify(route, null, 2), "utf8");

  const state = JSON.parse(fs.readFileSync(path.join(tmpDir1, "MASTER_STATE.json"), "utf8"));
  state.current_stage = 2;
  state.completed_stages = [1];
  fs.writeFileSync(path.join(tmpDir1, "MASTER_STATE.json"), JSON.stringify(state, null, 2), "utf8");

  const curr = JSON.parse(fs.readFileSync(path.join(tmpDir1, "CURRENT_STAGE.json"), "utf8"));
  curr.stage_id = 2;
  curr.stage_name = "C06-R3 DIRECT FIX + CERTIFICATION";
  curr.status = "IN_PROGRESS";
  curr.last_completed_task = "STAGE01_COMPLETED";
  curr.next_task = "STAGE02_ACCEPTANCE_CONTRACT";
  fs.writeFileSync(path.join(tmpDir1, "CURRENT_STAGE.json"), JSON.stringify(curr, null, 2), "utf8");

  const reqs = JSON.parse(fs.readFileSync(path.join(tmpDir1, "MASTER_REQUIREMENTS.json"), "utf8"));
  const stage02ReqIds = reqs.requirements
    .filter(r => r.status !== "FULFILLED" && r.primary_closure_stage === 2)
    .map(r => r.id);

  // Write stage-02 acceptance evidence
  const stage02Dir = path.join(tmpDir1, "evidence", "stage-02");
  fs.mkdirSync(stage02Dir, { recursive: true });
  fs.writeFileSync(path.join(stage02Dir, "stage-acceptance.json"), JSON.stringify({
    stage_id: 2,
    stage_name: "C06-R3 DIRECT FIX + CERTIFICATION",
    status: "PASSED",
    all_required_gates_passed: true,
    production_untouched: true,
    certified_requirement_ids: stage02ReqIds
  }, null, 2), "utf8");

  const res = runControllerInSandbox(tmpDir1, ["finish-stage", "--stage", "2", "--status", "PASSED"]);
  if (res.code === 0) {
    const reqsAfter = JSON.parse(fs.readFileSync(path.join(tmpDir1, "MASTER_REQUIREMENTS.json"), "utf8"));
    const currAfter = JSON.parse(fs.readFileSync(path.join(tmpDir1, "CURRENT_STAGE.json"), "utf8"));
    const sum = reqsAfter.summary;

    results.STAGE02_SIMULATED_COUNTS = `FULFILLED=${sum.fulfilled}, PARTIAL=${sum.partial}, FAILED=${sum.failed}, UNVERIFIED=${sum.unverified}, OPEN=${sum.open}, TOTAL=105`;

    if (
      sum.fulfilled === 46 &&
      sum.partial === 23 &&
      sum.failed === 27 &&
      sum.unverified === 9 &&
      sum.open === 59 &&
      currAfter.last_completed_task === "STAGE02_COMPLETED"
    ) {
      results.STAGE02_SIMULATION = "PASS";
      results.CE02_AUTOMATIC_REQUIREMENT_TRANSITION = "PASS";
    }
  }
} catch (e) {
  console.error("Stage 02 simulation error:", e);
} finally {
  if (tmpDir1) try { fs.rmSync(tmpDir1, { recursive: true, force: true }); } catch {}
}

// 3. Full Stages 02 to 12 Progression Simulation
let tmpDir2 = null;
try {
  tmpDir2 = createSandbox();

  // Reset sandbox to Stage 2 IN_PROGRESS
  const route = JSON.parse(fs.readFileSync(path.join(tmpDir2, "MASTER_ROUTE.json"), "utf8"));
  route.current_stage = 2;
  route.stages[0].status = "PASSED";
  route.stages[1].status = "IN_PROGRESS";
  for (let i = 2; i < 12; i++) route.stages[i].status = "NOT_STARTED";
  fs.writeFileSync(path.join(tmpDir2, "MASTER_ROUTE.json"), JSON.stringify(route, null, 2), "utf8");

  const state = JSON.parse(fs.readFileSync(path.join(tmpDir2, "MASTER_STATE.json"), "utf8"));
  state.current_stage = 2;
  state.completed_stages = [1];
  fs.writeFileSync(path.join(tmpDir2, "MASTER_STATE.json"), JSON.stringify(state, null, 2), "utf8");

  const curr = JSON.parse(fs.readFileSync(path.join(tmpDir2, "CURRENT_STAGE.json"), "utf8"));
  curr.stage_id = 2;
  curr.status = "IN_PROGRESS";
  fs.writeFileSync(path.join(tmpDir2, "CURRENT_STAGE.json"), JSON.stringify(curr, null, 2), "utf8");

  let allCompletedTasksDynamic = true;

  for (let s = 2; s <= 12; s++) {
    const reqsCurrent = JSON.parse(fs.readFileSync(path.join(tmpDir2, "MASTER_REQUIREMENTS.json"), "utf8"));
    const stageReqIds = reqsCurrent.requirements
      .filter(r => r.status !== "FULFILLED" && r.primary_closure_stage === s)
      .map(r => r.id);

    const stageEvidenceDir = path.join(tmpDir2, "evidence", `stage-${String(s).padStart(2, "0")}`);
    fs.mkdirSync(stageEvidenceDir, { recursive: true });

    fs.writeFileSync(path.join(stageEvidenceDir, "stage-acceptance.json"), JSON.stringify({
      stage_id: s,
      stage_name: `STAGE_${s}`,
      status: "PASSED",
      all_required_gates_passed: true,
      production_untouched: true,
      certified_requirement_ids: stageReqIds
    }, null, 2), "utf8");

    if (s > 2) {
      runControllerInSandbox(tmpDir2, ["begin-stage", "--stage", String(s)]);
    }

    const finishRes = runControllerInSandbox(tmpDir2, ["finish-stage", "--stage", String(s), "--status", "PASSED"]);
    if (finishRes.code !== 0) {
      throw new Error(`Stage ${s} finish failed: ${finishRes.stderr}`);
    }

    const currPost = JSON.parse(fs.readFileSync(path.join(tmpDir2, "CURRENT_STAGE.json"), "utf8"));
    const expectedLastTask = `STAGE${String(s).padStart(2, "0")}_COMPLETED`;
    if (currPost.last_completed_task !== expectedLastTask) {
      allCompletedTasksDynamic = false;
    }
  }

  const reqsFinal = JSON.parse(fs.readFileSync(path.join(tmpDir2, "MASTER_REQUIREMENTS.json"), "utf8"));
  const sumFinal = reqsFinal.summary;

  results.FINAL_SIMULATED_COUNTS = `FULFILLED=${sumFinal.fulfilled}, PARTIAL=${sumFinal.partial}, FAILED=${sumFinal.failed}, UNVERIFIED=${sumFinal.unverified}, OPEN=${sumFinal.open}, TOTAL=105`;
  results.FINAL_SIMULATED_REQUIREMENTS = `${sumFinal.fulfilled}/105`;

  if (sumFinal.fulfilled === 105 && sumFinal.open === 0) {
    results.STAGES02_TO_12_SIMULATION = "PASS";
  }

  if (allCompletedTasksDynamic) {
    results.CE03_DYNAMIC_LAST_COMPLETED_TASK = "PASS";
  }
} catch (e) {
  console.error("Full progression simulation error:", e);
} finally {
  if (tmpDir2) try { fs.rmSync(tmpDir2, { recursive: true, force: true }); } catch {}
}

// 4. Test STAGE_REQUIREMENT_MISMATCH_TEST
let tmpDir3 = null;
try {
  tmpDir3 = createSandbox();
  const curr = JSON.parse(fs.readFileSync(path.join(tmpDir3, "CURRENT_STAGE.json"), "utf8"));
  curr.stage_id = 2;
  curr.status = "IN_PROGRESS";
  fs.writeFileSync(path.join(tmpDir3, "CURRENT_STAGE.json"), JSON.stringify(curr, null, 2), "utf8");

  const stage02Dir = path.join(tmpDir3, "evidence", "stage-02");
  fs.mkdirSync(stage02Dir, { recursive: true });

  // Acceptance receipt with a requirement from Stage 03 (S16)
  fs.writeFileSync(path.join(stage02Dir, "stage-acceptance.json"), JSON.stringify({
    stage_id: 2,
    stage_name: "Stage 2",
    status: "PASSED",
    all_required_gates_passed: true,
    production_untouched: true,
    certified_requirement_ids: ["S11", "S12", "S13", "S14", "S16"]
  }, null, 2), "utf8");

  const reqsShaBefore = crypto.createHash("sha256").update(fs.readFileSync(path.join(tmpDir3, "MASTER_REQUIREMENTS.json"))).digest("hex");
  const res = runControllerInSandbox(tmpDir3, ["finish-stage", "--stage", "2", "--status", "PASSED"]);
  const reqsShaAfter = crypto.createHash("sha256").update(fs.readFileSync(path.join(tmpDir3, "MASTER_REQUIREMENTS.json"))).digest("hex");

  if (res.code !== 0 && res.stderr.includes("STAGE_ACCEPTANCE_REQUIREMENT_MISMATCH") && reqsShaBefore === reqsShaAfter) {
    results.STAGE_REQUIREMENT_MISMATCH_TEST = "PASS";
  }
} catch (e) {
  console.error("Requirement mismatch test error:", e);
} finally {
  if (tmpDir3) try { fs.rmSync(tmpDir3, { recursive: true, force: true }); } catch {}
}

// 5. Test STAGE_ACCEPTANCE_STALE_TEST
let tmpDir4 = null;
try {
  tmpDir4 = createSandbox();
  const curr = JSON.parse(fs.readFileSync(path.join(tmpDir4, "CURRENT_STAGE.json"), "utf8"));
  curr.stage_id = 2;
  curr.status = "IN_PROGRESS";
  fs.writeFileSync(path.join(tmpDir4, "CURRENT_STAGE.json"), JSON.stringify(curr, null, 2), "utf8");

  const stage02Dir = path.join(tmpDir4, "evidence", "stage-02");
  fs.mkdirSync(stage02Dir, { recursive: true });

  const staleHash = "0000000000000000000000000000000000000000000000000000000000000000";
  fs.writeFileSync(path.join(stage02Dir, "stage-acceptance.json"), JSON.stringify({
    stage_id: 2,
    stage_name: "Stage 2",
    status: "PASSED",
    all_required_gates_passed: true,
    production_untouched: true,
    certified_requirement_ids: ["S11", "S12", "S13", "S14"],
    requirementsBeforeSha256: staleHash
  }, null, 2), "utf8");

  const reqsShaBefore = crypto.createHash("sha256").update(fs.readFileSync(path.join(tmpDir4, "MASTER_REQUIREMENTS.json"))).digest("hex");
  const res = runControllerInSandbox(tmpDir4, ["finish-stage", "--stage", "2", "--status", "PASSED"]);
  const reqsShaAfter = crypto.createHash("sha256").update(fs.readFileSync(path.join(tmpDir4, "MASTER_REQUIREMENTS.json"))).digest("hex");

  if (res.code !== 0 && res.stderr.includes("STAGE_ACCEPTANCE_STALE") && reqsShaBefore === reqsShaAfter) {
    results.STAGE_ACCEPTANCE_STALE_TEST = "PASS";
  }
} catch (e) {
  console.error("Stale acceptance test error:", e);
} finally {
  if (tmpDir4) try { fs.rmSync(tmpDir4, { recursive: true, force: true }); } catch {}
}

// 6. Test FAILED_GATE_REJECTION_TEST
let tmpDir5 = null;
try {
  tmpDir5 = createSandbox();
  const curr = JSON.parse(fs.readFileSync(path.join(tmpDir5, "CURRENT_STAGE.json"), "utf8"));
  curr.stage_id = 2;
  curr.status = "IN_PROGRESS";
  fs.writeFileSync(path.join(tmpDir5, "CURRENT_STAGE.json"), JSON.stringify(curr, null, 2), "utf8");

  const stage02Dir = path.join(tmpDir5, "evidence", "stage-02");
  fs.mkdirSync(stage02Dir, { recursive: true });

  fs.writeFileSync(path.join(stage02Dir, "stage-acceptance.json"), JSON.stringify({
    stage_id: 2,
    stage_name: "Stage 2",
    status: "PASSED",
    all_required_gates_passed: false, // FAILED GATE
    production_untouched: true,
    certified_requirement_ids: ["S11", "S12", "S13", "S14"]
  }, null, 2), "utf8");

  const reqsShaBefore = crypto.createHash("sha256").update(fs.readFileSync(path.join(tmpDir5, "MASTER_REQUIREMENTS.json"))).digest("hex");
  const res = runControllerInSandbox(tmpDir5, ["finish-stage", "--stage", "2", "--status", "PASSED"]);
  const reqsShaAfter = crypto.createHash("sha256").update(fs.readFileSync(path.join(tmpDir5, "MASTER_REQUIREMENTS.json"))).digest("hex");

  if (res.code !== 0 && res.stderr.includes("STAGE_ACCEPTANCE_INCOMPLETE") && reqsShaBefore === reqsShaAfter) {
    results.FAILED_GATE_REJECTION_TEST = "PASS";
    results.CE04_STAGE_ACCEPTANCE_RECEIPT = "PASS";
  }
} catch (e) {
  console.error("Failed gate test error:", e);
} finally {
  if (tmpDir5) try { fs.rmSync(tmpDir5, { recursive: true, force: true }); } catch {}
}

// 7. Test IDEMPOTENT_STAGE_TRANSITION
let tmpDir6 = null;
try {
  tmpDir6 = createSandbox();
  const curr = JSON.parse(fs.readFileSync(path.join(tmpDir6, "CURRENT_STAGE.json"), "utf8"));
  curr.stage_id = 2;
  curr.status = "IN_PROGRESS";
  fs.writeFileSync(path.join(tmpDir6, "CURRENT_STAGE.json"), JSON.stringify(curr, null, 2), "utf8");

  const stage02Dir = path.join(tmpDir6, "evidence", "stage-02");
  fs.mkdirSync(stage02Dir, { recursive: true });
  fs.writeFileSync(path.join(stage02Dir, "stage-acceptance.json"), JSON.stringify({
    stage_id: 2,
    stage_name: "Stage 2",
    status: "PASSED",
    all_required_gates_passed: true,
    production_untouched: true,
    certified_requirement_ids: ["S11", "S12", "S13", "S14"]
  }, null, 2), "utf8");

  const res1 = runControllerInSandbox(tmpDir6, ["finish-stage", "--stage", "2", "--status", "PASSED"]);
  const reqsSha1 = crypto.createHash("sha256").update(fs.readFileSync(path.join(tmpDir6, "MASTER_REQUIREMENTS.json"))).digest("hex");

  // Attempt finish Stage 2 second time
  const res2 = runControllerInSandbox(tmpDir6, ["finish-stage", "--stage", "2", "--status", "PASSED"]);
  const reqsSha2 = crypto.createHash("sha256").update(fs.readFileSync(path.join(tmpDir6, "MASTER_REQUIREMENTS.json"))).digest("hex");

  if (res1.code === 0 && res2.code === 0 && reqsSha1 === reqsSha2) {
    results.IDEMPOTENT_STAGE_TRANSITION = "PASS";
  }
} catch (e) {
  console.error("Idempotency test error:", e);
} finally {
  if (tmpDir6) try { fs.rmSync(tmpDir6, { recursive: true, force: true }); } catch {}
}

// 8. Test ATOMIC_STAGE_TRANSITION
let tmpDir7 = null;
try {
  tmpDir7 = createSandbox();
  const reqsShaBefore = crypto.createHash("sha256").update(fs.readFileSync(path.join(tmpDir7, "MASTER_REQUIREMENTS.json"))).digest("hex");
  const currShaBefore = crypto.createHash("sha256").update(fs.readFileSync(path.join(tmpDir7, "CURRENT_STAGE.json"))).digest("hex");

  // Attempt invalid finish-stage call
  runControllerInSandbox(tmpDir7, ["finish-stage", "--stage", "2", "--status", "INVALID_STATUS"]);

  const reqsShaAfter = crypto.createHash("sha256").update(fs.readFileSync(path.join(tmpDir7, "MASTER_REQUIREMENTS.json"))).digest("hex");
  const currShaAfter = crypto.createHash("sha256").update(fs.readFileSync(path.join(tmpDir7, "CURRENT_STAGE.json"))).digest("hex");

  if (reqsShaBefore === reqsShaAfter && currShaBefore === currShaAfter) {
    results.ATOMIC_STAGE_TRANSITION = "PASS";
  }
} catch (e) {
  console.error("Atomicity test error:", e);
} finally {
  if (tmpDir7) try { fs.rmSync(tmpDir7, { recursive: true, force: true }); } catch {}
}

console.log(JSON.stringify(results, null, 2));
