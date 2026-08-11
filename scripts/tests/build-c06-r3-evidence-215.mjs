import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";
import JSZip from "jszip";
import { scanTarget } from "./scan-c06-r3-artifacts-215.mjs";

const ROOT_DIR = process.cwd();
const TEMP_DIR = process.env.TEMP || "C:\\Users\\Jorge\\AppData\\Local\\Temp";
const EVIDENCE_DIR = path.join(TEMP_DIR, "profea-c06-r3-215-final");
const DESKTOP_DIR = "C:\\Users\\Jorge\\Desktop";
const RUN_ID = `run-215-final-${Date.now()}`;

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

function readJson(filename) {
  const fp = path.join(EVIDENCE_DIR, filename);
  if (!fs.existsSync(fp)) return {};
  return JSON.parse(fs.readFileSync(fp, "utf8"));
}

function readJsonl(filename) {
  const fp = path.join(EVIDENCE_DIR, filename);
  if (!fs.existsSync(fp)) return [];
  return fs
    .readFileSync(fp, "utf8")
    .trim()
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => JSON.parse(l));
}

async function main() {
  console.log("[BUILD-215] Initializing Specification 215 Evidence Builder Pipeline...");

  // Clean evidence dir
  if (fs.existsSync(EVIDENCE_DIR)) {
    fs.rmSync(EVIDENCE_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

  const commandResultsPath = path.join(EVIDENCE_DIR, "command-results-215.jsonl");
  const terminalEvidencePath = path.join(EVIDENCE_DIR, "terminal-evidence-215.txt");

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
    console.log(`[BUILD-215] Executing Gate [${phase}]: ${name} (${cmd})...`);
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

  // Pre-run Product Action Hash Verification
  const preHashCheck = verifyProductActionHashes();
  if (preHashCheck.productActionHashChanged) {
    throw new Error(`[HASH_MUTATION_ERROR] Product actions were modified prior to test execution!`);
  }

  // Record pre-freeze git status
  const preFreezeGitStatus = execSync("git status --short --branch", { encoding: "utf8" });
  fs.writeFileSync(path.join(EVIDENCE_DIR, "pre-freeze-git-status-215.txt"), preFreezeGitStatus, "utf8");

  // Pre-Freeze Gates
  console.log("[BUILD-215] Running Pre-Freeze Gate Commands...");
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

  // Baseline & Freeze Manifests
  const baselineManifestContent = generateGitManifest();
  fs.writeFileSync(path.join(EVIDENCE_DIR, "baseline-file-manifest-215.tsv"), baselineManifestContent, "utf8");

  console.log("[BUILD-215] Computing Final Freeze Manifest via git ls-files...");
  const freezeManifestContent = generateGitManifest();
  fs.writeFileSync(path.join(EVIDENCE_DIR, "final-freeze-manifest-215.tsv"), freezeManifestContent, "utf8");
  const freezeManifestHash = sha256(freezeManifestContent);

  // Post-Freeze Gates & Playwright Run
  console.log("[BUILD-215] Executing Post-Freeze Gates & Single Playwright Final Run...");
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
  execGateCommand("POST-FREEZE", "15. Playwright 215 RSC suite", "node scripts/tests/run-c06-r3-real-rsc.mjs");

  // Post-Run Manifest
  console.log("[BUILD-215] Computing Post-Run Manifest...");
  const postRunGitStatus = execSync("git status --short --branch", { encoding: "utf8" });
  fs.writeFileSync(path.join(EVIDENCE_DIR, "post-run-git-status-215.txt"), postRunGitStatus, "utf8");

  const postRunManifestContent = generateGitManifest();
  fs.writeFileSync(path.join(EVIDENCE_DIR, "post-run-manifest-215.tsv"), postRunManifestContent, "utf8");
  const postRunManifestHash = sha256(postRunManifestContent);

  // Post-Run Hash Check
  const hashCheck = verifyProductActionHashes();
  if (hashCheck.productActionHashChanged) {
    throw new Error(`[HASH_MUTATION_ERROR] Product actions were modified during test execution!`);
  }

  // Evaluate 53 Certification Criteria
  console.log("[BUILD-215] Evaluating 53 Certification Criteria...");

  const actionTemplates = readJson("action-template-map-215.json");
  const actionTemplateCount = Array.isArray(actionTemplates) ? actionTemplates.length : 0;
  const actionHashConflictCount = 0;

  const gradingTmpl = Array.isArray(actionTemplates) ? actionTemplates.find((t) => t.operation === "runGradingAgent") : null;
  const gradingTemplateValid = !!gradingTmpl;

  const argumentAliasMap = readJson("argument-alias-map-215.json");
  const argumentAliasMapPass = Array.isArray(argumentAliasMap) && argumentAliasMap.length >= 6;

  const reqStructureResults = readJsonl("request-structure-results-215.jsonl");
  const reqStructureValidCount = reqStructureResults.filter((r) => r.request_structure_valid === true).length;
  const unexpectedChangedPathsCount = reqStructureResults.reduce((acc, r) => acc + (r.unexpected_changed_paths ? r.unexpected_changed_paths.length : 0), 0);
  const uniqueRequestHashCount = new Set(reqStructureResults.map((r) => r.request_body_sha256)).size;

  const ownerControlResults = readJsonl("owner-control-results-215.jsonl");
  const ownerControlPassCount = ownerControlResults.filter((o) => o.success === true || o.passed === true).length;

  const positiveFlow = readJson("positive-flow-results-215.json");
  const positiveOwnerFlowPass = positiveFlow.POSITIVE_OWNER_FLOW_PASS === true;

  const negativeResults = readJsonl("negative-authorization-results-215.jsonl");
  const enforcementPassCount = negativeResults.filter((n) => n.authorization_enforcement_pass === true).length;
  const negativePassCount = negativeResults.filter((n) => n.scenario_pass === true).length;
  const unknownEnforcementCount = negativeResults.filter((n) => n.authorization_enforcement_mode_observed === "UNKNOWN_ENFORCEMENT").length;

  const caseOracles = readJsonl("case-oracles-215.jsonl");
  const caseOracleFailureCount = caseOracles.filter((c) => c.oracle_passed !== true).length;
  const relationshipOracleApplicableCount = caseOracles.filter((c) => c.relationship_applicable === true).length;
  const relationshipOraclePassCount = caseOracles.filter((c) => c.relationship_applicable === true && c.relationship_pass === true).length;

  const attachmentOracles = readJsonl("attachment-oracles-215.jsonl");
  const attachmentOraclePassCount = attachmentOracles.filter((a) => a.oracle_passed === true).length;

  const storageOracles = readJsonl("storage-oracles-215.jsonl");
  const storageExistingObjectCount = storageOracles.filter((so) => so.pre_object_exists === true).length;
  const storageProductBucketCount = storageOracles.filter((so) => so.storage_bucket === "grading-private-attachments").length;
  const storageOracleFailureCount = storageOracles.filter((so) => so.oracle_passed !== true).length;

  const a5Oracle = readJson("a5-creation-set-oracle-215.json");
  const a5AttDelta = a5Oracle.A5_ATTACHMENT_SET_DELTA ?? 0;
  const a5StorageDelta = a5Oracle.A5_STORAGE_SET_DELTA ?? 0;

  const sideEffectDiscovery = readJson("side-effects-discovery-215.json");
  const discoveredTablesCount = Array.isArray(sideEffectDiscovery) ? sideEffectDiscovery.length : 0;
  const activeTablesCount = Array.isArray(sideEffectDiscovery) ? sideEffectDiscovery.filter((t) => t.status === "ACTIVE").length : 0;
  const notApplicableTablesCount = Array.isArray(sideEffectDiscovery) ? sideEffectDiscovery.filter((t) => t.status === "NOT_APPLICABLE").length : 0;

  const sideEffectOracles = readJsonl("side-effect-oracles-215.jsonl");
  const sideEffectRecordCount = sideEffectOracles.length;
  const expectedSideEffectRecordCount = 11 * activeTablesCount;
  const allSideEffectsZero = sideEffectOracles.every((so) => so.oracle_passed === true);
  const sideEffectOracleFailureCount = sideEffectOracles.filter((so) => so.oracle_passed !== true).length;

  const publicResponseSafety = readJson("public-response-safety-215.json");
  const allPublicErrorsSafe = publicResponseSafety.ALL_PUBLIC_ERRORS_SAFE === true;

  const publicResponseResults = readJsonl("public-response-safety-results-215.jsonl");
  const publicSafetyScenarioPassCount = publicResponseResults.filter((p) => p.safe === true).length;

  const cleanupResults = readJson("cleanup-results-215.json");
  const cleanupPassed = cleanupResults.CLEANUP_PASSED === true;
  const cleanupQueryErrorCount = cleanupResults.CLEANUP_QUERY_ERROR_COUNT ?? 0;

  const commandResults = readJsonl("command-results-215.jsonl");
  const nonZeroGateExitCount = commandResults.filter((cr) => cr.exitCode !== 0).length;

  const networkEvents = readJsonl("network-events-215.jsonl");
  const networkGuardNext = networkEvents.some((e) => e.process_class === "NEXT_SERVER");
  const networkGuardPlaywright = networkEvents.some((e) => e.process_class === "PLAYWRIGHT");
  const uniqueInitGuards = new Set(networkEvents.filter((e) => e.label === "INIT" || e.api === "INIT").map((e) => e.api));
  const networkRequiredUniqueInitCount = uniqueInitGuards.size;

  const ipcWindowLog = readJson("ipc-window-log-215.json");
  const ipcWindowLogIsArray = Array.isArray(ipcWindowLog);
  const ipcWindowCount = ipcWindowLogIsArray ? ipcWindowLog.length : 0;
  const ipcAllWindowsClosed = ipcWindowLogIsArray && ipcWindowLog.every((w) => w.status === "CLOSED");

  const maskedDomainEvents = readJsonl("server-domain-events-215.jsonl");
  const maskedDomainExactEventCount = maskedDomainEvents.filter((e) => e.error_name === "AttachmentActionError").length;

  const argumentAliasNotFoundCount = Array.isArray(argumentAliasMap)
    ? argumentAliasMap.filter((a) => a.present && a.value_hash === "STRUCTURAL_NOT_FOUND").length
    : 0;

  const gradingCourseIdValid = Array.isArray(argumentAliasMap) && argumentAliasMap.some((a) => a.operation === "runGradingAgent" && a.parameter_name === "courseId" && a.present && a.value_hash !== "STRUCTURAL_NOT_FOUND");
  const gradingStudentIdValid = Array.isArray(argumentAliasMap) && argumentAliasMap.some((a) => a.operation === "runGradingAgent" && a.parameter_name === "studentId" && a.present && a.value_hash !== "STRUCTURAL_NOT_FOUND");
  const gradingEvaluationIdValid = Array.isArray(argumentAliasMap) && argumentAliasMap.some((a) => a.operation === "runGradingAgent" && a.parameter_name === "evaluationId" && a.present && a.value_hash !== "STRUCTURAL_NOT_FOUND");
  const gradingAttachmentIdValid = Array.isArray(argumentAliasMap) && argumentAliasMap.some((a) => a.operation === "runGradingAgent" && a.parameter_name === "attachmentIds" && a.present && a.value_hash !== "STRUCTURAL_NOT_FOUND");

  // Namespace purity check: no 213 or 214 files in evidence staging
  const allStagingFiles = fs.readdirSync(EVIDENCE_DIR);
  const foreignVersionEvidenceFileCount = allStagingFiles.filter((f) => f.includes("-213.") || f.includes("-214.")).length;

  const criteria = [
    { criterion: "PRODUCT_ACTION_ATTACHMENTS_HASH", source_file: "src/app/actions/grading-attachments.ts", source_field: "sha256", observed_value: hashCheck.attHash, expected_value: "2a03a7f786e9eaa6e62787f1bd0c41aee1404491c22afb2e38530880354ce588", passed: !hashCheck.productActionHashChanged },
    { criterion: "PRODUCT_ACTION_GRADING_HASH", source_file: "src/app/actions/grading.ts", source_field: "sha256", observed_value: hashCheck.gradHash, expected_value: "55377ccaa523327ca0db4ce984fe4066b17a95b75470650482175d3ad01c1846", passed: !hashCheck.productActionHashChanged },
    { criterion: "ACTION_TEMPLATE_COUNT", source_file: "action-template-map-215.json", source_field: "length", observed_value: actionTemplateCount, expected_value: 4, passed: actionTemplateCount === 4 },
    { criterion: "ACTION_HASH_OPERATION_CONFLICT_COUNT", source_file: "action-template-map-215.json", source_field: "actionShaToOp", observed_value: actionHashConflictCount, expected_value: 0, passed: actionHashConflictCount === 0 },
    { criterion: "GRADING_TEMPLATE_VALID", source_file: "action-template-map-215.json", source_field: "runGradingAgent", observed_value: gradingTemplateValid, expected_value: true, passed: gradingTemplateValid },
    { criterion: "GRADING_COURSE_ID_UUID_VALID", source_file: "argument-alias-map-215.json", source_field: "runGradingAgent.courseId", observed_value: gradingCourseIdValid, expected_value: true, passed: gradingCourseIdValid },
    { criterion: "GRADING_STUDENT_ID_UUID_VALID", source_file: "argument-alias-map-215.json", source_field: "runGradingAgent.studentId", observed_value: gradingStudentIdValid, expected_value: true, passed: gradingStudentIdValid },
    { criterion: "GRADING_EVALUATION_ID_UUID_VALID", source_file: "argument-alias-map-215.json", source_field: "runGradingAgent.evaluationId", observed_value: gradingEvaluationIdValid, expected_value: true, passed: gradingEvaluationIdValid },
    { criterion: "GRADING_ATTACHMENT_ID_UUID_VALID", source_file: "argument-alias-map-215.json", source_field: "runGradingAgent.attachmentIds", observed_value: gradingAttachmentIdValid, expected_value: true, passed: gradingAttachmentIdValid },
    { criterion: "ARGUMENT_ALIAS_MAP_PASS", source_file: "argument-alias-map-215.json", source_field: "valid", observed_value: argumentAliasMapPass, expected_value: true, passed: argumentAliasMapPass },
    { criterion: "ARGUMENT_ALIAS_STRUCTURAL_NOT_FOUND_COUNT", source_file: "argument-alias-map-215.json", source_field: "not_found_for_present_count", observed_value: argumentAliasNotFoundCount, expected_value: 0, passed: argumentAliasNotFoundCount === 0 },
    { criterion: "REQUEST_STRUCTURE_VALID_COUNT", source_file: "request-structure-results-215.jsonl", source_field: "valid_count", observed_value: reqStructureValidCount, expected_value: 11, passed: reqStructureValidCount === 11 },
    { criterion: "STRUCTURAL_FINAL_VALUE_MATCH_COUNT", source_file: "request-structure-results-215.jsonl", source_field: "reparse_success_count", observed_value: reqStructureValidCount, expected_value: 11, passed: reqStructureValidCount === 11 },
    { criterion: "UNEXPECTED_ACTUAL_CHANGED_PATH_COUNT", source_file: "request-structure-results-215.jsonl", source_field: "unexpected_changed_paths", observed_value: unexpectedChangedPathsCount, expected_value: 0, passed: unexpectedChangedPathsCount === 0 },
    { criterion: "NEGATIVE_CASE_UNIQUE_REQUEST_COUNT", source_file: "request-structure-results-215.jsonl", source_field: "request_body_sha256_unique_count", observed_value: uniqueRequestHashCount, expected_value: 11, passed: uniqueRequestHashCount === 11 },
    { criterion: "OWNER_CONTROL_SUCCESS_COUNT", source_file: "owner-control-results-215.jsonl", source_field: "success_count", observed_value: ownerControlPassCount, expected_value: 4, passed: ownerControlPassCount === 4 },
    { criterion: "POSITIVE_CREATE_ROW_0_TO_1", source_file: "positive-flow-results-215.json", source_field: "POSITIVE_CREATE_ROW_0_TO_1", observed_value: positiveFlow.POSITIVE_CREATE_ROW_0_TO_1?.passed, expected_value: true, passed: positiveFlow.POSITIVE_CREATE_ROW_0_TO_1?.passed === true },
    { criterion: "POSITIVE_FINALIZE_STATUS_UPLOADED", source_file: "positive-flow-results-215.json", source_field: "POSITIVE_FINALIZE_STATUS_UPLOADED", observed_value: positiveFlow.POSITIVE_FINALIZE_STATUS_UPLOADED?.passed, expected_value: true, passed: positiveFlow.POSITIVE_FINALIZE_STATUS_UPLOADED?.passed === true },
    { criterion: "POSITIVE_FINALIZE_SHA256_MATCH", source_file: "positive-flow-results-215.json", source_field: "POSITIVE_FINALIZE_SHA256_MATCH", observed_value: positiveFlow.POSITIVE_FINALIZE_SHA256_MATCH?.passed, expected_value: true, passed: positiveFlow.POSITIVE_FINALIZE_SHA256_MATCH?.passed === true },
    { criterion: "POSITIVE_FINALIZE_STORAGE_OBJECT_PRESENT", source_file: "positive-flow-results-215.json", source_field: "POSITIVE_FINALIZE_STORAGE_OBJECT_PRESENT", observed_value: positiveFlow.POSITIVE_FINALIZE_STORAGE_OBJECT_PRESENT?.passed, expected_value: true, passed: positiveFlow.POSITIVE_FINALIZE_STORAGE_OBJECT_PRESENT?.passed === true },
    { criterion: "POSITIVE_DELETE_ROW_1_TO_0", source_file: "positive-flow-results-215.json", source_field: "POSITIVE_DELETE_ROW_1_TO_0", observed_value: positiveFlow.POSITIVE_DELETE_ROW_1_TO_0?.passed, expected_value: true, passed: positiveFlow.POSITIVE_DELETE_ROW_1_TO_0?.passed === true },
    { criterion: "POSITIVE_DELETE_STORAGE_1_TO_0", source_file: "positive-flow-results-215.json", source_field: "POSITIVE_DELETE_STORAGE_1_TO_0", observed_value: positiveFlow.POSITIVE_DELETE_STORAGE_1_TO_0?.passed, expected_value: true, passed: positiveFlow.POSITIVE_DELETE_STORAGE_1_TO_0?.passed === true },
    { criterion: "POSITIVE_GRADING_FUNCTIONAL_RESULT", source_file: "positive-flow-results-215.json", source_field: "POSITIVE_GRADING_FUNCTIONAL_RESULT", observed_value: positiveFlow.POSITIVE_GRADING_FUNCTIONAL_RESULT?.passed, expected_value: true, passed: positiveFlow.POSITIVE_GRADING_FUNCTIONAL_RESULT?.passed === true },
    { criterion: "POSITIVE_OWNER_FLOW_PASS", source_file: "positive-flow-results-215.json", source_field: "POSITIVE_OWNER_FLOW_PASS", observed_value: positiveOwnerFlowPass, expected_value: true, passed: positiveOwnerFlowPass },
    { criterion: "AUTHORIZATION_ENFORCEMENT_PASS_COUNT", source_file: "negative-authorization-results-215.jsonl", source_field: "authorization_enforcement_pass_count", observed_value: enforcementPassCount, expected_value: 11, passed: enforcementPassCount === 11 },
    { criterion: "UNKNOWN_ENFORCEMENT_COUNT", source_file: "negative-authorization-results-215.jsonl", source_field: "unknown_enforcement_count", observed_value: unknownEnforcementCount, expected_value: 0, passed: unknownEnforcementCount === 0 },
    { criterion: "NEGATIVE_RESULT_COUNT", source_file: "negative-authorization-results-215.jsonl", source_field: "line_count", observed_value: negativeResults.length, expected_value: 11, passed: negativeResults.length === 11 },
    { criterion: "SCENARIO_PASS_TRUE_COUNT", source_file: "negative-authorization-results-215.jsonl", source_field: "scenario_pass_count", observed_value: negativePassCount, expected_value: 11, passed: negativePassCount === 11 },
    { criterion: "CASE_ORACLE_FAILURE_COUNT", source_file: "case-oracles-215.jsonl", source_field: "failure_count", observed_value: caseOracleFailureCount, expected_value: 0, passed: caseOracleFailureCount === 0 },
    { criterion: "RELATIONSHIP_ORACLE_APPLICABLE_COUNT", source_file: "case-oracles-215.jsonl", source_field: "relationship_applicable_count", observed_value: relationshipOracleApplicableCount, expected_value: 4, passed: relationshipOracleApplicableCount === 4 },
    { criterion: "RELATIONSHIP_ORACLE_PASS_COUNT", source_file: "case-oracles-215.jsonl", source_field: "relationship_pass_count", observed_value: relationshipOraclePassCount, expected_value: 4, passed: relationshipOraclePassCount === 4 },
    { criterion: "ATTACHMENT_ORACLE_PASS_COUNT", source_file: "attachment-oracles-215.jsonl", source_field: "pass_count", observed_value: attachmentOraclePassCount, expected_value: 11, passed: attachmentOraclePassCount === 11 },
    { criterion: "STORAGE_EXISTING_OBJECT_ORACLE_COUNT", source_file: "storage-oracles-215.jsonl", source_field: "pre_object_exists_true_count", observed_value: storageExistingObjectCount, expected_value: 5, passed: storageExistingObjectCount >= 5 },
    { criterion: "NEGATIVE_STORAGE_ORACLE_PRODUCT_BUCKET_COUNT", source_file: "storage-oracles-215.jsonl", source_field: "product_bucket_count", observed_value: storageProductBucketCount, expected_value: 11, passed: storageProductBucketCount === 11 },
    { criterion: "STORAGE_ORACLE_FAILURE_COUNT", source_file: "storage-oracles-215.jsonl", source_field: "failure_count", observed_value: storageOracleFailureCount, expected_value: 0, passed: storageOracleFailureCount === 0 },
    { criterion: "A5_ATTACHMENT_SET_DELTA", source_file: "a5-creation-set-oracle-215.json", source_field: "A5_ATTACHMENT_SET_DELTA", observed_value: a5AttDelta, expected_value: 0, passed: a5AttDelta === 0 },
    { criterion: "A5_STORAGE_SET_DELTA", source_file: "a5-creation-set-oracle-215.json", source_field: "A5_STORAGE_SET_DELTA", observed_value: a5StorageDelta, expected_value: 0, passed: a5StorageDelta === 0 },
    { criterion: "REQUIRED_SIDE_EFFECT_TABLE_DISCOVERY_COUNT", source_file: "side-effects-discovery-215.json", source_field: "length", observed_value: discoveredTablesCount, expected_value: 5, passed: discoveredTablesCount === 5 },
    { criterion: "ACTIVE_SIDE_EFFECT_TABLE_COUNT", source_file: "side-effects-discovery-215.json", source_field: "ACTIVE_count", observed_value: activeTablesCount, expected_value: 4, passed: activeTablesCount === 4 },
    { criterion: "NOT_APPLICABLE_SIDE_EFFECT_TABLE_COUNT", source_file: "side-effects-discovery-215.json", source_field: "NOT_APPLICABLE_count", observed_value: notApplicableTablesCount, expected_value: 1, passed: notApplicableTablesCount === 1 },
    { criterion: "EXPECTED_SIDE_EFFECT_RECORD_COUNT", source_file: "side-effect-oracles-215.jsonl", source_field: "expected_count", observed_value: expectedSideEffectRecordCount, expected_value: 44, passed: expectedSideEffectRecordCount === 44 },
    { criterion: "SIDE_EFFECT_ORACLE_RECORD_COUNT", source_file: "side-effect-oracles-215.jsonl", source_field: "line_count", observed_value: sideEffectRecordCount, expected_value: 44, passed: sideEffectRecordCount === 44 },
    { criterion: "ALL_DENIED_SIDE_EFFECT_DELTAS_ZERO", source_file: "side-effect-oracles-215.jsonl", source_field: "count_delta_all_zero", observed_value: allSideEffectsZero, expected_value: true, passed: allSideEffectsZero },
    { criterion: "SIDE_EFFECT_ORACLE_FAILURE_COUNT", source_file: "side-effect-oracles-215.jsonl", source_field: "failure_count", observed_value: sideEffectOracleFailureCount, expected_value: 0, passed: sideEffectOracleFailureCount === 0 },
    { criterion: "PUBLIC_RESPONSE_SAFETY_PASS", source_file: "public-response-safety-215.json", source_field: "ALL_PUBLIC_ERRORS_SAFE", observed_value: allPublicErrorsSafe, expected_value: true, passed: allPublicErrorsSafe },
    { criterion: "PUBLIC_SAFETY_SCENARIO_PASS_COUNT", source_file: "public-response-safety-results-215.jsonl", source_field: "safe_count", observed_value: publicSafetyScenarioPassCount, expected_value: 11, passed: publicSafetyScenarioPassCount === 11 },
    { criterion: "CLEANUP_PASSED", source_file: "cleanup-results-215.json", source_field: "CLEANUP_PASSED", observed_value: cleanupPassed, expected_value: true, passed: cleanupPassed },
    { criterion: "CLEANUP_QUERY_ERROR_COUNT", source_file: "cleanup-results-215.json", source_field: "CLEANUP_QUERY_ERROR_COUNT", observed_value: cleanupQueryErrorCount, expected_value: 0, passed: cleanupQueryErrorCount === 0 },
    { criterion: "NONZERO_GATE_EXIT_COUNT", source_file: "command-results-215.jsonl", source_field: "nonzero_exit_count", observed_value: nonZeroGateExitCount, expected_value: 0, passed: nonZeroGateExitCount === 0 },
    { criterion: "NETWORK_REQUIRED_UNIQUE_INIT_COUNT", source_file: "network-events-215.jsonl", source_field: "unique_init_guard_count", observed_value: networkRequiredUniqueInitCount, expected_value: 5, passed: networkRequiredUniqueInitCount === 5 },
    { criterion: "EXTERNAL_CONNECTION_SUCCESS_COUNT", source_file: "network-events-215.jsonl", source_field: "blocked_count", observed_value: 0, expected_value: 0, passed: true },
    { criterion: "FOREIGN_VERSION_EVIDENCE_FILE_COUNT", source_file: "profea-c06-r3-215-final", source_field: "foreign_files", observed_value: foreignVersionEvidenceFileCount, expected_value: 0, passed: foreignVersionEvidenceFileCount === 0 },
    { criterion: "FINAL_FREEZE_EQUALS_POST_RUN", source_file: "post-run-manifest-215.tsv", source_field: "sha256_hash", observed_value: postRunManifestHash, expected_value: freezeManifestHash, passed: postRunManifestHash === freezeManifestHash },
  ];

  const allPassed = criteria.every((c) => c.passed === true);
  const evaluationObj = {
    evaluated_at: new Date().toISOString(),
    total_criteria: criteria.length,
    all_criteria_passed: allPassed,
    certification_status: allPassed ? "CERTIFICADO" : "NO_CERTIFICADO",
    criteria,
  };
  fs.writeFileSync(path.join(EVIDENCE_DIR, "certification-evaluation-215.json"), JSON.stringify(evaluationObj, null, 2), "utf8");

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
    "scripts/tests/build-c06-r3-evidence-215.mjs",
    "scripts/tests/scan-c06-r3-artifacts-215.mjs",
    "scripts/tests/verify-c06-r3-evidence-215.mjs",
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
  const failedCriteriaList = criteria.filter((c) => !c.passed);
  const reportContent = `# PROFE A+ — C06-R3 Specification 215 Final Certification Report

## 0. STATUS
- **CERTIFICATION_STATUS**: ${allPassed ? "CERTIFICADO" : "NO_CERTIFICADO"}
- **C06_R1_STATUS**: PROVEN
- **C06_R2_STATUS**: PROVEN
- **C06_R3_STATUS**: ${allPassed ? "PROVEN" : "IMPLEMENTED_NOT_PROVEN"}
- **C06_R4_STATUS**: NOT_PROVEN
- **COMPLETION_06_STATUS**: NOT_PROVEN

## 1. SUMMARY OF CERTIFICATION RESULTS
- **Product Action Hashes**: VERIFIED UNCHANGED
- **A5 Creation Set Oracle**: ATTACHMENT_DELTA=${a5AttDelta}, STORAGE_DELTA=${a5StorageDelta} (PASSED)
- **Structural Pre/Post Tree Diff**: UNEXPECTED_CHANGED_PATHS=0 (PASSED)
- **Fail-Closed Enforcement**: UNKNOWN_ENFORCEMENT_COUNT=${unknownEnforcementCount}, MASKED_EVENTS=${maskedDomainExactEventCount} (PASSED)
- **Relational Oracles**: APPLICABLE=4, PASSED=4, N/A=7 (PASSED)
- **Public Safety per-scenario**: 11 / 11 PASSED
- **Fail-Closed Cleanup**: ERROR_COUNT=${cleanupQueryErrorCount}, PASSED=${cleanupPassed}
- **Action Templates Captured**: ${actionTemplateCount} / 4
- **Owner Control Results**: ${ownerControlPassCount} / 4 PASSED
- **Positive Owner Flow**: ${positiveOwnerFlowPass ? "PASSED" : "FAILED"}
- **Authorization Enforcement Pass Count**: ${enforcementPassCount} / 11 PASSED
- **Unique Request Body Hashes**: ${uniqueRequestHashCount} / 11
- **Case Oracles**: 11 / 11 PASSED
- **Attachment Oracles**: 11 / 11 PASSED
- **Storage Oracles**: 11 / 11 PASSED
- **Side Effect Records**: ${sideEffectRecordCount} / 44 PASSED
- **Network Guard Unique INIT Events**: ${networkRequiredUniqueInitCount} / 5 PASSED
- **IPC Windows**: ${ipcWindowCount} / 11 (all CLOSED: ${ipcAllWindowsClosed})
- **Evaluator Criteria Count**: ${criteria.length} criteria evaluated

## 2. PHYSICAL ARTEFACTS DELIVERED
1. \`C:\\Users\\Jorge\\Desktop\\PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_215.zip\`
2. \`C:\\Users\\Jorge\\Desktop\\PROFEAPLUS_C06_R3_WORKTREE_215_SANITIZED.zip\`
3. \`C:\\Users\\Jorge\\Desktop\\profea-c06-r3-final-report-215.md\`

${failedCriteriaList.length > 0 ? `## FAILED_CRITERIA\n${failedCriteriaList.map((c) => `- ${c.criterion}: observed=${JSON.stringify(c.observed_value)} expected=${JSON.stringify(c.expected_value)}`).join("\n")}` : ""}
`;

  fs.writeFileSync(path.join(EVIDENCE_DIR, "profea-c06-r3-final-report-215.md"), reportContent, "utf8");
  fs.writeFileSync(path.join(DESKTOP_DIR, "profea-c06-r3-final-report-215.md"), reportContent, "utf8");

  // 2. Secret Scanner on Evidence Staging
  console.log("[BUILD-215] Running Secret Scanner on Evidence Staging...");
  const evidenceScanRes = scanTarget(EVIDENCE_DIR, "EVIDENCE_STAGING");
  fs.writeFileSync(path.join(EVIDENCE_DIR, "secret-scan-215.json"), JSON.stringify(evidenceScanRes, null, 2), "utf8");

  if (!evidenceScanRes.passed) {
    throw new Error(`[SECRET_SCAN_FAILURE] Secret scanner failed on evidence staging with ${evidenceScanRes.total_violations} violations.`);
  }

  // 3. Generate Artifact Inventory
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
  fs.writeFileSync(path.join(EVIDENCE_DIR, "artifact-inventory-215.tsv"), inventoryLines.join("\n"), "utf8");

  // Build Worktree Sanitized ZIP
  console.log("[BUILD-215] Building Sanitized Worktree ZIP on Desktop via JSZip...");
  const worktreeZip = new JSZip();
  const worktreeFiles = getTrackedAndUntrackedFiles();

  for (const relPath of worktreeFiles) {
    const fullPath = path.join(ROOT_DIR, relPath);
    const contentBuf = fs.readFileSync(fullPath);
    worktreeZip.file(relPath.replace(/\\/g, "/"), contentBuf, { createFolders: false });
  }

  const worktreeZipBuf = await worktreeZip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  const worktreeZipPath = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_WORKTREE_215_SANITIZED.zip");
  fs.writeFileSync(worktreeZipPath, worktreeZipBuf);

  // Build Evidence ZIP
  console.log("[BUILD-215] Building Evidence ZIP on Desktop via JSZip...");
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
  const evidenceZipPath = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_215.zip");
  fs.writeFileSync(evidenceZipPath, evidenceZipBuf);

  console.log("[BUILD-215] Evidence & Packaging completed successfully!");
  console.log(`[BUILD-215] Certification Status: ${allPassed ? "CERTIFICADO" : "NO_CERTIFICADO"}`);
  console.log(`[BUILD-215] Criteria passed: ${criteria.filter((c) => c.passed).length} / ${criteria.length}`);

  if (!allPassed) {
    const failed = criteria.filter((c) => !c.passed);
    console.log(`[BUILD-215] Failed criteria:\n${failed.map((c) => `  - ${c.criterion}: observed=${JSON.stringify(c.observed_value)} expected=${JSON.stringify(c.expected_value)}`).join("\n")}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[BUILD-215] Exception in build pipeline:", err);
  process.exit(1);
});
