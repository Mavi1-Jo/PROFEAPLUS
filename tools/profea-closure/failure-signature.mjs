import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { atomicWriteJson, getClosureDir } from "./state.mjs";

const REPO_ROOT = process.cwd();

export function getHistoryPath() {
  return path.join(getClosureDir(), "FAILURE_HISTORY.json");
}

export function computeFailureSignature(details) {
  const normStage = String(details.stage || "01");
  const normTask = String(details.task || "UNKNOWN_TASK");
  const normExitCode = String(details.exit_code !== undefined ? details.exit_code : "0");
  const normSignal = String(details.signal || "NONE");
  const normTimeout = String(Boolean(details.timed_out));
  const normCheckId = String(details.check_identifier || details.check_id || "NONE");
  const normErrorCategory = String(details.error_category || "UNKNOWN_ERROR");

  let normFilePaths = "";
  if (Array.isArray(details.relevant_files)) {
    normFilePaths = details.relevant_files.map(f => path.relative(REPO_ROOT, f).replace(/\\/g, "/")).sort().join("|");
  } else if (typeof details.relevant_file === "string") {
    normFilePaths = path.relative(REPO_ROOT, details.relevant_file).replace(/\\/g, "/");
  }

  const rawKey = [
    normStage,
    normTask,
    normExitCode,
    normSignal,
    normTimeout,
    normCheckId,
    normErrorCategory,
    normFilePaths
  ].join("::");

  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export function recordFailure(details) {
  const sig = computeFailureSignature(details);
  const historyPath = getHistoryPath();
  let history = [];
  if (fs.existsSync(historyPath)) {
    try { history = JSON.parse(fs.readFileSync(historyPath, "utf8")); } catch (e) {}
  }

  const matches = history.filter(h => h.signature === sig);
  const sameSignatureCount = matches.length + 1;

  let repairMode = "NORMAL";
  let equivalentPatchForbidden = false;
  if (sameSignatureCount === 2) {
    repairMode = "ROOT_CAUSE_REQUIRED";
  } else if (sameSignatureCount >= 3) {
    repairMode = "ROOT_CAUSE_REQUIRED";
    equivalentPatchForbidden = true;
  }

  const record = {
    signature: sig,
    same_signature_count: sameSignatureCount,
    repair_mode: repairMode,
    equivalent_patch_forbidden: equivalentPatchForbidden,
    stage: details.stage,
    task: details.task,
    check_identifier: details.check_identifier || details.check_id,
    error_category: details.error_category,
    timestamp: new Date().toISOString()
  };

  history.push(record);
  atomicWriteJson(historyPath, history);

  return {
    signature: sig,
    same_signature_count: sameSignatureCount,
    repair_mode: repairMode,
    equivalent_patch_forbidden: equivalentPatchForbidden
  };
}
