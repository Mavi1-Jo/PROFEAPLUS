import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

const REPO_ROOT = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "profea-finish-stage-sandbox-"));

try {
  const realClosure = path.join(REPO_ROOT, ".profea-closure");
  fs.cpSync(realClosure, tmpDir, { recursive: true });

  // Reset sandbox state to Stage 2 IN_PROGRESS
  const masterRoute = JSON.parse(fs.readFileSync(path.join(tmpDir, "MASTER_ROUTE.json"), "utf8"));
  masterRoute.current_stage = 2;
  masterRoute.stages[0].status = "PASSED";
  masterRoute.stages[1].status = "IN_PROGRESS";
  for (let i = 2; i < 12; i++) masterRoute.stages[i].status = "NOT_STARTED";
  fs.writeFileSync(path.join(tmpDir, "MASTER_ROUTE.json"), JSON.stringify(masterRoute, null, 2), "utf8");

  const masterState = JSON.parse(fs.readFileSync(path.join(tmpDir, "MASTER_STATE.json"), "utf8"));
  masterState.current_stage = 2;
  masterState.completed_stages = [1];
  fs.writeFileSync(path.join(tmpDir, "MASTER_STATE.json"), JSON.stringify(masterState, null, 2), "utf8");

  const currentStage = JSON.parse(fs.readFileSync(path.join(tmpDir, "CURRENT_STAGE.json"), "utf8"));
  currentStage.stage_id = 2;
  currentStage.stage_name = "C06-R3 DIRECT FIX + CERTIFICATION";
  currentStage.status = "IN_PROGRESS";
  currentStage.last_completed_task = "STAGE01_COMPLETED";
  currentStage.next_task = "STAGE02_ACCEPTANCE_CONTRACT";
  fs.writeFileSync(path.join(tmpDir, "CURRENT_STAGE.json"), JSON.stringify(currentStage, null, 2), "utf8");

  const env = { ...process.env, CLOSURE_DIR_OVERRIDE: tmpDir };

  const runController = (args) => {
    try {
      const stdout = execFileSync("node", ["tools/profea-closure/controller.mjs", ...args], {
        cwd: REPO_ROOT,
        env,
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"]
      });
      return { code: 0, stdout };
    } catch (err) {
      return { code: err.status || 1, stderr: err.stderr || err.message };
    }
  };

  const stage02Dir = path.join(tmpDir, "evidence", "stage-02");
  if (fs.existsSync(stage02Dir)) fs.rmSync(stage02Dir, { recursive: true, force: true });

  // 1. finish-stage without acceptance evidence -> BLOCKED
  const r1 = runController(["finish-stage", "--stage", "2", "--status", "PASSED"]);
  if (r1.code === 0) throw new Error("Expected missing evidence to fail, but succeeded");

  // 2. wrong stage evidence -> BLOCKED
  fs.mkdirSync(stage02Dir, { recursive: true });
  const reqs = JSON.parse(fs.readFileSync(path.join(tmpDir, "MASTER_REQUIREMENTS.json"), "utf8"));
  const stage02ReqIds = reqs.requirements.filter(r => r.status !== "FULFILLED" && r.primary_closure_stage === 2).map(r => r.id);

  fs.writeFileSync(path.join(stage02Dir, "stage-acceptance.json"), JSON.stringify({
    stage_id: 3, // WRONG STAGE
    stage_name: "Wrong Stage",
    status: "PASSED",
    all_required_gates_passed: true,
    production_untouched: true,
    certified_requirement_ids: stage02ReqIds
  }, null, 2));

  const r2 = runController(["finish-stage", "--stage", "2", "--status", "PASSED"]);
  if (r2.code === 0) throw new Error("Expected wrong stage evidence to fail, but succeeded");

  // 3. missing requirement -> BLOCKED
  fs.writeFileSync(path.join(stage02Dir, "stage-acceptance.json"), JSON.stringify({
    stage_id: 2,
    stage_name: "Stage 2",
    status: "PASSED",
    all_required_gates_passed: true,
    production_untouched: true,
    certified_requirement_ids: stage02ReqIds.slice(0, -1) // Missing one
  }, null, 2));

  const r3 = runController(["finish-stage", "--stage", "2", "--status", "PASSED"]);
  if (r3.code === 0) throw new Error("Expected missing requirement to fail, but succeeded");

  // 4. extra requirement -> BLOCKED
  fs.writeFileSync(path.join(stage02Dir, "stage-acceptance.json"), JSON.stringify({
    stage_id: 2,
    stage_name: "Stage 2",
    status: "PASSED",
    all_required_gates_passed: true,
    production_untouched: true,
    certified_requirement_ids: [...stage02ReqIds, "UNKNOWN_REQ"] // Extra
  }, null, 2));

  const r4 = runController(["finish-stage", "--stage", "2", "--status", "PASSED"]);
  if (r4.code === 0) throw new Error("Expected extra requirement to fail, but succeeded");

  // 5. duplicate requirement -> BLOCKED
  fs.writeFileSync(path.join(stage02Dir, "stage-acceptance.json"), JSON.stringify({
    stage_id: 2,
    stage_name: "Stage 2",
    status: "PASSED",
    all_required_gates_passed: true,
    production_untouched: true,
    certified_requirement_ids: [...stage02ReqIds, stage02ReqIds[0]] // Duplicate
  }, null, 2));

  const r5 = runController(["finish-stage", "--stage", "2", "--status", "PASSED"]);
  if (r5.code === 0) throw new Error("Expected duplicate requirement to fail, but succeeded");

  // 6. failed gate -> BLOCKED
  fs.writeFileSync(path.join(stage02Dir, "stage-acceptance.json"), JSON.stringify({
    stage_id: 2,
    stage_name: "Stage 2",
    status: "PASSED",
    all_required_gates_passed: false, // Failed gate
    production_untouched: true,
    certified_requirement_ids: stage02ReqIds
  }, null, 2));

  const r6 = runController(["finish-stage", "--stage", "2", "--status", "PASSED"]);
  if (r6.code === 0) throw new Error("Expected failed gate to fail, but succeeded");

  // 7. valid evidence -> PASS
  fs.writeFileSync(path.join(stage02Dir, "stage-acceptance.json"), JSON.stringify({
    stage_id: 2,
    stage_name: "C06-R3 DIRECT FIX + CERTIFICATION",
    status: "PASSED",
    all_required_gates_passed: true,
    production_untouched: true,
    certified_requirement_ids: stage02ReqIds,
    content_hashes: { test: "mock" }
  }, null, 2));

  const r7 = runController(["finish-stage", "--stage", "2", "--status", "PASSED"]);
  if (r7.code !== 0) throw new Error(`Valid evidence failed finish-stage: ${r7.stderr}`);

  // Check state after PASS
  const routeAfter = JSON.parse(fs.readFileSync(path.join(tmpDir, "MASTER_ROUTE.json"), "utf8"));
  const stateAfter = JSON.parse(fs.readFileSync(path.join(tmpDir, "MASTER_STATE.json"), "utf8"));
  const currAfter = JSON.parse(fs.readFileSync(path.join(tmpDir, "CURRENT_STAGE.json"), "utf8"));

  if (routeAfter.current_stage !== 3) throw new Error("route.current_stage is not 3");
  if (stateAfter.current_stage !== 3) throw new Error("state.current_stage is not 3");
  if (!stateAfter.completed_stages.includes(1) || !stateAfter.completed_stages.includes(2)) throw new Error("completed_stages mismatch");
  if (currAfter.stage_id !== 3) throw new Error("curr.stage_id is not 3");
  if (currAfter.status !== "NOT_STARTED") throw new Error("curr.status is not NOT_STARTED");
  if (currAfter.last_completed_task !== "STAGE02_COMPLETED") throw new Error(`curr.last_completed_task is ${currAfter.last_completed_task}`);
  if (currAfter.next_task !== "STAGE03_ACCEPTANCE_CONTRACT") throw new Error(`curr.next_task is ${currAfter.next_task}`);

  console.log(JSON.stringify({
    result: "FINISH_STAGE_ACCEPTANCE_SELFTEST_PASS",
    cases_tested: [
      "missing_evidence_blocked",
      "wrong_stage_blocked",
      "missing_req_blocked",
      "extra_req_blocked",
      "duplicate_req_blocked",
      "failed_gate_blocked",
      "valid_evidence_pass"
    ]
  }, null, 2));

} catch (err) {
  console.error(JSON.stringify({
    result: "FINISH_STAGE_ACCEPTANCE_SELFTEST_FAIL",
    error: err.message
  }, null, 2));
  process.exit(1);
} finally {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
}
