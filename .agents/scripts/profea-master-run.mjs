import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync, execSync } from "node:child_process";

export const MASTER_RUN_SCHEMA = 1;
export const MASTER_RUN_STATUSES = [
  "NOT_STARTED",
  "AWAITING_INITIAL_APPROVAL",
  "RUNNING",
  "CHECKPOINTING",
  "PAUSED_QUOTA",
  "BLOCKED_TRUE",
  "FINALIZING",
  "COMPLETE"
];

export function getMasterRunPath(baseDir = process.cwd()) {
  return path.join(baseDir, ".profea-loop", "master-run.json");
}

export function sha256(data) {
  return crypto.createHash("sha256").update(typeof data === "string" ? data : Buffer.from(data)).digest("hex");
}

export function sha256File(fp) {
  if (!fp || !fs.existsSync(fp)) return null;
  return crypto.createHash("sha256").update(fs.readFileSync(fp)).digest("hex");
}

export function resolveMasterPhase(state) {
  if (!state || typeof state !== "object") return 0;
  const raw = state.masterPhase ?? state.currentPhase ?? state.master_phase;
  if (typeof raw === "number" && !Number.isNaN(raw)) return raw;
  if (typeof raw === "string" && raw.trim() !== "" && !Number.isNaN(Number(raw))) {
    return Number(raw);
  }
  return 0;
}

export function normalizeMasterRunState(state) {
  if (!state || typeof state !== "object") return state;
  const canonicalPhase = resolveMasterPhase(state);
  state.masterPhase = canonicalPhase;
  state.currentPhase = canonicalPhase;
  return state;
}

export function loadMasterRun(baseDir = process.cwd()) {
  const p = getMasterRunPath(baseDir);
  if (!fs.existsSync(p)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(p, "utf8"));
    return normalizeMasterRunState(raw);
  } catch {
    return null;
  }
}

export function saveMasterRun(masterRun, baseDir = process.cwd()) {
  if (masterRun && typeof masterRun === "object") {
    normalizeMasterRunState(masterRun);
  }
  const p = getMasterRunPath(baseDir);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(masterRun, null, 2) + "\n", "utf8");
  return masterRun;
}

export function getCertifiedStage(baseDir = process.cwd()) {
  const stagePath = path.join(baseDir, ".profea-closure", "CURRENT_STAGE.json");
  if (fs.existsSync(stagePath)) {
    try {
      const s = JSON.parse(fs.readFileSync(stagePath, "utf8"));
      return { stageId: s.stage_id ?? 12, status: s.status ?? "PASSED", certifiedAt: s.certified_at ?? null };
    } catch {}
  }
  return { stageId: 12, status: "PASSED", certifiedAt: null };
}

export function initMasterRun({
  masterRunId = null,
  masterPrompt = "",
  masterContract = null,
  masterContractPath = null,
  baseDir = process.cwd(),
  phases = []
} = {}) {
  const certStage = getCertifiedStage(baseDir);
  const runId = masterRunId || `master-run-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  
  let contractObj = masterContract;
  if (!contractObj && masterContractPath && fs.existsSync(masterContractPath)) {
    contractObj = JSON.parse(fs.readFileSync(masterContractPath, "utf8"));
  }

  const promptHash = masterPrompt ? sha256(masterPrompt) : null;
  const contractHash = contractObj ? sha256(JSON.stringify(contractObj)) : null;

  const allowedFiles = contractObj?.scopeEnvelope?.writeRoots || contractObj?.allowedFiles || [];
  const configuredPhases = phases.length > 0 ? phases : (contractObj?.phases || [
    { phaseIndex: 0, name: "PHASE_0_FOUNDATION", status: "PENDING", tasks: ["TASK-00"] },
    { phaseIndex: 1, name: "PHASE_1_CORE", status: "PENDING", tasks: ["TASK-01"] }
  ]);

  const state = {
    schemaVersion: MASTER_RUN_SCHEMA,
    masterRunId: runId,
    masterRunActive: true,
    masterRunStatus: "AWAITING_INITIAL_APPROVAL",
    certificationStage: certStage.stageId,
    certificationStatus: certStage.status,
    masterPromptHash: promptHash,
    masterContractHash: contractHash,
    masterContractPath: masterContractPath || null,
    ownerApproved: false,
    approvedAt: null,
    approvedBy: null,
    masterPhase: 0,
    currentPhase: 0,
    totalPhases: configuredPhases.length,
    currentTask: configuredPhases[0]?.tasks?.[0] || "TASK-00",
    currentCursor: `phase-0-task-0`,
    nextAction: "WAIT_FOR_INITIAL_APPROVAL",
    lastProgressAt: new Date().toISOString(),
    handoffStatus: "NONE",
    stopReason: null,
    resumedFromCheckpoint: false,
    watchdog: {
      consecutiveNoProgressCount: 0,
      maxConsecutiveNoProgress: 3,
      identicalFailureCount: 0,
      maxIdenticalFailures: 3,
      lastProgressHash: null,
      lastFailureSignature: null
    },
    scope: {
      allowedFiles: allowedFiles.map((f) => String(f).replaceAll("\\", "/").toLowerCase()),
      writeRoots: (contractObj?.scopeEnvelope?.writeRoots || allowedFiles).map((f) => String(f).replaceAll("\\", "/").toLowerCase()),
      allowNewMigrations: contractObj?.scopeEnvelope?.allowNewMigration ?? false
    },
    phases: configuredPhases.map((p, idx) => ({
      phaseIndex: idx,
      name: p.name || `PHASE_${idx}`,
      status: idx === 0 ? "PENDING" : "QUEUED",
      tasks: p.tasks || [`TASK-${idx}-01`],
      allowedFiles: (p.allowedFiles || allowedFiles).map((f) => String(f).replaceAll("\\", "/").toLowerCase()),
      completedAt: null
    })),
    checkpoints: []
  };

  saveMasterRun(state, baseDir);
  return state;
}

export function approveMasterRun({
  approvalNonce = null,
  approver = "OWNER",
  baseDir = process.cwd()
} = {}) {
  const state = loadMasterRun(baseDir);
  if (!state) throw new Error("No active Master Run found to approve.");
  if (!state.masterRunActive) throw new Error("Master Run is not active.");

  state.ownerApproved = true;
  state.approvedAt = new Date().toISOString();
  state.approvedBy = approver;
  state.masterRunStatus = "RUNNING";
  state.nextAction = "EXECUTE_PHASE_0";
  state.lastProgressAt = new Date().toISOString();
  
  // Set first phase to RUNNING
  if (state.phases[0]) {
    state.phases[0].status = "RUNNING";
  }

  // Record initial approval checkpoint
  recordMasterCheckpoint(state, baseDir, "INITIAL_APPROVAL", { approvalNonce });
  saveMasterRun(state, baseDir);
  return state;
}

export function recordMasterCheckpoint(state, baseDir = process.cwd(), trigger = "PROGRESS", metadata = {}) {
  let gitSnapshot = { branch: "unknown", head: "unknown", statusHash: null, diffHash: null };
  try {
    const cwd = baseDir;
    const branch = execFileSync("git", ["branch", "--show-current"], { cwd, encoding: "utf8" }).trim();
    const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8" }).trim();
    const statusOut = execFileSync("git", ["status", "--porcelain=v1", "--untracked-files=all"], { cwd, encoding: "utf8" });
    const diffOut = execFileSync("git", ["diff", "--binary"], { cwd, encoding: "utf8" });
    gitSnapshot = {
      branch,
      head,
      statusHash: sha256(statusOut),
      diffHash: sha256(diffOut)
    };
  } catch {}

  const activePhase = resolveMasterPhase(state);
  const checkpointId = `chk-${state.masterRunId}-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const chk = {
    checkpointId,
    trigger,
    phase: activePhase,
    masterPhase: activePhase,
    task: state.currentTask,
    cursor: state.currentCursor,
    nextAction: state.nextAction,
    timestamp: new Date().toISOString(),
    git: gitSnapshot,
    masterContractHash: state.masterContractHash,
    masterPromptHash: state.masterPromptHash,
    metadata
  };

  if (!Array.isArray(state.checkpoints)) {
    state.checkpoints = [];
  }
  state.checkpoints.push(chk);
  state.lastCheckpoint = chk;
  if (gitSnapshot.head && gitSnapshot.head !== "unknown") {
    state.currentHead = gitSnapshot.head;
  }
  saveMasterRun(state, baseDir);
  return chk;
}

export function evaluateProgressWatchdog(state, baseDir = process.cwd(), currentError = null) {
  const watchdog = state.watchdog || {
    consecutiveNoProgressCount: 0,
    maxConsecutiveNoProgress: 3,
    identicalFailureCount: 0,
    maxIdenticalFailures: 3,
    lastProgressHash: null,
    lastFailureSignature: null
  };

  // Compute current progress signature: cursor + git diff/status hash + test evidence count
  let currentGitDiff = "";
  try {
    currentGitDiff = execFileSync("git", ["diff", "--stat"], { cwd: baseDir, encoding: "utf8" });
  } catch {}
  
  const activePhase = resolveMasterPhase(state);
  const progressSignature = sha256(`${activePhase}:${state.currentTask}:${state.currentCursor}:${currentGitDiff}`);

  if (currentError) {
    const errSig = sha256(String(currentError).slice(0, 300));
    if (watchdog.lastFailureSignature === errSig) {
      watchdog.identicalFailureCount = (watchdog.identicalFailureCount || 0) + 1;
    } else {
      watchdog.identicalFailureCount = 1;
      watchdog.lastFailureSignature = errSig;
    }

    if (watchdog.identicalFailureCount >= watchdog.maxIdenticalFailures) {
      return {
        proceed: false,
        reason: `PROGRESS_WATCHDOG_TRIPPED: Identical failure signature observed ${watchdog.identicalFailureCount} times in phase ${activePhase} task ${state.currentTask}.`
      };
    }
  } else {
    watchdog.identicalFailureCount = 0;
    watchdog.lastFailureSignature = null;
  }

  // Check if progress signature has changed
  if (watchdog.lastProgressHash && watchdog.lastProgressHash === progressSignature) {
    watchdog.consecutiveNoProgressCount = (watchdog.consecutiveNoProgressCount || 0) + 1;
    if (watchdog.consecutiveNoProgressCount >= watchdog.maxConsecutiveNoProgress) {
      return {
        proceed: false,
        reason: `PROGRESS_WATCHDOG_TRIPPED: No verifiable progress across ${watchdog.consecutiveNoProgressCount} iterations in phase ${activePhase}.`
      };
    }
  } else {
    // Progress made!
    watchdog.consecutiveNoProgressCount = 0;
    watchdog.lastProgressHash = progressSignature;
    state.lastProgressAt = new Date().toISOString();
  }

  state.watchdog = watchdog;
  saveMasterRun(state, baseDir);
  return {
    proceed: true,
    reason: `Progress OK. Iteration count: ${watchdog.consecutiveNoProgressCount}/${watchdog.maxConsecutiveNoProgress}.`
  };
}

export function isCurrentPhaseComplete(state, baseDir = process.cwd()) {
  // Check if the current phase decision loop is marked complete or all tasks of the phase are verified
  const activePhase = resolveMasterPhase(state);
  const currentPhaseObj = state.phases ? state.phases[activePhase] : null;
  if (!currentPhaseObj) return true;
  if (currentPhaseObj.status === "COMPLETED") return true;

  // Also check .profea-loop/state.json if a phase decision loop was active
  const loopPath = path.join(baseDir, ".profea-loop", "state.json");
  if (fs.existsSync(loopPath)) {
    try {
      const loop = JSON.parse(fs.readFileSync(loopPath, "utf8"));
      if (loop.terminalState === "LOOP_COMPLETE" || loop.loopState === "LOOP_COMPLETE" || loop.allTasksCompleted) {
        return true;
      }
    } catch {}
  }
  return false;
}

export function advanceMasterPhase(state, baseDir = process.cwd()) {
  const completedPhase = resolveMasterPhase(state);
  if (state.phases && state.phases[completedPhase]) {
    state.phases[completedPhase].status = "COMPLETED";
    state.phases[completedPhase].completedAt = new Date().toISOString();
  }

  recordMasterCheckpoint(state, baseDir, "PHASE_COMPLETE", { completedPhase });

  const nextPhaseIdx = completedPhase + 1;
  if (nextPhaseIdx >= state.totalPhases) {
    // All phases complete! Transition to FINALIZING / COMPLETE
    state.masterPhase = nextPhaseIdx;
    state.currentPhase = nextPhaseIdx;
    state.masterRunStatus = "COMPLETE";
    state.nextAction = "MASTER_COMPLETE";
    recordMasterCheckpoint(state, baseDir, "MASTER_COMPLETE");
    saveMasterRun(state, baseDir);
    return { isFinalComplete: true, completedPhase, newPhase: nextPhaseIdx };
  }

  // Advance to next phase
  state.masterPhase = nextPhaseIdx;
  state.currentPhase = nextPhaseIdx;
  if (state.phases && state.phases[nextPhaseIdx]) {
    state.phases[nextPhaseIdx].status = "RUNNING";
    state.currentTask = state.phases[nextPhaseIdx].tasks?.[0] || `TASK-${nextPhaseIdx}-01`;
  }
  state.currentCursor = `phase-${nextPhaseIdx}-task-0`;
  state.nextAction = `EXECUTE_PHASE_${nextPhaseIdx}`;
  if (state.watchdog) {
    state.watchdog.consecutiveNoProgressCount = 0;
    state.watchdog.identicalFailureCount = 0;
  }
  state.lastProgressAt = new Date().toISOString();

  // Reset single decision loop state file so next phase starts clean without residual terminalState
  const loopPath = path.join(baseDir, ".profea-loop", "state.json");
  if (fs.existsSync(loopPath)) {
    try {
      const oldLoop = JSON.parse(fs.readFileSync(loopPath, "utf8"));
      oldLoop.active = false;
      oldLoop.terminalState = "PHASE_ARCHIVED";
      fs.writeFileSync(loopPath, JSON.stringify(oldLoop, null, 2) + "\n", "utf8");
    } catch {}
  }

  recordMasterCheckpoint(state, baseDir, "PHASE_ADVANCE", { fromPhase: completedPhase, toPhase: nextPhaseIdx });
  saveMasterRun(state, baseDir);
  return { isFinalComplete: false, completedPhase, newPhase: nextPhaseIdx };
}

export function executeAutoHandoff(state, baseDir = process.cwd(), reason = "QUOTA_OR_RATE_LIMIT") {
  state.masterRunStatus = "PAUSED_QUOTA";
  state.handoffStatus = "SAFE_TO_SWITCH";
  state.stopReason = reason;

  // Record checkpoint
  const chk = recordMasterCheckpoint(state, baseDir, "AUTO_HANDOFF", { reason });

  // Capture git state to .agents/state/profea-handoff-state.json
  const handoffScript = path.join(baseDir, ".agents", "scripts", "profea-handoff-state.mjs");
  if (fs.existsSync(handoffScript)) {
    try {
      execFileSync(process.execPath, [handoffScript, "capture"], { cwd: baseDir, encoding: "utf8" });
    } catch {}
  }

  const activePhase = resolveMasterPhase(state);
  // Write docs/agent-handoffs/CURRENT_TASK.md
  const currentTaskPath = path.join(baseDir, "docs", "agent-handoffs", "CURRENT_TASK.md");
  fs.mkdirSync(path.dirname(currentTaskPath), { recursive: true });
  const taskContent = `# PROFE A+ MASTER RUN HANDOFF
- **MasterRunId**: ${state.masterRunId}
- **Status**: PAUSED_QUOTA
- **MasterPhase**: ${activePhase}
- **CurrentPhase**: ${activePhase} / ${state.totalPhases}
- **CurrentTask**: ${state.currentTask}
- **CurrentCursor**: ${state.currentCursor}
- **NextAction**: ${state.nextAction}
- **MasterContractHash**: ${state.masterContractHash || 'NONE'}
- **MasterPromptHash**: ${state.masterPromptHash || 'NONE'}
- **LastCheckpoint**: ${chk.checkpointId}
- **Timestamp**: ${new Date().toISOString()}
- **SafeToSwitch**: SAFE_TO_SWITCH

El docente/owner puede cambiar de cuenta o modelo ahora en Antigravity. Al reiniciar, el agente reanudará automáticamente desde este checkpoint sin re-aprobación del Master Contract.
`;
  fs.writeFileSync(currentTaskPath, taskContent, "utf8");
  saveMasterRun(state, baseDir);
  return { success: true, handoffStatus: "SAFE_TO_SWITCH", checkpointId: chk.checkpointId };
}

export function resumeMasterRun({ baseDir = process.cwd() } = {}) {
  const state = loadMasterRun(baseDir);
  if (!state) throw new Error("No active Master Run found to resume.");
  if (state.masterRunStatus !== "PAUSED_QUOTA" && state.masterRunStatus !== "RUNNING") {
    throw new Error(`Master Run is in status '${state.masterRunStatus}'; cannot auto-resume.`);
  }

  // Verify git state if handoff was captured
  const handoffStatePath = path.join(baseDir, ".agents", "state", "profea-handoff-state.json");
  if (fs.existsSync(handoffStatePath)) {
    try {
      const handoffScript = path.join(baseDir, ".agents", "scripts", "profea-handoff-state.mjs");
      execFileSync(process.execPath, [handoffScript, "verify"], { cwd: baseDir, encoding: "utf8" });
    } catch (err) {
      throw new Error(`RESUME_FAILED: Workspace or git state drifted after handoff: ${err.message}`);
    }
  }

  state.masterRunStatus = "RUNNING";
  state.handoffStatus = "NONE";
  state.stopReason = null;
  state.resumedFromCheckpoint = true;
  state.lastProgressAt = new Date().toISOString();

  // Clear CURRENT_TASK.md notice
  const currentTaskPath = path.join(baseDir, "docs", "agent-handoffs", "CURRENT_TASK.md");
  if (fs.existsSync(currentTaskPath)) {
    const activePhase = resolveMasterPhase(state);
    fs.writeFileSync(currentTaskPath, `# CURRENT TASK\n\nMaster Run ${state.masterRunId} activo (Phase ${activePhase}). Sin handoff pendiente.\n`, "utf8");
  }

  recordMasterCheckpoint(state, baseDir, "RESUME_AFTER_HANDOFF");
  saveMasterRun(state, baseDir);
  return { success: true, state, resumeFrom: state.nextAction };
}

export function checkpointSafeCommit({
  message = "Safe checkpoint commit",
  baseDir = process.cwd()
} = {}) {
  const state = loadMasterRun(baseDir);
  if (!state || !state.masterRunActive || !state.ownerApproved) {
    throw new Error("SAFE_COMMIT_DENIED: Master Run is not active and approved.");
  }

  // 1. Check for secret files in status
  const statusOut = execFileSync("git", ["status", "--porcelain=v1", "--untracked-files=all"], { cwd: baseDir, encoding: "utf8" });
  const lines = statusOut.split("\n").map((l) => l.trim()).filter(Boolean);

  const secretPattern = /(?:^|\/)\.env(?:$|\.[^/]+)|credentials|secrets|\.npmrc|id_rsa|[^\s\/]+\.(?:pem|key|p12|pfx)/i;
  for (const line of lines) {
    const filePath = line.replace(/^[MADRCU?! ]+\s+/, "");
    if (secretPattern.test(filePath)) {
      throw new Error(`SAFE_COMMIT_DENIED: Working tree contains secret file '${filePath}'. Commit aborted.`);
    }
  }

  // 2. Stage only files within Master Run scope
  const stagedFiles = [];
  for (const line of lines) {
    const filePath = line.replace(/^[MADRCU?! ]+\s+/, "").replaceAll("\\", "/");
    const normalized = filePath.toLowerCase();
    
    // Check if within allowed scope
    const inScope = state.scope.allowedFiles.length === 0 || state.scope.allowedFiles.some((af) => normalized === af || normalized.startsWith(af + "/"));
    if (inScope && !normalized.startsWith(".profea-closure/") && !normalized.startsWith(".agents/")) {
      execFileSync("git", ["add", filePath], { cwd: baseDir, encoding: "utf8" });
      stagedFiles.push(filePath);
    }
  }

  if (stagedFiles.length === 0) {
    return { success: true, committed: false, reason: "NO_STAGEABLE_CHANGES_IN_SCOPE" };
  }

  // 3. Commit locally (NEVER PUSH)
  const activePhase = resolveMasterPhase(state);
  const commitMsg = `[Master Checkpoint Phase ${activePhase}] ${message}`;
  execFileSync("git", ["commit", "-m", commitMsg], { cwd: baseDir, encoding: "utf8" });

  const newHead = execFileSync("git", ["rev-parse", "HEAD"], { cwd: baseDir, encoding: "utf8" }).trim();
  state.currentHead = newHead;
  recordMasterCheckpoint(state, baseDir, "SAFE_COMMIT", { commitMsg, newHead, stagedFiles });
  return { success: true, committed: true, commitHead: newHead, stagedFiles };
}
