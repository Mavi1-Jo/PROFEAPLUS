import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

const REPO_ROOT = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "profea-closure-sandbox-"));

try {
  // 1. Copy .profea-closure to tmpDir
  const realClosure = path.join(REPO_ROOT, ".profea-closure");
  fs.cpSync(realClosure, tmpDir, { recursive: true });

  // Reset sandbox macro state to post-Stage 1 (Stage 2 NOT_STARTED)
  const masterRoute = JSON.parse(fs.readFileSync(path.join(tmpDir, "MASTER_ROUTE.json"), "utf8"));
  masterRoute.current_stage = 2;
  masterRoute.stages[0].status = "PASSED";
  for (let i = 1; i < 12; i++) masterRoute.stages[i].status = "NOT_STARTED";
  fs.writeFileSync(path.join(tmpDir, "MASTER_ROUTE.json"), JSON.stringify(masterRoute, null, 2), "utf8");

  const masterState = JSON.parse(fs.readFileSync(path.join(tmpDir, "MASTER_STATE.json"), "utf8"));
  masterState.current_stage = 2;
  masterState.completed_stages = [1];
  fs.writeFileSync(path.join(tmpDir, "MASTER_STATE.json"), JSON.stringify(masterState, null, 2), "utf8");

  const currentStage = JSON.parse(fs.readFileSync(path.join(tmpDir, "CURRENT_STAGE.json"), "utf8"));
  currentStage.stage_id = 2;
  currentStage.stage_name = "C06-R3 DIRECT FIX + CERTIFICATION";
  currentStage.status = "NOT_STARTED";
  currentStage.last_completed_task = "STAGE01_COMPLETED";
  currentStage.next_task = "STAGE02_ACCEPTANCE_CONTRACT";
  fs.writeFileSync(path.join(tmpDir, "CURRENT_STAGE.json"), JSON.stringify(currentStage, null, 2), "utf8");

  const env = { ...process.env, CLOSURE_DIR_OVERRIDE: tmpDir };

  // Helper to run controller with CLOSURE_DIR_OVERRIDE
  const runController = (args) => {
    return execFileSync("node", ["tools/profea-closure/controller.mjs", ...args], {
      cwd: REPO_ROOT,
      env,
      encoding: "utf8"
    });
  };

  // Helper to read requirements in sandbox
  const readSandboxReqs = () => JSON.parse(fs.readFileSync(path.join(tmpDir, "MASTER_REQUIREMENTS.json"), "utf8"));
  const readSandboxStage = () => JSON.parse(fs.readFileSync(path.join(tmpDir, "CURRENT_STAGE.json"), "utf8"));

  // 2. Verify initial baseline in sandbox
  const reqs0 = readSandboxReqs();
  if (
    reqs0.summary.fulfilled !== 42 ||
    reqs0.summary.partial !== 25 ||
    reqs0.summary.failed !== 29 ||
    reqs0.summary.unverified !== 9 ||
    reqs0.summary.open !== 63
  ) {
    throw new Error(`Initial baseline mismatch: ${JSON.stringify(reqs0.summary)}`);
  }

  // 3. Simulate Stage 02 closure in sandbox
  // Create evidence/stage-02/stage-acceptance.json in sandbox
  const stage02Dir = path.join(tmpDir, "evidence", "stage-02");
  fs.mkdirSync(stage02Dir, { recursive: true });

  const stage02ReqIds = reqs0.requirements
    .filter(r => r.status !== "FULFILLED" && r.primary_closure_stage === 2)
    .map(r => r.id);

  fs.writeFileSync(
    path.join(stage02Dir, "stage-acceptance.json"),
    JSON.stringify({
      stage_id: 2,
      stage_name: "C06-R3 DIRECT FIX + CERTIFICATION",
      status: "PASSED",
      all_required_gates_passed: true,
      production_untouched: true,
      certified_requirement_ids: stage02ReqIds,
      content_hashes: { test: "mock" }
    }, null, 2),
    "utf8"
  );

  // Begin Stage 2 in sandbox
  runController(["begin-stage", "--stage", "2"]);
  runController(["finish-stage", "--stage", "2", "--status", "PASSED"]);

  const reqs1 = readSandboxReqs();
  if (
    reqs1.summary.fulfilled !== 46 ||
    reqs1.summary.partial !== 23 ||
    reqs1.summary.failed !== 27 ||
    reqs1.summary.unverified !== 9 ||
    reqs1.summary.open !== 59
  ) {
    throw new Error(`Stage 02 post-finish summary mismatch: ${JSON.stringify(reqs1.summary)}`);
  }

  // Verify S11-S14 are FULFILLED in sandbox
  for (const id of ["S11", "S12", "S13", "S14"]) {
    const r = reqs1.requirements.find(x => x.id === id);
    if (r.status !== "FULFILLED" || r.regression_invariant !== true || r.primary_closure_stage !== null) {
      throw new Error(`Requirement ${id} transition invalid: ${JSON.stringify(r)}`);
    }
  }

  // 4. Simulate Stages 03 to 12 in sandbox
  for (let s = 3; s <= 12; s++) {
    const currentReqs = readSandboxReqs();
    const stageReqIds = currentReqs.requirements
      .filter(r => r.status !== "FULFILLED" && r.primary_closure_stage === s)
      .map(r => r.id);

    const stageEvidenceDir = path.join(tmpDir, "evidence", `stage-${String(s).padStart(2, "0")}`);
    fs.mkdirSync(stageEvidenceDir, { recursive: true });

    fs.writeFileSync(
      path.join(stageEvidenceDir, "stage-acceptance.json"),
      JSON.stringify({
        stage_id: s,
        stage_name: `STAGE_${s}`,
        status: "PASSED",
        all_required_gates_passed: true,
        production_untouched: true,
        certified_requirement_ids: stageReqIds,
        content_hashes: { test: "mock" }
      }, null, 2),
      "utf8"
    );

    runController(["begin-stage", "--stage", String(s)]);
    runController(["finish-stage", "--stage", String(s), "--status", "PASSED"]);
  }

  // 5. Verify final state (0 open)
  const reqsFinal = readSandboxReqs();
  if (
    reqsFinal.summary.fulfilled !== 105 ||
    reqsFinal.summary.partial !== 0 ||
    reqsFinal.summary.failed !== 0 ||
    reqsFinal.summary.unverified !== 0 ||
    reqsFinal.summary.open !== 0
  ) {
    throw new Error(`Final 105/105 summary mismatch: ${JSON.stringify(reqsFinal.summary)}`);
  }

  // Validate integrity of final state in sandbox
  const finalValidateOutput = runController(["validate"]);
  const finalVal = JSON.parse(finalValidateOutput);
  if (!finalVal.valid) {
    throw new Error(`Final validateIntegrity failed: ${JSON.stringify(finalVal)}`);
  }

  console.log(JSON.stringify({
    result: "CLOSURE_PROGRESSION_SELFTEST_PASS",
    initial_summary: reqs0.summary,
    stage02_summary: reqs1.summary,
    final_summary: reqsFinal.summary
  }, null, 2));

} catch (err) {
  console.error(JSON.stringify({
    result: "CLOSURE_PROGRESSION_SELFTEST_FAIL",
    error: err.message
  }, null, 2));
  process.exit(1);
} finally {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
}
