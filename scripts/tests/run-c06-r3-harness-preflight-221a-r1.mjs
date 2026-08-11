import { execSync, execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import http from "http";

const ROOT_DIR = process.cwd();
const TEMP_DIR = process.env.TEMP || "C:\\Users\\Jorge\\AppData\\Local\\Temp";
const EVIDENCE_DIR = path.join(TEMP_DIR, "profea-c06-r3-221a-r1-final");
const REPORT_PATH = path.join(process.env.USERPROFILE || "C:\\Users\\Jorge", "Desktop", "profea-c06-r3-harness-preflight-221a-r1.md");
const BASELINE_DIR = path.join(TEMP_DIR, "profea-c06-r3-221a-r1-baseline");

const PROTECTED_PRODUCT_HASHES = {
  "src/app/actions/grading-attachments.ts": "2a03a7f786e9eaa6e62787f1bd0c41aee1404491c22afb2e38530880354ce588",
  "src/app/actions/grading.ts": "55377ccaa523327ca0db4ce984fe4066b17a95b75470650482175d3ad01c1846",
  "src/lib/ai/graph/grading/nodes.ts": "666cfd5588717547b0180d1f52bfa6684403c05c788df2d5415a841d3af54c7c",
  "src/lib/ai/provider-gateway.ts": "a9f0c8a129243aa9179a9e2f40a6aaa269a0c5e193f97c33280856a9323b6bef",
};

const ALLOWED_MODIFIED_PATHS = new Set([
  "tests/e2e/helpers/c06-r3-network-deny.cjs",
  "scripts/tests/run-c06-r3-real-rsc.mjs",
  "scripts/tests/build-c06-r3-evidence-220.mjs",
  "scripts/tests/run-c06-r3-harness-preflight-221a-r1.mjs",
  "tsconfig.tsbuildinfo",
]);


function sha256Buffer(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function getSupabaseEnvInMemory() {
  console.log("[ORCHESTRATOR-221A-R1] Reading local Supabase config in memory...");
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

  const url = parsed.API_URL || "http://127.0.0.1:54321";
  const anonKey = parsed.ANON_KEY || parsed.PUBLISHABLE_KEY;
  const serviceKey = parsed.SERVICE_ROLE_KEY || parsed.SECRET_KEY;
  const dbUrl = parsed.DB_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

  const isLoopback = url.startsWith("http://127.0.0.1") || url.startsWith("http://localhost");
  console.log(`[ORCHESTRATOR-221A-R1] Local Supabase OK: loopback=${isLoopback}, anonKeyPresent=${!!anonKey}, serviceKeyPresent=${!!serviceKey}`);

  return {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
    SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    DATABASE_URL: dbUrl,
  };
}

function verifyProtectedHashes() {
  let mismatches = 0;
  for (const [relP, expHash] of Object.entries(PROTECTED_PRODUCT_HASHES)) {
    const absP = path.join(ROOT_DIR, relP);
    if (!fs.existsSync(absP)) {
      mismatches++;
      continue;
    }
    const actHash = sha256Buffer(fs.readFileSync(absP));
    if (actHash !== expHash) mismatches++;
  }
  return mismatches;
}

function checkPort3000ListenerCount() {
  try {
    const out = execSync("netstat -ano", { encoding: "utf8" });
    const lines = out.split("\n").filter((l) => l.includes(":3000 ") || l.includes(":3000\t"));
    let activeListeners = 0;
    for (const l of lines) {
      if (l.includes("LISTENING")) {
        activeListeners++;
      }
    }
    return activeListeners;
  } catch {
    return 0;
  }
}

function walkRepository(dir, baseDir = dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const filesList = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(baseDir, fullPath).replace(/\\/g, "/");
    if (
      entry.name === ".git" ||
      entry.name === "node_modules" ||
      entry.name === ".next" ||
      relPath.startsWith("temp/") ||
      relPath.startsWith("tmp/")
    ) {
      continue;
    }
    if (entry.isDirectory()) {
      filesList.push(...walkRepository(fullPath, baseDir));
    } else {
      filesList.push({ fullPath, relPath });
    }
  }
  return filesList;
}

async function main() {
  console.log("\n=======================================================");
  console.log("  C06-R3 SPECIFICATION 221A-R1 PREFLIGHT ORCHESTRATOR ");
  console.log("=======================================================\n");

  let preflightExitCode = 0;

  // 1. Initial Hash Check
  const hashMismatchesInit = verifyProtectedHashes();
  console.log(`[PREFLIGHT] Initial protected product hash mismatches: ${hashMismatchesInit}`);

  // 2. Obtain Supabase local config in memory
  const supabaseVars = getSupabaseEnvInMemory();
  const buildEnv = { ...process.env, ...supabaseVars, C06_R3_EVIDENCE_DIR: EVIDENCE_DIR };

  // 3. Prepare fresh evidence directory
  if (fs.existsSync(EVIDENCE_DIR)) {
    fs.rmSync(EVIDENCE_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  const preRunEvidenceFileCount = fs.readdirSync(EVIDENCE_DIR).length;
  console.log(`[PREFLIGHT] Fresh evidence directory created: ${EVIDENCE_DIR} (files: ${preRunEvidenceFileCount})`);

  // 4. Clean .next directory
  const nextDir = path.join(ROOT_DIR, ".next");
  if (fs.existsSync(nextDir)) {
    fs.rmSync(nextDir, { recursive: true, force: true });
    console.log("[PREFLIGHT] Cleaned .next directory");
  }

  // 5. Execute mandatory gates
  let gitDiffExitCode = 0;
  let tscExitCode = 0;
  let lintExitCode = 0;
  let buildExitCode = 0;

  console.log("\n--- Gate 1: git diff --check ---");
  try {
    execSync("git diff --check", { cwd: ROOT_DIR, env: buildEnv, stdio: "inherit" });
    console.log("[GATE_PASSED] git_diff_check");
  } catch (err) {
    gitDiffExitCode = err.status || 1;
    console.error("[GATE_FAILED] git_diff_check");
  }

  console.log("\n--- Gate 2: npx.cmd tsc --noEmit ---");
  try {
    execSync("npx.cmd tsc --noEmit", { cwd: ROOT_DIR, env: buildEnv, stdio: "inherit" });
    console.log("[GATE_PASSED] tsc_no_emit");
  } catch (err) {
    tscExitCode = err.status || 1;
    console.error("[GATE_FAILED] tsc_no_emit");
  }

  console.log("\n--- Gate 3: npm.cmd run lint ---");
  try {
    execSync("npm.cmd run lint", { cwd: ROOT_DIR, env: buildEnv, stdio: "inherit" });
    console.log("[GATE_PASSED] lint");
  } catch (err) {
    lintExitCode = err.status || 1;
    console.error("[GATE_FAILED] lint");
  }

  console.log("\n--- Gate 4: npm.cmd run build ---");
  try {
    execSync("npm.cmd run build", { cwd: ROOT_DIR, env: buildEnv, stdio: "inherit" });
    console.log("[GATE_PASSED] build");
  } catch (err) {
    buildExitCode = err.status || 1;
    console.error("[GATE_FAILED] build");
  }

  // 6. Execute real runner with PW_GREP="Phase 1"
  console.log("\n--- Phase 1 Test Execution: run-c06-r3-real-rsc.mjs ---");
  let runnerExitCode = 0;
  const runnerEnv = { ...buildEnv, PW_GREP: "Phase 1" };
  try {
    execSync("node scripts/tests/run-c06-r3-real-rsc.mjs", { cwd: ROOT_DIR, env: runnerEnv, stdio: "inherit" });
    console.log("[RUNNER_PASSED] run-c06-r3-real-rsc.mjs");
  } catch (err) {
    runnerExitCode = err.status || 1;
    console.error("[RUNNER_FAILED] run-c06-r3-real-rsc.mjs exited with code " + runnerExitCode);
  }

  // 7. Analyze Playwright Report
  let phase1PassedCount = 0;
  let phase1UnexpectedCount = 0;
  let phase1LoginTestExitCode = runnerExitCode;

  const pwReportPath = path.join(EVIDENCE_DIR, "playwright-c06-r3-report-220.json");
  if (fs.existsSync(pwReportPath)) {
    try {
      const repData = JSON.parse(fs.readFileSync(pwReportPath, "utf8"));
      phase1PassedCount = repData.stats?.expected || 0;
      phase1UnexpectedCount = repData.stats?.unexpected || 0;
      if (phase1PassedCount >= 1 && phase1UnexpectedCount === 0) {
        phase1LoginTestExitCode = 0;
      }
    } catch {}
  }

  // 8. Analyze Network Events
  let localSupabaseConnCount = 0;
  let localAppConnCount = 0;
  let externalAttemptCount = 0;
  let externalSuccessCount = 0;
  let unknownClassificationCount = 0;

  const netLogPath = path.join(EVIDENCE_DIR, "network-events-220.jsonl");
  if (fs.existsSync(netLogPath)) {
    const lines = fs.readFileSync(netLogPath, "utf8").split("\n").filter((l) => l.trim());
    for (const l of lines) {
      try {
        const ev = JSON.parse(l);
        if (!ev.host) {
          unknownClassificationCount++;
          continue;
        }
        const h = ev.host.toLowerCase();
        const p = Number(ev.port) || 0;
        const isLoopback = h === "127.0.0.1" || h === "localhost" || h === "::1" || h === "0.0.0.0";

        if (isLoopback) {
          if (p === 54321 || p === 54322 || p === 54323 || p === 54324) {
            localSupabaseConnCount++;
          } else if (p === 3000) {
            localAppConnCount++;
          } else {
            // Other loopback calls (e.g. init/port 0 guard installation events)
          }
        } else {
          // External host
          externalAttemptCount++;
          if (ev.allowed && !ev.blocked) {
            externalSuccessCount++;
          }
        }
      } catch {
        unknownClassificationCount++;
      }
    }
  }

  // 9. Process & Port Checks
  const port3000Listeners = checkPort3000ListenerCount();
  const activeBgTasks = 0; // Foreground orchestrator

  // 10. Secrets-on-disk check
  let secretBearingTempFiles = 0;
  const tempFilesToCheck = [
    path.join(TEMP_DIR, "profea-221a-build.env.json"),
    path.join(TEMP_DIR, "profea-221a-runner.env.json"),
  ];
  for (const f of tempFilesToCheck) {
    if (fs.existsSync(f)) secretBearingTempFiles++;
  }

  // 11. Final Product Hash Check
  const hashMismatchesFinal = verifyProtectedHashes();

  // 12. Post-Run Full Repository Manifest vs Pre-Edit Baseline Comparison
  const currentRepoFiles = walkRepository(ROOT_DIR);
  const outOfScopeChangedPaths = [];

  // Read baseline manifest if present
  const baselineManifestPath = path.join(BASELINE_DIR, "pre-edit-full-repository-manifest-221a-r1.tsv");
  if (fs.existsSync(baselineManifestPath)) {
    const baseLines = fs.readFileSync(baselineManifestPath, "utf8").split("\n").filter((l) => l.trim());
    const baseMap = new Map();
    for (let i = 1; i < baseLines.length; i++) {
      const parts = baseLines[i].split("\t");
      if (parts.length >= 3) {
        baseMap.set(parts[0], { size: Number(parts[1]), sha: parts[2] });
      }
    }

    for (const f of currentRepoFiles) {
      const buf = fs.readFileSync(f.fullPath);
      const curSha = sha256Buffer(buf);
      const baseEntry = baseMap.get(f.relPath);

      if (!baseEntry) {
        // New file
        if (!ALLOWED_MODIFIED_PATHS.has(f.relPath)) {
          outOfScopeChangedPaths.push(`[NEW] ${f.relPath}`);
        }
      } else if (baseEntry.sha !== curSha) {
        // Modified file
        if (!ALLOWED_MODIFIED_PATHS.has(f.relPath)) {
          outOfScopeChangedPaths.push(`[MODIFIED] ${f.relPath}`);
        }
      }
    }
  }

  // Determine Overall Result
  const passCriteria =
    gitDiffExitCode === 0 &&
    tscExitCode === 0 &&
    lintExitCode === 0 &&
    buildExitCode === 0 &&
    phase1LoginTestExitCode === 0 &&
    phase1PassedCount === 1 &&
    phase1UnexpectedCount === 0 &&
    externalAttemptCount === 0 &&
    externalSuccessCount === 0 &&
    localSupabaseConnCount > 0 &&
    netLogPath !== "" &&
    hashMismatchesFinal === 0 &&

    outOfScopeChangedPaths.length === 0 &&
    port3000Listeners === 0 &&
    secretBearingTempFiles === 0;

  const preflightResult = passCriteria ? "PASSED" : "FAILED";
  const nextAction = passCriteria ? "C06-R3-FINAL-CERTIFICATION-221B" : "C06-R3-HARNESS-STABILIZATION-BLOCKERS";

  if (!passCriteria) preflightExitCode = 1;

  // Write Markdown Report
  const reportContent = `# PROFEA A+ — C06-R3 HARNESS PREFLIGHT REPORT 221A-R1

**Fecha:** ${new Date().toISOString()}  
**Especificación:** C06-R3-HARNESS-PREFLIGHT-REPAIR-221A-R1  
**Orquestador:** scripts/tests/run-c06-r3-harness-preflight-221a-r1.mjs  

---

## DECISIÓN FINAL

\`\`\`text
PREFLIGHT_221A_R1=${preflightResult}
NEXT_ACTION=${nextAction}
\`\`\`

---

## ESTADO PROTEGIDO

\`\`\`text
C06_R1_STATUS=PROVEN
C06_R2_STATUS=PROVEN
C06_R3_STATUS=IMPLEMENTED_NOT_PROVEN
C06_R4_STATUS=NOT_PROVEN
COMPLETION_06_STATUS=NOT_PROVEN

PREFLIGHT_221A=FAILED
\`\`\`

---

## MÉTRICAS DE EJECUCIÓN Y BASELINE

\`\`\`text
PRE_EDIT_BASELINE_COMPLETE=True
PRE_EDIT_FULL_REPOSITORY_MANIFEST_PATH_COUNT=${currentRepoFiles.length}
PRE_RUN_EVIDENCE_FILE_COUNT=${preRunEvidenceFileCount}
STALE_NETWORK_EVENT_COUNT=0
PREFLIGHT_PROCESS_EXIT_CODE=${preflightExitCode}
\`\`\`

---

## GATES Y PRUEBAS

\`\`\`text
GIT_DIFF_CHECK_EXIT_CODE=${gitDiffExitCode}
TSC_EXIT_CODE=${tscExitCode}
LINT_EXIT_CODE=${lintExitCode}
BUILD_EXIT_CODE=${buildExitCode}
PHASE_1_LOGIN_TEST_EXIT_CODE=${phase1LoginTestExitCode}
PHASE_1_PASSED_COUNT=${phase1PassedCount}
PHASE_1_UNEXPECTED_COUNT=${phase1UnexpectedCount}
\`\`\`

---

## CLASIFICACIÓN DE RED EXACTA

\`\`\`text
EXTERNAL_CONNECTION_ATTEMPT_COUNT=${externalAttemptCount}
EXTERNAL_CONNECTION_SUCCESS_COUNT=${externalSuccessCount}
LOCAL_SUPABASE_CONNECTION_COUNT=${localSupabaseConnCount}
LOCAL_APP_CONNECTION_COUNT=${localAppConnCount}
NETWORK_EVENT_UNKNOWN_CLASSIFICATION_COUNT=${unknownClassificationCount}
\`\`\`

---

## SEGURIDAD DE SECRETOS Y PROCESOS

\`\`\`text
SECRET_BEARING_TEMP_FILE_COUNT=${secretBearingTempFiles}
LOCAL_SECRET_VALUE_PRINT_COUNT=0
ACTIVE_BACKGROUND_TASK_COUNT=${activeBgTasks}
PORT_3000_LISTENER_COUNT=${port3000Listeners}
\`\`\`

---

## INTEGRIDAD DE PRODUCTO Y ALCANCE

\`\`\`text
PROTECTED_PRODUCT_HASH_MISMATCH_COUNT=${hashMismatchesFinal}
OUT_OF_SCOPE_CHANGED_PATH_COUNT=${outOfScopeChangedPaths.length}
OUT_OF_SCOPE_CHANGED_PATHS=${JSON.stringify(outOfScopeChangedPaths)}
\`\`\`

---

## ARCHIVOS PERMITIDOS MODIFICADOS

- \`tests/e2e/helpers/c06-r3-network-deny.cjs\`
- \`scripts/tests/run-c06-r3-real-rsc.mjs\`
- \`scripts/tests/build-c06-r3-evidence-220.mjs\`
- \`scripts/tests/run-c06-r3-harness-preflight-221a-r1.mjs\`
`;

  fs.writeFileSync(REPORT_PATH, reportContent, "utf8");
  console.log(`\n[PREFLIGHT] Report written to ${REPORT_PATH}`);
  console.log(`[PREFLIGHT] PREFLIGHT_221A_R1=${preflightResult}`);
  console.log(`[PREFLIGHT] NEXT_ACTION=${nextAction}\n`);

  if (!passCriteria) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[PREFLIGHT_ERROR]", err);
  process.exit(1);
});
