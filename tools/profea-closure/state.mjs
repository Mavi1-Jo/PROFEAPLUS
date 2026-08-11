import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = process.cwd();

export function getClosureDir() {
  return process.env.CLOSURE_DIR_OVERRIDE || path.join(REPO_ROOT, ".profea-closure");
}

export const ALLOWED_STATUSES = new Set([
  "NOT_STARTED",
  "IN_PROGRESS",
  "PASSED",
  "QUOTA_INTERRUPTED",
  "INTERRUPTED_RECOVERABLE",
  "EXTERNAL_ACCESS_REQUIRED",
  "OWNER_DECISION_REQUIRED",
  "FAILED"
]);

export function atomicWriteJson(filePath, data) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmpPath = filePath + ".tmp." + Math.random().toString(36).substring(2);
  const content = JSON.stringify(data, null, 2) + "\n";
  const fd = fs.openSync(tmpPath, "w");
  fs.writeFileSync(fd, content, "utf8");
  try { fs.fsyncSync(fd); } catch (e) {}
  fs.closeSync(fd);
  fs.renameSync(tmpPath, filePath);
}

export function atomicWriteText(filePath, content) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmpPath = filePath + ".tmp." + Math.random().toString(36).substring(2);
  const fd = fs.openSync(tmpPath, "w");
  fs.writeFileSync(fd, content, "utf8");
  try { fs.fsyncSync(fd); } catch (e) {}
  fs.closeSync(fd);
  fs.renameSync(tmpPath, filePath);
}

export function loadMasterRoute() {
  const p = path.join(getClosureDir(), "MASTER_ROUTE.json");
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

export function saveMasterRoute(data) {
  const p = path.join(getClosureDir(), "MASTER_ROUTE.json");
  atomicWriteJson(p, data);
}

export function loadMasterRequirements() {
  const p = path.join(getClosureDir(), "MASTER_REQUIREMENTS.json");
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

export function saveMasterRequirements(data) {
  const p = path.join(getClosureDir(), "MASTER_REQUIREMENTS.json");
  atomicWriteJson(p, data);
}

export function loadMasterDecisions() {
  const p = path.join(getClosureDir(), "MASTER_DECISIONS.json");
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

export function loadMasterState() {
  const p = path.join(getClosureDir(), "MASTER_STATE.json");
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

export function saveMasterState(data) {
  const p = path.join(getClosureDir(), "MASTER_STATE.json");
  atomicWriteJson(p, data);
}

export function loadCurrentStage() {
  const p = path.join(getClosureDir(), "CURRENT_STAGE.json");
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

export function saveCurrentStage(stageData) {
  stageData.updated_at = new Date().toISOString();
  const p = path.join(getClosureDir(), "CURRENT_STAGE.json");
  atomicWriteJson(p, stageData);
  updateResumeMd(stageData);
}

export function updateResumeMd(stageData) {
  const resumeContent = `PROFE A+ CLOSURE RESUME

CURRENT_STAGE=${String(stageData.stage_id).padStart(2, "0")}
STATUS=${stageData.status}
LAST_COMPLETED_TASK=${stageData.last_completed_task || "NONE"}
NEXT_TASK=${stageData.next_task || "NONE"}
ATTEMPT=${stageData.attempt}
LAST_FAILURE_SIGNATURE=${stageData.last_failure_signature || "NONE"}
REPEATED_FAILURE_COUNT=${stageData.repeated_failure_count}

DO_NOT_CREATE_NEW_STAGE=True
DO_NOT_REPEAT_COMPLETED_TASKS=True
PRODUCTION_LOCKED=True

RESUME_COMMAND:
node tools/profea-closure/controller.mjs resume
`;
  atomicWriteText(path.join(getClosureDir(), "RESUME.md"), resumeContent);
}

export function validateStateConsistency() {
  try {
    const route = loadMasterRoute();
    const state = loadMasterState();
    const curr = loadCurrentStage();

    if (route.total_stages !== 12 || route.stages.length !== 12) return false;
    if (route.current_stage !== curr.stage_id) return false;
    if (state.current_stage !== curr.stage_id) return false;

    if (!ALLOWED_STATUSES.has(curr.status)) return false;

    if (curr.status === "IN_PROGRESS") {
      const routeStage = route.stages.find(s => s.id === curr.stage_id);
      if (!routeStage || routeStage.status !== "IN_PROGRESS") return false;
    } else if (curr.status === "NOT_STARTED") {
      const routeStage = route.stages.find(s => s.id === curr.stage_id);
      if (!routeStage || routeStage.status !== "NOT_STARTED") return false;
      if (curr.stage_id > 1) {
        const prevStage = route.stages.find(s => s.id === curr.stage_id - 1);
        if (!prevStage || prevStage.status !== "PASSED") return false;
        if (!Array.isArray(state.completed_stages) || !state.completed_stages.includes(curr.stage_id - 1)) return false;
      }
    }
    return true;
  } catch (e) {
    return false;
  }
}

export function validateIntegrity(customReqs, customRoute, customDecisions) {
  const reqsObj = customReqs || loadMasterRequirements();
  const routeObj = customRoute || loadMasterRoute();
  const decisionsObj = customDecisions || loadMasterDecisions();

  const reqs = reqsObj.requirements || [];
  const total = reqs.length;
  let fulfilled = 0, partial = 0, failed = 0, unverified = 0;

  const openAssignedStages = [];
  const validFamilyPrefixes = new Set(["G", "C", "S", "P", "M", "T", "U", "E", "R"]);
  const seenReqIds = new Set();

  for (const r of reqs) {
    if (!r.id || typeof r.id !== "string") return { valid: false, reason: "Invalid requirement id" };
    if (seenReqIds.has(r.id)) return { valid: false, reason: "Duplicate req id " + r.id };
    seenReqIds.add(r.id);

    const family = r.id.substring(0, 1);
    if (!validFamilyPrefixes.has(family)) return { valid: false, reason: "Invalid family prefix " + r.id };

    if (r.status === "FULFILLED") {
      fulfilled++;
      if (r.regression_invariant !== true) return { valid: false, reason: "Fulfilled missing regression_invariant " + r.id };
      if (r.primary_closure_stage !== null) return { valid: false, reason: "Fulfilled primary_closure_stage not null " + r.id };
    } else if (r.status === "PARTIAL") {
      partial++;
      openAssignedStages.push(r.primary_closure_stage);
    } else if (r.status === "FAILED") {
      failed++;
      openAssignedStages.push(r.primary_closure_stage);
    } else if (r.status === "UNVERIFIED") {
      unverified++;
      openAssignedStages.push(r.primary_closure_stage);
    } else {
      return { valid: false, reason: "Invalid status " + r.status };
    }
  }

  const openCount = partial + failed + unverified;
  const stageCount = routeObj.total_stages;

  const routeStageIds = (routeObj.stages || []).map(s => s.id);
  const routeStageIdsValid = routeStageIds.length === 12 && routeStageIds.every((id, idx) => id === idx + 1);

  const invalidStageAssigned = openAssignedStages.some(s => typeof s !== "number" || s < 1 || s > 12);
  const unassignedCount = openAssignedStages.filter(s => !s && s !== 0).length;

  const summaryMatches = Boolean(
    reqsObj.summary &&
    reqsObj.summary.fulfilled === fulfilled &&
    reqsObj.summary.partial === partial &&
    reqsObj.summary.failed === failed &&
    reqsObj.summary.unverified === unverified &&
    reqsObj.summary.open === openCount
  );

  const routeValid = (
    stageCount === 12 &&
    routeObj.stages && routeObj.stages.length === 12 &&
    routeStageIdsValid &&
    decisionsObj.prompt_13_allowed === false
  );

  const reqsValid = (
    total === 105 &&
    seenReqIds.size === 105 &&
    summaryMatches &&
    (openCount === 0 || !invalidStageAssigned) &&
    unassignedCount === 0 &&
    openAssignedStages.length === openCount
  );

  const consistencyValid = customReqs ? true : validateStateConsistency();

  return {
    valid: routeValid && reqsValid && consistencyValid,
    total,
    fulfilled,
    partial,
    failed,
    unverified,
    open: openCount,
    stage_count: stageCount,
    assigned_open_count: openAssignedStages.length,
    unassigned_open_count: unassignedCount,
    route_valid: routeValid,
    reqs_valid: reqsValid,
    consistency_valid: consistencyValid
  };
}
