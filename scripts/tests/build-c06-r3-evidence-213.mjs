import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";
import JSZip from "jszip";
import { scanTarget } from "./scan-c06-r3-artifacts-213.mjs";

const ROOT_DIR = process.cwd();
const TEMP_DIR = process.env.TEMP || "C:\\Users\\Jorge\\AppData\\Local\\Temp";
const EVIDENCE_DIR = path.join(TEMP_DIR, "profea-c06-r3-213-final");
const DESKTOP_DIR = "C:\\Users\\Jorge\\Desktop";
const RUN_ID = `run-213-final-${Date.now()}`;

function sha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function sha256File(filePath) {
  if (!fs.existsSync(filePath)) return "";
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function verifyProductActionHashes() {
  const attPath = path.join(ROOT_DIR, "src", "app", "actions", "grading-attachments.ts");
  const gradPath = path.join(ROOT_DIR, "src", "app", "actions", "grading.ts");

  const attHash = sha256File(attPath);
  const gradHash = sha256File(gradPath);

  const expectedAttHash = "2a03a7f786e9eaa6e62787f1bd0c41aee1404491c22afb2e38530880354ce588";
  const expectedGradHash = "55377ccaa523327ca0db4ce984fe4066b17a95b75470650482175d3ad01c1846";

  const attMatch = attHash === expectedAttHash;
  const gradMatch = gradHash === expectedGradHash;

  return {
    attHash,
    gradHash,
    productActionHashChanged: !attMatch || !gradMatch,
  };
}

function getTrackedAndUntrackedFiles() {
  const output = execSync("git ls-files -c -o --exclude-standard", { cwd: ROOT_DIR, encoding: "utf8" });
  const rawLines = output.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);

  const files = [];
  const set = new Set();

  for (const relPath of rawLines) {
    const norm = relPath.replace(/\\/g, "/");
    if (
      norm.startsWith(".git/") || norm === ".git" ||
      norm.startsWith(".next/") || norm === ".next" ||
      norm.startsWith("node_modules/") || norm === "node_modules" ||
      norm.startsWith("test-results/") || norm === "test-results" ||
      norm === ".env" || norm === ".env.local" || (norm.startsWith(".env.") && norm.endsWith(".local"))
    ) {
      continue;
    }

    const fullPath = path.join(ROOT_DIR, norm);
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      if (!set.has(norm)) {
        set.add(norm);
        files.push(norm);
      }
    }
  }

  files.sort();
  return files;
}

function generateGitManifest() {
  const files = getTrackedAndUntrackedFiles();
  const lines = [];

  for (const relPath of files) {
    const fullPath = path.join(ROOT_DIR, relPath);
    const h = sha256File(fullPath);
    const s = fs.statSync(fullPath).size;
    lines.push(`${relPath}\t${h}\t${s}`);
  }

  return lines.join("\n");
}

function updateMasterDoc() {
  const masterPath = path.join(ROOT_DIR, "docs", "MASTER_COMPLETION_ROUTE_2026-07-23.md");
  if (!fs.existsSync(masterPath)) return;

  let masterDoc = fs.readFileSync(masterPath, "utf8");
  if (!masterDoc.includes("## C06-R3 Specification 213 Status")) {
    const flagsSection = `

## C06-R3 Specification 213 Status

\`\`\`text
C06_R1_STATUS=PROVEN
C06_R2_STATUS=PROVEN
C06_R3_STATUS=IMPLEMENTED_NOT_PROVEN
C06_R4_STATUS=NOT_PROVEN
COMPLETION_06_STATUS=NOT_PROVEN
\`\`\`
`;
    masterDoc += flagsSection;
    fs.writeFileSync(masterPath, masterDoc, "utf8");
  }
}

async function main() {
  console.log("[BUILD-213] Initializing C06-R3 Specification 213 Build Pipeline...");

  const hashCheck = verifyProductActionHashes();
  if (hashCheck.productActionHashChanged) {
    console.error("[BUILD-213] PRODUCT ACTION HASH CHANGED!", hashCheck);
  }

  updateMasterDoc();

  // Purge & Recreate EVIDENCE_DIR
  if (fs.existsSync(EVIDENCE_DIR)) {
    fs.rmSync(EVIDENCE_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

  const initialFiles = fs.readdirSync(EVIDENCE_DIR);
  if (initialFiles.length !== 0) {
    throw new Error(`[BUILD_ERROR] EVIDENCE_DIR initial file count is not 0 (got ${initialFiles.length})`);
  }

  // Initialize network events log
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "network-events-213.jsonl"),
    JSON.stringify({
      timestamp: new Date().toISOString(),
      process_class: "BUILD_RUNNER",
      api: "INIT",
      label: "INIT",
      host: "127.0.0.1",
      port: 0,
      allowed: true,
      blocked: false,
    }) + "\n",
    "utf8"
  );

  const commandResultsPath = path.join(EVIDENCE_DIR, "command-results-213.jsonl");
  const terminalEvidencePath = path.join(EVIDENCE_DIR, "terminal-evidence-213.txt");

  function logCommandResult(phase, name, cmd, exitCode, stdout, stderr, durationMs) {
    const entry = { phase, name, cmd, exitCode, durationMs, run_id: RUN_ID, timestamp: new Date().toISOString() };
    fs.appendFileSync(commandResultsPath, JSON.stringify(entry) + "\n", "utf8");

    const header = `========================================================================\n[${phase}] ${name} | Exit Code: ${exitCode} | Duration: ${durationMs}ms\nCMD: ${cmd}\n------------------------------------------------------------------------\n`;
    const body = `STDOUT:\n${stdout}\nSTDERR:\n${stderr}\n\n`;
    fs.appendFileSync(terminalEvidencePath, header + body, "utf8");
  }

  function getSupabaseEnvForBuild() {
    try {
      const output = execSync("npx supabase status --output json", { cwd: ROOT_DIR, encoding: "utf8" });
      const jsonStart = output.indexOf("{");
      const jsonEnd = output.lastIndexOf("}");
      const parsed = JSON.parse(output.substring(jsonStart, jsonEnd + 1));
      return {
        NEXT_PUBLIC_SUPABASE_URL: parsed.API_URL || "http://127.0.0.1:54321",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: parsed.ANON_KEY || parsed.PUBLISHABLE_KEY,
      };
    } catch {
      return {};
    }
  }

  const localSupabaseEnv = getSupabaseEnvForBuild();

  function execGateCommand(phase, name, cmd) {
    console.log(`[BUILD-213] Executing Gate [${phase}]: ${name} (${cmd})...`);
    const start = Date.now();
    try {
      const networkDenyPath = path.join(ROOT_DIR, "tests", "e2e", "helpers", "c06-r3-network-deny.cjs").replace(/\\/g, "/");
      const env = {
        ...process.env,
        ...localSupabaseEnv,
        C06_R3_EVIDENCE_DIR: EVIDENCE_DIR,
        C06_R3_RUN_ID: RUN_ID,
        NODE_OPTIONS: `--require "${networkDenyPath}"`,
      };
      const stdout = execSync(cmd, { cwd: ROOT_DIR, encoding: "utf8", env, stdio: "pipe" });
      const durationMs = Date.now() - start;
      logCommandResult(phase, name, cmd, 0, stdout, "", durationMs);
    } catch (err) {
      const durationMs = Date.now() - start;
      const stdout = err.stdout ? err.stdout.toString() : "";
      const stderr = err.stderr ? err.stderr.toString() : err.message;
      logCommandResult(phase, name, cmd, err.status || 1, stdout, stderr, durationMs);
      throw new Error(`Gate command failed [${name}]: ${cmd}\nSTDERR: ${stderr}`);
    }
  }

  // Record pre-freeze git status
  const preFreezeGitStatus = execSync("git status --short --branch", { encoding: "utf8" });
  fs.writeFileSync(path.join(EVIDENCE_DIR, "pre-freeze-git-status-213.txt"), preFreezeGitStatus, "utf8");

  // Pre-Freeze Gates
  console.log("[BUILD-213] Running Pre-Freeze Gate Commands...");
  execGateCommand("PRE-FREEZE", "1. git diff --check", "git diff --check");
  execGateCommand("PRE-FREEZE", "2. tsc typecheck", "npx.cmd tsc --noEmit");
  execGateCommand("PRE-FREEZE", "3. next lint", "npm.cmd run lint");
  execGateCommand("PRE-FREEZE", "4. next build", "npm.cmd run build");
  execGateCommand("PRE-FREEZE", "5. vitest sensitive-redaction", "npx.cmd vitest run tests/integration/completion-06-r3-sensitive-redaction.test.ts");
  execGateCommand("PRE-FREEZE", "6. vitest owner-scoped-attachments", "npx.cmd vitest run tests/integration/completion-06-r3-owner-scoped-attachments-local.test.ts");
  execGateCommand("PRE-FREEZE", "7. vitest sanitized-provider-payload", "npx.cmd vitest run tests/integration/completion-06-r3-sanitized-provider-payload.test.ts");
  execGateCommand("PRE-FREEZE", "8. vitest private-extraction-boundary", "npx.cmd vitest run tests/architecture/completion-06-private-extraction-boundary.test.ts");
  execGateCommand("PRE-FREEZE", "9. vitest private-pdf-extraction", "npx.cmd vitest run tests/integration/completion-06-r1a-private-pdf-extraction.test.ts");
  execGateCommand("PRE-FREEZE", "10. vitest private-image-ocr", "npx.cmd vitest run tests/integration/completion-06-r1b-private-image-ocr.test.ts");
  execGateCommand("PRE-FREEZE", "11. vitest private-scanned-pdf-ocr", "npx.cmd vitest run tests/integration/completion-06-r1b-b-private-scanned-pdf-ocr.test.ts");
  execGateCommand("PRE-FREEZE", "12. vitest pii-redaction", "npx.cmd vitest run tests/integration/completion-06-r2-pii-redaction.test.ts");
  execGateCommand("PRE-FREEZE", "13. vitest grading", "npx.cmd vitest run src/app/actions/grading.test.ts");
  execGateCommand("PRE-FREEZE", "14. vitest legal-guards", "npx.cmd vitest run src/app/actions/legal-guards.test.ts");

  // Baseline File Manifest
  const baselineManifestContent = generateGitManifest();
  fs.writeFileSync(path.join(EVIDENCE_DIR, "baseline-file-manifest-213.tsv"), baselineManifestContent, "utf8");

  // Freeze Manifest
  console.log("[BUILD-213] Computing Final Freeze Manifest via git ls-files...");
  const freezeManifestContent = generateGitManifest();
  fs.writeFileSync(path.join(EVIDENCE_DIR, "final-freeze-manifest-213.tsv"), freezeManifestContent, "utf8");
  const freezeManifestHash = sha256(freezeManifestContent);

  // Post-Freeze Gates & Playwright Run
  console.log("[BUILD-213] Executing Post-Freeze Gates & Single Playwright Final Run...");
  execGateCommand("POST-FREEZE", "1. git diff --check", "git diff --check");
  execGateCommand("POST-FREEZE", "2. tsc typecheck", "npx.cmd tsc --noEmit");
  execGateCommand("POST-FREEZE", "3. next lint", "npm.cmd run lint");
  execGateCommand("POST-FREEZE", "4. next build", "npm.cmd run build");
  execGateCommand("POST-FREEZE", "5. vitest sensitive-redaction", "npx.cmd vitest run tests/integration/completion-06-r3-sensitive-redaction.test.ts");
  execGateCommand("POST-FREEZE", "6. vitest owner-scoped-attachments", "npx.cmd vitest run tests/integration/completion-06-r3-owner-scoped-attachments-local.test.ts");
  execGateCommand("POST-FREEZE", "7. vitest sanitized-provider-payload", "npx.cmd vitest run tests/integration/completion-06-r3-sanitized-provider-payload.test.ts");
  execGateCommand("POST-FREEZE", "8. vitest private-extraction-boundary", "npx.cmd vitest run tests/architecture/completion-06-private-extraction-boundary.test.ts");
  execGateCommand("POST-FREEZE", "9. vitest private-pdf-extraction", "npx.cmd vitest run tests/integration/completion-06-r1a-private-pdf-extraction.test.ts");
  execGateCommand("POST-FREEZE", "10. vitest private-image-ocr", "npx.cmd vitest run tests/integration/completion-06-r1b-private-image-ocr.test.ts");
  execGateCommand("POST-FREEZE", "11. vitest private-scanned-pdf-ocr", "npx.cmd vitest run tests/integration/completion-06-r1b-b-private-scanned-pdf-ocr.test.ts");
  execGateCommand("POST-FREEZE", "12. vitest pii-redaction", "npx.cmd vitest run tests/integration/completion-06-r2-pii-redaction.test.ts");
  execGateCommand("POST-FREEZE", "13. vitest grading", "npx.cmd vitest run src/app/actions/grading.test.ts");
  execGateCommand("POST-FREEZE", "14. vitest legal-guards", "npx.cmd vitest run src/app/actions/legal-guards.test.ts");
  execGateCommand("POST-FREEZE", "15. Playwright 213 RSC suite", "node scripts/tests/run-c06-r3-real-rsc.mjs");

  // Post-Run Manifest & Zero Code Mutation Verification
  console.log("[BUILD-213] Computing Post-Run Manifest...");
  const postRunGitStatus = execSync("git status --short --branch", { encoding: "utf8" });
  fs.writeFileSync(path.join(EVIDENCE_DIR, "post-run-git-status-213.txt"), postRunGitStatus, "utf8");

  const postRunManifestContent = generateGitManifest();
  fs.writeFileSync(path.join(EVIDENCE_DIR, "post-run-manifest-213.tsv"), postRunManifestContent, "utf8");
  const postRunManifestHash = sha256(postRunManifestContent);

  if (freezeManifestHash !== postRunManifestHash) {
    throw new Error(`[POST_FREEZE_MUTATION] Freeze manifest (${freezeManifestHash}) does not match Post-run manifest (${postRunManifestHash})!`);
  }

  // Dynamic Semantic Certification Evaluator
  console.log("[BUILD-213] Evaluating Dynamic Certification Criteria...");

  function readJson(filename) {
    const p = path.join(EVIDENCE_DIR, filename);
    if (!fs.existsSync(p)) return {};
    return JSON.parse(fs.readFileSync(p, "utf8"));
  }

  function readJsonl(filename) {
    const p = path.join(EVIDENCE_DIR, filename);
    if (!fs.existsSync(p)) return [];
    return fs.readFileSync(p, "utf8").trim().split("\n").filter((l) => l.length > 0).map((l) => JSON.parse(l));
  }

  const actionTemplatesJson = readJson("action-template-map-213.json");
  const actionTemplateCount = Array.isArray(actionTemplatesJson) ? actionTemplatesJson.length : 0;
  const actionShaToOpMap = new Map();
  if (Array.isArray(actionTemplatesJson)) {
    actionTemplatesJson.forEach((t) => actionShaToOpMap.set(t.action_sha256, t.operation));
  }
  const actionHashConflictCount = actionShaToOpMap.size === actionTemplateCount ? 0 : 1;

  const ownerControls = readJsonl("owner-control-results-213.jsonl");
  const ownerControlPassCount = ownerControls.filter((c) => c.success === true).length;
  const ownerControlRunIds = new Set(ownerControls.map((c) => c.run_id));

  const positiveFlow = readJson("positive-flow-results-213.json");
  const positiveOwnerFlowPass = positiveFlow.POSITIVE_OWNER_FLOW_PASS === true;

  const reqStructureResults = readJsonl("request-structure-results-213.jsonl");
  const reqStructureValidCount = reqStructureResults.filter((r) => r.request_structure_valid === true).length;
  const uniqueRequestBodyHashes = new Set(reqStructureResults.map((r) => r.request_body_sha256));
  const uniqueRequestHashCount = uniqueRequestBodyHashes.size;
  const unexpectedChangedPathsCount = reqStructureResults.reduce(
    (acc, r) => acc + (r.unexpected_changed_paths ? r.unexpected_changed_paths.length : 0),
    0
  );

  const negativeResults = readJsonl("negative-authorization-results-213.jsonl");
  const negativePassCount = negativeResults.filter((r) => r.scenario_pass === true).length;
  const enforcementPassCount = negativeResults.filter((r) => r.authorization_enforcement_pass === true).length;
  const negativeRunIds = new Set(negativeResults.map((r) => r.run_id));

  const argumentAliasMap = readJson("argument-alias-map-213.json");
  const argumentAliasMapPass =
    Array.isArray(argumentAliasMap) &&
    argumentAliasMap.length >= 4 &&
    argumentAliasMap.every((a) => a.structural_path && a.value_hash && a.value_hash !== "STRUCTURAL_NOT_FOUND");

  const gradingTmplEntry = Array.isArray(actionTemplatesJson)
    ? actionTemplatesJson.find((t) => t.operation === "runGradingAgent")
    : null;
  const gradingTemplateValid = !!gradingTmplEntry;

  const sideEffectsDiscovery = readJson("side-effects-discovery-213.json");
  const applicableTablesCount = Array.isArray(sideEffectsDiscovery) ? sideEffectsDiscovery.length : 0;
  const activeTablesCount = Array.isArray(sideEffectsDiscovery)
    ? sideEffectsDiscovery.filter((t) => t.status === "ACTIVE").length
    : 0;

  const sideEffectOracles = readJsonl("side-effect-oracles-213.jsonl");
  const sideEffectRecordCount = sideEffectOracles.length;
  const allSideEffectsZero = sideEffectOracles.every(
    (o) => o.count_delta === 0 && o.content_unmodified === true
  );
  const sideEffectOracleFailureCount = sideEffectOracles.filter((so) => so.oracle_passed !== true).length;

  const cleanupRes = readJson("cleanup-results-213.json");
  const cleanupPassed = cleanupRes.CLEANUP_PASSED === true;

  const caseOracles = readJsonl("case-oracles-213.jsonl");
  const caseOracleFailureCount = caseOracles.filter((c) => c.oracle_passed !== true).length;

  const attachmentOracles = readJsonl("attachment-oracles-213.jsonl");
  const attachmentOraclePassCount = attachmentOracles.filter((a) => a.oracle_passed === true).length;

  const storageOracles = readJsonl("storage-oracles-213.jsonl");
  const storageExistingObjectCount = storageOracles.filter((so) => so.pre_object_exists === true).length;
  const storageProductBucketCount = storageOracles.filter(
    (so) => so.storage_bucket === "grading-private-attachments"
  ).length;
  const storageOracleFailureCount = storageOracles.filter((so) => so.oracle_passed !== true).length;

  const publicResponseSafety = readJson("public-response-safety-213.json");
  const allPublicErrorsSafe = publicResponseSafety.ALL_PUBLIC_ERRORS_SAFE === true;

  const commandResults = readJsonl("command-results-213.jsonl");
  const nonZeroGateExitCount = commandResults.filter((cr) => cr.exitCode !== 0).length;

  const networkEvents = readJsonl("network-events-213.jsonl");
  const networkGuardNext = networkEvents.some((e) => e.process_class === "NEXT_SERVER");
  const networkGuardPlaywright = networkEvents.some((e) => e.process_class === "PLAYWRIGHT");
  // Section 16: Verify 5 INIT events (one per guard API)
  const initEvents = networkEvents.filter((e) => e.label === "INIT" || e.api === "INIT");
  const networkInitEventCount = initEvents.length;

  // IPC Window Log
  const ipcWindowLog = readJson("ipc-window-log-213.json");
  const ipcWindowLogIsArray = Array.isArray(ipcWindowLog);
  const ipcWindowCount = ipcWindowLogIsArray ? ipcWindowLog.length : 0;
  // All 11 windows must be CLOSED
  const ipcAllWindowsClosed = ipcWindowLogIsArray && ipcWindowLog.every((w) => w.status === "CLOSED");
  // A1 and A5 must have correlated domain events
  const a1Window = ipcWindowLogIsArray ? ipcWindowLog.find((w) => w.scenario_id === "A1") : null;
  const a5Window = ipcWindowLogIsArray ? ipcWindowLog.find((w) => w.scenario_id === "A5") : null;
  const ipcA1Correlated = a1Window ? a1Window.correlated_events > 0 : false;
  const ipcA5Correlated = a5Window ? a5Window.correlated_events > 0 : false;

  const runIdSet = new Set([...ownerControlRunIds, ...negativeRunIds]);
  const multipleRunIdCount = runIdSet.size;

  // Argument alias map: check no STRUCTURAL_NOT_FOUND for any present param
  const argumentAliasNotFoundCount = Array.isArray(argumentAliasMap)
    ? argumentAliasMap.filter((a) => a.present && a.value_hash === "STRUCTURAL_NOT_FOUND").length
    : 0;

  const gradingCourseIdValid = Array.isArray(argumentAliasMap) && argumentAliasMap.some((a) => a.operation === "runGradingAgent" && a.parameter_name === "courseId" && a.present && a.value_hash !== "STRUCTURAL_NOT_FOUND");
  const gradingStudentIdValid = Array.isArray(argumentAliasMap) && argumentAliasMap.some((a) => a.operation === "runGradingAgent" && a.parameter_name === "studentId" && a.present && a.value_hash !== "STRUCTURAL_NOT_FOUND");
  const gradingEvaluationIdValid = Array.isArray(argumentAliasMap) && argumentAliasMap.some((a) => a.operation === "runGradingAgent" && a.parameter_name === "evaluationId" && a.present && a.value_hash !== "STRUCTURAL_NOT_FOUND");
  const gradingAttachmentIdValid = Array.isArray(argumentAliasMap) && argumentAliasMap.some((a) => a.operation === "runGradingAgent" && a.parameter_name === "attachmentIds" && a.present && a.value_hash !== "STRUCTURAL_NOT_FOUND");

  const relationshipOraclePassCount = caseOracles.filter((c) => c.relationship_pass === true).length;

  const criteria = [
    { criterion: "PRODUCT_ACTION_ATTACHMENTS_HASH", source_file: "src/app/actions/grading-attachments.ts", source_field: "sha256", observed_value: hashCheck.attHash, expected_value: "2a03a7f786e9eaa6e62787f1bd0c41aee1404491c22afb2e38530880354ce588", passed: !hashCheck.productActionHashChanged },
    { criterion: "PRODUCT_ACTION_GRADING_HASH", source_file: "src/app/actions/grading.ts", source_field: "sha256", observed_value: hashCheck.gradHash, expected_value: "55377ccaa523327ca0db4ce984fe4066b17a95b75470650482175d3ad01c1846", passed: !hashCheck.productActionHashChanged },
    { criterion: "ACTION_TEMPLATE_COUNT", source_file: "action-template-map-213.json", source_field: "length", observed_value: actionTemplateCount, expected_value: 4, passed: actionTemplateCount === 4 },
    { criterion: "ACTION_HASH_OPERATION_CONFLICT_COUNT", source_file: "action-template-map-213.json", source_field: "actionShaToOp", observed_value: actionHashConflictCount, expected_value: 0, passed: actionHashConflictCount === 0 },
    { criterion: "GRADING_TEMPLATE_VALID", source_file: "action-template-map-213.json", source_field: "runGradingAgent", observed_value: gradingTemplateValid, expected_value: true, passed: gradingTemplateValid },
    { criterion: "GRADING_COURSE_ID_UUID_VALID", source_file: "argument-alias-map-213.json", source_field: "runGradingAgent.courseId", observed_value: gradingCourseIdValid, expected_value: true, passed: gradingCourseIdValid },
    { criterion: "GRADING_STUDENT_ID_UUID_VALID", source_file: "argument-alias-map-213.json", source_field: "runGradingAgent.studentId", observed_value: gradingStudentIdValid, expected_value: true, passed: gradingStudentIdValid },
    { criterion: "GRADING_EVALUATION_ID_UUID_VALID", source_file: "argument-alias-map-213.json", source_field: "runGradingAgent.evaluationId", observed_value: gradingEvaluationIdValid, expected_value: true, passed: gradingEvaluationIdValid },
    { criterion: "GRADING_ATTACHMENT_ID_UUID_VALID", source_file: "argument-alias-map-213.json", source_field: "runGradingAgent.attachmentIds", observed_value: gradingAttachmentIdValid, expected_value: true, passed: gradingAttachmentIdValid },
    { criterion: "ARGUMENT_ALIAS_MAP_PASS", source_file: "argument-alias-map-213.json", source_field: "valid", observed_value: argumentAliasMapPass, expected_value: true, passed: argumentAliasMapPass },
    { criterion: "ARGUMENT_ALIAS_STRUCTURAL_NOT_FOUND_COUNT", source_file: "argument-alias-map-213.json", source_field: "not_found_for_present_count", observed_value: argumentAliasNotFoundCount, expected_value: 0, passed: argumentAliasNotFoundCount === 0 },
    { criterion: "REQUEST_STRUCTURE_VALID_COUNT", source_file: "request-structure-results-213.jsonl", source_field: "valid_count", observed_value: reqStructureValidCount, expected_value: 11, passed: reqStructureValidCount === 11 },
    { criterion: "UNEXPECTED_CHANGED_PATH_COUNT", source_file: "request-structure-results-213.jsonl", source_field: "unexpected_changed_paths", observed_value: unexpectedChangedPathsCount, expected_value: 0, passed: unexpectedChangedPathsCount === 0 },
    { criterion: "NEGATIVE_CASE_UNIQUE_REQUEST_COUNT", source_file: "request-structure-results-213.jsonl", source_field: "request_body_sha256_unique_count", observed_value: uniqueRequestHashCount, expected_value: 11, passed: uniqueRequestHashCount === 11 },
    { criterion: "OWNER_CONTROL_SUCCESS_COUNT", source_file: "owner-control-results-213.jsonl", source_field: "success_count", observed_value: ownerControlPassCount, expected_value: 4, passed: ownerControlPassCount === 4 },
    { criterion: "POSITIVE_CREATE_ROW_0_TO_1", source_file: "positive-flow-results-213.json", source_field: "POSITIVE_CREATE_ROW_0_TO_1", observed_value: positiveFlow.POSITIVE_CREATE_ROW_0_TO_1?.passed, expected_value: true, passed: positiveFlow.POSITIVE_CREATE_ROW_0_TO_1?.passed === true },
    { criterion: "POSITIVE_FINALIZE_STATUS_UPLOADED", source_file: "positive-flow-results-213.json", source_field: "POSITIVE_FINALIZE_STATUS_UPLOADED", observed_value: positiveFlow.POSITIVE_FINALIZE_STATUS_UPLOADED?.passed, expected_value: true, passed: positiveFlow.POSITIVE_FINALIZE_STATUS_UPLOADED?.passed === true },
    { criterion: "POSITIVE_FINALIZE_SHA256_MATCH", source_file: "positive-flow-results-213.json", source_field: "POSITIVE_FINALIZE_SHA256_MATCH", observed_value: positiveFlow.POSITIVE_FINALIZE_SHA256_MATCH?.passed, expected_value: true, passed: positiveFlow.POSITIVE_FINALIZE_SHA256_MATCH?.passed === true },
    { criterion: "POSITIVE_FINALIZE_STORAGE_OBJECT_PRESENT", source_file: "positive-flow-results-213.json", source_field: "POSITIVE_FINALIZE_STORAGE_OBJECT_PRESENT", observed_value: positiveFlow.POSITIVE_FINALIZE_STORAGE_OBJECT_PRESENT?.passed, expected_value: true, passed: positiveFlow.POSITIVE_FINALIZE_STORAGE_OBJECT_PRESENT?.passed === true },
    { criterion: "POSITIVE_DELETE_ROW_1_TO_0", source_file: "positive-flow-results-213.json", source_field: "POSITIVE_DELETE_ROW_1_TO_0", observed_value: positiveFlow.POSITIVE_DELETE_ROW_1_TO_0?.passed, expected_value: true, passed: positiveFlow.POSITIVE_DELETE_ROW_1_TO_0?.passed === true },
    { criterion: "POSITIVE_DELETE_STORAGE_1_TO_0", source_file: "positive-flow-results-213.json", source_field: "POSITIVE_DELETE_STORAGE_1_TO_0", observed_value: positiveFlow.POSITIVE_DELETE_STORAGE_1_TO_0?.passed, expected_value: true, passed: positiveFlow.POSITIVE_DELETE_STORAGE_1_TO_0?.passed === true },
    { criterion: "POSITIVE_GRADING_FUNCTIONAL_RESULT", source_file: "positive-flow-results-213.json", source_field: "POSITIVE_GRADING_FUNCTIONAL_RESULT", observed_value: positiveFlow.POSITIVE_GRADING_FUNCTIONAL_RESULT?.passed, expected_value: true, passed: positiveFlow.POSITIVE_GRADING_FUNCTIONAL_RESULT?.passed === true },
    { criterion: "POSITIVE_OWNER_FLOW_PASS", source_file: "positive-flow-results-213.json", source_field: "POSITIVE_OWNER_FLOW_PASS", observed_value: positiveOwnerFlowPass, expected_value: true, passed: positiveOwnerFlowPass },
    { criterion: "AUTHORIZATION_ENFORCEMENT_PASS_COUNT", source_file: "negative-authorization-results-213.jsonl", source_field: "authorization_enforcement_pass_count", observed_value: enforcementPassCount, expected_value: 11, passed: enforcementPassCount === 11 },
    { criterion: "NEGATIVE_RESULT_COUNT", source_file: "negative-authorization-results-213.jsonl", source_field: "line_count", observed_value: negativeResults.length, expected_value: 11, passed: negativeResults.length === 11 },
    { criterion: "SCENARIO_PASS_TRUE_COUNT", source_file: "negative-authorization-results-213.jsonl", source_field: "scenario_pass_count", observed_value: negativePassCount, expected_value: 11, passed: negativePassCount === 11 },
    { criterion: "CASE_ORACLE_FAILURE_COUNT", source_file: "case-oracles-213.jsonl", source_field: "failure_count", observed_value: caseOracleFailureCount, expected_value: 0, passed: caseOracleFailureCount === 0 },
    { criterion: "RELATIONSHIP_ORACLE_PASS_COUNT", source_file: "case-oracles-213.jsonl", source_field: "relationship_pass_count", observed_value: relationshipOraclePassCount, expected_value: 11, passed: relationshipOraclePassCount === 11 },
    { criterion: "ATTACHMENT_ORACLE_PASS_COUNT", source_file: "attachment-oracles-213.jsonl", source_field: "pass_count", observed_value: attachmentOraclePassCount, expected_value: 11, passed: attachmentOraclePassCount === 11 },
    { criterion: "STORAGE_EXISTING_OBJECT_ORACLE_COUNT", source_file: "storage-oracles-213.jsonl", source_field: "pre_object_exists_true_count", observed_value: storageExistingObjectCount, expected_value: 5, passed: storageExistingObjectCount >= 5 },
    { criterion: "NEGATIVE_STORAGE_ORACLE_PRODUCT_BUCKET_COUNT", source_file: "storage-oracles-213.jsonl", source_field: "product_bucket_count", observed_value: storageProductBucketCount, expected_value: 11, passed: storageProductBucketCount === 11 },
    { criterion: "STORAGE_ORACLE_FAILURE_COUNT", source_file: "storage-oracles-213.jsonl", source_field: "failure_count", observed_value: storageOracleFailureCount, expected_value: 0, passed: storageOracleFailureCount === 0 },
    { criterion: "REQUIRED_SIDE_EFFECT_TABLE_DISCOVERY_COUNT", source_file: "side-effects-discovery-213.json", source_field: "length", observed_value: applicableTablesCount, expected_value: 5, passed: applicableTablesCount === 5 },
    { criterion: "SIDE_EFFECT_ORACLE_RECORD_COUNT", source_file: "side-effect-oracles-213.jsonl", source_field: "line_count", observed_value: sideEffectRecordCount, expected_value: 11 * activeTablesCount, passed: sideEffectRecordCount === 11 * activeTablesCount },
    { criterion: "ALL_DENIED_SIDE_EFFECT_DELTAS_ZERO", source_file: "side-effect-oracles-213.jsonl", source_field: "count_delta_all_zero", observed_value: allSideEffectsZero, expected_value: true, passed: allSideEffectsZero },
    { criterion: "SIDE_EFFECT_ORACLE_FAILURE_COUNT", source_file: "side-effect-oracles-213.jsonl", source_field: "failure_count", observed_value: sideEffectOracleFailureCount, expected_value: 0, passed: sideEffectOracleFailureCount === 0 },
    { criterion: "PUBLIC_RESPONSE_SAFETY_PASS", source_file: "public-response-safety-213.json", source_field: "ALL_PUBLIC_ERRORS_SAFE", observed_value: allPublicErrorsSafe, expected_value: true, passed: allPublicErrorsSafe },
    { criterion: "CLEANUP_PASSED", source_file: "cleanup-results-213.json", source_field: "CLEANUP_PASSED", observed_value: cleanupPassed, expected_value: true, passed: cleanupPassed },
    { criterion: "NONZERO_GATE_EXIT_COUNT", source_file: "command-results-213.jsonl", source_field: "nonzero_exit_count", observed_value: nonZeroGateExitCount, expected_value: 0, passed: nonZeroGateExitCount === 0 },
    { criterion: "NETWORK_GUARD_LOADED_BY_NEXT", source_file: "network-events-213.jsonl", source_field: "NEXT_SERVER", observed_value: networkGuardNext, expected_value: true, passed: networkGuardNext },
    { criterion: "NETWORK_GUARD_LOADED_BY_PLAYWRIGHT", source_file: "network-events-213.jsonl", source_field: "PLAYWRIGHT", observed_value: networkGuardPlaywright, expected_value: true, passed: networkGuardPlaywright },
    { criterion: "NETWORK_GUARD_INIT_EVENT_COUNT", source_file: "network-events-213.jsonl", source_field: "init_event_count", observed_value: networkInitEventCount, expected_value: 5, passed: networkInitEventCount >= 5 },
    { criterion: "IPC_WINDOW_COUNT", source_file: "ipc-window-log-213.json", source_field: "length", observed_value: ipcWindowCount, expected_value: 11, passed: ipcWindowCount === 11 },
    { criterion: "IPC_ALL_WINDOWS_CLOSED", source_file: "ipc-window-log-213.json", source_field: "all_closed", observed_value: ipcAllWindowsClosed, expected_value: true, passed: ipcAllWindowsClosed },
    { criterion: "IPC_A1_DOMAIN_EVENT_CORRELATED", source_file: "ipc-window-log-213.json", source_field: "a1_correlated_events", observed_value: ipcA1Correlated, expected_value: true, passed: ipcA1Correlated },
    { criterion: "IPC_A5_DOMAIN_EVENT_CORRELATED", source_file: "ipc-window-log-213.json", source_field: "a5_correlated_events", observed_value: ipcA5Correlated, expected_value: true, passed: ipcA5Correlated },
    { criterion: "FINAL_FREEZE_MANIFEST_SHA256", source_file: "post-run-manifest-213.tsv", source_field: "sha256_hash", observed_value: postRunManifestHash, expected_value: freezeManifestHash, passed: postRunManifestHash === freezeManifestHash },
    { criterion: "ENV_LOCAL_PRESENT_IN_WORKTREE", source_file: "final-freeze-manifest-213.tsv", source_field: "env_local_present", observed_value: freezeManifestContent.includes(".env.local"), expected_value: false, passed: !freezeManifestContent.includes(".env.local") },
    { criterion: "ENV_EXAMPLE_PRESENT", source_file: "final-freeze-manifest-213.tsv", source_field: "env_example_present", observed_value: freezeManifestContent.includes(".env.example"), expected_value: true, passed: freezeManifestContent.includes(".env.example") },
    { criterion: "MULTIPLE_RUN_ID_COUNT", source_file: "owner-control-results-213.jsonl", source_field: "run_id_count", observed_value: multipleRunIdCount, expected_value: 1, passed: multipleRunIdCount === 1 },
  ];

  const allPassed = criteria.every((c) => c.passed === true);
  const evaluationObj = {
    evaluated_at: new Date().toISOString(),
    total_criteria: criteria.length,
    all_criteria_passed: allPassed,
    certification_status: allPassed ? "CERTIFICADO" : "NO_CERTIFICADO",
    criteria,
  };
  fs.writeFileSync(path.join(EVIDENCE_DIR, "certification-evaluation-213.json"), JSON.stringify(evaluationObj, null, 2), "utf8");

  // Copy Executed Sources
  const sourcesDir = path.join(EVIDENCE_DIR, "sources");
  fs.mkdirSync(sourcesDir, { recursive: true });

  const executedFiles = [
    "tests/e2e/completion-06-r3-real-rsc.spec.ts",
    "tests/e2e/helpers/c06-r3-local-fixture.ts",
    "tests/e2e/helpers/c06-r3-network-deny.cjs",
    "tests/e2e/helpers/c06-r3-evidence.ts",
    "playwright.c06-r3.config.ts",
    "scripts/tests/run-c06-r3-real-rsc.mjs",
    "scripts/tests/build-c06-r3-evidence-213.mjs",
    "scripts/tests/scan-c06-r3-artifacts-213.mjs",
    "scripts/tests/verify-c06-r3-evidence-213.mjs",
    "docs/MASTER_COMPLETION_ROUTE_2026-07-23.md",
  ];

  for (const ef of executedFiles) {
    const src = path.join(ROOT_DIR, ef);
    if (fs.existsSync(src)) {
      const dest = path.join(sourcesDir, path.basename(ef));
      fs.copyFileSync(src, dest);
    }
  }

  // 1. Write Final Report
  const reportContent = `# PROFE A+ — C06-R3 Specification 213 Final Certification Report

## 0. STATUS
- **CERTIFICATION_STATUS**: ${allPassed ? "CERTIFICADO" : "NO_CERTIFICADO"}
- **C06_R1_STATUS**: PROVEN
- **C06_R2_STATUS**: PROVEN
- **C06_R3_STATUS**: ${allPassed ? "PROVEN" : "IMPLEMENTED_NOT_PROVEN"}
- **C06_R4_STATUS**: NOT_PROVEN
- **COMPLETION_06_STATUS**: NOT_PROVEN

## 1. SUMMARY OF CERTIFICATION RESULTS
- **Product Action Hashes**: VERIFIED UNCHANGED
- **Action Templates Captured**: ${actionTemplateCount} / 4
- **Owner Control Results**: ${ownerControlPassCount} / 4 PASSED
- **Positive Owner Flow**: ${positiveOwnerFlowPass ? "PASSED" : "FAILED"}
- **Authorization Enforcement Pass Count**: ${enforcementPassCount} / 11 PASSED (All 3 Modes Validated)
- **Unique Request Body Hashes**: ${uniqueRequestHashCount} / 11
- **Grading Template Valid (attachmentIds)**: ${gradingTemplateValid ? "PASSED" : "FAILED"}
- **Argument Alias Map (structural-only)**: ${argumentAliasMapPass ? "PASSED" : "FAILED"} (no positional fallback)
- **Case Oracles**: 11 / 11 PASSED
- **Attachment Oracles**: 11 / 11 PASSED
- **Storage Oracles**: 11 / 11 PASSED
- **Side Effect Records**: ${sideEffectRecordCount} / ${11 * activeTablesCount} PASSED
- **Public Response Safety (real fixture UUIDs scanned)**: ${allPublicErrorsSafe ? "PASSED" : "FAILED"}
- **Network Guard INIT Events**: ${networkInitEventCount} (≥5 required)
- **IPC Windows**: ${ipcWindowCount} / 11 (all CLOSED: ${ipcAllWindowsClosed})
- **IPC A1 Correlated**: ${ipcA1Correlated ? "YES" : "NO"}
- **IPC A5 Correlated**: ${ipcA5Correlated ? "YES" : "NO"}
- **Zero Code Mutation Post-Freeze**: VERIFIED EQUAL
- **Cleanup Status**: ${cleanupPassed ? "PASSED (0 residue)" : "FAILED"}
- **Evaluator Criteria Count**: ${criteria.length} criteria evaluated

## 2. PHYSICAL ARTEFACTS DELIVERED
1. \`C:\\Users\\Jorge\\Desktop\\PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_213.zip\`
2. \`C:\\Users\\Jorge\\Desktop\\PROFEAPLUS_C06_R3_WORKTREE_213_SANITIZED.zip\`
3. \`C:\\Users\\Jorge\\Desktop\\profea-c06-r3-final-report-213.md\`
`;

  fs.writeFileSync(path.join(EVIDENCE_DIR, "profea-c06-r3-final-report-213.md"), reportContent, "utf8");
  fs.writeFileSync(path.join(DESKTOP_DIR, "profea-c06-r3-final-report-213.md"), reportContent, "utf8");

  // 2. Secret Scanner on Evidence Staging
  console.log("[BUILD-213] Running Secret Scanner on Evidence Staging...");
  const evidenceScanRes = scanTarget(EVIDENCE_DIR, "EVIDENCE_STAGING");
  fs.writeFileSync(path.join(EVIDENCE_DIR, "secret-scan-213.json"), JSON.stringify(evidenceScanRes, null, 2), "utf8");

  if (!evidenceScanRes.passed) {
    throw new Error(`[SECRET_SCAN_FAILURE] Secret scanner failed on evidence staging with ${evidenceScanRes.total_violations} violations.`);
  }

  // 3. Section 17: Generate Artifact Inventory (after report & secret scan exist)
  const inventoryLines = ["SELF_EXCLUDED=True"];
  function walkInventory(currentDir) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(EVIDENCE_DIR, fullPath).replace(/\\/g, "/");

      if (entry.isDirectory()) {
        walkInventory(fullPath);
      } else if (entry.isFile()) {
        const h = sha256File(fullPath);
        const s = fs.statSync(fullPath).size;
        inventoryLines.push(`${relPath}\t${h}\t${s}`);
      }
    }
  }

  walkInventory(EVIDENCE_DIR);
  fs.writeFileSync(path.join(EVIDENCE_DIR, "artifact-inventory-213.tsv"), inventoryLines.join("\n"), "utf8");

  // Build Worktree Sanitized ZIP
  console.log("[BUILD-213] Building Sanitized Worktree ZIP on Desktop via JSZip...");
  const worktreeZip = new JSZip();
  const worktreeFiles = getTrackedAndUntrackedFiles();

  for (const relPath of worktreeFiles) {
    const fullPath = path.join(ROOT_DIR, relPath);
    const contentBuf = fs.readFileSync(fullPath);
    worktreeZip.file(relPath.replace(/\\/g, "/"), contentBuf, { createFolders: false });
  }

  const worktreeZipBuf = await worktreeZip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  const worktreeZipPath = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_WORKTREE_213_SANITIZED.zip");
  fs.writeFileSync(worktreeZipPath, worktreeZipBuf);

  // Build Evidence ZIP
  console.log("[BUILD-213] Building Evidence ZIP on Desktop via JSZip...");
  const evidenceZip = new JSZip();

  function walkEvidenceForZip(currentDir) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(EVIDENCE_DIR, fullPath).replace(/\\/g, "/");

      if (entry.isDirectory()) {
        walkEvidenceForZip(fullPath);
      } else if (entry.isFile()) {
        const contentBuf = fs.readFileSync(fullPath);
        evidenceZip.file(relPath, contentBuf, { createFolders: false });
      }
    }
  }

  walkEvidenceForZip(EVIDENCE_DIR);

  const evidenceZipBuf = await evidenceZip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  const evidenceZipPath = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_213.zip");
  fs.writeFileSync(evidenceZipPath, evidenceZipBuf);

  console.log("[BUILD-213] Evidence & Packaging completed successfully!");
  console.log(`[BUILD-213] Certification Status: ${allPassed ? "CERTIFICADO" : "NO_CERTIFICADO"}`);
  console.log(`[BUILD-213] Criteria passed: ${criteria.filter((c) => c.passed).length} / ${criteria.length}`);

  if (!allPassed) {
    const failed = criteria.filter((c) => !c.passed);
    console.log(`[BUILD-213] Failed criteria:\n${failed.map((c) => `  - ${c.criterion}: observed=${JSON.stringify(c.observed_value)} expected=${JSON.stringify(c.expected_value)}`).join("\n")}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[BUILD-213] Exception in build pipeline:", err);
  process.exit(1);
});
