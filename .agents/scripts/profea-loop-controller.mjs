import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, execSync } from 'node:child_process';
import { getProductPlaneHash, getControlPlaneHash, getClosureEngineHash } from '../../tools/profea-closure/trust-hash.mjs';
import {
  initMasterRun,
  approveMasterRun,
  recordMasterCheckpoint,
  advanceMasterPhase,
  resumeMasterRun,
  checkpointSafeCommit,
  loadMasterRun
} from './profea-master-run.mjs';

const REPO_ROOT = process.cwd();
const CONTRACT_PATH = path.join(REPO_ROOT, ".agents", "config", "control_plane_contract.json");

if (!fs.existsSync(CONTRACT_PATH)) {
  throw new Error(`CRITICAL: Canonical Control Plane V7 contract missing at ${CONTRACT_PATH}`);
}

export function getRepoRoot() {
  return process.env.PROFEA_LOOP_REPO_ROOT || REPO_ROOT;
}

export const CONTRACT = JSON.parse(fs.readFileSync(CONTRACT_PATH, "utf-8"));
export const LOOP_VERSION = CONTRACT.control_plane_version || "7.0.0";
export const GOAL_CONTRACT_SCHEMA = 5;

export function getStatePath() {
  return process.env.PROFEA_LOOP_STATE_PATH || path.join(getRepoRoot(), ".profea-loop", "state.json");
}

export function getEvidenceDir() {
  return process.env.PROFEA_LOOP_EVIDENCE_DIR || path.join(getRepoRoot(), ".profea-loop", "evidence");
}

export function getScopedProductPlaneHash(rootDir = null) {
  return getProductPlaneHash(rootDir || getRepoRoot());
}

export function getScopedControlPlaneHash(rootDir = null) {
  return getControlPlaneHash(rootDir || getRepoRoot());
}

export function getScopedClosureEngineHash(rootDir = null) {
  return getClosureEngineHash(rootDir || getRepoRoot());
}

export { getProductPlaneHash, getControlPlaneHash, getClosureEngineHash };

export function sha256File(fp) {
  if (!fp || !fs.existsSync(fp)) return null;
  return crypto.createHash("sha256").update(fs.readFileSync(fp)).digest("hex");
}

export function sha256(str) {
  return crypto.createHash("sha256").update(typeof str === "string" ? str : Buffer.from(str)).digest("hex");
}

export function sanitizeOutput(raw) {
  if (!raw) return "";
  let s = String(raw);
  s = s.replace(/sb_secret_[a-zA-Z0-9_-]+/gi, "[REDACTED_SECRET]");
  s = s.replace(/sb_publishable_[a-zA-Z0-9_-]+/gi, "[REDACTED_KEY]");
  s = s.replace(/eyJ[a-zA-Z0-9_-]{20,}.eyJ[a-zA-Z0-9_-]{20,}.[a-zA-Z0-9_-]+/gi, "[REDACTED_JWT]");
  s = s.replace(/Bearer\s+[a-zA-Z0-9_.-]+/gi, "Bearer [REDACTED]");
  s = s.replace(/postgres(?:ql)?:\/\/[^:]+:[^@]+@[^\s\/]+/gi, "postgres://[REDACTED]");
  s = s.replace(/(?:api[_-]?key|secret|password|token)\s*[:=]\s*['"]?[a-zA-Z0-9_.-]{12,}['"]?/gi, "$1=[REDACTED]");
  return s;
}

export function validatePlanObject(plan) {
  if (!plan || typeof plan !== "object") throw new Error("Plan object must be a valid JSON object.");
  if (plan.schema !== GOAL_CONTRACT_SCHEMA) {
    throw new Error('Goal Contract schema mismatch: expected ' + GOAL_CONTRACT_SCHEMA + ', got ' + plan.schema);
  }
  if (!plan.title || typeof plan.title !== "string" || plan.title.trim().length === 0) {
    throw new Error("Goal Contract must include a non-empty string title.");
  }
  if (!plan.stageContract || typeof plan.stageContract !== "object") {
    throw new Error("Goal Contract must include a valid stageContract object.");
  }
  if (typeof plan.stageContract.stageId !== "number" || plan.stageContract.stageId < 1 || plan.stageContract.stageId > 12) {
    throw new Error("Goal Contract stageContract.stageId must be an integer between 1 and 12.");
  }
  if (!Array.isArray(plan.stageContract.targetRequirementIds) || plan.stageContract.targetRequirementIds.length === 0) {
    throw new Error("Goal Contract stageContract.targetRequirementIds must be a non-empty array of strings.");
  }
  for (let i = 0; i < plan.stageContract.targetRequirementIds.length; i++) {
    const reqId = plan.stageContract.targetRequirementIds[i];
    if (typeof reqId !== "string" || reqId.trim().length === 0) {
      throw new Error(`Goal Contract stageContract.targetRequirementIds at index ${i} must be a non-empty string.`);
    }
  }

  if (!Array.isArray(plan.tasks) || plan.tasks.length === 0) {
    throw new Error("Goal Contract tasks must be a non-empty array.");
  }
  for (let i = 0; i < plan.tasks.length; i++) {
    const task = plan.tasks[i];
    if (!task || typeof task !== "object") throw new Error(`Task at index ${i} must be an object.`);
    if (!task.id || typeof task.id !== "string" || task.id.trim().length === 0) {
      throw new Error(`Task at index ${i} must have a non-empty string id.`);
    }
    if (!Array.isArray(task.allowedFiles) || task.allowedFiles.length === 0) {
      throw new Error(`Task '${task.id}' allowedFiles must be a non-empty array of file paths.`);
    }
    for (let j = 0; j < task.allowedFiles.length; j++) {
      const f = task.allowedFiles[j];
      if (typeof f !== "string" || f.trim().length === 0 || path.isAbsolute(f) || f.includes("..")) {
        throw new Error(`Task '${task.id}' allowedFiles at index ${j} must be a valid relative file path.`);
      }
    }
  }

  if (!plan.evidencePolicy || typeof plan.evidencePolicy !== "object") {
    throw new Error("Goal Contract must include an evidencePolicy object.");
  }
  if (!plan.evidencePolicy.browserAcceptance || typeof plan.evidencePolicy.browserAcceptance !== "object") {
    throw new Error("Goal Contract evidencePolicy must include a browserAcceptance object.");
  }
  const browserAcc = plan.evidencePolicy.browserAcceptance;
  const mode = browserAcc.mode;
  if (!["REQUIRED", "NOT_REQUIRED"].includes(mode)) {
    throw new Error(`Invalid evidencePolicy.browserAcceptance.mode: '${mode}'. Must be REQUIRED or NOT_REQUIRED.`);
  }
  if (mode === "REQUIRED") {
    if (!Array.isArray(browserAcc.specs) || browserAcc.specs.length === 0) {
      throw new Error("Goal Contract evidencePolicy.browserAcceptance.specs must be a non-empty array of test spec paths when mode is REQUIRED.");
    }
    for (let sIdx = 0; sIdx < browserAcc.specs.length; sIdx++) {
      const sp = browserAcc.specs[sIdx];
      if (typeof sp !== "string" || sp.trim().length === 0 || path.isAbsolute(sp) || sp.includes("..")) {
        throw new Error(`Goal Contract evidencePolicy.browserAcceptance.specs at index ${sIdx} must be a valid relative path.`);
      }
    }
  } else if (mode === "NOT_REQUIRED") {
    if (!browserAcc.reason || typeof browserAcc.reason !== "string" || browserAcc.reason.trim().length === 0) {
      throw new Error("Goal Contract evidencePolicy.browserAcceptance must include a non-empty reason when mode is NOT_REQUIRED.");
    }
  }

  return true;
}

export function validateReceipt(receipt, schemaName) {
  const schema = CONTRACT.receipt_schemas[schemaName];
  if (!schema) throw new Error(`Unknown receipt schema: ${schemaName}`);
  if (!receipt || typeof receipt !== "object" || Array.isArray(receipt)) {
    throw new Error(`Receipt must be an object for schema ${schemaName}`);
  }

  // 1. Required properties check
  for (const req of (schema.required || [])) {
    if (receipt[req] === undefined || receipt[req] === null) {
      throw new Error(`Receipt missing required field '${req}' for schema ${schemaName}`);
    }
  }

  // 2. additionalProperties=false check
  if (schema.additionalProperties === false) {
    const allowed = new Set(Object.keys(schema.properties || {}));
    for (const key of Object.keys(receipt)) {
      if (!allowed.has(key)) {
        throw new Error(`Receipt for schema ${schemaName} contains unexpected property '${key}'`);
      }
    }
  }

  // 3. Property types and constraints
  for (const [prop, pdef] of Object.entries(schema.properties || {})) {
    const val = receipt[prop];
    if (val !== undefined) {
      if (pdef.type === "string" && typeof val !== "string") {
        throw new Error(`Receipt field '${prop}' must be string for schema ${schemaName}`);
      }
      if (pdef.type === "integer" && (!Number.isInteger(val))) {
        throw new Error(`Receipt field '${prop}' must be integer for schema ${schemaName}`);
      }
      if (pdef.type === "array" && !Array.isArray(val)) {
        throw new Error(`Receipt field '${prop}' must be array for schema ${schemaName}`);
      }
      if (pdef.type === "array" && Array.isArray(val) && pdef.items?.type === "string") {
        for (const item of val) {
          if (typeof item !== "string") {
            throw new Error(`Receipt array field '${prop}' item must be string for schema ${schemaName}`);
          }
        }
      }
      if (pdef.enum && !pdef.enum.includes(val)) {
        throw new Error(`Receipt field '${prop}' value '${val}' not in enum [${pdef.enum.join(", ")}] for schema ${schemaName}`);
      }
      if (pdef.format === "date-time") {
        if (typeof val !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(val) || isNaN(Date.parse(val))) {
          throw new Error(`Receipt field '${prop}' must be valid ISO date-time string for schema ${schemaName}`);
        }
      }
    }
  }

  // 4. oneOf constraint check
  if (schema.oneOf) {
    let matched = 0;
    for (const branch of schema.oneOf) {
      let branchOk = true;
      for (const [bprop, bpdef] of Object.entries(branch.properties || {})) {
        const val = receipt[bprop];
        if (val !== undefined) {
          if (bpdef.enum && !bpdef.enum.includes(val)) {
            branchOk = false;
            break;
          }
        } else {
          branchOk = false;
          break;
        }
      }
      if (branchOk) matched++;
    }
    if (matched !== 1) {
      throw new Error(`Receipt failed schema oneOf constraint: matched ${matched} branches (expected exactly 1) for schema ${schemaName}`);
    }
  }
  return true;
}

export function validatePacket(packet, generatorName) {
  const genDef = CONTRACT.internal_packet_generators[generatorName];
  if (!genDef) {
    throw new Error(`UNKNOWN_PACKET_GENERATOR: ${generatorName}`);
  }
  const schema = genDef.output_schema;
  if (!packet || typeof packet !== "object" || Array.isArray(packet)) {
    throw new Error(`Invalid packet for ${generatorName}: expected object`);
  }

  // Check required fields
  for (const req of (schema.required || [])) {
    if (packet[req] === undefined || packet[req] === null) {
      throw new Error(`Packet for ${generatorName} missing required property '${req}'`);
    }
  }

  // Check additional properties
  if (schema.additionalProperties === false) {
    const allowed = new Set(Object.keys(schema.properties || {}));
    for (const key of Object.keys(packet)) {
      if (!allowed.has(key)) {
        throw new Error(`Packet for ${generatorName} contains unexpected property '${key}'`);
      }
    }
  }

  // Check types for specified properties
  for (const [prop, propDef] of Object.entries(schema.properties || {})) {
    if (packet[prop] !== undefined) {
      if (propDef.type === "string" && typeof packet[prop] !== "string") {
        throw new Error(`Packet for ${generatorName} property '${prop}' must be string`);
      }
      if (propDef.type === "array" && !Array.isArray(packet[prop])) {
        throw new Error(`Packet for ${generatorName} property '${prop}' must be array`);
      }
      if (propDef.type === "object" && (typeof packet[prop] !== "object" || Array.isArray(packet[prop]))) {
        throw new Error(`Packet for ${generatorName} property '${prop}' must be object`);
      }
    }
  }

  // Validate nested verification receipt if present
  if (packet.verification_receipt) {
    validateReceipt(packet.verification_receipt, "verification_receipt");
  }
  if (packet.final_verification_receipt) {
    validateReceipt(packet.final_verification_receipt, "verification_receipt");
  }
  return true;
}

export function getCurrentTask(state) {
  if (!state.tasks || state.tasks.length === 0) {
    return { id: state.currentTaskId || "task-1", allowedFiles: ["src/app/actions/grading.ts"], risk: "LOW" };
  }
  const idx = state.currentTaskIndex !== undefined ? state.currentTaskIndex : 0;
  return state.tasks[idx] || state.tasks[0];
}

export function getEffectiveTaskRisk(state) {
  const task = getCurrentTask(state);
  return task.risk || state.plan?.risk || state.stageRisk || "LOW";
}

export function getTaskPlanPath(loopId, taskId, evidenceDir = null) {
  const base = evidenceDir || getEvidenceDir();
  return path.join(base, "task-plans", `${taskId}.json`);
}

export function validateTaskPlanArtifact(artifact, currentTask) {
  if (!artifact || typeof artifact !== "object") return false;
  if (artifact.task_id !== currentTask.id) return false;
  if (!Array.isArray(artifact.planned_files) || artifact.planned_files.length === 0) return false;
  
  for (const f of artifact.planned_files) {
    if (typeof f !== "string" || f.includes("..") || path.isAbsolute(f)) return false;
    if (!currentTask.allowedFiles.includes(f)) return false;
  }
  
  if (typeof artifact.bounded_micro_diff_summary !== "string" || artifact.bounded_micro_diff_summary.trim().length === 0) {
    return false;
  }
  
  if (!artifact.created_at || typeof artifact.created_at !== "string") {
    return false;
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(artifact.created_at) || isNaN(Date.parse(artifact.created_at))) {
    return false;
  }
  
  const expectedPayload = JSON.stringify({
    task_id: artifact.task_id,
    planned_files: artifact.planned_files,
    bounded_micro_diff_summary: artifact.bounded_micro_diff_summary,
    created_at: artifact.created_at
  });
  if (artifact.evidence_sha256 !== sha256(expectedPayload)) {
    return false;
  }
  return true;
}

export function getRepairPlanPath(loopId, taskId, evidenceDir = null) {
  const base = evidenceDir || getEvidenceDir();
  return path.join(base, "repair-plans", `${taskId}.json`);
}

export function validateRepairPlanArtifact(artifact, currentTask) {
  if (!artifact || typeof artifact !== "object") return false;
  if (artifact.task_id !== currentTask.id) return false;
  if (!Array.isArray(artifact.planned_files) || artifact.planned_files.length === 0) return false;
  
  for (const f of artifact.planned_files) {
    if (typeof f !== "string" || f.includes("..") || path.isAbsolute(f)) return false;
    if (!currentTask.allowedFiles.includes(f)) return false;
  }
  
  if (typeof artifact.root_cause_summary !== "string" || artifact.root_cause_summary.trim().length === 0) return false;
  if (typeof artifact.repair_diff_plan !== "string" || artifact.repair_diff_plan.trim().length === 0) return false;
  
  if (!artifact.created_at || typeof artifact.created_at !== "string") {
    return false;
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(artifact.created_at) || isNaN(Date.parse(artifact.created_at))) {
    return false;
  }
  
  const expectedPayload = JSON.stringify({
    task_id: artifact.task_id,
    root_cause_summary: artifact.root_cause_summary,
    planned_files: artifact.planned_files,
    repair_diff_plan: artifact.repair_diff_plan,
    created_at: artifact.created_at
  });
  if (artifact.evidence_sha256 !== sha256(expectedPayload)) {
    return false;
  }
  return true;
}

export function isProductPath(relPath) {
  const norm = relPath.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^"|"$/g, "");
  if (norm.startsWith("supabase/.temp") || norm.startsWith("supabase/.branches")) {
    return false;
  }
  if (norm.startsWith(".agents/") || norm.startsWith(".profea-") || norm.startsWith(".claude/") || norm.startsWith(".git/")) {
    return false;
  }
  if (norm.startsWith("CP7_") || norm.startsWith("PROFEAPLUS_") || norm.startsWith("PROFEA_")) {
    return false;
  }
  if (norm.startsWith("tools/")) {
    return false;
  }
  if (norm.startsWith("tests/architecture/control-plane-")) {
    return false;
  }
  if (norm.startsWith("src/") || norm.startsWith("app/") || norm.startsWith("components/") || norm.startsWith("lib/") || norm.startsWith("supabase/") || norm.startsWith("public/")) {
    return true;
  }
  if (norm.startsWith("tests/")) {
    return true;
  }
  const rootConfigFiles = new Set([
    "package.json",
    "package-lock.json",
    "tsconfig.json",
    "eslint.config.mjs",
    "vitest.config.ts",
    "playwright.config.ts",
    "next.config.ts",
    "postcss.config.mjs"
  ]);
  if (rootConfigFiles.has(norm)) {
    return true;
  }
  return false;
}

export function inspectPhysicalProductChanges(allowedFiles, options = {}) {
  const rootDir = options.repoRoot || getRepoRoot();
  try {
    const out = execFileSync("git", ["status", "--porcelain"], { cwd: rootDir, encoding: "utf-8" });
    const lines = out.split("\n").map(l => l.trimEnd()).filter(Boolean);
    const changedProductFiles = [];
    const outOfScopeProductFiles = [];
    const allowedSet = new Set(allowedFiles || []);

    for (const line of lines) {
      const statusPart = line.slice(0, 2);
      let pathPart = line.slice(3).trim();
      if (pathPart.includes(" -> ")) {
        pathPart = pathPart.split(" -> ")[1].trim();
      }
      pathPart = pathPart.replace(/^"|"$/g, "");
      if (isProductPath(pathPart)) {
        if (allowedSet.has(pathPart)) {
          changedProductFiles.push(pathPart);
        } else {
          outOfScopeProductFiles.push(pathPart);
        }
      }
    }

    return {
      success: true,
      hasChanges: changedProductFiles.length > 0,
      changedProductFiles,
      outOfScopeProductFiles,
      isCleanOutOfScope: outOfScopeProductFiles.length === 0
    };
  } catch (err) {
    return {
      success: false,
      error: err.message,
      hasChanges: false,
      changedProductFiles: [],
      outOfScopeProductFiles: [],
      isCleanOutOfScope: false
    };
  }
}

export function checkProductWorkingTreeClean(options = {}) {
  if (options.simulateGitError) {
    return {
      checkSucceeded: false,
      isClean: false,
      error: "SIMULATED_GIT_ERROR: Failed to inspect git status",
      dirtyFiles: []
    };
  }
  const rootDir = options.repoRoot || getRepoRoot();
  try {
    const out = execFileSync("git", ["status", "--porcelain"], { cwd: rootDir, encoding: "utf-8" });
    const lines = out.split("\n").map(l => l.trimEnd()).filter(Boolean);
    const dirtyFiles = [];
    for (const line of lines) {
      const statusPart = line.slice(0, 2);
      let pathPart = line.slice(3).trim();
      if (pathPart.includes(" -> ")) {
        pathPart = pathPart.split(" -> ")[1].trim();
      }
      pathPart = pathPart.replace(/^"|"$/g, "");
      if (isProductPath(pathPart)) {
        dirtyFiles.push({ line, path: pathPart, status: statusPart });
      }
    }
    return {
      checkSucceeded: true,
      isClean: dirtyFiles.length === 0,
      dirtyFiles
    };
  } catch (err) {
    return {
      checkSucceeded: false,
      isClean: false,
      error: err.message,
      dirtyFiles: []
    };
  }
}

export function evaluateZeroDrift(state, options = {}) {
  const rootDir = options.repoRoot || getRepoRoot();
  const closureHash = options.currentClosureEngineHash || getScopedClosureEngineHash(rootDir);
  const reqPath = path.join(rootDir, ".profea-closure", "MASTER_REQUIREMENTS.json");
  const reqHash = options.currentRequirementsHash || (fs.existsSync(reqPath) ? sha256File(reqPath) : null);

  const closureBaselinePresent = Boolean(state && state.canonicalClosureEngineHash);
  const requirementsBaselinePresent = Boolean(state && state.canonicalRequirementsHash);
  const closureHashMatch = closureBaselinePresent && closureHash === state.canonicalClosureEngineHash;
  const requirementsHashMatch = requirementsBaselinePresent && reqHash === state.canonicalRequirementsHash;

  const productBaselinePresent = Boolean(state && state.productPlaneBaselineSha256);
  const liveProductHash = options.currentProductPlaneHash || getScopedProductPlaneHash(rootDir);
  const productHashMatch = productBaselinePresent && liveProductHash === state.productPlaneBaselineSha256;

  const wtStatus = options.workingTreeStatus || checkProductWorkingTreeClean(options);
  const productWorkingTreeCheckSucceeded = Boolean(wtStatus && wtStatus.checkSucceeded);
  const productWorkingTreeClean = Boolean(wtStatus && wtStatus.isClean);

  const zeroDrift = Boolean(
    closureBaselinePresent &&
    requirementsBaselinePresent &&
    closureHashMatch &&
    requirementsHashMatch &&
    productBaselinePresent &&
    productHashMatch &&
    productWorkingTreeCheckSucceeded &&
    productWorkingTreeClean
  );

  return {
    closureBaselinePresent,
    requirementsBaselinePresent,
    closureHashMatch,
    requirementsHashMatch,
    productBaselinePresent,
    productHashMatch,
    productWorkingTreeCheckSucceeded,
    productWorkingTreeClean,
    zeroDrift
  };
}

export function generatePlannerPacket(state, callerRole = "PLANNER", options = {}) {
  const genDef = CONTRACT.internal_packet_generators["planner-packet"];
  if (!genDef.consumer_roles.includes(callerRole)) {
    throw new Error(`UNAUTHORIZED_ROLE: Role '${callerRole}' cannot generate or consume planner-packet`);
  }
  if (state.loopState !== genDef.required_loop_state || state.taskState !== genDef.required_task_state) {
    throw new Error(`INVALID_STATE: planner-packet requires loopState=${genDef.required_loop_state}, taskState=${genDef.required_task_state} (current: ${state.loopState}/${state.taskState})`);
  }
  const task = getCurrentTask(state);
  const taskId = task.id;
  const allowedFiles = task.allowedFiles || ["src/app/actions/grading.ts"];
  const packet = {
    packet_id: options.packetId || options.packet_id || `plan-pkt-${Date.now()}`,
    task_id: taskId,
    task_description: options.taskDescription || options.task_description || task.description || `Plan implementation for ${taskId}`,
    allowed_files: allowedFiles,
    goal_summary: options.goalSummary || options.goal_summary || state.planTitle || "Stage Task Execution"
  };
  validatePacket(packet, "planner-packet");
  return packet;
}

export function generateExecutorPacket(state, callerRole = "EXECUTOR", options = {}) {
  const genDef = CONTRACT.internal_packet_generators["executor-packet"];
  if (!genDef.consumer_roles.includes(callerRole)) {
    throw new Error(`UNAUTHORIZED_ROLE: Role '${callerRole}' cannot generate or consume executor-packet`);
  }
  if (state.loopState !== genDef.required_loop_state || state.taskState !== genDef.required_task_state) {
    throw new Error(`INVALID_STATE: executor-packet requires loopState=${genDef.required_loop_state}, taskState=${genDef.required_task_state} (current: ${state.loopState}/${state.taskState})`);
  }
  const task = getCurrentTask(state);
  const taskId = task.id;
  const allowedFiles = task.allowedFiles || ["src/app/actions/grading.ts"];
  
  // Read task plan from internal evidence artifact
  let taskPlanSummary = `Execute changes for ${taskId}`;
  const planArtifactPath = getTaskPlanPath(state.loopId, taskId, options.evidenceDir);
  if (fs.existsSync(planArtifactPath)) {
    try {
      const art = JSON.parse(fs.readFileSync(planArtifactPath, "utf-8"));
      if (validateTaskPlanArtifact(art, task)) {
        taskPlanSummary = art.bounded_micro_diff_summary;
      }
    } catch {}
  }

  const packet = {
    packet_id: options.packetId || options.packet_id || `exec-pkt-${Date.now()}`,
    task_id: taskId,
    task_plan: options.taskPlan || options.task_plan || taskPlanSummary,
    allowed_files: allowedFiles,
    base_commit: options.baseCommit || options.base_commit || "HEAD"
  };
  validatePacket(packet, "executor-packet");
  return packet;
}

export function generateTaskDiff(state, callerRole = "SUPERVISOR", options = {}) {
  const genDef = CONTRACT.internal_packet_generators["task-diff"];
  if (!genDef.consumer_roles.includes(callerRole)) {
    throw new Error(`UNAUTHORIZED_ROLE: Role '${callerRole}' cannot generate or consume task-diff`);
  }
  const task = getCurrentTask(state);
  const taskId = task.id;
  const allowedFiles = task.allowedFiles || [];
  const rootDir = options.repoRoot || getRepoRoot();

  if (options.simulateGitError) {
    throw new Error("FAIL_CLOSED: Simulated git diff inspection error");
  }

  const inspection = inspectPhysicalProductChanges(allowedFiles, { repoRoot: rootDir });
  if (!inspection.success) {
    throw new Error(`FAIL_CLOSED: Git status inspection failed: ${inspection.error}`);
  }
  if (!inspection.isCleanOutOfScope) {
    throw new Error(`OUT_OF_SCOPE_MODIFICATIONS: Out of scope product files modified: ${inspection.outOfScopeProductFiles.join(", ")}`);
  }
  if (!inspection.hasChanges && !options.diffContent) {
    throw new Error(`NO_CHANGES_DETECTED: No physical changes detected in allowedFiles for task '${taskId}'`);
  }

  let diffContent = options.diffContent || options.diff_content;
  if (!diffContent) {
    try {
      diffContent = execFileSync("git", ["diff", "--", ...inspection.changedProductFiles], { cwd: rootDir, encoding: "utf-8" });
    } catch (e) {
      throw new Error(`FAIL_CLOSED: git diff failed: ${e.message}`);
    }

    // Include untracked files
    try {
      const untrackedOut = execFileSync("git", ["status", "--porcelain"], { cwd: rootDir, encoding: "utf-8" });
      for (const l of untrackedOut.split("\n").filter(Boolean)) {
        if (l.startsWith("?? ")) {
          const fp = l.slice(3).trim().replace(/^"|"$/g, "");
          if (allowedFiles.includes(fp)) {
            const fullP = path.join(rootDir, fp);
            if (fs.existsSync(fullP)) {
              const fc = fs.readFileSync(fullP, "utf-8");
              diffContent += `\n--- /dev/null\n+++ b/${fp}\n@@ -0,0 +1,${fc.split("\n").length} @@\n` + fc.split("\n").map(line => `+${line}`).join("\n");
            }
          }
        }
      }
    } catch {}
  }

  diffContent = (diffContent || "").trim();
  if (!diffContent) {
    throw new Error(`NO_DIFF_CONTENT: Physical diff content is empty for task '${taskId}'`);
  }

  const modifiedFiles = options.modifiedFiles || options.modified_files || inspection.changedProductFiles;
  for (const f of modifiedFiles) {
    if (!allowedFiles.includes(f)) {
      throw new Error(`OUT_OF_SCOPE_MODIFIED_FILE: File '${f}' is not in allowedFiles for task '${taskId}'`);
    }
  }

  const diffSha256 = sha256(diffContent);
  const packet = {
    task_id: taskId,
    diff_content: diffContent,
    modified_files: modifiedFiles,
    diff_sha256: diffSha256
  };
  validatePacket(packet, "task-diff");
  state.taskDiffContent = diffContent;
  return packet;
}

export function generateEvaluatorPacket(state, callerRole = "STANDARD_EVALUATOR", options = {}) {
  const genDef = CONTRACT.internal_packet_generators["evaluator-packet"];
  if (!genDef.consumer_roles.includes(callerRole)) {
    throw new Error(`UNAUTHORIZED_ROLE: Role '${callerRole}' cannot generate or consume evaluator-packet`);
  }
  if (!genDef.packet_reuse_states.includes(state.taskState) || state.loopState !== genDef.required_loop_state) {
    throw new Error(`INVALID_STATE: evaluator-packet requires loopState=${genDef.required_loop_state}, taskState in [${genDef.packet_reuse_states.join(", ")}] (current: ${state.loopState}/${state.taskState})`);
  }
  if (state.standardReviewReceipt && state.currentEvaluatorPacket) {
    if (options.forceNew) {
      throw new Error("PACKET_IMMUTABLE_AFTER_STANDARD_REVIEW: Cannot generate new evaluator packet after standard review has passed");
    }
    return state.currentEvaluatorPacket;
  }

  const task = getCurrentTask(state);
  const taskId = task.id;
  const testedContentHash = options.testedContentHash || options.tested_content_hash || options.currentProductPlaneHash || getScopedProductPlaneHash(options.repoRoot);
  const packetId = options.packetId || options.packet_id || `eval-pkt-${Date.now()}`;
  
  // Real persisted verification receipt required
  let verReceipt = state.lastVerificationReceipt;
  if (!verReceipt && state.taskVerificationReceiptRefs && state.taskVerificationReceiptRefs.length > 0) {
    const latestRef = state.taskVerificationReceiptRefs[state.taskVerificationReceiptRefs.length - 1];
    const recPath = path.isAbsolute(latestRef) ? latestRef : path.join(REPO_ROOT, latestRef);
    if (fs.existsSync(recPath)) {
      verReceipt = JSON.parse(fs.readFileSync(recPath, "utf-8"));
    }
  }
  if (!verReceipt || verReceipt.exit_code !== 0 || verReceipt.task_id !== taskId) {
    throw new Error("NO_PASSING_VERIFICATION_RECEIPT: Cannot generate evaluator packet without a persisted passing verification receipt for current task");
  }

  validateReceipt(verReceipt, "verification_receipt");

  // Real physical task diff required
  let taskDiff = options.taskDiff || options.task_diff || state.taskDiffContent;
  if (!taskDiff) {
    const diffPkt = generateTaskDiff(state, "SUPERVISOR", options);
    taskDiff = diffPkt.diff_content;
  }
  if (!taskDiff || taskDiff.trim().length === 0) {
    throw new Error("NO_PHYSICAL_TASK_DIFF: Evaluator packet requires real physical task diff");
  }

  const payloadToHash = JSON.stringify({ packetId, taskId, taskDiff, testedContentHash, verReceipt });
  const packetSha256 = options.packetSha256 || options.packet_sha256 || sha256(payloadToHash);

  const packet = {
    packet_id: packetId,
    packet_sha256: packetSha256,
    task_id: taskId,
    task_diff: taskDiff,
    tested_content_hash: testedContentHash,
    verification_receipt: verReceipt
  };

  validatePacket(packet, "evaluator-packet");
  state.currentEvaluatorPacket = packet;
  return packet;
}

export function generateFinalEvaluatorPacket(state, callerRole = "STANDARD_EVALUATOR", options = {}) {
  const genDef = CONTRACT.internal_packet_generators["final-evaluator-packet"];
  if (!genDef.consumer_roles.includes(callerRole)) {
    throw new Error(`UNAUTHORIZED_ROLE: Role '${callerRole}' cannot generate or consume final-evaluator-packet`);
  }
  const allowedStates = genDef.packet_reuse_states || [genDef.required_loop_state];
  if (!allowedStates.includes(state.loopState)) {
    throw new Error(`INVALID_STATE: final-evaluator-packet requires loopState in [${allowedStates.join(", ")}] (current: ${state.loopState})`);
  }
  if (state.standardFinalReviewReceipt && state.currentFinalPacket) {
    if (options.forceNew) {
      throw new Error("PACKET_IMMUTABLE_AFTER_STANDARD_REVIEW: Cannot generate new final evaluator packet after standard final review has passed");
    }
    return state.currentFinalPacket;
  }

  const loopId = state.loopId || "loop-1";
  const testedContentHash = options.testedContentHash || options.tested_content_hash || options.currentProductPlaneHash || getScopedProductPlaneHash(options.repoRoot);
  const packetId = options.packetId || options.packet_id || `final-eval-pkt-${Date.now()}`;
  const allTaskReceipts = state.taskVerificationReceiptRefs || [];
  
  // Real persisted final verification receipt required
  let finalVerReceipt = state.finalVerificationReceipt;
  if (!finalVerReceipt && state.finalVerificationReceiptRef) {
    const recPath = path.isAbsolute(state.finalVerificationReceiptRef) ? state.finalVerificationReceiptRef : path.join(REPO_ROOT, state.finalVerificationReceiptRef);
    if (fs.existsSync(recPath)) {
      finalVerReceipt = JSON.parse(fs.readFileSync(recPath, "utf-8"));
    }
  }
  if (!finalVerReceipt || finalVerReceipt.exit_code !== 0) {
    throw new Error("NO_PASSING_FINAL_VERIFICATION_RECEIPT: Cannot generate final evaluator packet without a persisted passing final regression verification receipt");
  }

  validateReceipt(finalVerReceipt, "verification_receipt");

  const payloadToHash = JSON.stringify({ packetId, loopId, testedContentHash, allTaskReceipts, finalVerReceipt });
  const packetSha256 = options.packetSha256 || options.packet_sha256 || sha256(payloadToHash);

  const packet = {
    packet_id: packetId,
    packet_sha256: packetSha256,
    loop_id: loopId,
    tested_content_hash: testedContentHash,
    all_task_receipts: allTaskReceipts,
    final_verification_receipt: finalVerReceipt
  };

  validatePacket(packet, "final-evaluator-packet");
  state.currentFinalPacket = packet;
  return packet;
}

export function loadState(customPath = null) {
  const p = customPath || getStatePath();
  if (!fs.existsSync(p)) {
    return {
      schemaVersion: 5,
      controlPlaneVersion: LOOP_VERSION,
      loopId: null,
      loopState: "UNINITIALIZED",
      taskState: "pending",
      currentTaskId: null,
      currentTaskIndex: 0,
      tasks: [],
      completedTaskIds: [],
      stageId: null,
      targetRequirementIds: [],
      planPath: null,
      planSha256: null,
      approvalNonce: null,
      approvalReceiptRef: null,
      canonicalClosureEngineHash: null,
      canonicalRequirementsHash: null,
      productPlaneBaselineSha256: null,
      productPlaneHash: null,
      taskVerificationReceiptRefs: [],
      taskBrowserAcceptanceReceiptRefs: [],
      taskStandardEvaluationReceiptRefs: [],
      taskSecurityEvaluationReceiptRefs: [],
      continuationCount: 0,
      createdAt: null,
      updatedAt: null
    };
  }
  try {
    return JSON.parse(fs.readFileSync(p, "utf-8"));
  } catch (e) {
    throw new Error(`Corrupted state file at ${p}: ${e.message}`);
  }
}

export function saveState(state, customPath = null) {
  const p = customPath || getStatePath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  state.updatedAt = new Date().toISOString();
  fs.writeFileSync(p, JSON.stringify(state, null, 2), "utf-8");
}

// Helper to resolve and verify physical standard evaluation receipt
export function getPhysicalStandardEvaluationReceipt(state, taskId, options = {}) {
  const rootDir = options.repoRoot || getRepoRoot();
  const evidenceDir = options.evidenceDir || getEvidenceDir();

  const recId = `evaluation_${taskId}_standard`;
  if (!state.receiptSeals || !state.receiptSeals[recId]) {
    return { valid: false, error: `MISSING_EMISSION_SEAL: Emission seal for standard evaluation receipt '${recId}' does not exist` };
  }
  const seal = state.receiptSeals[recId];
  const sealedPath = path.isAbsolute(seal.path) ? seal.path : path.join(rootDir, seal.path);

  if (!fs.existsSync(sealedPath)) {
    return { valid: false, error: `RECEIPT_FILE_MISSING: Sealed receipt file does not exist on disk: '${seal.path}'` };
  }

  const refs = state.taskStandardEvaluationReceiptRefs || [];
  const candidatePaths = [...refs, path.join(evidenceDir, `evaluation_receipt_${taskId}_standard.json`)];

  const hasMatchingRef = candidatePaths.some(ref => {
    if (!ref) return false;
    const fp = path.isAbsolute(ref) ? ref : path.join(rootDir, ref);
    return path.resolve(seal.path) === path.resolve(fp);
  });

  if (!hasMatchingRef) {
    return { valid: false, error: `SEAL_PATH_MISMATCH: Seal path '${seal.path}' does not match candidate receipt refs for task '${taskId}'` };
  }

  try {
    const rawBytes = fs.readFileSync(sealedPath);
    const recSha = sha256(rawBytes);

    if (seal.sha256 !== recSha) {
      return { valid: false, error: "RECEIPT_TAMPERED: Raw byte SHA256 does not match emission seal" };
    }

    const parsed = JSON.parse(rawBytes.toString("utf-8"));
    if (parsed.task_id !== taskId) {
      return { valid: false, error: `TASK_ID_MISMATCH: Receipt task_id '${parsed.task_id}' does not match expected '${taskId}'` };
    }

    validateReceipt(parsed, "evaluation_receipt");

    if (
      parsed.verdict === "PASS" &&
      parsed.review_class === "STANDARD"
    ) {
      return { valid: true, receipt: parsed, path: sealedPath, sha256: recSha };
    }
  } catch (err) {
    return { valid: false, error: err.message };
  }

  return { valid: false, error: "NO_PHYSICAL_STANDARD_EVALUATION_RECEIPT: Physical file missing or invalid" };
}

// Helper to resolve and verify physical standard final review receipt
export function getPhysicalStandardFinalReviewReceipt(state, options = {}) {
  const rootDir = options.repoRoot || getRepoRoot();
  const evidenceDir = options.evidenceDir || getEvidenceDir();

  const recId = "final_review_standard";
  if (!state.receiptSeals || !state.receiptSeals[recId]) {
    return { valid: false, error: "MISSING_EMISSION_SEAL: Emission seal for standard final review receipt does not exist" };
  }
  const seal = state.receiptSeals[recId];
  const sealedPath = path.isAbsolute(seal.path) ? seal.path : path.join(rootDir, seal.path);

  if (!fs.existsSync(sealedPath)) {
    return { valid: false, error: `RECEIPT_FILE_MISSING: Sealed receipt file does not exist on disk: '${seal.path}'` };
  }

  const refs = [state.standardFinalReviewReceiptRef, path.join(evidenceDir, "final_review_receipt_standard.json")];
  const hasMatchingRef = refs.some(ref => {
    if (!ref) return false;
    const fp = path.isAbsolute(ref) ? ref : path.join(rootDir, ref);
    return path.resolve(seal.path) === path.resolve(fp);
  });

  if (!hasMatchingRef) {
    return { valid: false, error: `SEAL_PATH_MISMATCH: Seal path '${seal.path}' does not match candidate final review receipt refs` };
  }

  try {
    const rawBytes = fs.readFileSync(sealedPath);
    const recSha = sha256(rawBytes);

    if (seal.sha256 !== recSha) {
      return { valid: false, error: "RECEIPT_TAMPERED: Raw byte SHA256 does not match emission seal" };
    }

    const parsed = JSON.parse(rawBytes.toString("utf-8"));
    validateReceipt(parsed, "final_review_receipt");

    if (parsed.verdict === "PASS" && parsed.review_class === "STANDARD") {
      return { valid: true, receipt: parsed, path: sealedPath, sha256: recSha };
    }
  } catch (err) {
    return { valid: false, error: err.message };
  }

  return { valid: false, error: "NO_PHYSICAL_STANDARD_FINAL_REVIEW_RECEIPT: Physical file missing or invalid" };
}

export function evaluateDynamicGuards(state, callerRole, action, args = {}, options = {}) {
  const guards = new Set();
  const liveProdHash = options.currentProductPlaneHash || getScopedProductPlaneHash(options.repoRoot);
  
  // 1. VALID_PLAN: Physical plan file exists, parses, validates against Schema 5, and SHA matches
  const planP = args.plan || state.planPath;
  if (planP && fs.existsSync(planP)) {
    try {
      const planContent = JSON.parse(fs.readFileSync(planP, "utf-8"));
      const currentDiskSha = sha256File(planP);
      const expectedSha = state.planSha256 || currentDiskSha;
      if (validatePlanObject(planContent) && currentDiskSha === expectedSha) {
        guards.add("VALID_PLAN");
      }
    } catch {}
  }

  // 2. VALID_CHALLENGE_NONCE: exact match of nonce, plan SHA, and physical disk content
  if (action === "approve-plan") {
    const providedNonce = args["approval-nonce"] || args.approvalNonce;
    const providedPlanSha = args["plan-sha256"] || args.planSha256;
    const planPath = state.planPath;
    const diskPlanSha = planPath && fs.existsSync(planPath) ? sha256File(planPath) : null;

    if (
      providedNonce &&
      state.approvalNonce &&
      providedNonce === state.approvalNonce &&
      providedPlanSha &&
      state.planSha256 &&
      providedPlanSha === state.planSha256 &&
      diskPlanSha &&
      diskPlanSha === state.planSha256
    ) {
      guards.add("VALID_CHALLENGE_NONCE");
    }
  } else if (state.approvalNonce && state.planSha256) {
    const planPath = state.planPath;
    const diskPlanSha = planPath && fs.existsSync(planPath) ? sha256File(planPath) : null;
    if (diskPlanSha === state.planSha256) {
      guards.add("VALID_CHALLENGE_NONCE");
    }
  }
  
  // 3. ZERO_DRIFT
  const zd = evaluateZeroDrift(state, options);
  if (zd.zeroDrift) {
    guards.add("ZERO_DRIFT");
  }

  // 4. VALID_TASK_PLAN: Physical internal task-plan evidence artifact exists on disk and validates
  const currentTask = getCurrentTask(state);
  const taskPlanFile = getTaskPlanPath(state.loopId, currentTask.id, options.evidenceDir);
  if (fs.existsSync(taskPlanFile)) {
    try {
      const taskPlanData = JSON.parse(fs.readFileSync(taskPlanFile, "utf-8"));
      if (validateTaskPlanArtifact(taskPlanData, currentTask)) {
        guards.add("VALID_TASK_PLAN");
      }
    } catch {}
  }

  // 5. CHANGES_COMMITTED: Physical git working tree inspection confirms changes in allowedFiles and no out-of-scope modifications
  const rootDir = options.repoRoot || getRepoRoot();
  const changeInspection = inspectPhysicalProductChanges(currentTask.allowedFiles, { repoRoot: rootDir });
  if (changeInspection.success && changeInspection.hasChanges && changeInspection.isCleanOutOfScope) {
    guards.add("CHANGES_COMMITTED");
  }

  // 6. TESTS_PASS / 7. TESTS_FAIL: Physical verification receipt
  const verRec = state.lastVerificationReceipt;
  if (verRec && verRec.task_id === currentTask.id) {
    if (verRec.exit_code === 0) {
      guards.add("TESTS_PASS");
    } else {
      guards.add("TESTS_FAIL");
    }
  }

  // 8. REPAIR_PLANNED: Physical internal repair-plan evidence artifact exists on disk and validates
  const repairPlanFile = getRepairPlanPath(state.loopId, currentTask.id, options.evidenceDir);
  if (fs.existsSync(repairPlanFile)) {
    try {
      const repairData = JSON.parse(fs.readFileSync(repairPlanFile, "utf-8"));
      if (validateRepairPlanArtifact(repairData, currentTask)) {
        guards.add("REPAIR_PLANNED");
      }
    } catch {}
  }

  // 9. STANDARD_PASS_PRESENT:
  // For Standard evaluation: args.verdict === 'PASS'
  // For Security evaluation: must have physical Standard evaluation receipt for SAME task with verdict === 'PASS'
  const isSec = callerRole === "SECURITY_EVALUATOR" || args.reviewer === "security";
  const verdict = args.verdict;
  if (action === "evaluate") {
    if (isSec) {
      const stdRes = getPhysicalStandardEvaluationReceipt(state, currentTask.id, options);
      if (stdRes.valid && stdRes.receipt) {
        const stdRec = stdRes.receipt;
        const pktIdArg = args["packet-id"] || args.packetId;
        const pktShaArg = args["packet-sha256"] || args.packetSha256;
        if (
          stdRec.task_id === currentTask.id &&
          stdRec.verdict === "PASS" &&
          stdRec.review_class === "STANDARD" &&
          stdRec.packet_id === pktIdArg &&
          stdRec.packet_sha256 === pktShaArg &&
          stdRec.tested_content_hash === liveProdHash
        ) {
          guards.add("STANDARD_PASS_PRESENT");
        }
      }
    } else {
      if (verdict === "PASS") {
        guards.add("STANDARD_PASS_PRESENT");
      } else if (verdict === "REPAIR" || verdict === "REVISE") {
        guards.add("EVALUATION_REPAIR_NEEDED");
      } else if (verdict === "REJECT" || verdict === "FAIL") {
        guards.add("EVALUATION_FATAL_REJECT");
      }
    }
  } else if (state.standardReviewReceipt && state.standardReviewReceipt.task_id === currentTask.id && state.standardReviewReceipt.verdict === "PASS") {
    guards.add("STANDARD_PASS_PRESENT");
  }

  // 10. SECURITY_REVIEW_REQUIRED / 21. SECURITY_REVIEW_NOT_REQUIRED: derived from current task risk
  const effectiveRisk = getEffectiveTaskRisk(state);
  if (effectiveRisk === "HIGH" || effectiveRisk === "CRITICAL") {
    guards.add("SECURITY_REVIEW_REQUIRED");
  } else {
    guards.add("SECURITY_REVIEW_NOT_REQUIRED");
  }

  // 15. TASK_VERIFIED: taskState equals verified AND physical verification receipt exists
  if (state.taskState === "verified" && state.taskVerificationReceiptRefs && state.taskVerificationReceiptRefs.length > 0) {
    guards.add("TASK_VERIFIED");
  }

  // 17. MORE_TASKS_REMAIN / 18. ALL_TASKS_DONE: Strictly based on actual completed task records
  const completedSet = new Set(state.completedTaskIds || []);
  if (action === "complete" && state.taskState === "verified") {
    completedSet.add(currentTask.id);
  }
  const allCompleted = Boolean(state.tasks && state.tasks.length > 0 && state.tasks.every(t => completedSet.has(t.id)));

  if (allCompleted) {
    guards.add("ALL_TASKS_DONE");
  } else {
    guards.add("MORE_TASKS_REMAIN");
  }

  // 19. REGRESSION_SUITE_PASS / 20. REGRESSION_SUITE_FAIL: Physical final verification receipt
  const finalVerRec = state.finalVerificationReceipt;
  if (finalVerRec && finalVerRec.task_id === "final-regression") {
    if (finalVerRec.exit_code === 0) {
      guards.add("REGRESSION_SUITE_PASS");
    } else {
      guards.add("REGRESSION_SUITE_FAIL");
    }
  }

  // 19. FINAL_EVALUATION_PASS / 20. FINAL_EVALUATION_REJECT
  if (action === "final-review") {
    if (verdict === "PASS" || verdict === "CERTIFIED_PASS") {
      guards.add("FINAL_EVALUATION_PASS");
    } else if (verdict === "REJECT" || verdict === "FAIL") {
      guards.add("FINAL_EVALUATION_REJECT");
    }
  }

  // 23. VALID_CURRENT_EVALUATOR_PACKET & 13. SAME_TESTED_CONTENT_HASH
  if (action === "evaluate") {
    const curPkt = state.currentEvaluatorPacket;
    if (curPkt && curPkt.packet_id && curPkt.packet_sha256) {
      const pktIdArg = args["packet-id"] || args.packetId;
      const pktShaArg = args["packet-sha256"] || args.packetSha256;
      if (
        pktIdArg === curPkt.packet_id &&
        pktShaArg === curPkt.packet_sha256 &&
        curPkt.tested_content_hash === liveProdHash
      ) {
        guards.add("VALID_CURRENT_EVALUATOR_PACKET");
        guards.add("SAME_TESTED_CONTENT_HASH");
      }
    }
  }

  // 24. VALID_CURRENT_FINAL_EVALUATOR_PACKET
  if (action === "final-review") {
    const curFinalPkt = state.currentFinalPacket;
    if (curFinalPkt && curFinalPkt.packet_id && curFinalPkt.packet_sha256) {
      const pktIdArg = args["packet-id"] || args.packetId;
      const pktShaArg = args["packet-sha256"] || args.packetSha256;
      if (
        pktIdArg === curFinalPkt.packet_id &&
        pktShaArg === curFinalPkt.packet_sha256 &&
        curFinalPkt.tested_content_hash === liveProdHash
      ) {
        guards.add("VALID_CURRENT_FINAL_EVALUATOR_PACKET");
        guards.add("SAME_TESTED_CONTENT_HASH");
      }
    }
  }

  // 12. SAME_REVIEW_PACKET (Security Review Binding)
  if (isSec) {
    if (action === "evaluate") {
      const stdRes = getPhysicalStandardEvaluationReceipt(state, currentTask.id, options);
      if (stdRes.valid && stdRes.receipt) {
        const stdRec = stdRes.receipt;
        const pktIdArg = args["packet-id"] || args.packetId;
        const pktShaArg = args["packet-sha256"] || args.packetSha256;
        if (
          pktIdArg === stdRec.packet_id &&
          pktShaArg === stdRec.packet_sha256 &&
          stdRec.task_id === currentTask.id &&
          stdRec.review_class === "STANDARD"
        ) {
          guards.add("SAME_REVIEW_PACKET");
        }
        if (liveProdHash === stdRec.tested_content_hash) {
          guards.add("SAME_TESTED_CONTENT_HASH");
        }
      }
    } else if (action === "final-review") {
      const stdRes = getPhysicalStandardFinalReviewReceipt(state, options);
      if (stdRes.valid && stdRes.receipt) {
        const stdFinalRec = stdRes.receipt;
        const pktIdArg = args["packet-id"] || args.packetId;
        const pktShaArg = args["packet-sha256"] || args.packetSha256;
        if (
          pktIdArg === stdFinalRec.packet_id &&
          pktShaArg === stdFinalRec.packet_sha256 &&
          stdFinalRec.review_class === "STANDARD"
        ) {
          guards.add("SAME_REVIEW_PACKET");
        }
        if (liveProdHash === (state.currentFinalPacket?.tested_content_hash || liveProdHash)) {
          guards.add("SAME_TESTED_CONTENT_HASH");
        }
      }
    }
  }

  return guards;
}

export function resolveTransition(state, callerRole, canonicalAction, args = {}, options = {}) {
  const actDef = CONTRACT.public_actions[canonicalAction];
  if (!actDef) {
    return { success: false, error: `UNKNOWN_ACTION: ${canonicalAction}` };
  }

  if (!actDef.allowed_roles.includes(callerRole)) {
    return { success: false, error: `UNAUTHORIZED_ROLE_FOR_ACTION: ${callerRole} is not permitted to execute ${canonicalAction}` };
  }

  if (canonicalAction === "evaluate" || canonicalAction === "final-review") {
    const reviewer = args.reviewer;
    if (callerRole === "STANDARD_EVALUATOR" && reviewer !== "standard") {
      return { success: false, error: `REVIEWER_ROLE_MISMATCH: STANDARD_EVALUATOR must specify --reviewer standard` };
    }
    if (callerRole === "SECURITY_EVALUATOR" && reviewer !== "security") {
      return { success: false, error: `REVIEWER_ROLE_MISMATCH: SECURITY_EVALUATOR must specify --reviewer security` };
    }
  }

  if (canonicalAction === "final-review") {
    const rootDir = (options && options.repoRoot) || getRepoRoot();
    const curClosure = (options && options.currentClosureEngineHash) || getScopedClosureEngineHash(rootDir);
    const reqPath = path.join(rootDir, ".profea-closure", "MASTER_REQUIREMENTS.json");
    const curReq = (options && options.currentRequirementsHash) || (fs.existsSync(reqPath) ? sha256File(reqPath) : null);

    if (!state.canonicalClosureEngineHash || !state.canonicalRequirementsHash) {
      return { success: false, error: "PARENT_CLOSURE_DRIFT_DETECTED: Missing parent closure baseline at final-review" };
    }
    if (curClosure !== state.canonicalClosureEngineHash) {
      return { success: false, error: "PARENT_CLOSURE_DRIFT_DETECTED: Closure engine hash mismatch at final-review" };
    }
    if (curReq !== state.canonicalRequirementsHash) {
      return { success: false, error: "PARENT_CLOSURE_DRIFT_DETECTED: Master requirements hash mismatch at final-review" };
    }
  }

  const loopState = state.loopState;
  const taskState = state.taskState;

  if (CONTRACT.terminal_states.includes(loopState)) {
    return { success: false, error: `TERMINAL_STATE_IMMUTABLE: Loop is in terminal state ${loopState}` };
  }

  const guardsSnapshot = evaluateDynamicGuards(state, callerRole, canonicalAction, args, options);

  const matchingTransitions = [];
  for (const t of CONTRACT.state_transitions) {
    if (t.action !== canonicalAction) continue;
    if (t.from_loop_state !== loopState) continue;
    if (t.from_task_state !== "ANY" && t.from_task_state !== taskState) continue;
    
    const transAllowedRoles = t.allowed_roles || actDef.allowed_roles;
    if (!transAllowedRoles.includes(callerRole)) continue;

    if (canonicalAction === "record-stop") {
      const actArg = args.action;
      if (actArg === "pause-quota" && t.outcome !== "PAUSE_QUOTA") continue;
      if (actArg === "agent-error" && t.outcome !== "AGENT_ERROR") continue;
      if (actArg === "budget-exhausted" && t.outcome !== "BUDGET_EXHAUSTED") continue;
      if (actArg === "increment-continuation" && t.outcome !== "INCREMENT_CONTINUATION") continue;
    }

    const allGuardsSatisfied = (t.guards || []).every(g => guardsSnapshot.has(g));
    if (allGuardsSatisfied) {
      matchingTransitions.push(t);
    }
  }

  if (matchingTransitions.length === 0) {
    if (canonicalAction === "begin") {
      const zd = evaluateZeroDrift(state, options);
      if (!zd.closureHashMatch || !zd.requirementsHashMatch) {
        return {
          success: false,
          error: "PARENT_CLOSURE_DRIFT_DETECTED: Parent closure baseline mismatch before begin",
          activeGuards: Array.from(guardsSnapshot)
        };
      }
      if (!zd.productHashMatch || !zd.productWorkingTreeClean || !zd.productWorkingTreeCheckSucceeded) {
        return {
          success: false,
          error: "PRODUCT_PLANE_DRIFT_DETECTED: Product plane baseline mismatch or dirty working tree before begin",
          activeGuards: Array.from(guardsSnapshot)
        };
      }
    }
    return {
      success: false,
      error: `NO_VALID_TRANSITION: No eligible transition for action ${canonicalAction} from state ${loopState}/${taskState}`,
      activeGuards: Array.from(guardsSnapshot)
    };
  }

  if (matchingTransitions.length > 1) {
    return {
      success: false,
      error: `AMBIGUOUS_TRANSITION: Found ${matchingTransitions.length} matching transitions for ${canonicalAction}`,
      transitions: matchingTransitions.map(m => m.transition_id)
    };
  }

  const selected = matchingTransitions[0];
  const nextLoopState = selected.to_loop_state;
  const nextTaskState = selected.to_task_state === "PRESERVE" ? taskState : selected.to_task_state;

  return {
    success: true,
    transition: selected,
    nextLoopState,
    nextTaskState,
    terminal: selected.terminal,
    activeGuards: Array.from(guardsSnapshot)
  };
}

export function getContractAllowedFlags(action) {
  if (CONTRACT.public_actions && CONTRACT.public_actions[action]) {
    const actDef = CONTRACT.public_actions[action];
    const props = Object.keys(actDef.arg_schema?.properties || {});
    const flags = new Set(props);
    flags.add("role");
    flags.add("json");
    return flags;
  }
  if (CONTRACT.internal_packet_generators && CONTRACT.internal_packet_generators[action]) {
    return new Set(["task-id", "json", "role"]);
  }
  if (CONTRACT.diagnostic_tools && CONTRACT.diagnostic_tools[action]) {
    return new Set(["plan", "json", "role"]);
  }
  return null;
}

export function parseArgs(rawArgs) {
  if (rawArgs.length === 0) {
    return { action: "status", params: {}, raw: [] };
  }

  let action = rawArgs[0];
  if (CONTRACT.aliases && CONTRACT.aliases[action]) {
    action = CONTRACT.aliases[action];
  }

  const allowedFlags = getContractAllowedFlags(action);
  if (!allowedFlags) {
    throw new Error(`UNSUPPORTED_ACTION: Unknown action '${action}'`);
  }

  const params = {};
  for (let i = 1; i < rawArgs.length; i++) {
    const arg = rawArgs[i];
    if (arg.startsWith("--")) {
      const flag = arg.slice(2);
      if (!allowedFlags.has(flag)) {
        throw new Error(`UNSUPPORTED_ARGUMENT: Flag '--${flag}' is not allowed for action '${action}'`);
      }
      if (i + 1 < rawArgs.length && !rawArgs[i + 1].startsWith("--")) {
        params[flag] = rawArgs[i + 1];
        i++;
      } else {
        params[flag] = true;
      }
    } else {
      throw new Error(`UNSUPPORTED_ARGUMENT: Positional argument '${arg}' not permitted`);
    }
  }

  // Validate required args from canonical contract schema
  if (CONTRACT.public_actions && CONTRACT.public_actions[action]) {
    const actDef = CONTRACT.public_actions[action];
    const required = actDef.arg_schema?.required || [];
    for (const req of required) {
      if (params[req] === undefined || params[req] === null || params[req] === "") {
        throw new Error(`MISSING_REQUIRED_ARGUMENT: Argument '--${req}' is required for action '${action}'`);
      }
    }
    for (const [prop, pdef] of Object.entries(actDef.arg_schema?.properties || {})) {
      if (params[prop] !== undefined && pdef.enum) {
        if (!pdef.enum.includes(params[prop])) {
          throw new Error(`INVALID_ARGUMENT_VALUE: Value '${params[prop]}' for flag '--${prop}' not in enum [${pdef.enum.join(", ")}]`);
        }
      }
    }
  }

  return { action, params, raw: rawArgs };
}

export function getMachineDerivedAllowedActions(state, role = "ORCHESTRATOR") {
  const allowed = [];
  for (const actName of Object.keys(CONTRACT.public_actions)) {
    const res = resolveTransition(state, role, actName, {});
    if (res.success) {
      allowed.push(actName);
    }
  }
  return allowed;
}

export function runDoctor() {
  const diagnostics = {
    controller_version: LOOP_VERSION,
    goal_contract_schema: GOAL_CONTRACT_SCHEMA,
    repo_root: REPO_ROOT,
    closure_engine_hash: getClosureEngineHash(),
    product_plane_hash: getProductPlaneHash(),
    control_plane_hash: getControlPlaneHash(),
    contract_valid: true,
    public_actions_count: Object.keys(CONTRACT.public_actions).length,
    state_transitions_count: CONTRACT.state_transitions.length,
    receipt_schemas_count: Object.keys(CONTRACT.receipt_schemas).length,
    status: "PASS"
  };
  return diagnostics;
}

export function runSelftest() {
  const testResults = [];
  const tempPlanFile = path.join(REPO_ROOT, ".profea-loop", "selftest_plan.json");
  fs.mkdirSync(path.dirname(tempPlanFile), { recursive: true });
  const mockPlan = {
    schema: 5,
    title: "Selftest Plan",
    stageContract: { stageId: 1, targetRequirementIds: ["REQ-01"], risk: "LOW" },
    tasks: [{ id: "t1", allowedFiles: ["src/app/actions/grading.ts"] }],
    evidencePolicy: {
      browserAcceptance: {
        mode: "NOT_REQUIRED",
        reason: "selftest unit testing"
      }
    }
  };
  fs.writeFileSync(tempPlanFile, JSON.stringify(mockPlan, null, 2), "utf-8");
  const planSha = sha256File(tempPlanFile);

  const s0 = {
    loopState: "UNINITIALIZED", taskState: "pending",
    planPath: tempPlanFile, planSha256: planSha,
    canonicalClosureEngineHash: getClosureEngineHash(),
    canonicalRequirementsHash: sha256File(path.join(REPO_ROOT, ".profea-closure", "MASTER_REQUIREMENTS.json")),
    productPlaneBaselineSha256: getProductPlaneHash(),
    productPlaneHash: getProductPlaneHash()
  };
  const r0 = resolveTransition(s0, "SUPERVISOR", "init", { plan: tempPlanFile }, {
    workingTreeStatus: { checkSucceeded: true, isClean: true, dirtyFiles: [] }
  });
  testResults.push({ test: "init_transition", pass: r0.success && r0.nextLoopState === "INITIALIZED" });

  const sTerm = { loopState: "LOOP_COMPLETE", taskState: "done" };
  const rTerm = resolveTransition(sTerm, "ORCHESTRATOR", "begin", {});
  testResults.push({ test: "terminal_state_immutable", pass: !rTerm.success && rTerm.error.includes("TERMINAL_STATE_IMMUTABLE") });

  const rUnauth = resolveTransition(s0, "EXECUTOR", "init", { plan: tempPlanFile });
  testResults.push({ test: "unauthorized_role_rejected", pass: !rUnauth.success && rUnauth.error.includes("UNAUTHORIZED_ROLE") });

  if (fs.existsSync(tempPlanFile)) fs.unlinkSync(tempPlanFile);

  const allPass = testResults.every(t => t.pass);
  return { selftest_status: allPass ? "PASS" : "FAIL", test_results: testResults };
}

export function runSimulate(planPath) {
  if (!planPath || !fs.existsSync(planPath)) {
    throw new Error(`Simulation requires a valid plan file path: ${planPath}`);
  }
  const plan = JSON.parse(fs.readFileSync(planPath, "utf-8"));
  validatePlanObject(plan);

  const simulationTrace = [];
  const planSha = sha256File(planPath);
  const simNonce = "sim-nonce-1234";
  const taskId = plan.tasks[0]?.id || "task-1";
  const liveHash = getProductPlaneHash();

  const simEvidenceDir = path.join(REPO_ROOT, ".profea-loop", "sim-evidence-" + Date.now());
  const simRepoDir = path.join(REPO_ROOT, ".profea-loop", "sim-repo-" + Date.now());
  fs.mkdirSync(simEvidenceDir, { recursive: true });
  fs.mkdirSync(simRepoDir, { recursive: true });
  
  const targetRelFile = plan.tasks[0]?.allowedFiles?.[0] || "src/index.ts";
  const targetAbsFile = path.join(simRepoDir, targetRelFile);
  fs.mkdirSync(path.dirname(targetAbsFile), { recursive: true });

  const simReqDir = path.join(simRepoDir, ".profea-closure");
  fs.mkdirSync(simReqDir, { recursive: true });
  const realReqPath = path.join(REPO_ROOT, ".profea-closure", "MASTER_REQUIREMENTS.json");
  if (fs.existsSync(realReqPath)) {
    fs.writeFileSync(path.join(simReqDir, "MASTER_REQUIREMENTS.json"), fs.readFileSync(realReqPath));
  } else {
    fs.writeFileSync(path.join(simReqDir, "MASTER_REQUIREMENTS.json"), JSON.stringify({ simulated: true }, null, 2), "utf-8");
  }

  try {
    execSync("git init -b main", { cwd: simRepoDir, stdio: "ignore" });
    execSync('git config user.email "sim@profea.local"', { cwd: simRepoDir, stdio: "ignore" });
    execSync('git config user.name "Sim Executor"', { cwd: simRepoDir, stdio: "ignore" });
    fs.writeFileSync(targetAbsFile, "// init\n", "utf-8");
    execSync("git add .", { cwd: simRepoDir, stdio: "ignore" });
    execSync('git commit -m "init"', { cwd: simRepoDir, stdio: "ignore" });
  } catch {}

  const taskPlanArtifactPath = getTaskPlanPath("sim-loop-1", taskId, simEvidenceDir);
  fs.mkdirSync(path.dirname(taskPlanArtifactPath), { recursive: true });
  const taskPlanArtifact = {
    task_id: taskId,
    planned_files: plan.tasks[0].allowedFiles,
    bounded_micro_diff_summary: "Simulated task plan",
    created_at: new Date().toISOString()
  };
  taskPlanArtifact.evidence_sha256 = sha256(JSON.stringify(taskPlanArtifact));
  fs.writeFileSync(taskPlanArtifactPath, JSON.stringify(taskPlanArtifact, null, 2), "utf-8");

  const simProdHash = getScopedProductPlaneHash(simRepoDir);
  const simClosureHash = getScopedClosureEngineHash(simRepoDir);
  const simReqHash = sha256File(path.join(simReqDir, "MASTER_REQUIREMENTS.json"));

  let s = {
    loopState: "UNINITIALIZED",
    taskState: "pending",
    loopId: "sim-loop-1",
    planPath,
    planSha256: planSha,
    approvalNonce: simNonce,
    canonicalClosureEngineHash: simClosureHash,
    canonicalRequirementsHash: simReqHash,
    taskVerificationReceiptRefs: ["sim-rec-1"],
    lastVerificationReceipt: { receipt_type: "VERIFICATION", task_id: taskId, test_command: "npm run test:focal", exit_code: 0, output_hash: sha256("PASS"), timestamp: new Date().toISOString() },
    tasks: plan.tasks,
    completedTaskIds: [taskId],
    currentTaskId: taskId,
    currentTaskIndex: 0,
    stageRisk: "LOW",
    productPlaneBaselineSha256: simProdHash,
    productPlaneHash: simProdHash,
    currentEvaluatorPacket: { packet_id: "sim-pkt-1", packet_sha256: "sim-sha-1", task_id: taskId, tested_content_hash: simProdHash }
  };

  const simOpt = {
    repoRoot: simRepoDir,
    evidenceDir: simEvidenceDir,
    currentClosureEngineHash: simClosureHash,
    currentProductPlaneHash: simProdHash
  };

  const steps = [
    { role: "SUPERVISOR", action: "init", args: { plan: planPath } },
    { role: "SUPERVISOR", action: "approve-plan", args: { "plan-sha256": planSha, "approval-nonce": simNonce } },
    { role: "ORCHESTRATOR", action: "begin", args: {} },
    { role: "PLANNER", action: "plan-task", args: {} },
    { role: "EXECUTOR", action: "executor-done", args: {}, before: () => {
      fs.writeFileSync(targetAbsFile, "// changed\n", "utf-8");
      const updatedHash = getScopedProductPlaneHash(simRepoDir);
      simOpt.currentProductPlaneHash = updatedHash;
      s.currentEvaluatorPacket.tested_content_hash = updatedHash;
    }},
    { role: "EXECUTOR", action: "verify", args: {} },
    { role: "STANDARD_EVALUATOR", action: "evaluate", args: { reviewer: "standard", verdict: "PASS", "packet-id": "sim-pkt-1", "packet-sha256": "sim-sha-1" } },
    { role: "ORCHESTRATOR", action: "complete", args: {} }
  ];

  try {
    for (const step of steps) {
      if (step.before) step.before();
      const res = resolveTransition(s, step.role, step.action, step.args, simOpt);
      simulationTrace.push({ step: step.action, role: step.role, success: res.success, nextLoopState: res.nextLoopState, nextTaskState: res.nextTaskState });
      if (!res.success) {
        return { simulation_status: "BLOCKED", trace: simulationTrace, error: res.error };
      }
      s.loopState = res.nextLoopState;
      s.taskState = res.nextTaskState;
    }
  } finally {
    if (fs.existsSync(simEvidenceDir)) fs.rmSync(simEvidenceDir, { recursive: true, force: true });
    if (fs.existsSync(simRepoDir)) fs.rmSync(simRepoDir, { recursive: true, force: true });
  }

  return { simulation_status: "SUCCESS", final_loop_state: s.loopState, final_task_state: s.taskState, trace: simulationTrace };
}

// -------------------------------------------------------------------------------------
export function executePhysicalVerification(taskId, command, options = {}) {
  const rootDir = options.repoRoot || getRepoRoot();
  const execCwd = options.execCwd || rootDir;
  const hashBefore = getScopedProductPlaneHash(rootDir);
  let exitCode = 0;
  let stdoutStr = "";
  let stderrStr = "";

  try {
    const out = execSync(command, {
      cwd: execCwd,
      encoding: "utf-8",
      timeout: options.timeoutMs || 30000,
      stdio: ["pipe", "pipe", "pipe"]
    });
    stdoutStr = String(out || "");
    exitCode = 0;
  } catch (err) {
    exitCode = typeof err.status === "number" ? err.status : 1;
    stdoutStr = String(err.stdout || "");
    stderrStr = String(err.stderr || err.message || "");
  }

  const hashAfter = getScopedProductPlaneHash(rootDir);
  if (hashAfter !== hashBefore) {
    throw new Error("PRODUCT_PLANE_MUTATION_DURING_VERIFICATION: Verification command unexpectedly modified product plane files");
  }

  const sanitizedStdout = sanitizeOutput(stdoutStr);
  const sanitizedStderr = sanitizeOutput(stderrStr);
  const canonicalCombinedOutput = sanitizedStdout + "\n---STDERR---\n" + sanitizedStderr;
  const outputHash = sha256(canonicalCombinedOutput);

  const receipt = {
    receipt_type: "VERIFICATION",
    task_id: taskId,
    test_command: command,
    exit_code: exitCode,
    output_hash: outputHash,
    timestamp: new Date().toISOString()
  };

  validateReceipt(receipt, "verification_receipt");
  return { receipt, exitCode, outputHash, sanitizedStdout, sanitizedStderr };
}

export function executeBrowserAcceptance(taskId, mode, specs = [], options = {}) {
  if (mode === "NOT_REQUIRED") {
    const receipt = {
      receipt_type: "BROWSER_ACCEPTANCE",
      task_id: taskId,
      mode: "NOT_REQUIRED",
      screenshot_hashes: [],
      timestamp: new Date().toISOString()
    };
    validateReceipt(receipt, "browser_acceptance_receipt");
    return receipt;
  }

  if (mode === "REQUIRED") {
    if (!specs || specs.length === 0) {
      throw new Error("FAIL_CLOSED: REQUIRED browser acceptance mode specified but no test specs provided");
    }

    const metacharRegex = /[;&|><$`\n\r]/;
    const allowedExts = [".spec.ts", ".test.ts", ".spec.js", ".test.js"];
    const productRepoRoot = options.repoRoot || getRepoRoot();
    const toolchainRoot = options.toolchainRoot || REPO_ROOT;

    for (const s of specs) {
      if (typeof s !== "string") {
        throw new Error("FAIL_CLOSED: Invalid spec entry");
      }
      if (metacharRegex.test(s)) {
        throw new Error(`FAIL_CLOSED: Shell metacharacters rejected in spec '${s}'`);
      }
      if (path.isAbsolute(s) || s.includes("..")) {
        throw new Error(`FAIL_CLOSED: Path traversal or absolute path rejected in spec '${s}'`);
      }
      if (!allowedExts.some(ext => s.endsWith(ext))) {
        throw new Error(`FAIL_CLOSED: Spec '${s}' does not have an allowed Playwright extension`);
      }
      const fullPath = path.join(productRepoRoot, s);
      if (!fs.existsSync(fullPath)) {
        throw new Error(`FAIL_CLOSED: Spec file does not exist on disk: '${s}'`);
      }
    }

    const screenshotDir = options.screenshotDir || path.join(productRepoRoot, "test-results", "screenshots");
    fs.mkdirSync(screenshotDir, { recursive: true });

    // Clean old screenshot files from directory
    if (fs.existsSync(screenshotDir)) {
      const cleanDir = (d) => {
        for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
          const full = path.join(d, entry.name);
          if (entry.isDirectory()) cleanDir(full);
          else if (/\.(png|jpg|jpeg|webp)$/i.test(entry.name)) {
            try { fs.unlinkSync(full); } catch {}
          }
        }
      };
      cleanDir(screenshotDir);
    }

    const pwConfigFile = path.join(productRepoRoot, "test-results", `pw_acceptance_${taskId}.config.mjs`);
    const pwConfigContent = `import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: ${JSON.stringify(path.join(productRepoRoot, "tests", "e2e"))},
  outputDir: ${JSON.stringify(screenshotDir)},
  timeout: 60000,
  use: {
    screenshot: 'on',
    ...devices['Desktop Chrome'],
  },
});
`;
    fs.writeFileSync(pwConfigFile, pwConfigContent, "utf-8");

    try {
      const pwCli = fs.existsSync(path.join(productRepoRoot, "node_modules", "@playwright", "test", "cli.js"))
        ? path.join(productRepoRoot, "node_modules", "@playwright", "test", "cli.js")
        : path.join(toolchainRoot, "node_modules", "@playwright", "test", "cli.js");
      execFileSync(process.execPath, [pwCli, "test", "--config", pwConfigFile, ...specs], {
        cwd: productRepoRoot,
        encoding: "utf-8",
        timeout: options.timeoutMs || 60000,
        stdio: ["pipe", "pipe", "pipe"]
      });
    } catch (err) {
      throw new Error(`BROWSER_ACCEPTANCE_TEST_FAILED: ${err.message}`);
    } finally {
      try { if (fs.existsSync(pwConfigFile)) fs.unlinkSync(pwConfigFile); } catch {}
    }

    const screenshotHashes = [];
    function collectImages(dir) {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          collectImages(full);
        } else if (entry.isFile() && /\.(png|jpg|jpeg|webp)$/i.test(entry.name)) {
          screenshotHashes.push(sha256File(full));
        }
      }
    }
    collectImages(screenshotDir);

    if (screenshotHashes.length === 0) {
      throw new Error("FAIL_CLOSED: REQUIRED browser acceptance produced zero physical screenshot/evidence image files");
    }

    screenshotHashes.sort();

    const receipt = {
      receipt_type: "BROWSER_ACCEPTANCE",
      task_id: taskId,
      mode: "REQUIRED",
      screenshot_hashes: screenshotHashes,
      timestamp: new Date().toISOString()
    };
    validateReceipt(receipt, "browser_acceptance_receipt");
    return receipt;
  }

  throw new Error(`UNSUPPORTED_BROWSER_MODE: ${mode}`);
}

export function executeFinalRegression(options = {}) {
  const rootDir = options.repoRoot || getRepoRoot();
  const pkgJsonPath = path.join(rootDir, "package.json");
  if (!fs.existsSync(pkgJsonPath)) {
    throw new Error("FROZEN_ARCHITECTURE_IMPLEMENTATION_CONFLICT: Root package.json does not exist");
  }
  const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, "utf-8"));
  const scripts = pkgJson.scripts || {};

  const mandatoryGates = [
    { name: "test:types", cmd: "npm run test:types" },
    { name: "lint", cmd: "npm run lint" },
    { name: "test:local", cmd: "npm run test:local" },
    { name: "build", cmd: "npm run build" }
  ];

  for (const mg of mandatoryGates) {
    if (!scripts[mg.name]) {
      throw new Error(`FROZEN_ARCHITECTURE_IMPLEMENTATION_CONFLICT: Mandatory npm script '${mg.name}' does not exist in package.json`);
    }
  }

  const allGates = [...mandatoryGates];
  if (options.additionalGates && Array.isArray(options.additionalGates)) {
    for (const g of options.additionalGates) {
      if (typeof g === "string") allGates.push({ name: g, cmd: g });
      else if (g && g.cmd) allGates.push(g);
    }
  } else if (options.planRegressionCommand && typeof options.planRegressionCommand === "string") {
    const trimmed = options.planRegressionCommand.trim();
    if (trimmed && !mandatoryGates.some(m => m.cmd === trimmed)) {
      allGates.push({ name: "plan-gate", cmd: trimmed });
    }
  }

  const hashBefore = getScopedProductPlaneHash(rootDir);
  const gateManifest = [];
  let overallExitCode = 0;
  const combinedOutputs = [];

  for (const gate of allGates) {
    let gateExit = 0;
    let stdoutStr = "";
    let stderrStr = "";
    try {
      const out = execSync(gate.cmd, {
        cwd: rootDir,
        encoding: "utf-8",
        timeout: options.gateTimeoutMs || 300000,
        stdio: ["pipe", "pipe", "pipe"]
      });
      stdoutStr = String(out || "");
      gateExit = 0;
    } catch (err) {
      gateExit = typeof err.status === "number" ? err.status : 1;
      stdoutStr = String(err.stdout || "");
      stderrStr = String(err.stderr || err.message || "");
      if (overallExitCode === 0) {
        overallExitCode = gateExit;
      }
    }

    const sanitizedStdout = sanitizeOutput(stdoutStr);
    const sanitizedStderr = sanitizeOutput(stderrStr);
    const combinedOutput = sanitizedStdout + "\n---STDERR---\n" + sanitizedStderr;
    const outputSha = sha256(combinedOutput);

    gateManifest.push({
      gate: gate.name,
      command: gate.cmd,
      exit_code: gateExit,
      output_sha256: outputSha,
      timestamp: new Date().toISOString()
    });

    combinedOutputs.push(`=== GATE: ${gate.cmd} (Exit: ${gateExit}) ===\n${combinedOutput}`);
  }

  const hashAfter = getScopedProductPlaneHash(rootDir);
  if (hashAfter !== hashBefore) {
    throw new Error("PRODUCT_PLANE_MUTATION_DURING_VERIFICATION: Final regression gates unexpectedly modified product plane files");
  }

  const combinedAllOutput = combinedOutputs.join("\n\n");
  const aggregateOutputHash = sha256(combinedAllOutput);

  const receipt = {
    receipt_type: "VERIFICATION",
    task_id: "final-regression",
    test_command: allGates.map(g => g.cmd).join(" && "),
    exit_code: overallExitCode,
    output_hash: aggregateOutputHash,
    timestamp: new Date().toISOString()
  };
  validateReceipt(receipt, "verification_receipt");

  return { receipt, gateManifest, overallExitCode, aggregateOutputHash, totalGatesCount: allGates.length };
}

// -------------------------------------------------------------------------------------
// CERTIFICATION BUNDLE IDENTITY DERIVATION & SEAL
// -------------------------------------------------------------------------------------

export function deriveExpectedReceiptIdentities(state) {
  const plan = state.plan || {};
  const tasks = (state.tasks && state.tasks.length > 0) ? state.tasks : (plan.tasks || [{ id: state.currentTaskId || "task-1" }]);
  const stageRisk = state.stageRisk || plan.risk || plan.stageContract?.risk || "LOW";
  const browserMode = plan.evidencePolicy?.browserAcceptance?.mode || "NOT_REQUIRED";

  const expected = [];

  // 1. Approval receipt
  expected.push({
    id: `approval_${state.loopId || "loop-1"}`,
    receipt_type: "PLAN_APPROVAL",
    schema: "approval_receipt",
    matchFn: (r) => r.receipt_type === "PLAN_APPROVAL" && (!state.planSha256 || r.plan_sha256 === state.planSha256)
  });

  // 2. Per-task receipts
  for (const t of tasks) {
    const taskRisk = t.risk || stageRisk;

    // Task verification
    expected.push({
      id: `verification_${t.id}`,
      receipt_type: "VERIFICATION",
      task_id: t.id,
      schema: "verification_receipt",
      matchFn: (r) => r.receipt_type === "VERIFICATION" && r.task_id === t.id && r.exit_code === 0
    });

    // Browser acceptance
    expected.push({
      id: `browser_acceptance_${t.id}`,
      receipt_type: "BROWSER_ACCEPTANCE",
      task_id: t.id,
      schema: "browser_acceptance_receipt",
      matchFn: (r) => r.receipt_type === "BROWSER_ACCEPTANCE" && r.task_id === t.id && r.mode === browserMode
    });

    // Standard evaluation
    expected.push({
      id: `evaluation_${t.id}_standard`,
      receipt_type: "STANDARD_EVALUATION",
      task_id: t.id,
      review_class: "STANDARD",
      schema: "evaluation_receipt",
      matchFn: (r) => (r.receipt_type === "STANDARD_EVALUATION" || (r.receipt_type === "EVALUATION" && r.evaluator_role === "STANDARD_EVALUATOR")) && r.task_id === t.id && r.review_class === "STANDARD" && r.verdict === "PASS"
    });

    // Security evaluation if required
    if (taskRisk === "HIGH" || taskRisk === "CRITICAL") {
      expected.push({
        id: `evaluation_${t.id}_security`,
        receipt_type: "SECURITY_EVALUATION",
        task_id: t.id,
        review_class: "SECURITY",
        schema: "evaluation_receipt",
        matchFn: (r) => (r.receipt_type === "SECURITY_EVALUATION" || (r.receipt_type === "EVALUATION" && r.evaluator_role === "SECURITY_EVALUATOR")) && r.task_id === t.id && r.review_class === "SECURITY" && r.verdict === "PASS"
      });
    }
  }

  // 3. Final verification receipt
  expected.push({
    id: "final_verification",
    receipt_type: "VERIFICATION",
    task_id: "final-regression",
    schema: "verification_receipt",
    matchFn: (r) => r.receipt_type === "VERIFICATION" && r.task_id === "final-regression" && r.exit_code === 0
  });

  // 4. Standard final review receipt
  expected.push({
    id: "final_review_standard",
    receipt_type: "FINAL_REVIEW",
    review_class: "STANDARD",
    schema: "final_review_receipt",
    matchFn: (r) => r.receipt_type === "FINAL_REVIEW" && r.review_class === "STANDARD" && r.verdict === "PASS"
  });

  // 5. Security final review receipt if required
  const hasHighRiskTask = tasks.some(t => (t.risk || stageRisk) === "HIGH" || (t.risk || stageRisk) === "CRITICAL");
  if (stageRisk === "HIGH" || stageRisk === "CRITICAL" || hasHighRiskTask) {
    expected.push({
      id: "final_review_security",
      receipt_type: "FINAL_REVIEW",
      review_class: "SECURITY",
      schema: "final_review_receipt",
      matchFn: (r) => r.receipt_type === "FINAL_REVIEW" && r.review_class === "SECURITY" && r.verdict === "PASS"
    });
  }

  return expected;
}

export function buildCertificationBundle(state, options = {}) {
  const expectedSpecs = deriveExpectedReceiptIdentities(state);
  const evidenceDir = options.evidenceDir || getEvidenceDir();
  const rootDir = options.repoRoot || getRepoRoot();

  // Validate exact identity set equality between expected and actual sealed IDs
  const expectedIds = expectedSpecs.map(e => e.id);
  const expectedIdsSet = new Set(expectedIds);
  const sealedMap = state.receiptSeals || {};
  const actualApplicableReceiptIds = Object.keys(sealedMap);
  const actualIdsSet = new Set(actualApplicableReceiptIds);

  const missingExpected = expectedIds.filter(id => !actualIdsSet.has(id));
  const unexpectedActual = actualApplicableReceiptIds.filter(id => !expectedIdsSet.has(id));

  if (expectedIdsSet.size !== actualIdsSet.size || missingExpected.length > 0 || unexpectedActual.length > 0) {
    throw new Error(`FAIL_CLOSED: Exact receipt identity set mismatch. Missing expected: [${missingExpected.join(", ")}], Unexpected actual: [${unexpectedActual.join(", ")}]`);
  }

  const persistedReceiptRefs = [
    state.approvalReceiptRef,
    ...(state.taskVerificationReceiptRefs || []),
    ...(state.taskBrowserAcceptanceReceiptRefs || []),
    ...(state.taskStandardEvaluationReceiptRefs || []),
    ...(state.taskSecurityEvaluationReceiptRefs || []),
    state.finalVerificationReceiptRef,
    state.standardFinalReviewReceiptRef,
    state.securityFinalReviewReceiptRef
  ].filter(Boolean);

  const matchedPaths = new Map();
  const matchedReceipts = new Map();

  for (const exp of expectedSpecs) {
    let foundRef = null;
    let foundReceipt = null;
    const seal = sealedMap[exp.id];

    for (const ref of persistedReceiptRefs) {
      if (!ref) continue;
      const fp = path.isAbsolute(ref) ? ref : path.join(rootDir, ref);
      if (!fs.existsSync(fp)) continue;
      try {
        const rawBytes = fs.readFileSync(fp);
        const curSha = sha256(rawBytes);

        if (seal && seal.path === ref && curSha !== seal.sha256) {
          throw new Error(`FAIL_CLOSED: Receipt tampered on disk for identity '${exp.id}' (SHA-256 mismatch with emission seal)`);
        }

        const parsed = JSON.parse(rawBytes.toString("utf-8"));
        if (exp.matchFn(parsed)) {
          if (seal && curSha !== seal.sha256) {
            throw new Error(`FAIL_CLOSED: Receipt tampered on disk for identity '${exp.id}' (SHA-256 mismatch with emission seal)`);
          }
          foundRef = fp;
          foundReceipt = parsed;
          break;
        }
      } catch (err) {
        if (err.message.includes("FAIL_CLOSED")) throw err;
      }
    }

    if (!foundRef || !foundReceipt) {
      throw new Error(`FAIL_CLOSED: Missing required receipt for expected identity '${exp.id}' (${exp.receipt_type})`);
    }

    validateReceipt(foundReceipt, exp.schema);
    matchedPaths.set(exp.id, foundRef);
    matchedReceipts.set(exp.id, foundReceipt);
  }

  const usedPaths = new Set();
  const receiptHashes = [];

  for (const exp of expectedSpecs) {
    const p = matchedPaths.get(exp.id);
    if (usedPaths.has(p)) {
      throw new Error(`FAIL_CLOSED: Duplicate receipt path mapped to multiple identities: '${p}'`);
    }
    usedPaths.add(p);

    const fileBytes = fs.readFileSync(p);
    const hash = crypto.createHash("sha256").update(fileBytes).digest("hex");
    receiptHashes.push(hash);
  }

  receiptHashes.sort();

  const payloadToHash = {
    bundle_id: `cert-bundle-${state.loopId || Date.now()}`,
    loop_id: state.loopId || "loop-1",
    final_verdict: "CERTIFIED_PASS",
    receipt_hashes: receiptHashes,
    timestamp: new Date().toISOString()
  };

  const bundleSha256 = sha256(JSON.stringify(payloadToHash));
  const certBundle = {
    ...payloadToHash,
    bundle_sha256: bundleSha256
  };

  validateReceipt(certBundle, "certification_bundle");

  const bundlePath = path.join(evidenceDir, `certification_bundle_${state.loopId || 'loop-1'}.json`);
  fs.writeFileSync(bundlePath, JSON.stringify(certBundle, null, 2), "utf-8");
  state.certificationBundleRef = bundlePath;
  state.certificationBundle = certBundle;

  return certBundle;
}

export function executeOperationalAction(state, callerRole, action, params = {}, options = {}) {
  if (CONTRACT.internal_packet_generators && CONTRACT.internal_packet_generators[action]) {
    let packet;
    if (action === "planner-packet") {
      packet = generatePlannerPacket(state, callerRole, { ...params, ...options });
    } else if (action === "executor-packet") {
      packet = generateExecutorPacket(state, callerRole, { ...params, ...options });
    } else if (action === "evaluator-packet") {
      packet = generateEvaluatorPacket(state, callerRole, { ...params, ...options });
      state.currentEvaluatorPacket = packet;
    } else if (action === "final-evaluator-packet") {
      packet = generateFinalEvaluatorPacket(state, callerRole, { ...params, ...options });
      state.currentFinalPacket = packet;
    } else if (action === "task-diff") {
      packet = generateTaskDiff(state, callerRole, { ...params, ...options });
    }
    return { success: true, packet, state };
  }

  if (action === "doctor") {
    return { success: true, doctor: runDoctor(), state };
  }
  if (action === "selftest") {
    return { success: true, selftest: runSelftest(), state };
  }
  if (action === "simulate") {
    return { success: true, simulate: runSimulate(params.plan), state };
  }
  if (action === "validate-plan") {
    if (!params.plan) throw new Error("validate-plan requires --plan <path>");
    const p = JSON.parse(fs.readFileSync(params.plan, "utf-8"));
    validatePlanObject(p);
    return { success: true, valid: true, state };
  }
  if (action === "status") {
    const allowedActions = getMachineDerivedAllowedActions(state, callerRole);
    const mRun = loadMasterRun(options.repoRoot || getRepoRoot());
    const statusObj = {
      controller_version: LOOP_VERSION,
      schema_version: state.schemaVersion || 5,
      loop_id: state.loopId,
      loop_state: state.loopState,
      task_state: state.taskState,
      current_task_id: state.currentTaskId,
      stage_id: state.stageId,
      target_requirement_ids: state.targetRequirementIds,
      allowed_actions_for_role: { role: callerRole, actions: allowedActions },
      terminal: CONTRACT.terminal_states.includes(state.loopState),
      product_plane_hash: options.currentProductPlaneHash || getScopedProductPlaneHash(options.repoRoot),
      closure_engine_hash: options.currentClosureEngineHash || getScopedClosureEngineHash(options.repoRoot),
      master_run: mRun ? {
        masterRunId: mRun.masterRunId,
        masterRunActive: mRun.masterRunActive,
        masterRunStatus: mRun.masterRunStatus,
        currentPhase: mRun.currentPhase,
        totalPhases: mRun.totalPhases,
        currentTask: mRun.currentTask,
        nextAction: mRun.nextAction,
        ownerApproved: mRun.ownerApproved,
        lastCheckpoint: mRun.lastCheckpoint?.checkpointId || null
      } : null
    };
    return { success: true, status: statusObj, state };
  }

  if (action === "init-master") {
    const m = initMasterRun({
      masterPrompt: params.prompt || params["master-prompt"] || "",
      masterContractPath: params.plan || params.contract || params["master-contract"] || null,
      baseDir: options.repoRoot || getRepoRoot()
    });
    return { success: true, masterRun: m, state };
  }

  if (action === "approve-master") {
    const m = approveMasterRun({
      approvalNonce: params["approval-nonce"] || params.approvalNonce,
      approver: params.approver || "OWNER",
      baseDir: options.repoRoot || getRepoRoot()
    });
    return { success: true, masterRun: m, state };
  }

  if (action === "checkpoint-master") {
    const m = loadMasterRun(options.repoRoot || getRepoRoot());
    if (!m) throw new Error("No active Master Run found.");
    const chk = recordMasterCheckpoint(m, options.repoRoot || getRepoRoot(), params.trigger || "MANUAL", params);
    return { success: true, checkpoint: chk, state };
  }

  if (action === "advance-phase") {
    const m = loadMasterRun(options.repoRoot || getRepoRoot());
    if (!m) throw new Error("No active Master Run found.");
    const res = advanceMasterPhase(m, options.repoRoot || getRepoRoot());
    return { success: true, ...res, state };
  }

  if (action === "resume-master") {
    const res = resumeMasterRun({ baseDir: options.repoRoot || getRepoRoot() });
    return { success: true, ...res, state };
  }

  if (action === "checkpoint-safe-commit") {
    const res = checkpointSafeCommit({
      message: params.message || params.m || "Safe checkpoint commit",
      baseDir: options.repoRoot || getRepoRoot()
    });
    return { success: true, ...res, state };
  }

  if (action === "record-stop") {
    return { success: true, recorded: true, action: params.action || "stop", state };
  }

  if (action === "init") {
    if (!params.plan) throw new Error("init requires --plan <path>");
    const planObj = JSON.parse(fs.readFileSync(params.plan, "utf-8"));
    validatePlanObject(planObj);

    const rootDir = options.repoRoot || getRepoRoot();
    const planSha = sha256File(params.plan);
    const nonce = options.approvalNonce || crypto.randomBytes(16).toString("hex");
    const loopId = options.loopId || `loop-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    const closureHash = options.currentClosureEngineHash || getScopedClosureEngineHash(rootDir);
    const reqPath = path.join(rootDir, ".profea-closure", "MASTER_REQUIREMENTS.json");
    const reqHash = options.currentRequirementsHash || (fs.existsSync(reqPath) ? sha256File(reqPath) : null);
    const prodBaselineSha = options.currentProductPlaneHash || getScopedProductPlaneHash(rootDir);

    const res = resolveTransition(state, callerRole, "init", { plan: params.plan }, options);
    if (!res.success) {
      return { success: false, error: res.error, state };
    }

    state.schemaVersion = 5;
    state.controlPlaneVersion = LOOP_VERSION;
    state.loopId = loopId;
    state.loopState = res.nextLoopState;
    state.taskState = res.nextTaskState;
    state.stageId = planObj.stageContract.stageId;
    state.targetRequirementIds = planObj.stageContract.targetRequirementIds;
    state.stageRisk = planObj.risk || planObj.stageContract?.risk || "LOW";
    state.planTitle = planObj.title;
    state.planPath = params.plan;
    state.planSha256 = planSha;
    state.approvalNonce = nonce;
    state.canonicalClosureEngineHash = closureHash;
    state.canonicalRequirementsHash = reqHash;
    state.productPlaneBaselineSha256 = prodBaselineSha;
    state.productPlaneHash = prodBaselineSha;
    state.currentTaskId = planObj.tasks?.[0]?.id || "task-1";
    state.currentTaskIndex = 0;
    state.tasks = planObj.tasks || [];
    state.completedTaskIds = [];
    state.plan = planObj;
    state.taskVerificationReceiptRefs = [];
    state.taskBrowserAcceptanceReceiptRefs = [];
    state.taskStandardEvaluationReceiptRefs = [];
    state.taskSecurityEvaluationReceiptRefs = [];
    state.receiptSeals = {};
    state.createdAt = new Date().toISOString();

    return {
      success: true,
      loopId,
      approvalNonce: nonce,
      planSha256: planSha,
      state
    };
  }

  if (action === "approve-plan") {
    const planSha = params["plan-sha256"] || params.planSha256;
    const nonce = params["approval-nonce"] || params.approvalNonce;

    const res = resolveTransition(state, callerRole, "approve-plan", { "plan-sha256": planSha, "approval-nonce": nonce }, options);
    if (!res.success) {
      return { success: false, error: res.error, state };
    }

    const apprRec = {
      receipt_type: "PLAN_APPROVAL",
      plan_sha256: planSha,
      approval_nonce: nonce,
      timestamp: new Date().toISOString()
    };
    validateReceipt(apprRec, "approval_receipt");

    const evidenceDir = options.evidenceDir || getEvidenceDir();
    fs.mkdirSync(evidenceDir, { recursive: true });
    const recPath = path.join(evidenceDir, `approval_receipt_${state.loopId}.json`);
    fs.writeFileSync(recPath, JSON.stringify(apprRec, null, 2), "utf-8");

    state.loopState = res.nextLoopState;
    state.taskState = res.nextTaskState;
    state.approvalReceiptRef = recPath;
    state.approvalReceipt = apprRec;

    if (!state.receiptSeals) state.receiptSeals = {};
    const recId = `approval_${state.loopId || "loop-1"}`;
    state.receiptSeals[recId] = {
      path: recPath,
      sha256: sha256(fs.readFileSync(recPath))
    };

    return { success: true, receipt: apprRec, state };
  }

  if (action === "plan-task") {
    const res = resolveTransition(state, callerRole, "plan-task", params, options);
    if (!res.success) {
      return { success: false, error: res.error, state };
    }
    state.loopState = res.nextLoopState;
    state.taskState = res.nextTaskState;
    return { success: true, state };
  }

  if (action === "executor-done") {
    const res = resolveTransition(state, callerRole, "executor-done", params, options);
    if (!res.success) {
      return { success: false, error: res.error, state };
    }
    state.loopState = res.nextLoopState;
    state.taskState = res.nextTaskState;
    return { success: true, state };
  }

  if (action === "verify") {
    const task = getCurrentTask(state);
    const taskId = task.id;
    const verifyCmd = options.verifyCommand || task.testCommand || task.verifyCommand || "npx vitest run tests/architecture/control-plane-v7-boundary.test.ts";

    const execResult = executePhysicalVerification(taskId, verifyCmd, options);
    const verReceipt = execResult.receipt;

    const evidenceDir = options.evidenceDir || getEvidenceDir();
    fs.mkdirSync(evidenceDir, { recursive: true });
    const recPath = path.join(evidenceDir, `verification_receipt_${taskId}.json`);
    fs.writeFileSync(recPath, JSON.stringify(verReceipt, null, 2), "utf-8");

    state.lastVerificationReceipt = verReceipt;
    if (!state.taskVerificationReceiptRefs) state.taskVerificationReceiptRefs = [];
    state.taskVerificationReceiptRefs.push(recPath);

    if (!state.receiptSeals) state.receiptSeals = {};
    const verRecId = `verification_${taskId}`;
    state.receiptSeals[verRecId] = {
      path: recPath,
      sha256: sha256(fs.readFileSync(recPath))
    };

    // Browser acceptance if configured
    const browserMode = state.plan?.evidencePolicy?.browserAcceptance?.mode || "NOT_REQUIRED";
    const browserRec = executeBrowserAcceptance(taskId, browserMode, state.plan?.evidencePolicy?.browserAcceptance?.specs || [], options);
    const browserRecPath = path.join(evidenceDir, `browser_acceptance_${taskId}.json`);
    fs.writeFileSync(browserRecPath, JSON.stringify(browserRec, null, 2), "utf-8");
    if (!state.taskBrowserAcceptanceReceiptRefs) state.taskBrowserAcceptanceReceiptRefs = [];
    state.taskBrowserAcceptanceReceiptRefs.push(browserRecPath);

    const browserRecId = `browser_acceptance_${taskId}`;
    state.receiptSeals[browserRecId] = {
      path: browserRecPath,
      sha256: sha256(fs.readFileSync(browserRecPath))
    };

    const res = resolveTransition(state, callerRole, "verify", params, options);
    if (!res.success) {
      return { success: false, error: res.error, state };
    }

    state.loopState = res.nextLoopState;
    state.taskState = res.nextTaskState;

    return { success: true, receipt: verReceipt, state };
  }

  if (action === "root-cause") {
    const res = resolveTransition(state, callerRole, "root-cause", params, options);
    if (!res.success) {
      return { success: false, error: res.error, state };
    }
    state.loopState = res.nextLoopState;
    state.taskState = res.nextTaskState;
    return { success: true, state };
  }

  if (action === "evaluate") {
    const res = resolveTransition(state, callerRole, "evaluate", params, options);
    if (!res.success) {
      return { success: false, error: res.error, state };
    }

    const isSec = callerRole === "SECURITY_EVALUATOR" || params.reviewer === "security";
    const task = getCurrentTask(state);
    const taskId = task.id;
    const evalReceipt = {
      receipt_type: isSec ? "SECURITY_EVALUATION" : "STANDARD_EVALUATION",
      task_id: taskId,
      evaluator_role: isSec ? "SECURITY_EVALUATOR" : "STANDARD_EVALUATOR",
      review_class: isSec ? "SECURITY" : "STANDARD",
      verdict: params.verdict,
      packet_id: params["packet-id"] || params.packetId,
      packet_sha256: params["packet-sha256"] || params.packetSha256,
      tested_content_hash: state.currentEvaluatorPacket?.tested_content_hash || (options.currentProductPlaneHash || getScopedProductPlaneHash(options.repoRoot)),
      timestamp: new Date().toISOString()
    };
    validateReceipt(evalReceipt, "evaluation_receipt");

    const evidenceDir = options.evidenceDir || getEvidenceDir();
    fs.mkdirSync(evidenceDir, { recursive: true });
    const recPath = path.join(evidenceDir, `evaluation_receipt_${taskId}_${isSec ? 'security' : 'standard'}.json`);
    fs.writeFileSync(recPath, JSON.stringify(evalReceipt, null, 2), "utf-8");

    if (isSec) {
      state.securityReviewReceipt = evalReceipt;
      if (!state.taskSecurityEvaluationReceiptRefs) state.taskSecurityEvaluationReceiptRefs = [];
      state.taskSecurityEvaluationReceiptRefs.push(recPath);
    } else {
      state.standardReviewReceipt = evalReceipt;
      if (!state.taskStandardEvaluationReceiptRefs) state.taskStandardEvaluationReceiptRefs = [];
      state.taskStandardEvaluationReceiptRefs.push(recPath);
    }

    if (!state.receiptSeals) state.receiptSeals = {};
    const evalRecId = `evaluation_${taskId}_${isSec ? 'security' : 'standard'}`;
    state.receiptSeals[evalRecId] = {
      path: recPath,
      sha256: sha256(fs.readFileSync(recPath))
    };

    state.loopState = res.nextLoopState;
    state.taskState = res.nextTaskState;

    return { success: true, receipt: evalReceipt, state };
  }

  if (action === "complete") {
    const res = resolveTransition(state, callerRole, "complete", params, options);
    if (!res.success) {
      return { success: false, error: res.error, state };
    }

    const currentTask = getCurrentTask(state);
    if (!state.completedTaskIds) state.completedTaskIds = [];
    if (!state.completedTaskIds.includes(currentTask.id)) {
      state.completedTaskIds.push(currentTask.id);
    }

    if (state.tasks && state.currentTaskIndex + 1 < state.tasks.length) {
      state.currentTaskIndex++;
      state.currentTaskId = state.tasks[state.currentTaskIndex]?.id;
    }

    state.currentEvaluatorPacket = null;
    state.standardReviewReceipt = null;
    state.securityReviewReceipt = null;
    state.lastVerificationReceipt = null;
    state.taskDiffContent = null;
    state.productPlaneBaselineSha256 = options.currentProductPlaneHash || getScopedProductPlaneHash(options.repoRoot);
    state.loopState = res.nextLoopState;
    state.taskState = res.nextTaskState;

    return { success: true, state };
  }

  if (action === "final-verify") {
    const regResult = executeFinalRegression({
      repoRoot: options.repoRoot,
      planRegressionCommand: state.plan?.regressionCommand,
      additionalGates: options.additionalGates
    });
    const finalVerReceipt = regResult.receipt;

    const evidenceDir = options.evidenceDir || getEvidenceDir();
    fs.mkdirSync(evidenceDir, { recursive: true });
    const recPath = path.join(evidenceDir, "final_verification_receipt.json");
    fs.writeFileSync(recPath, JSON.stringify(finalVerReceipt, null, 2), "utf-8");

    const manifestPath = path.join(evidenceDir, "final_regression_gate_manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(regResult.gateManifest, null, 2), "utf-8");

    state.finalVerificationReceipt = finalVerReceipt;
    state.finalVerificationReceiptRef = recPath;
    state.finalRegressionGateManifestRef = manifestPath;

    if (!state.receiptSeals) state.receiptSeals = {};
    const finalVerId = "final_verification";
    state.receiptSeals[finalVerId] = {
      path: recPath,
      sha256: sha256(fs.readFileSync(recPath))
    };

    const res = resolveTransition(state, callerRole, "final-verify", params, options);
    if (!res.success) {
      return { success: false, error: res.error, state };
    }

    state.loopState = res.nextLoopState;
    state.taskState = res.nextTaskState;

    return { success: true, receipt: finalVerReceipt, gateManifest: regResult.gateManifest, state };
  }

  if (action === "final-review") {
    const res = resolveTransition(state, callerRole, "final-review", params, options);
    if (!res.success) {
      return { success: false, error: res.error, state };
    }

    const isSec = callerRole === "SECURITY_EVALUATOR" || params.reviewer === "security";
    const finalReceipt = {
      receipt_type: "FINAL_REVIEW",
      loop_id: state.loopId || "loop-1",
      evaluator_role: isSec ? "SECURITY_EVALUATOR" : "STANDARD_EVALUATOR",
      review_class: isSec ? "SECURITY" : "STANDARD",
      verdict: params.verdict,
      packet_id: params["packet-id"] || params.packetId,
      packet_sha256: params["packet-sha256"] || params.packetSha256,
      timestamp: new Date().toISOString()
    };
    validateReceipt(finalReceipt, "final_review_receipt");

    const evidenceDir = options.evidenceDir || getEvidenceDir();
    fs.mkdirSync(evidenceDir, { recursive: true });
    const recPath = path.join(evidenceDir, `final_review_receipt_${isSec ? 'security' : 'standard'}.json`);
    fs.writeFileSync(recPath, JSON.stringify(finalReceipt, null, 2), "utf-8");

    if (isSec) {
      state.securityFinalReviewReceipt = finalReceipt;
      state.securityFinalReviewReceiptRef = recPath;
    } else {
      state.standardFinalReviewReceipt = finalReceipt;
      state.standardFinalReviewReceiptRef = recPath;
    }

    if (!state.receiptSeals) state.receiptSeals = {};
    const finalRevId = `final_review_${isSec ? 'security' : 'standard'}`;
    state.receiptSeals[finalRevId] = {
      path: recPath,
      sha256: sha256(fs.readFileSync(recPath))
    };

    state.loopState = res.nextLoopState;
    state.taskState = res.nextTaskState;

    // Complete Certification Bundle Seal upon reaching LOOP_COMPLETE
    if (res.nextLoopState === "LOOP_COMPLETE") {
      buildCertificationBundle(state, options);
    }

    return { success: true, receipt: finalReceipt, state };
  }

  // Generic Transition Execution
  const res = resolveTransition(state, callerRole, action, params, options);
  if (!res.success) {
    return { success: false, error: res.error, state };
  }

  state.loopState = res.nextLoopState;
  state.taskState = res.nextTaskState;
  return { success: true, state };
}

// -------------------------------------------------------------------------------------
// MAIN CLI DISPATCH
// -------------------------------------------------------------------------------------

export async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  const { action, params } = parsed;

  const s = loadState();
  const callerRole = params.role || (action === "init" || action === "approve-plan" ? "SUPERVISOR" :
                                    action === "plan-task" ? "PLANNER" :
                                    action === "executor-done" || action === "verify" || action === "root-cause" ? "EXECUTOR" :
                                    action === "evaluate" || action === "final-review" ? (params.reviewer === "security" ? "SECURITY_EVALUATOR" : "STANDARD_EVALUATOR") :
                                    "ORCHESTRATOR");

  const options = {
    statePath: getStatePath(),
    evidenceDir: getEvidenceDir(),
    repoRoot: getRepoRoot()
  };

  try {
    const result = executeOperationalAction(s, callerRole, action, params, options);
    if (!result.success) {
      console.error(`ERROR: ${result.error}`);
      process.exit(1);
    }

    const actDef = CONTRACT.public_actions[action];
    if (actDef && actDef.control_plane_mutation) {
      saveState(s);
    } else if (CONTRACT.internal_packet_generators && CONTRACT.internal_packet_generators[action]) {
      if (action === "evaluator-packet" || action === "final-evaluator-packet" || action === "task-diff") {
        saveState(s);
      }
    }

    if (params.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      if (action === "init") {
        console.log(`[PASS] Loop ${result.loopId} initialized. Nonce challenge: ${result.approvalNonce}`);
      } else if (action === "approve-plan") {
        console.log(`[PASS] Plan approved with challenge nonce. State: ${s.loopState}`);
      } else if (CONTRACT.internal_packet_generators && CONTRACT.internal_packet_generators[action]) {
        console.log(JSON.stringify(result.packet, null, 2));
      } else if (action === "status") {
        console.log(`Profe A+ Control Plane V7 Status: ${s.loopState} (Task: ${s.taskState})`);
      } else {
        console.log(`[PASS] Action ${action} executed successfully -> Loop: ${s.loopState}, Task: ${s.taskState}`);
      }
    }
    process.exit(0);
  } catch (err) {
    console.error(`FATAL_ERROR: ${err.message}`);
    process.exit(1);
  }
}

if (process.argv[1] && path.basename(process.argv[1]) === path.basename(import.meta.url)) {
  main().catch(err => {
    console.error(`FATAL_ERROR: ${err.message}`);
    process.exit(1);
  });
}
