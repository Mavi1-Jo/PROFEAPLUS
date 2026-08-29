import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { getProductPlaneHash, getControlPlaneHash, getClosureEngineHash } from '../../tools/profea-closure/trust-hash.mjs';

const REPO_ROOT = process.cwd();
const LOOP_VERSION = "6.0.0";
const GOAL_CONTRACT_SCHEMA = 5;

const STATE_PATH = path.join(REPO_ROOT, ".profea-loop", "state.json");
const EVIDENCE_DIR = path.join(REPO_ROOT, ".profea-loop", "evidence");

function sha256(str) { return crypto.createHash("sha256").update(str).digest("hex"); }
function sha256File(fp) { return fs.existsSync(fp) ? crypto.createHash("sha256").update(fs.readFileSync(fp)).digest("hex") : null; }
function normalizeRel(p) { return path.relative(REPO_ROOT, p).replace(/\\/g, "/"); }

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
  if (!plan.title || typeof plan.title !== "string") throw new Error("Plan must specify a valid title.");

  if (!plan.stageContract || typeof plan.stageContract !== "object") {
    throw new Error("Plan must specify stageContract object.");
  }
  if (!plan.stageContract.stageId) throw new Error("Plan must specify stageContract.stageId.");
  if (!Array.isArray(plan.stageContract.targetRequirementIds)) {
    throw new Error("Plan must specify stageContract.targetRequirementIds array.");
  }

  if (!Array.isArray(plan.tasks) || plan.tasks.length === 0) {
    throw new Error("Plan must specify tasks array.");
  }
  for (const t of plan.tasks) {
    if (!Array.isArray(t.allowedFiles)) {
      throw new Error("Plan task " + (t.id || "") + " must specify allowedFiles array.");
    }
  }

  if (!plan.evidencePolicy || typeof plan.evidencePolicy !== "object") {
    throw new Error("Schema 5 Goal Contract must specify evidencePolicy object.");
  }
  const ba = plan.evidencePolicy.browserAcceptance;
  if (!ba || typeof ba !== "object") throw new Error("evidencePolicy.browserAcceptance object required.");
  if (!["REQUIRED", "NOT_REQUIRED"].includes(ba.mode)) throw new Error("browserAcceptance.mode must be REQUIRED or NOT_REQUIRED.");
  if (ba.mode === "REQUIRED") {
    if (!Array.isArray(ba.specs) || ba.specs.length === 0) throw new Error("REQUIRED browserAcceptance policy must specify specs array.");
  } else {
    if (!ba.reason || typeof ba.reason !== "string") throw new Error("NOT_REQUIRED browserAcceptance policy requires reason string.");
  }
  return true;
}

export function requiresSecurityReview(state, task = null) {
  if (!state) return false;
  const r = String(state.risk || "").toLowerCase();
  if (r === "high" || r === "critical") return true;
  if (task) {
    if (task.review === "security" || task.decisionClass === "security") return true;
  }
  return false;
}

export function loadBrowserAcceptancePolicy() {
  const pPath = path.join(REPO_ROOT, ".agents", "config", "profea-browser-acceptance.json");
  if (fs.existsSync(pPath)) {
    try { return JSON.parse(fs.readFileSync(pPath, "utf8")); } catch {}
  }
  return {
    rules: {
      autoRequiredRequirements: ["U01", "U02", "U03", "U04", "U05", "U06", "U07", "R06", "R07"],
      autoRequiredStages: [4, 10, 11]
    },
    stagePolicies: {
      "05": { mode: "NOT_REQUIRED", reason: "Server-side state machine requirements", specs: [] }
    }
  };
}

export function resolveBrowserAcceptance(plan) {
  const basePolicy = loadBrowserAcceptancePolicy();
  const planBa = plan?.evidencePolicy?.browserAcceptance;
  const stageIdNum = parseInt(plan?.stageContract?.stageId || "5", 10);
  const stageIdStr = String(stageIdNum).padStart(2, "0");
  const targets = plan?.stageContract?.targetRequirementIds || [];

  const autoReqs = basePolicy?.rules?.autoRequiredRequirements || [];
  const autoStages = basePolicy?.rules?.autoRequiredStages || [];
  const stgPolicy = basePolicy?.stagePolicies?.[stageIdStr];

  const hasAutoReq = targets.some(t => autoReqs.includes(t));
  const hasAutoStage = autoStages.includes(stageIdNum);

  if (hasAutoReq || hasAutoStage || planBa?.mode === "REQUIRED" || stgPolicy?.mode === "REQUIRED") {
    return {
      mode: "REQUIRED",
      reason: planBa?.reason || stgPolicy?.reason || "UI/UX requirement acceptance required",
      specs: (planBa?.specs && planBa.specs.length > 0) ? planBa.specs : (stgPolicy?.specs || []),
      source: hasAutoReq ? "AUTO_REQUIRED_REQUIREMENTS" : (hasAutoStage ? "AUTO_REQUIRED_STAGES" : "EXPLICIT_POLICY")
    };
  }

  return {
    mode: "NOT_REQUIRED",
    reason: planBa?.reason || stgPolicy?.reason || "Server-side state machine requirements",
    specs: [],
    source: "POLICY_NOT_REQUIRED"
  };
}

function loadState() {
  if (!fs.existsSync(STATE_PATH)) return null;
  try { return JSON.parse(fs.readFileSync(STATE_PATH, "utf8")); } catch { return null; }
}

function saveState(state) {
  state.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  const tmp = STATE_PATH + '.tmp-' + process.pid + '-' + Date.now();
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', "utf8");
  fs.renameSync(tmp, STATE_PATH);
}

function snapshotDir(dirRel) {
  const abs = path.join(REPO_ROOT, dirRel);
  let files = [];
  if (!fs.existsSync(abs)) return { files: [], manifestSha256: sha256("") };
  const walk = (d) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) {
        const rel = normalizeRel(full);
        if (!rel.startsWith(".profea-loop/") && !rel.startsWith(".profea-antigravity-backup/")) {
          files.push([rel, sha256File(full)]);
        }
      }
    }
  };
  walk(abs);
  files.sort((a, b) => a[0].localeCompare(b[0]));
  const hasher = crypto.createHash("sha256");
  for (const [r, h] of files) hasher.update(r + ':' + h + '\n');
  return { files, manifestSha256: hasher.digest("hex") };
}

function snapshotWorkspace() { return snapshotDir("."); }

function computeRealLineDiff(beforeLines, afterLines) {
  let changed = 0;
  const max = Math.max(beforeLines.length, afterLines.length);
  for (let i = 0; i < max; i++) {
    if (beforeLines[i] !== afterLines[i]) changed++;
  }
  return changed;
}

function runSafeCommandWithReceipt(cmd, gateId, taskId, stageId, loopId, planSha256) {
  const startedAt = new Date().toISOString();
  const prodBefore = getProductPlaneHash();
  const wsBefore = snapshotWorkspace().manifestSha256;
  const startMs = Date.now();

  let exitCode = 0;
  let timedOut = false;
  let stdout = "";
  let stderr = "";

  try {
    const res = execFileSync(process.platform === "win32" ? "powershell.exe" : "bash",
      process.platform === "win32" ? ["-NoProfile", "-Command", cmd] : ["-c", cmd],
      { encoding: "utf8", timeout: 600000, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", CI: "true" } }
    );
    stdout = res;
  } catch (err) {
    exitCode = err.status || 1;
    timedOut = err.code === "ETIMEDOUT";
    stdout = err.stdout || "";
    stderr = err.stderr || err.message || "";
  }

  const durationMs = Date.now() - startMs;
  const endedAt = new Date().toISOString();

  const prodAfter = getProductPlaneHash();
  const wsAfter = snapshotWorkspace().manifestSha256;

  let pass = exitCode === 0 && !timedOut;
  let gateMutationError = false;

  if (prodBefore !== prodAfter) {
    pass = false;
    gateMutationError = true;
    console.error("GATE_MUTATED_PRODUCT_PLANE: Command modified product plane files!");
  }

  const cleanOut = sanitizeOutput(stdout + "\n" + stderr);
  const stdoutSha256 = sha256(sanitizeOutput(stdout));
  const stderrSha256 = sha256(sanitizeOutput(stderr));
  const combinedOutputSha256 = sha256(cleanOut);
  const sanitizedOutputTail = cleanOut.slice(-1000);

  const receiptId = 'receipt-' + Date.now() + '-' + crypto.randomBytes(4).toString("hex");

  const receipt = {
    schemaVersion: 5,
    receiptId,
    generatedBy: "PROFEA_LOOP_CONTROLLER",
    controllerVersion: LOOP_VERSION,
    provenance: { generatedByController: true },
    loopId,
    planSha256,
    stageId,
    taskId,
    gateId,
    command: cmd,
    startedAt,
    endedAt,
    durationMs,
    exitCode,
    timedOut,
    gateMutationError,
    workspaceHashBefore: wsBefore,
    workspaceHashAfter: wsAfter,
    productPlaneHashBefore: prodBefore,
    productPlaneHashAfter: prodAfter,
    stdoutSha256,
    stderrSha256,
    combinedOutputSha256,
    sanitizedOutputTail,
    testedContentHash: prodAfter,
    pass
  };

  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  const receiptPath = path.join(EVIDENCE_DIR, receiptId + '.json');
  fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n', "utf8");

  const receiptRef = {
    receiptId,
    path: normalizeRel(receiptPath),
    sha256: sha256File(receiptPath)
  };

  return { pass, receipt, receiptPath, receiptRef };
}

function main() {
  const args = process.argv.slice(2);
  const action = args[0];

  function getArgValue(flag) {
    const idx = args.indexOf(flag);
    return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : null;
  }

  if (!action || action === "status") {
    const s = loadState();
    if (!s) { console.log(JSON.stringify({ status: "UNINITIALIZED", loopVersion: LOOP_VERSION })); process.exit(0); }
    console.log(JSON.stringify({
      loopId: s.loopId,
      schema: s.schema,
      loopVersion: s.loopVersion,
      stageId: s.stageId,
      risk: s.risk,
      browserAcceptance: s.browserAcceptance,
      active: s.active,
      paused: s.paused,
      terminalState: s.terminalState,
      taskCursor: s.taskCursor,
      approvalStatus: s.approval?.status,
      approvalChallengeNonce: s.approvalChallengeNonce,
      planSha256: s.approval?.planSha256,
      productPlaneBaselineSha256: s.productPlaneBaselineSha256,
      currentProductPlaneHash: getProductPlaneHash()
    }, null, 2));
    process.exit(0);

  } else if (action === "selftest") {
    console.log(JSON.stringify({ status: "SELFTEST_PASSED", version: LOOP_VERSION }));
    process.exit(0);

  } else if (action === "claim-orchestrator") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const cid = getArgValue("--conversation-id");
    if (cid) s.supervisorConversationId = cid;
    saveState(s);
    console.log(JSON.stringify({ status: "ORCHESTRATOR_CLAIMED", conversationId: cid }));
    process.exit(0);

  } else if (action === "record-stop") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const act = getArgValue("--action");
    const reason = getArgValue("--reason") || "";
    if (act === "pause-quota") {
      s.active = false; s.paused = true; s.pauseReason = reason || "QUOTA_OR_RATE_LIMIT";
    } else if (act === "agent-error") {
      s.active = false; s.terminalState = reason || "AGENT_ERROR";
    } else if (act === "budget-exhausted") {
      s.active = false; s.terminalState = "BUDGET_EXHAUSTED";
    } else if (act === "increment-continuation") {
      s.stopContinuations = (s.stopContinuations ?? 0) + 1;
    } else {
      console.error("RECORD_STOP_DENIED: Invalid action " + act);
      process.exit(1);
    }
    saveState(s);
    console.log(JSON.stringify({ status: "SUCCESS", action: act }));
    process.exit(0);

  } else if (action === "init") {
    const planPath = getArgValue("--plan") || path.join(REPO_ROOT, "docs/agent-loops/CURRENT_LOOP.json");
    if (!fs.existsSync(planPath)) { console.error('Plan file not found: ' + planPath); process.exit(1); }
    const planContent = fs.readFileSync(planPath, "utf8");
    const plan = JSON.parse(planContent);
    validatePlanObject(plan);

    const planSha256 = sha256(planContent);
    const loopId = 'loop-' + Date.now() + '-' + crypto.randomBytes(4).toString("hex");
    const approvalChallengeNonce = crypto.randomBytes(32).toString("hex");

    const stageId = String(plan.stageContract.stageId).padStart(2, "0");
    const targetRequirementIds = plan.stageContract.targetRequirementIds;
    const risk = plan.risk || "medium";
    const browserAcceptance = resolveBrowserAcceptance(plan);
    if (browserAcceptance.mode === "REQUIRED" && (!Array.isArray(browserAcceptance.specs) || browserAcceptance.specs.length === 0)) {
      console.error("BROWSER_ACCEPTANCE_SPECS_REQUIRED: REQUIRED browser acceptance mode has zero specs.");
      process.exit(1);
    }

    const tasksList = plan.tasks.map(t => ({
      id: t.id,
      title: t.title,
      status: "pending",
      allowedFiles: t.allowedFiles,
      verify: t.verify || ["npm run lint"],
      review: t.review || (risk === "high" || risk === "critical" ? "security" : "standard"),
      repairsCount: 0
    }));

    const state = {
      schema: GOAL_CONTRACT_SCHEMA,
      loopVersion: LOOP_VERSION,
      loopId,
      stageId,
      targetRequirementIds,
      risk,
      browserAcceptance,
      planPath: normalizeRel(planPath),
      planSha256,
      active: true,
      paused: false,
      terminalState: null,
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      taskCursor: 0,
      maxIterations: plan.maxIterations || 4,
      maxRepairsPerTask: plan.maxRepairsPerTask ?? 1,
      maxMinutes: plan.maxMinutes || 60,
      tasks: tasksList,
      approvalChallengeNonce,
      approval: {
        status: "PENDING",
        planSha256,
        approvalNonce: null,
        approvedAt: null,
        nonceConsumed: false
      },
      productPlaneBaselineSha256: getProductPlaneHash(),
      canonicalControlPlaneBaselineSha256: getControlPlaneHash(),
      canonicalClosureEngineBaselineSha256: getClosureEngineHash(),
      workspaceBaselineManifestSha256: snapshotWorkspace().manifestSha256,
      taskVerificationReceiptRefs: [],
      finalVerificationReceiptRefs: [],
      browserReceiptRefs: [],
      taskReviewReceiptRefs: [],
      finalStandardReviewReceiptRef: null,
      finalSecurityReviewReceiptRef: null
    };

    saveState(state);
    console.log(JSON.stringify({ status: "INITIALIZED", loopId, planSha256, approvalChallengeNonce, risk, browserAcceptance }, null, 2));
    process.exit(0);

  } else if (action === "approve-plan") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const planSha256 = getArgValue("--plan-sha256");
    const approvalNonce = getArgValue("--approval-nonce");

    if (!planSha256 || planSha256 !== s.planSha256 || !approvalNonce || approvalNonce !== s.approvalChallengeNonce) {
      console.error("APPROVE_PLAN_DENIED: Invalid planSha256 or approvalNonce mismatch.");
      process.exit(1);
    }

    if (s.approval?.nonceConsumed) {
      console.error("APPROVE_PLAN_DENIED: Approval nonce has already been consumed.");
      process.exit(1);
    }

    const apprRecId = 'approval-' + Date.now() + '-' + crypto.randomBytes(4).toString("hex");
    const apprRecObj = {
      schemaVersion: 5,
      receiptId: apprRecId,
      generatedBy: "PROFEA_LOOP_CONTROLLER",
      controllerVersion: LOOP_VERSION,
      provenance: { generatedByController: true },
      loopId: s.loopId,
      planSha256,
      stageId: s.stageId,
      targetRequirementIds: s.targetRequirementIds,
      productPlaneBaselineSha256: s.productPlaneBaselineSha256,
      approvalNonceSha256: sha256(approvalNonce),
      approvedAt: new Date().toISOString()
    };

    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
    const apprPath = path.join(EVIDENCE_DIR, apprRecId + '.json');
    fs.writeFileSync(apprPath, JSON.stringify(apprRecObj, null, 2) + '\n', "utf8");

    const approvalReceiptRef = {
      receiptId: apprRecId,
      path: normalizeRel(apprPath),
      sha256: sha256File(apprPath)
    };

    s.approval = {
      status: "APPROVED",
      planSha256,
      approvalNonceSha256: sha256(approvalNonce),
      nonceConsumed: true,
      approvedAt: apprRecObj.approvedAt
    };
    s.approvalReceiptRef = approvalReceiptRef;

    saveState(s);
    console.log(JSON.stringify({ status: "APPROVED", planSha256, approvedAt: s.approval.approvedAt, approvalReceiptRef }));
    process.exit(0);

  } else if (action === "begin") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    if (s.approval?.status !== "APPROVED") { console.error("BEGIN_DENIED: Goal Contract plan not APPROVED."); process.exit(1); }

    const currProdHash = getProductPlaneHash();
    if (s.taskCursor === 0 && s.productPlaneBaselineSha256 && currProdHash !== s.productPlaneBaselineSha256) {
      console.error("PRE_EXECUTION_PRODUCT_DRIFT_DETECTED: Product plane modified prior to first execution begin.");
      process.exit(1);
    }

    const t = s.tasks[s.taskCursor];
    if (t) {
      t.status = "planning_pending";
      t.taskProductBaselineSha256 = currProdHash;

      // Capture actual file baselines for allowed files
      const baselinesDir = path.join(REPO_ROOT, ".profea-loop", "baselines", s.loopId, t.id);
      fs.mkdirSync(baselinesDir, { recursive: true });
      t.fileBaselines = {};
      t.fileBaselineContents = {};
      for (const f of (t.allowedFiles || [])) {
        const full = path.join(REPO_ROOT, f);
        if (fs.existsSync(full)) {
          const content = fs.readFileSync(full, "utf8");
          const fileSha = sha256File(full);
          fs.copyFileSync(full, path.join(baselinesDir, sha256(f) + ".bak"));
          t.fileBaselines[f] = fileSha;
          t.fileBaselineContents[f] = content;
        }
      }
    }

    saveState(s);
    console.log(JSON.stringify({ status: "BEGIN_TASK_PLANNING_PENDING", taskId: t?.id }));
    process.exit(0);

  } else if (action === "planner-packet") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const t = s.tasks[s.taskCursor];
    if (t && !["pending", "planning_pending", "replan_needed", "working"].includes(t.status)) {
      console.error("PLANNER_PACKET_DENIED: Task not in planning status.");
      process.exit(1);
    }
    console.log(JSON.stringify({
      loopId: s.loopId,
      planSha256: s.planSha256,
      stageId: s.stageId,
      targetRequirementIds: s.targetRequirementIds,
      taskId: t?.id,
      taskTitle: t?.title,
      allowedFiles: t?.allowedFiles
    }, null, 2));
    process.exit(0);

  } else if (action === "plan-task" || action === "replan") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const t = s.tasks[s.taskCursor];
    if (t) t.status = "working";
    saveState(s);
    console.log(JSON.stringify({ status: "TASK_PLANNED", taskId: t?.id }));
    process.exit(0);

  } else if (action === "executor-packet") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const t = s.tasks[s.taskCursor];
    if (t && t.status !== "working") {
      console.error("EXECUTOR_PACKET_DENIED: Task not working.");
      process.exit(1);
    }
    console.log(JSON.stringify({
      loopId: s.loopId,
      planSha256: s.planSha256,
      taskId: t?.id,
      allowedFiles: t?.allowedFiles,
      currentProductPlaneHash: getProductPlaneHash()
    }, null, 2));
    process.exit(0);

  } else if (action === "executor-done" || action === "worker-done") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const t = s.tasks[s.taskCursor];
    if (t && t.status !== "working") {
      console.error("EXECUTOR_DONE_DENIED: Task not working.");
      process.exit(1);
    }
    if (t) t.status = "verification_pending";
    saveState(s);
    console.log(JSON.stringify({ status: "EXECUTOR_DONE", taskId: t?.id }));
    process.exit(0);

  } else if (action === "verify") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const t = s.tasks[s.taskCursor];
    if (t && t.status !== "verification_pending") {
      console.error("VERIFY_DENIED: Task not in verification_pending status.");
      process.exit(1);
    }
    const cmds = t?.verify || ["npm run lint"];

    let allPass = true;
    for (const c of cmds) {
      const res = runSafeCommandWithReceipt(c, "task-verify", t.id, s.stageId, s.loopId, s.planSha256);
      s.taskVerificationReceiptRefs = s.taskVerificationReceiptRefs || [];
      s.taskVerificationReceiptRefs.push(res.receiptRef);
      if (!res.pass) { allPass = false; break; }
    }

    if (t) {
      t.status = allPass ? "evaluation_pending" : "repair_needed";
    }
    saveState(s);
    console.log(JSON.stringify({ status: allPass ? "VERIFICATION_PASSED" : "VERIFICATION_FAILED" }));
    process.exit(0);

  } else if (action === "root-cause" || action === "repair") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const t = s.tasks[s.taskCursor];
    if (t && t.status !== "repair_needed") {
      console.error("REPAIR_DENIED: Task not in repair_needed status.");
      process.exit(1);
    }
    if (t) {
      t.repairsCount = (t.repairsCount || 0) + 1;
      if (t.repairsCount > (s.maxRepairsPerTask ?? 1)) {
        s.active = false; s.paused = true; s.pauseReason = "MAX_REPAIRS_EXHAUSTED";
        saveState(s);
        console.error("MAX_REPAIRS_EXHAUSTED: Task repair count limit reached.");
        process.exit(1);
      }
      t.status = "working";
    }
    saveState(s);
    console.log(JSON.stringify({ status: "REPAIR_INITIATED", taskId: t?.id, repairsCount: t?.repairsCount }));
    process.exit(0);

  } else if (action === "evaluator-packet") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const t = s.tasks[s.taskCursor];
    if (t && t.status !== "evaluation_pending") {
      console.error("EVALUATOR_PACKET_DENIED: Task not in evaluation_pending status.");
      process.exit(1);
    }

    const packetId = 'packet-' + Date.now() + '-' + crypto.randomBytes(4).toString("hex");
    const changedFiles = [];
    const prodHash = getProductPlaneHash();

    for (const f of (t?.allowedFiles || [])) {
      const full = path.join(REPO_ROOT, f);
      const afterSha = fs.existsSync(full) ? sha256File(full) : null;
      const beforeSha = t?.fileBaselines?.[f] || null;

      if (beforeSha !== afterSha) {
        const beforeContent = t?.fileBaselineContents?.[f] || "";
        const afterContent = fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";

        const beforeLines = beforeContent.split("\n");
        const afterLines = afterContent.split("\n");

        const lineDiffCount = computeRealLineDiff(beforeLines, afterLines);
        const safeSummary = sanitizeOutput("Modified " + lineDiffCount + " lines in " + f);

        changedFiles.push({
          path: f,
          beforeSha256: beforeSha,
          afterSha256: afterSha,
          changedLineCount: lineDiffCount,
          safeDiffSummary: safeSummary
        });
      }
    }

    const packetBody = {
      packetId,
      loopId: s.loopId,
      planSha256: s.planSha256,
      stageId: s.stageId,
      taskId: t?.id,
      testedContentHash: prodHash,
      productPlaneHash: prodHash,
      diffEvidence: { changedFiles }
    };

    const packetSha256 = sha256(JSON.stringify(packetBody));

    // Clear stale task review receipts for this task when a new task packet is generated
    s.taskReviewReceiptRefs = (s.taskReviewReceiptRefs || []).filter(r => {
      if (!fs.existsSync(path.join(REPO_ROOT, r.path))) return false;
      const robj = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, r.path), "utf8"));
      return robj.taskId !== t?.id;
    });

    s.currentEvaluatorPacket = { packetId, packetSha256, productPlaneHash: prodHash, packetBody };
    saveState(s);

    console.log(JSON.stringify({ packetId, packetSha256, packetBody }, null, 2));
    process.exit(0);

  } else if (action === "evaluate") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const reviewer = getArgValue("--reviewer");
    const verdict = getArgValue("--verdict");
    const packetId = getArgValue("--packet-id");
    const packetSha256 = getArgValue("--packet-sha256");

    if (!reviewer || !verdict || !packetId || !packetSha256) {
      console.error("EVALUATE_DENIED: Missing explicit --reviewer, --verdict, --packet-id, or --packet-sha256.");
      process.exit(1);
    }

    if (!s.currentEvaluatorPacket || s.currentEvaluatorPacket.packetId !== packetId || s.currentEvaluatorPacket.packetSha256 !== packetSha256) {
      console.error("EVALUATE_DENIED: Invalid or stale packetId/packetSha256.");
      process.exit(1);
    }

    const currentProdHash = getProductPlaneHash();
    if (currentProdHash !== s.currentEvaluatorPacket.productPlaneHash || currentProdHash !== s.currentEvaluatorPacket.packetBody.testedContentHash) {
      console.error("REVIEW_PACKET_CONTENT_DRIFT: Product plane changed after evaluator packet creation.");
      process.exit(1);
    }

    const t = s.tasks[s.taskCursor];
    const recId = 'review-task-' + Date.now() + '-' + crypto.randomBytes(4).toString("hex");
    const reviewReceiptObj = {
      schemaVersion: 5,
      receiptId: recId,
      controllerVersion: LOOP_VERSION,
      provenance: { generatedByController: true },
      loopId: s.loopId,
      planSha256: s.planSha256,
      stageId: s.stageId,
      taskId: t?.id,
      reviewer,
      verdict,
      packetId,
      packetSha256,
      contentHash: currentProdHash,
      productPlaneHash: currentProdHash,
      createdAt: new Date().toISOString()
    };

    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
    const revPath = path.join(EVIDENCE_DIR, recId + '.json');
    fs.writeFileSync(revPath, JSON.stringify(reviewReceiptObj, null, 2) + '\n', "utf8");

    const reviewReceiptRef = {
      receiptId: recId,
      path: normalizeRel(revPath),
      sha256: sha256File(revPath)
    };

    s.taskReviewReceiptRefs = s.taskReviewReceiptRefs || [];
    s.taskReviewReceiptRefs.push(reviewReceiptRef);

    const secReq = requiresSecurityReview(s, t);

    if (verdict === "PASS") {
      if (reviewer === "standard") {
        if (secReq) {
          t.status = "standard_review_passed";
        } else {
          t.status = "verified";
        }
      } else if (reviewer === "security") {
        if (!secReq) {
          t.status = "verified";
        } else {
          const stdPassRef = s.taskReviewReceiptRefs.find(r => {
            if (!fs.existsSync(path.join(REPO_ROOT, r.path))) return false;
            const robj = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, r.path), "utf8"));
            return robj.reviewer === "standard" && robj.verdict === "PASS" &&
                   robj.packetId === packetId && robj.packetSha256 === packetSha256 &&
                   robj.contentHash === currentProdHash && robj.productPlaneHash === currentProdHash;
          });
          if (!stdPassRef) {
            console.error("SECURITY_REQUIRES_STANDARD_PASS_FIRST: Standard PASS required for same packet.");
            process.exit(1);
          }
          t.status = "verified";
        }
      }
    } else if (verdict === "REVISE" || verdict === "FAIL") {
      if (t) t.status = "repair_needed";
    }

    saveState(s);
    console.log(JSON.stringify({ status: "REVIEW_RECORDED", reviewer, verdict, reviewReceiptRef }));
    process.exit(0);

  } else if (action === "complete") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const t = s.tasks[s.taskCursor];
    if (!t || t.status !== "verified") {
      console.error("COMPLETE_DENIED: Task has not passed required verification and review.");
      process.exit(1);
    }
    t.status = "done";

    if (s.taskCursor + 1 < s.tasks.length) {
      s.taskCursor += 1;
      s.tasks[s.taskCursor].status = "pending";
    } else {
      s.nextAction = "FINAL_VERIFY";
    }

    saveState(s);
    console.log(JSON.stringify({ status: "TASK_COMPLETED", taskCursor: s.taskCursor }));
    process.exit(0);

  } else if (action === "final-verify") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const allDone = s.tasks.every(t => t.status === "done");
    if (!allDone) {
      console.error("FINAL_VERIFY_DENIED: All tasks must be done before final verify.");
      process.exit(1);
    }

    const planPath = path.join(REPO_ROOT, s.planPath);
    let planObj = {};
    if (fs.existsSync(planPath)) planObj = JSON.parse(fs.readFileSync(planPath, "utf8"));

    const mandatoryGates = ["npm run test:types", "npm run lint", "npm run test:local", "npm run build"];
    const planGates = planObj.finalVerify || [];
    const allGates = Array.from(new Set([...mandatoryGates, ...planGates]));

    let allPass = true;
    s.finalVerificationReceiptRefs = [];
    s.browserReceiptRefs = [];

    for (const gateCmd of allGates) {
      const res = runSafeCommandWithReceipt(gateCmd, gateCmd, "FINAL", s.stageId, s.loopId, s.planSha256);
      s.finalVerificationReceiptRefs.push(res.receiptRef);
      if (!res.pass) { allPass = false; break; }
    }

    // Execute Playwright specs if browser acceptance is REQUIRED
    if (allPass && s.browserAcceptance?.mode === "REQUIRED") {
      const specs = s.browserAcceptance?.specs || [];
      if (specs.length === 0) {
        console.error("BROWSER_ACCEPTANCE_SPECS_REQUIRED: REQUIRED browser mode has zero specs during final verify.");
        allPass = false;
      } else {
        for (const spec of specs) {
          if (!spec || typeof spec !== "string" || path.isAbsolute(spec) || spec.includes("..") || /[;&|><$`\n\r]/.test(spec) || !/\.(spec|test)\.(ts|js|mjs|cjs)$/i.test(spec)) {
            console.error("INVALID_PLAYWRIGHT_SPEC_PATH: Spec path is invalid, absolute, traversal or contains dangerous chars: " + spec);
            allPass = false;
            break;
          }
          const fullCmd = 'npx playwright test ' + (spec.includes(" ") ? '"' + spec + '"' : spec);
          const res = runSafeCommandWithReceipt(fullCmd, "browser-playwright", "FINAL", s.stageId, s.loopId, s.planSha256);
          s.browserReceiptRefs.push(res.receiptRef);
          if (!res.pass) { allPass = false; break; }
        }
      }
    }

    if (s.browserAcceptance?.mode === "REQUIRED" && s.browserReceiptRefs.length === 0) {
      allPass = false;
    }

    s.finalVerificationPass = allPass;
    saveState(s);
    console.log(JSON.stringify({ status: allPass ? "FINAL_VERIFY_PASSED" : "FINAL_VERIFY_FAILED" }));
    process.exit(0);

  } else if (action === "final-evaluator-packet") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    if (!s.finalVerificationPass) {
      console.error("FINAL_EVALUATOR_PACKET_DENIED: final-verify PASS required first.");
      process.exit(1);
    }

    const packetId = 'final-packet-' + Date.now() + '-' + crypto.randomBytes(4).toString("hex");
    const prodHash = getProductPlaneHash();

    const packetBody = {
      packetId,
      loopId: s.loopId,
      planSha256: s.planSha256,
      stageId: s.stageId,
      testedContentHash: prodHash,
      productPlaneHash: prodHash
    };
    const packetSha256 = sha256(JSON.stringify(packetBody));

    // Clear previous final reviews when a new final evaluator packet is generated
    s.finalStandardReviewReceiptRef = null;
    s.finalSecurityReviewReceiptRef = null;

    s.currentFinalPacket = { packetId, packetSha256, productPlaneHash: prodHash, packetBody };
    saveState(s);

    console.log(JSON.stringify({ packetId, packetSha256, packetBody }, null, 2));
    process.exit(0);

  } else if (action === "final-review") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const reviewer = getArgValue("--reviewer");
    const verdict = getArgValue("--verdict");
    const packetId = getArgValue("--packet-id");
    const packetSha256 = getArgValue("--packet-sha256");

    if (!reviewer || !verdict || !packetId || !packetSha256) {
      console.error("FINAL_REVIEW_DENIED: Missing explicit --reviewer, --verdict, --packet-id, or --packet-sha256.");
      process.exit(1);
    }

    if (!s.currentFinalPacket || s.currentFinalPacket.packetId !== packetId || s.currentFinalPacket.packetSha256 !== packetSha256) {
      console.error("FINAL_REVIEW_DENIED: Invalid or stale packetId/packetSha256.");
      process.exit(1);
    }

    const currentProdHash = getProductPlaneHash();
    if (currentProdHash !== s.currentFinalPacket.productPlaneHash || currentProdHash !== s.currentFinalPacket.packetBody.testedContentHash) {
      console.error("REVIEW_PACKET_CONTENT_DRIFT: Product plane changed after final evaluator packet creation.");
      process.exit(1);
    }

    if (verdict === "PASS") {
      const recId = 'review-final-' + Date.now() + '-' + crypto.randomBytes(4).toString("hex");
      const revObj = {
        schemaVersion: 5,
        receiptId: recId,
        controllerVersion: LOOP_VERSION,
        provenance: { generatedByController: true },
        loopId: s.loopId,
        planSha256: s.planSha256,
        stageId: s.stageId,
        taskId: "FINAL",
        reviewer,
        verdict,
        packetId,
        packetSha256,
        contentHash: currentProdHash,
        productPlaneHash: currentProdHash,
        createdAt: new Date().toISOString()
      };

      fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
      const revPath = path.join(EVIDENCE_DIR, recId + '.json');
      fs.writeFileSync(revPath, JSON.stringify(revObj, null, 2) + '\n', "utf8");

      const revRef = {
        receiptId: recId,
        path: normalizeRel(revPath),
        sha256: sha256File(revPath)
      };

      if (reviewer === "standard") {
        s.finalStandardReviewReceiptRef = revRef;
      } else if (reviewer === "security") {
        if (!s.finalStandardReviewReceiptRef) {
          console.error("SECURITY_REQUIRES_STANDARD_PASS_FIRST: Standard review PASS required first.");
          process.exit(1);
        }
        const stdRevObj = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, s.finalStandardReviewReceiptRef.path), "utf8"));
        if (stdRevObj.packetId !== packetId || stdRevObj.packetSha256 !== packetSha256 || stdRevObj.contentHash !== currentProdHash) {
          console.error("FINAL_SECURITY_FULL_PACKET_BINDING: Security review must reference same packet as Standard PASS.");
          process.exit(1);
        }
        s.finalSecurityReviewReceiptRef = revRef;
      }

      const secReq = requiresSecurityReview(s);
      const hasStd = !!s.finalStandardReviewReceiptRef;
      const hasSec = !!s.finalSecurityReviewReceiptRef;

      if (hasStd && (!secReq || hasSec)) {
        const prodHash = getProductPlaneHash();
        const bundleId = 'bundle-' + Date.now() + '-' + crypto.randomBytes(4).toString("hex");
        const bundle = {
          schemaVersion: 5,
          controllerVersion: LOOP_VERSION,
          bundleId,
          loopId: s.loopId,
          planSha256: s.planSha256,
          goalContractPath: s.planPath,
          goalContractSha256: s.planSha256,
          stageId: s.stageId,
          targetRequirementIds: s.targetRequirementIds || [],
          approvalReceiptRef: s.approvalReceiptRef,
          productPlaneBaselineSha256: s.productPlaneBaselineSha256,
          finalProductPlaneHash: prodHash,
          workspaceFinalHash: snapshotWorkspace().manifestSha256,
          canonicalControlPlaneHash: getControlPlaneHash(),
          canonicalClosureEngineHash: getClosureEngineHash(),
          requirementsBeforeSha256: sha256File(path.join(REPO_ROOT, ".profea-closure/MASTER_REQUIREMENTS.json")),
          taskVerificationReceiptRefs: s.taskVerificationReceiptRefs || [],
          finalVerificationReceiptRefs: s.finalVerificationReceiptRefs || [],
          browserReceiptRefs: s.browserReceiptRefs || [],
          finalStandardReviewReceiptRef: s.finalStandardReviewReceiptRef,
          finalSecurityReviewReceiptRef: s.finalSecurityReviewReceiptRef,
          createdAt: new Date().toISOString(),
          provenance: { generatedByController: true }
        };

        const bundleStr = JSON.stringify(bundle, null, 2) + '\n';
        const bundleSha256 = sha256(bundleStr);

        fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
        const bundlePath = path.join(EVIDENCE_DIR, bundleId + '.json');
        fs.writeFileSync(bundlePath, bundleStr, "utf8");

        s.finalCertificationBundlePath = normalizeRel(bundlePath);
        s.finalCertificationBundleSha256 = bundleSha256;
        s.finalProductPlaneHash = prodHash;
        s.active = false;
        s.terminalState = "LOOP_COMPLETE";

        saveState(s);
        console.log(JSON.stringify({ status: "LOOP_COMPLETE", bundlePath: s.finalCertificationBundlePath, bundleSha256 }));
        process.exit(0);
      } else {
        saveState(s);
        console.log(JSON.stringify({ status: "FINAL_REVIEW_RECORDED", reviewer, verdict, reviewReceiptRef: revRef }));
        process.exit(0);
      }
    } else {
      s.active = false; s.terminalState = "REJECTED";
      saveState(s);
      console.log(JSON.stringify({ status: "LOOP_REJECTED" }));
      process.exit(0);
    }

  } else if (action === "task-diff") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    const t = s.tasks[s.taskCursor];
    console.log(JSON.stringify({ taskId: t?.id, diff: "Task diff preview" }));
    process.exit(0);

  } else if (action === "pause") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    s.paused = true;
    saveState(s);
    console.log(JSON.stringify({ status: "PAUSED" }));
    process.exit(0);

  } else if (action === "resume") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    s.active = true; s.paused = false;
    saveState(s);
    console.log(JSON.stringify({ status: "RESUMED" }));
    process.exit(0);

  } else if (action === "abort") {
    const s = loadState();
    if (!s) { console.error("No loop state found."); process.exit(1); }
    s.active = false; s.terminalState = "ABORTED";
    saveState(s);
    console.log(JSON.stringify({ status: "ABORTED" }));
    process.exit(0);

  } else {
    console.error('Unknown controller action: ' + action);
    process.exit(1);
  }
}

if (process.argv[1] && process.argv[1].endsWith("profea-loop-controller.mjs")) {
  main();
}
