import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { atomicWriteJson, getClosureDir } from "./state.mjs";

export function getLockPath() {
  return path.join(getClosureDir(), "runtime", "LOCK.json");
}

export function checkProcessAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return false;
  }
}

export function acquireLock({ stage, task, command_argv }) {
  const lockPath = getLockPath();
  const dir = path.dirname(lockPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  if (fs.existsSync(lockPath)) {
    let existing = null;
    try { existing = JSON.parse(fs.readFileSync(lockPath, "utf8")); } catch (e) {}

    if (existing && checkProcessAlive(existing.pid)) {
      throw new Error(`CONCURRENT_EXECUTION_REJECTED: Process ${existing.pid} is currently active for Stage ${existing.stage}, Task ${existing.task}`);
    } else {
      // Stale lock recovery
      const recoveryDir = path.join(getClosureDir(), "evidence", "runtime-recovery");
      if (!fs.existsSync(recoveryDir)) fs.mkdirSync(recoveryDir, { recursive: true });
      const archivePath = path.join(recoveryDir, `stale-lock-${Date.now()}.json`);
      if (existing) fs.writeFileSync(archivePath, JSON.stringify(existing, null, 2), "utf8");
      try { fs.unlinkSync(lockPath); } catch (e) {}
    }
  }

  const lockData = {
    pid: process.pid,
    stage: stage || 1,
    task: task || "UNKNOWN_TASK",
    started_at: new Date().toISOString(),
    command_argv: command_argv || []
  };
  atomicWriteJson(lockPath, lockData);
}

export function releaseLock() {
  const lockPath = getLockPath();
  if (fs.existsSync(lockPath)) {
    try { fs.unlinkSync(lockPath); } catch (e) {}
  }
}

export async function runCommand({ taskId, stageId = 1, command, args, cwd, timeoutMs = 30000, outDir }) {
  acquireLock({ stage: stageId, task: taskId, command_argv: [command, ...args] });

  const startedAt = new Date().toISOString();
  const startTime = Date.now();

  const stdoutPath = path.join(outDir, `${taskId}.stdout.txt`);
  const stderrPath = path.join(outDir, `${taskId}.stderr.txt`);

  return new Promise((resolve) => {
    let timedOut = false;

    const child = spawn(command, args, {
      cwd: cwd || process.cwd(),
      env: process.env,
      stdio: ["pipe", "pipe", "pipe"]
    });

    const outStream = fs.createWriteStream(stdoutPath);
    const errStream = fs.createWriteStream(stderrPath);

    child.stdout.pipe(outStream);
    child.stderr.pipe(errStream);

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    child.on("close", (code, signal) => {
      clearTimeout(timer);
      outStream.end();
      errStream.end();

      releaseLock();

      const durationMs = Date.now() - startTime;
      resolve({
        task_id: taskId,
        command_argv: [command, ...args],
        exit_code: code !== null ? code : (timedOut ? 124 : 1),
        signal: signal || null,
        timed_out: timedOut,
        duration_ms: durationMs,
        stdout_path: stdoutPath,
        stderr_path: stderrPath,
        started_at: startedAt,
        finished_at: new Date().toISOString()
      });
    });
  });
}
