import { spawn, execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import http from "http";

const ROOT_DIR = process.cwd();
const TEMP_DIR = process.env.TEMP || "C:\\Users\\Jorge\\AppData\\Local\\Temp";
const EVIDENCE_DIR = process.env.C06_R3_EVIDENCE_DIR || path.join(TEMP_DIR, "profea-c06-r3-220-final");
const RUN_ID = process.env.C06_R3_RUN_ID || `run-220-${Date.now()}`;
const RUNNER_LOG = path.join(EVIDENCE_DIR, "runner-log-220.txt");
const PLAYWRIGHT_TIMEOUT_MS = 12 * 60 * 1000; // 12 minutes

if (!fs.existsSync(EVIDENCE_DIR)) {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
}

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try { fs.appendFileSync(RUNNER_LOG, line + "\n", "utf8"); } catch {}
}

/**
 * Read local Supabase config from process.env (set by parent runner/builder) or
 * from `npx supabase status --output json` as fallback. Never reads .env.local.
 */
function getSupabaseEnv() {
  // If parent already injected all four vars, use them directly.
  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    log("[RUNNER-220] Using Supabase env vars from parent process environment.");
    return {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      DATABASE_URL: process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
    };
  }

  // Fallback: query supabase CLI once.
  log("[RUNNER-220] Reading local Supabase config via supabase CLI...");
  let output = "";
  if (process.platform === "win32") {
    output = execFileSync("cmd.exe", ["/c", "npx", "supabase", "status", "--output", "json"], {
      encoding: "utf8",
      shell: false,
    });
  } else {
    output = execFileSync("npx", ["supabase", "status", "--output", "json"], {
      encoding: "utf8",
      shell: false,
    });
  }

  const jsonStart = output.indexOf("{");
  const jsonEnd = output.lastIndexOf("}");
  const parsed = JSON.parse(output.substring(jsonStart, jsonEnd + 1));

  return {
    NEXT_PUBLIC_SUPABASE_URL: parsed.API_URL || "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: parsed.ANON_KEY || parsed.PUBLISHABLE_KEY,
    SUPABASE_SERVICE_ROLE_KEY: parsed.SERVICE_ROLE_KEY || parsed.SECRET_KEY,
    DATABASE_URL: parsed.DB_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  };
}

function buildAllowlistEnv(supabaseVars) {
  const allowedKeys = [
    "PATH",
    "SystemRoot",
    "TEMP",
    "TMP",
    "USERPROFILE",
    "HOME",
    "ComSpec",
    "PATHEXT",
    "SystemDrive",
    "LOCALAPPDATA",
    "APPDATA",
    "HOMEDRIVE",
    "HOMEPATH",
    "WINDIR",
  ];

  const env = {};
  for (const k of allowedKeys) {
    if (process.env[k] !== undefined) {
      env[k] = process.env[k];
    }
  }

  const networkDenyPath = path.join(ROOT_DIR, "tests", "e2e", "helpers", "c06-r3-network-deny.cjs").replace(/\\/g, "/");
  const aiMockPath = path.join(ROOT_DIR, "tests", "e2e", "helpers", "c06-r3-ai-provider-mock.cjs").replace(/\\/g, "/");
  const nodeOptions = `--require ${networkDenyPath} --require ${aiMockPath}`;

  Object.assign(env, supabaseVars, {
    C06_R3_EVIDENCE_DIR: EVIDENCE_DIR,
    C06_R3_RUN_ID: RUN_ID,
    NODE_ENV: "production",
    PORT: "3000",
    HOSTNAME: "127.0.0.1",
    NODE_OPTIONS: nodeOptions,
    C06_R3_TEST_AI_MOCK: "true",
  });

  return env;
}

function waitForServer(url, timeoutMs = 90000) {
  const startTime = Date.now();
  return new Promise((resolve, reject) => {
    function check() {
      http
        .get(url, (res) => {
          if (res.statusCode) {
            resolve(true);
          } else {
            retry();
          }
          res.resume();
        })
        .on("error", () => {
          retry();
        });
    }

    function retry() {
      if (Date.now() - startTime > timeoutMs) {
        reject(new Error(`Timed out waiting for server at ${url}`));
      } else {
        setTimeout(check, 1500);
      }
    }

    check();
  });
}

/** Kill process tree on Windows. */
function killProcessTree(pid) {
  if (!pid) return;
  try {
    execFileSync("taskkill.exe", ["/F", "/T", "/PID", String(pid)], { stdio: "ignore" });
  } catch {}
}

/** Wait until port 3000 is no longer bound (up to timeoutMs). */
function waitPortFree(port, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    function check() {
      const srv = http.createServer();
      srv.listen(port, "127.0.0.1", () => {
        srv.close(() => resolve(true));
      });
      srv.on("error", () => {
        if (Date.now() < deadline) {
          setTimeout(check, 500);
        } else {
          resolve(false);
        }
      });
    }
    check();
  });
}

async function main() {
  const supabaseVars = getSupabaseEnv();
  const allowlistEnv = buildAllowlistEnv(supabaseVars);

  log("[RUNNER-220] Starting Next.js production server on 127.0.0.1:3000...");

  const serverProc = spawn("node", ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3000"], {
    cwd: ROOT_DIR,
    env: allowlistEnv,
    stdio: ["ignore", "pipe", "pipe"],
  });

  // Stream Next.js output to runner log and console.
  serverProc.stdout.on("data", (d) => {
    const s = d.toString();
    process.stdout.write(s);
    try { fs.appendFileSync(RUNNER_LOG, s, "utf8"); } catch {}
  });
  serverProc.stderr.on("data", (d) => {
    const s = d.toString();
    process.stderr.write(s);
    try { fs.appendFileSync(RUNNER_LOG, s, "utf8"); } catch {}
  });

  let exitCode = 1;

  try {
    await waitForServer("http://127.0.0.1:3000");
    log("[RUNNER-220] Next.js production server is ready at http://127.0.0.1:3000");

    log("[RUNNER-220] Running Playwright test suite...");
    const isWin = process.platform === "win32";
    const pwBin = isWin ? "cmd.exe" : "npx";
    const pwArgs = isWin
      ? ["/c", "npx", "playwright", "test", "--config=playwright.c06-r3.config.ts"]
      : ["playwright", "test", "--config=playwright.c06-r3.config.ts"];

    // Accept --grep forwarded from builder / CLI / env.
    if (process.env.PW_GREP) {
      pwArgs.push("--grep", process.env.PW_GREP);
    }

    const pwProc = spawn(pwBin, pwArgs, {
      cwd: ROOT_DIR,
      env: allowlistEnv,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false,
    });


    // Stream Playwright output.
    pwProc.stdout.on("data", (d) => {
      const s = d.toString();
      process.stdout.write(s);
      try { fs.appendFileSync(RUNNER_LOG, s, "utf8"); } catch {}
    });
    pwProc.stderr.on("data", (d) => {
      const s = d.toString();
      process.stderr.write(s);
      try { fs.appendFileSync(RUNNER_LOG, s, "utf8"); } catch {}
    });

    // Enforce timeout.
    let timedOut = false;
    const timeoutHandle = setTimeout(() => {
      timedOut = true;
      log("[RUNNER-220] PLAYWRIGHT_TIMEOUT: killing Playwright process tree.");
      if (process.platform === "win32") {
        killProcessTree(pwProc.pid);
      } else {
        pwProc.kill("SIGKILL");
      }
    }, PLAYWRIGHT_TIMEOUT_MS);

    exitCode = await new Promise((resolve) => {
      pwProc.on("close", (code) => resolve(code ?? 1));
    });
    clearTimeout(timeoutHandle);

    log(`[RUNNER-220] Playwright finished with exit code: ${exitCode} timedOut=${timedOut}`);

    if (timedOut) {
      throw new Error("Playwright test suite timed out after 12 minutes");
    }
    if (exitCode !== 0) {
      throw new Error(`Playwright test suite failed with exit code ${exitCode}`);
    }

    log("[RUNNER-220] RSC Test Suite completed successfully.");
  } finally {
    log("[RUNNER-220] Terminating Next.js server...");
    if (process.platform === "win32") {
      killProcessTree(serverProc.pid);
    } else {
      serverProc.kill("SIGTERM");
    }

    // Wait for server process to exit.
    await new Promise((resolve) => {
      serverProc.on("close", resolve);
      setTimeout(resolve, 3000); // fallback
    });

    const portFree = await waitPortFree(3000, 8000);
    log(`[RUNNER-220] Port 3000 free after shutdown: ${portFree}`);
    log(`[RUNNER-220] PLAYWRIGHT_EXIT_CODE=${exitCode}`);
  }
}

main().catch((err) => {
  log(`[RUNNER-220] Runner error: ${err.message || err}`);
  process.exit(1);
});
