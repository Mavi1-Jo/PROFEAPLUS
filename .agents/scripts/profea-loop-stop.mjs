import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  loadMasterRun,
  saveMasterRun,
  recordMasterCheckpoint,
  evaluateProgressWatchdog,
  isCurrentPhaseComplete,
  advanceMasterPhase,
  executeAutoHandoff
} from './profea-master-run.mjs';

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
const input = raw.trim() ? JSON.parse(raw) : {};
const workspace = path.resolve(String((input.workspacePaths ?? [])[0] ?? process.cwd()));
const statePath = path.join(workspace, ".profea-loop", "state.json");
const stop = (reason = "") => { process.stdout.write(JSON.stringify({ decision: "stop", reason })); process.exit(0); };

function delegateRecordStop(action, extraFlags = []) {
  const ctrlScript = path.join(workspace, ".agents", "scripts", "profea-loop-controller.mjs");
  try {
    execFileSync(process.execPath, [ctrlScript, "record-stop", "--action", action, ...extraFlags], { encoding: "utf8" });
  } catch (err) {
    // Non-fatal if legacy record-stop is absent
  }
}

// -------------------------------------------------------------------------------------
// 1. MASTER RUN GOVERNANCE
// -------------------------------------------------------------------------------------
const masterRun = loadMasterRun(workspace);
if (masterRun && masterRun.masterRunActive) {
  if (masterRun.masterRunStatus === "COMPLETE") {
    stop("Master Run complete. All phases certified and verified.");
  }
  if (masterRun.masterRunStatus === "BLOCKED_TRUE") {
    stop(`Master Run blocked by true blocker: ${masterRun.stopReason}`);
  }
  if (masterRun.masterRunStatus === "PAUSED_QUOTA") {
    stop("Master Run paused for quota/account handoff; resume with /profea-account-resume or resume-master after account switch.");
  }

  const terminationReason = String(input.terminationReason ?? "");
  const terminationError = String(input.error ?? "");

  // A. Auto Quota / Rate-limit Handoff
  if (terminationReason === "error" && /(?:quota|rate[ -]?limit|resource[_ -]?exhausted|429|usage limit|model[_ -]?unavailable)/i.test(terminationError)) {
    executeAutoHandoff(masterRun, workspace, "QUOTA_OR_RATE_LIMIT");
    stop("Quota/rate limit detected. Auto-handoff captured. Master Run paused; safe to switch account/model.");
  }

  // B. Max Steps Exceeded: Persist checkpoint and continue autonomously if platform supports it
  if (terminationReason === "max_steps_exceeded") {
    recordMasterCheckpoint(masterRun, workspace, "MAX_STEPS_EXCEEDED");
    process.stdout.write(JSON.stringify({
      decision: "continue",
      reason: `Max steps reached in Phase ${masterRun.currentPhase}; auto-checkpoint persisted. Continuing Master Run from cursor ${masterRun.currentCursor}.`
    }));
    process.exit(0);
  }

  // C. Error in Task: Recoverable test / tool failure handled by progress watchdog
  if (terminationReason === "error") {
    const watchdog = evaluateProgressWatchdog(masterRun, workspace, terminationError);
    if (!watchdog.proceed) {
      masterRun.masterRunStatus = "BLOCKED_TRUE";
      masterRun.stopReason = watchdog.reason;
      saveMasterRun(masterRun, workspace);
      stop(`Progress Watchdog: ${watchdog.reason}`);
    }
    process.stdout.write(JSON.stringify({
      decision: "continue",
      reason: `Task error observed in Phase ${masterRun.currentPhase}; proceeding to repair iteration. ${watchdog.reason}`
    }));
    process.exit(0);
  }

  // D. Phase Complete Check: Auto advance phase!
  if (isCurrentPhaseComplete(masterRun, workspace)) {
    const advanceRes = advanceMasterPhase(masterRun, workspace);
    if (advanceRes.isFinalComplete) {
      stop("Master Run complete. All phases certified and final verification passed.");
    }
    process.stdout.write(JSON.stringify({
      decision: "continue",
      reason: `Phase ${advanceRes.completedPhase} complete. Auto-advanced to Phase ${advanceRes.newPhase}. Continuing Master Run autonomously.`
    }));
    process.exit(0);
  }

  // E. Normal Turn End / Model Stop: Watchdog check replaces arbitrary 60m / 6-36 stop
  const watchdog = evaluateProgressWatchdog(masterRun, workspace, null);
  if (!watchdog.proceed) {
    masterRun.masterRunStatus = "BLOCKED_TRUE";
    masterRun.stopReason = watchdog.reason;
    saveMasterRun(masterRun, workspace);
    stop(`Progress Watchdog halted execution: ${watchdog.reason}`);
  }

  process.stdout.write(JSON.stringify({
    decision: "continue",
    reason: `Continue PROFEA Master Run ${masterRun.masterRunId}. Phase ${masterRun.currentPhase}. Task ${masterRun.currentTask}. NextAction: ${masterRun.nextAction || 'EXECUTE'}.`
  }));
  process.exit(0);
}

// -------------------------------------------------------------------------------------
// 2. LEGACY SINGLE DECISION LOOP GOVERNANCE (Fallback when Master Run is inactive)
// -------------------------------------------------------------------------------------
if (!fs.existsSync(statePath)) stop();
let s;
try { s = JSON.parse(fs.readFileSync(statePath, "utf8")); } catch { stop("Loop state unreadable; stopping safely."); }
if (!s.active || s.paused || s.terminalState) stop(s.terminalState ? `Loop terminal state: ${s.terminalState}` : "Loop inactive or paused.");
if (String(input.conversationId ?? "") !== String(s.supervisorConversationId ?? "")) stop("Only the designated loop orchestrator may auto-continue.");
if (!input.fullyIdle) stop("Background work is still active; do not create another iteration.");

const terminationReason = String(input.terminationReason ?? "");
const terminationError = String(input.error ?? "");
if (terminationReason === "error" && /(?:quota|rate[ -]?limit|resource[_ -]?exhausted|429|usage limit)/i.test(terminationError)) {
  delegateRecordStop("pause-quota", ["--reason", "QUOTA_OR_RATE_LIMIT"]);
  stop("Quota/rate limit detected. Loop paused; use handoff and manual account switch only.");
}
if (["error", "max_steps_exceeded"].includes(terminationReason)) {
  delegateRecordStop("agent-error", ["--reason", `AGENT_${terminationReason.toUpperCase()}`]);
  stop(`Agent terminated with ${terminationReason}; human review required.`);
}

const elapsed = (Date.now() - Date.parse(s.startedAt)) / 60000;
const estimatedCycles = (s.maxIterations ?? 4) * (4 + (s.maxRepairsPerTask ?? 1) + (s.maxAutoReplans ?? 1));
const maxStops = Math.max(6, Math.min(36, estimatedCycles));
if (elapsed > (s.maxMinutes ?? 60) || (s.stopContinuations ?? 0) >= maxStops) {
  delegateRecordStop("budget-exhausted", ["--reason", "BUDGET_EXHAUSTED"]);
  stop("Decision Loop budget exhausted; preserve state and request human review.");
}

delegateRecordStop("increment-continuation");
process.stdout.write(JSON.stringify({
  decision: "continue",
  reason: `Continue PROFEA Decision Loop ${s.loopId}. First run controller status and execute only nextAction. Continuation ${(s.stopContinuations ?? 0) + 1}/${maxStops}.`
}));
