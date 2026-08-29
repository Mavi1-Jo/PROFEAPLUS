import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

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
    stop("RECORD_STOP_DELEGATION_FAILED: Controller record-stop failed: " + err.message);
  }
}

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
