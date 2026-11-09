import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadMasterRun } from "./profea-master-run.mjs";

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
const input = raw.trim() ? JSON.parse(raw) : {};
const workspace = path.resolve(String((input.workspacePaths ?? [])[0] ?? process.cwd()));

// 1. MASTER RUN INVOCATION CONTEXT
const masterRun = loadMasterRun(workspace);
if (masterRun && masterRun.masterRunActive) {
  let msg;
  if (masterRun.resumedFromCheckpoint) {
    msg = `PROFEA MASTER RUN RESUMED. masterRunId=${masterRun.masterRunId}; status=${masterRun.masterRunStatus}; phase=${masterRun.currentPhase}/${masterRun.totalPhases}; task=${masterRun.currentTask}; nextAction=${masterRun.nextAction}; RESUME_FROM_CHECKPOINT=true; DO_NOT_REPLAN_COMPLETED_WORK=true. Resuming exact cursor without reapproval.`;
  } else {
    msg = `PROFEA MASTER RUN ACTIVE. masterRunId=${masterRun.masterRunId}; status=${masterRun.masterRunStatus}; phase=${masterRun.currentPhase}/${masterRun.totalPhases}; task=${masterRun.currentTask}; nextAction=${masterRun.nextAction}; contractHash=${masterRun.masterContractHash || 'NONE'}; lastCheckpoint=${masterRun.lastCheckpoint?.checkpointId || 'none'}. Single initial approval granted by owner. Continuous phase auto-advance and progress watchdog active.`;
  }
  process.stdout.write(JSON.stringify({ injectSteps: [{ ephemeralMessage: msg }] }));
  process.exit(0);
}

// 2. LEGACY SINGLE DECISION LOOP INVOCATION CONTEXT
const statePath = path.join(workspace, ".profea-loop", "state.json");
if (!fs.existsSync(statePath)) { process.stdout.write(JSON.stringify({ injectSteps: [] })); process.exit(0); }

let state;
try { state = JSON.parse(fs.readFileSync(statePath, "utf8")); }
catch { process.stdout.write(JSON.stringify({ injectSteps: [] })); process.exit(0); }

if (!state.active || state.paused || state.terminalState) { process.stdout.write(JSON.stringify({ injectSteps: [] })); process.exit(0); }

const conversationId = String(input.conversationId ?? "");
if (!state.supervisorConversationId && conversationId) {
  const controller = path.join(workspace, ".agents", "scripts", "profea-loop-controller.mjs");
  const r = spawnSync(process.execPath, [controller, "claim-orchestrator", "--conversation-id", conversationId], { cwd: workspace, encoding: "utf8" });
  if (r.status === 0) state = JSON.parse(fs.readFileSync(statePath, "utf8"));
}
if (state.supervisorConversationId !== conversationId) {
  process.stdout.write(JSON.stringify({ injectSteps: [] }));
  process.exit(0);
}

const t = state.tasks?.[state.taskCursor] ?? null;
const next = (() => {
  const controller = path.join(workspace, ".agents", "scripts", "profea-loop-controller.mjs");
  const r = spawnSync(process.execPath, [controller, "status"], { cwd: workspace, encoding: "utf8" });
  try { return JSON.parse(r.stdout)?.nextAction ?? "STATUS_REQUIRED"; } catch { return "STATUS_REQUIRED"; }
})();

const parent = state.parentClosure ? `; parentClosureStage=${state.parentClosure.stageId}; parentClosureStatus=${state.parentClosure.status}` : "";
const stageBits = state.stageContract ? `; targetRequirements=${(state.stageContract.targetRequirementIds??[]).join(",")}; protectedRegressionCount=${(state.protectedRequirementIds??[]).length}; requiredSkills=${(state.requiredSkills??[]).join(",")}` : "";

const msg = t
  ? `PROFEA DECISION LOOP ACTIVE. loopId=${state.loopId}${parent}${stageBits}; task=${t.id}; taskStatus=${t.status}; repairs=${t.repairs}/${state.maxRepairsPerTask}; replans=${t.replans ?? 0}/${state.maxAutoReplans}; nextAction=${next}. Architecture is ORCHESTRATOR -> PLANNER -> EXECUTOR -> deterministic evidence -> EVALUATOR. Use only controller packets. One writer. Evaluator blind to executor rationale. Obey terminal/HUMAN states.`
  : `PROFEA DECISION LOOP ACTIVE. loopId=${state.loopId}${parent}${stageBits}; allTasksCompleted=${state.allTasksCompleted}; nextAction=${next}. Completion still requires final verification AND independent final evaluation on the same content hash.`;

process.stdout.write(JSON.stringify({ injectSteps: [{ ephemeralMessage: msg }] }));
