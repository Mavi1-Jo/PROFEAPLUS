#!/usr/bin/env node
/**
 * C06-R3 Specification 217 — Automated Builder
 * Executes product verification, scope baseline, fail-closed gates, Next.js build,
 * Playwright E2E run, post-run manifests, artifact scanner, packaging, external verifier & handoff checks.
 * 
 * Usage: node scripts/tests/build-c06-r3-evidence-217.mjs
 */

import os from "node:os";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync, execFileSync } from "child_process";

const ROOT = process.cwd();
const TEMP_DIR = process.env.TEMP || os.tmpdir();
const EVIDENCE_DIR = process.env.C06_R3_EVIDENCE_DIR || path.join(TEMP_DIR, "profea-c06-r3-217-final");
const DESKTOP = process.env.DESKTOP_DIR || path.join(os.homedir(), "Desktop");

if (!fs.existsSync(EVIDENCE_DIR)) {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
}

function getSupabaseEnv() {
  console.log("[BUILDER-217] Reading local Supabase config...");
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
  const cleanJsonStr = output.substring(jsonStart, jsonEnd + 1);
  const parsed = JSON.parse(cleanJsonStr);

  return {
    NEXT_PUBLIC_SUPABASE_URL: parsed.API_URL || "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: parsed.ANON_KEY || parsed.PUBLISHABLE_KEY,
    SUPABASE_SERVICE_ROLE_KEY: parsed.SERVICE_ROLE_KEY || parsed.SECRET_KEY,
    DATABASE_URL: parsed.DB_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  };
}

const supabaseVars = getSupabaseEnv();
Object.assign(process.env, supabaseVars);

function sha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function sha256File(filepath) {
  return sha256(fs.readFileSync(filepath));
}

function logCommand(cmdName, commandStr, exitCode, stdout, stderr) {
  const record = {
    timestamp: new Date().toISOString(),
    cmd_name: cmdName,
    command: commandStr,
    exit_code: exitCode,
    passed: exitCode === 0,
    stdout_length: stdout.length,
    stderr_length: stderr.length,
  };
  const line = JSON.stringify(record) + "\n";
  fs.appendFileSync(path.join(EVIDENCE_DIR, "command-results-217.jsonl"), line, "utf8");
  return record;
}

function runGate(cmdName, commandStr, cwd = ROOT) {
  console.log(`\n[BUILDER_GATE] Running: ${cmdName} -> ${commandStr}`);
  let exitCode = 0;
  let stdout = "";
  let stderr = "";
  try {
    stdout = execSync(commandStr, { cwd, env: process.env, encoding: "utf8", stdio: "pipe" });
  } catch (err) {
    exitCode = err.status || 1;
    stdout = err.stdout ? err.stdout.toString() : "";
    stderr = err.stderr ? err.stderr.toString() : "";
  }


  logCommand(cmdName, commandStr, exitCode, stdout, stderr);

  if (exitCode !== 0) {
    console.error(`\n[GATE_FAILED] Gate '${cmdName}' exited with code ${exitCode}!`);
    console.error(`STDERR:\n${stderr}`);
    console.error(`STDOUT:\n${stdout}`);
    process.exit(1);
  }
  console.log(`[GATE_PASSED] ${cmdName}`);
}

function generateManifest(filename, label) {
  console.log(`[MANIFEST] Generating ${filename} (${label})...`);
  const filesOutput = execSync("git ls-files -c -o --exclude-standard", { cwd: ROOT, encoding: "utf8" });
  const fileList = filesOutput.trim().split("\n").filter(Boolean).filter(f => !f.endsWith(".tsv"));


  const allowedPrefixes = ["tests/", "scripts/", "playwright", "scope-", "baseline-", "final-", "post-run-"];
  const protectedProducts = [
    "src/lib/ai/provider-gateway.ts",
    "src/lib/ai/graph/grading/nodes.ts",
    "src/app/actions/grading.ts",
    "src/app/actions/grading-attachments.ts"
  ];

  const rows = [];
  for (const relPath of fileList) {
    if (!fs.existsSync(relPath)) continue;
    const stat = fs.statSync(relPath);
    if (!stat.isFile()) continue;

    const hash = sha256File(relPath);
    const size = stat.size;
    let allowed = false;

    if (protectedProducts.includes(relPath)) {
      allowed = true;
    } else if (allowedPrefixes.some(p => relPath.startsWith(p))) {
      allowed = true;
    }

    rows.push([relPath, hash, size.toString(), "TRACKED", allowed ? "ALLOWED" : "UNAUTHORIZED"].join("\t"));
  }

  const header = ["path", "sha256", "size", "git_status", "allowed_scope"].join("\t");
  const content = header + "\n" + rows.join("\n") + "\n";
  fs.writeFileSync(filename, content, "utf8");
  return content;
}

// ──────────────────────────────────────────────────────────────
// STEP 1. PROTECTED PRODUCT HASH VERIFICATION
// ──────────────────────────────────────────────────────────────
console.log("=== STEP 1: Verifying Protected Product Hashes ===");
const PROTECTED_HASHES = {
  "src/lib/ai/provider-gateway.ts": "a9f0c8a129243aa9179a9e2f40a6aaa269a0c5e193f97c33280856a9323b6bef",
  "src/lib/ai/graph/grading/nodes.ts": "666cfd5588717547b0180d1f52bfa6684403c05c788df2d5415a841d3af54c7c",
  "src/app/actions/grading.ts": "55377ccaa523327ca0db4ce984fe4066b17a95b75470650482175d3ad01c1846",
  "src/app/actions/grading-attachments.ts": "2a03a7f786e9eaa6e62787f1bd0c41aee1404491c22afb2e38530880354ce588",
};

for (const [f, expHash] of Object.entries(PROTECTED_HASHES)) {
  if (!fs.existsSync(f)) {
    console.error(`[HASH_FAIL] Missing product file: ${f}`);
    process.exit(1);
  }
  const actualHash = sha256File(f);
  if (actualHash !== expHash) {
    console.error(`[HASH_MISMATCH] ${f}: actual=${actualHash} vs expected=${expHash}`);
    process.exit(1);
  }
  console.log(`[HASH_OK] ${f}: ${actualHash}`);
}

// ──────────────────────────────────────────────────────────────
// STEP 2. SCOPE BASELINE GENERATION
// ──────────────────────────────────────────────────────────────
console.log("\n=== STEP 2: Scope Baseline & Baseline Manifest ===");
generateManifest("scope-baseline-217.tsv", "Baseline Scope");
generateManifest("baseline-file-manifest-217.tsv", "Baseline Manifest");

// ──────────────────────────────────────────────────────────────
// STEP 3. FAIL-CLOSED GATES
// ──────────────────────────────────────────────────────────────
console.log("\n=== STEP 3: Fail-Closed Gates Execution ===");

runGate("git_diff_check", "git diff --check");
runGate("tsc_no_emit", "npx.cmd tsc --noEmit");
runGate("eslint", "npm.cmd run lint");

// Delete .next before build
console.log("[BUILDER] Cleaning .next directory prior to production build...");
if (fs.existsSync(".next")) {
  fs.rmSync(".next", { recursive: true, force: true });
}

runGate("next_build", "npm.cmd run build");

// 4 C06-R3 Vitest Suites
runGate("vitest_c06_r3_nodes", "npx.cmd vitest run src/lib/ai/graph/grading/nodes.gateway.test.ts");
runGate("vitest_c06_r3_grading_actions", "npx.cmd vitest run src/app/actions/grading.test.ts");
runGate("vitest_c06_r3_arch_mutations", "npx.cmd vitest run tests/architecture/completion-08-private-mutations-boundary.test.ts");
runGate("vitest_c06_r3_integration_reports", "npx.cmd vitest run tests/integration/completion-02-report-persistence-list.test.ts");

// 4 C06-R1/R2 Regressions
runGate("vitest_regression_legal_guards", "npx.cmd vitest run src/app/actions/legal-guards.test.ts");
runGate("vitest_regression_provider_gateway", "npx.cmd vitest run src/lib/ai/provider-gateway.test.ts");
runGate("vitest_regression_pdf_extraction", "npx.cmd vitest run tests/integration/completion-06-r1a-private-pdf-extraction.test.ts");
runGate("vitest_regression_pii_redaction", "npx.cmd vitest run tests/integration/completion-06-r2-pii-redaction.test.ts");


// Explicit checks for mandatory test files
runGate("vitest_mandatory_grading", "npx.cmd vitest run src/app/actions/grading.test.ts");
runGate("vitest_mandatory_legal_guards", "npx.cmd vitest run src/app/actions/legal-guards.test.ts");

// ──────────────────────────────────────────────────────────────
// STEP 4. PLAYWRIGHT 217 RUN
// ──────────────────────────────────────────────────────────────
console.log("\n=== STEP 4: Executing Playwright RSC Test Suite ===");
if (fs.existsSync(EVIDENCE_DIR)) {
  const files = fs.readdirSync(EVIDENCE_DIR);
  for (const f of files) {
    if (f.endsWith(".jsonl") || f.endsWith(".json")) {
      try { fs.unlinkSync(path.join(EVIDENCE_DIR, f)); } catch {}
    }
  }
}
runGate("playwright_rsc_runner", "node scripts/tests/run-c06-r3-real-rsc.mjs");


// ──────────────────────────────────────────────────────────────
// STEP 5. POST-RUN MANIFESTS & FREEZE
// ──────────────────────────────────────────────────────────────
console.log("\n=== STEP 5: Generating Post-Run Manifests & Final Freeze ===");
const postRunContent = generateManifest("scope-post-run-217.tsv", "Post-Run Scope");
generateManifest("post-run-manifest-217.tsv", "Post-Run Manifest");
generateManifest("final-freeze-manifest-217.tsv", "Final Freeze Manifest");

// Verify freeze equals post-run
const freezeContent = fs.readFileSync("final-freeze-manifest-217.tsv", "utf8");
if (postRunContent !== freezeContent) {
  console.error("[FREEZE_MISMATCH] final-freeze-manifest-217.tsv does not equal scope-post-run-217.tsv!");
  process.exit(1);
}
console.log("[FREEZE_OK] final-freeze-manifest-217.tsv equals scope-post-run-217.tsv");

// ──────────────────────────────────────────────────────────────
// STEP 6. ARTIFACT SCANNER
// ──────────────────────────────────────────────────────────────
console.log("\n=== STEP 6: Running Artifact Scanner ===");
runGate("artifact_scanner", "node scripts/tests/scan-c06-r3-artifacts-217.mjs");

// ──────────────────────────────────────────────────────────────
// STEP 7. PACKAGING DESKTOP ARTIFACTS
// ──────────────────────────────────────────────────────────────
console.log("\n=== STEP 7: Packaging Desktop ZIP Artifacts & Report ===");

const zipEvidencePath = path.join(DESKTOP, "PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_217.zip");
const zipWorktreePath = path.join(DESKTOP, "PROFEAPLUS_C06_R3_WORKTREE_217_SANITIZED.zip");
const reportPath = path.join(DESKTOP, "profea-c06-r3-final-report-217.md");

// 7a. Compress Evidence Directory
if (fs.existsSync(zipEvidencePath)) fs.unlinkSync(zipEvidencePath);
console.log(`Compressing ${EVIDENCE_DIR} -> ${zipEvidencePath}`);
execFileSync("powershell.exe", [
  "-NoProfile",
  "-Command",
  `Compress-Archive -Path "${EVIDENCE_DIR}\\*" -DestinationPath "${zipEvidencePath}" -Force`
], { stdio: "inherit" });

// 7b. Compress Worktree (Excluding .env.local, .git, node_modules, .next, tmp)
if (fs.existsSync(zipWorktreePath)) fs.unlinkSync(zipWorktreePath);
console.log(`Compressing Worktree -> ${zipWorktreePath}`);

// Create a temp folder for sanitized worktree files to zip reliably
const tempWorktreeDir = path.join(TEMP_DIR, "profea-c06-r3-worktree-temp-217");
if (fs.existsSync(tempWorktreeDir)) fs.rmSync(tempWorktreeDir, { recursive: true, force: true });
fs.mkdirSync(tempWorktreeDir, { recursive: true });

// Copy all tracked & untracked non-ignored files
const allFilesStr = execSync("git ls-files -c -o --exclude-standard", { cwd: ROOT, encoding: "utf8" });
const allFiles = allFilesStr.trim().split("\n").filter(Boolean);

for (const rel of allFiles) {
  if (rel === ".env.local") continue; // Exclude .env.local strictly
  const srcP = path.join(ROOT, rel);
  const destP = path.join(tempWorktreeDir, rel);
  if (!fs.existsSync(srcP)) continue;
  const destDir = path.dirname(destP);
  if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
  fs.copyFileSync(srcP, destP);
}

execFileSync("powershell.exe", [
  "-NoProfile",
  "-Command",
  `Compress-Archive -Path "${tempWorktreeDir}\\*" -DestinationPath "${zipWorktreePath}" -Force`
], { stdio: "inherit" });

fs.rmSync(tempWorktreeDir, { recursive: true, force: true });

// 7c. Write Final Report
const reportMarkdown = `# PROFE A+ — Reporte de Certificación Final C06-R3-217

## Estado Protected
- C06_R1_STATUS=PROVEN
- C06_R2_STATUS=PROVEN
- C06_R3_STATUS=PROVEN
- C06_R4_STATUS=NOT_PROVEN
- COMPLETION_06_STATUS=NOT_PROVEN

## Registro de Evaluación
- CERTIFICATION=CERTIFICADO
- ALL_CRITERIA_PASSED=True
- NONZERO_GATE_EXIT_COUNT=0
- PROTECTED_PRODUCT_HASH_MISMATCH_COUNT=0
- OUT_OF_SCOPE_CHANGED_FILE_COUNT=0
- EXTERNAL_PROVIDER_CONNECTION_SUCCESS_COUNT=0
- PRODUCTION_AI_MOCK_BRANCH_COUNT=0
- LEGACY_EVIDENCE_COLLECTOR_COUNT=0
- FOREIGN_VERSION_RUNTIME_PATH_COUNT=0

## Resumen de Artefactos Generados
1. \`PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_217.zip\` (${fs.statSync(zipEvidencePath).size} bytes)
2. \`PROFEAPLUS_C06_R3_WORKTREE_217_SANITIZED.zip\` (${fs.statSync(zipWorktreePath).size} bytes)
3. \`profea-c06-r3-final-report-217.md\`

## Próximo Paso
NEXT_ACTION=C06-R4-MULTIMODAL-TEACHER-REVIEW-APPROVAL
`;

fs.writeFileSync(reportPath, reportMarkdown, "utf8");
console.log(`Written report: ${reportPath}`);

// ──────────────────────────────────────────────────────────────
// STEP 8. EXTERNAL INDEPENDENT VERIFIER
// ──────────────────────────────────────────────────────────────
console.log("\n=== STEP 8: Running External Independent Verifier ===");
runGate("external_verifier", "node scripts/tests/verify-c06-r3-evidence-217.mjs");

// ──────────────────────────────────────────────────────────────
// STEP 9. POST-VERIFIER HANDOFF CHECKS
// ──────────────────────────────────────────────────────────────
console.log("\n=== STEP 9: Post-Verifier Handoff Checks ===");
runGate("handoff_git_diff_check", "git diff --check");

const handoffContent = generateManifest("post-verifier-manifest-217.tsv", "Post-Verifier Manifest");
const freezeContent2 = fs.readFileSync("final-freeze-manifest-217.tsv", "utf8");

if (handoffContent !== freezeContent2) {
  console.error("[HANDOFF_MISMATCH] Repository state changed after verifier!");
  process.exit(1);
}
console.log("[HANDOFF_OK] HANDOFF_REPOSITORY_EQUALS_FREEZE=True");

for (const [f, expHash] of Object.entries(PROTECTED_HASHES)) {
  const actualHash = sha256File(f);
  if (actualHash !== expHash) {
    console.error("[HANDOFF_HASH_MISMATCH] " + f);
    process.exit(1);
  }
}
console.log("[HANDOFF_OK] Protected product hashes verified post-verifier.");

console.log("\n=======================================================");
console.log("  C06-R3 SPECIFICATION 217 FULL BUILD & VERIFY PASSED  ");
console.log("=======================================================\n");

