import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const mode = process.argv[2];
const cwd = process.cwd();
const statePath = path.join(cwd, ".agents", "state", "profea-handoff-state.json");
const run = (args) => execFileSync("git", args, { cwd, encoding: "utf8" }).replaceAll("\r\n", "\n");
const hash = (v) => crypto.createHash("sha256").update(v).digest("hex");
const filteredStatus = () => run(["status", "--porcelain=v1", "--untracked-files=all"])
  .split("\n")
  .filter((line) => line && !line.endsWith(".agents/state/profea-handoff-state.json"))
  .join("\n");

function getMasterRunSnapshot() {
  const p = path.join(cwd, ".profea-loop", "master-run.json");
  if (!fs.existsSync(p)) return null;
  try {
    const m = JSON.parse(fs.readFileSync(p, "utf8"));
    return {
      masterRunId: m.masterRunId,
      masterRunStatus: m.masterRunStatus,
      currentPhase: m.currentPhase,
      currentTask: m.currentTask,
      currentCursor: m.currentCursor,
      nextAction: m.nextAction,
      masterContractHash: m.masterContractHash,
      masterPromptHash: m.masterPromptHash
    };
  } catch {
    return null;
  }
}

const snapshot = () => ({
  schema: 2,
  capturedAt: new Date().toISOString(),
  branch: run(["branch", "--show-current"]).trim(),
  head: run(["rev-parse", "HEAD"]).trim(),
  status: run(["status", "--short", "--branch"]),
  statusHash: hash(filteredStatus()),
  diffHash: hash(run(["diff", "--binary"])),
  stagedDiffHash: hash(run(["diff", "--cached", "--binary"])),
  masterRun: getMasterRunSnapshot()
});

if (mode === "capture") {
  const s = snapshot();
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify(s, null, 2) + "\n", "utf8");
  console.log(JSON.stringify({ result: "CAPTURED", statePath, ...s }, null, 2));
} else if (mode === "verify") {
  if (!fs.existsSync(statePath)) {
    console.error(JSON.stringify({ result: "NO_CHECKPOINT", statePath }, null, 2));
    process.exit(2);
  }
  const expected = JSON.parse(fs.readFileSync(statePath, "utf8"));
  const actual = snapshot();
  const fields = ["branch", "head", "statusHash", "diffHash", "stagedDiffHash"];
  const mismatches = fields.filter((k) => expected[k] !== actual[k]).map((k) => ({ field: k, expected: expected[k], actual: actual[k] }));
  
  // Verify masterRun hashes if present
  if (expected.masterRun && actual.masterRun) {
    for (const mk of ["masterRunId", "masterContractHash", "masterPromptHash"]) {
      if (expected.masterRun[mk] !== actual.masterRun[mk]) {
        mismatches.push({ field: `masterRun.${mk}`, expected: expected.masterRun[mk], actual: actual.masterRun[mk] });
      }
    }
  }

  console.log(JSON.stringify({ result: mismatches.length ? "MISMATCH" : "MATCH", mismatches, expected, actual }, null, 2));
  if (mismatches.length) process.exit(3);
} else {
  console.error("Usage: node .agents/scripts/profea-handoff-state.mjs capture|verify");
  process.exit(1);
}
