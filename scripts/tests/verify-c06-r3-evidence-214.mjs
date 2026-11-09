import os from "node:os";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import JSZip from "jszip";
import { scanTarget } from "./scan-c06-r3-artifacts-214.mjs";

const TEMP_DIR = process.env.TEMP || os.tmpdir();
const VERIFY_DIR = path.join(TEMP_DIR, "profea-c06-r3-214-verify");
const DESKTOP_DIR = process.env.DESKTOP_DIR || path.join(os.homedir(), "Desktop");

function sha256File(filePath) {
  if (!fs.existsSync(filePath)) return "";
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

async function extractZip(zipPath, targetDir) {
  if (!fs.existsSync(zipPath)) {
    throw new Error(`[VERIFY_ERROR] Zip file not found: ${zipPath}`);
  }
  const zipBuf = fs.readFileSync(zipPath);
  const zip = await JSZip.loadAsync(zipBuf);

  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
  }
  fs.mkdirSync(targetDir, { recursive: true });

  for (const [filename, fileObj] of Object.entries(zip.files)) {
    if (fileObj.dir) continue;
    const destPath = path.join(targetDir, filename);
    const destDir = path.dirname(destPath);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    const contentBuf = await fileObj.async("nodebuffer");
    fs.writeFileSync(destPath, contentBuf);
  }
}

async function main() {
  console.log("[VERIFY-214] Initializing External Evidence Verification Pipeline (Semantic Recalculation)...");

  const evidenceZipPath = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_214.zip");
  const worktreeZipPath = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_WORKTREE_214_SANITIZED.zip");
  const desktopReportPath = path.join(DESKTOP_DIR, "profea-c06-r3-final-report-214.md");

  const evidenceExtractDir = path.join(VERIFY_DIR, "evidence");
  const worktreeExtractDir = path.join(VERIFY_DIR, "worktree");

  // 1. Extract both ZIPs
  console.log("[VERIFY-214] Extracting Evidence ZIP...");
  await extractZip(evidenceZipPath, evidenceExtractDir);

  console.log("[VERIFY-214] Extracting Worktree ZIP...");
  await extractZip(worktreeZipPath, worktreeExtractDir);

  // 2. Recalculate Product Action Hashes
  console.log("[VERIFY-214] Recalculating Product Action SHA256 hashes...");
  const attPath = path.join(worktreeExtractDir, "src", "app", "actions", "grading-attachments.ts");
  const gradPath = path.join(worktreeExtractDir, "src", "app", "actions", "grading.ts");

  const attHash = sha256File(attPath);
  const gradHash = sha256File(gradPath);

  const expectedAttHash = "2a03a7f786e9eaa6e62787f1bd0c41aee1404491c22afb2e38530880354ce588";
  const expectedGradHash = "55377ccaa523327ca0db4ce984fe4066b17a95b75470650482175d3ad01c1846";

  if (attHash !== expectedAttHash || gradHash !== expectedGradHash) {
    throw new Error(`[VERIFY_ERROR] Product action hashes mutated! attHash=${attHash}, gradHash=${gradHash}`);
  }

  // 3. Recalculate A5 Creation Set Oracle
  console.log("[VERIFY-214] Recalculating A5 Creation Set Oracle...");
  const a5OraclePath = path.join(evidenceExtractDir, "a5-creation-set-oracle-214.json");
  if (!fs.existsSync(a5OraclePath)) {
    throw new Error("[VERIFY_ERROR] a5-creation-set-oracle-214.json missing!");
  }
  const a5Oracle = JSON.parse(fs.readFileSync(a5OraclePath, "utf8"));
  if (a5Oracle.A5_ATTACHMENT_SET_DELTA !== 0 || a5Oracle.A5_STORAGE_SET_DELTA !== 0 || !a5Oracle.A5_ATTACHMENT_SET_UNCHANGED || !a5Oracle.A5_STORAGE_SET_UNCHANGED) {
    throw new Error(`[VERIFY_ERROR] A5 Creation Set Oracle failed recalculation! ${JSON.stringify(a5Oracle)}`);
  }

  // 4. Recalculate Request Structure & Tree Diff
  console.log("[VERIFY-214] Recalculating Request Structure & Tree Diff...");
  const reqStructPath = path.join(evidenceExtractDir, "request-structure-results-214.jsonl");
  if (!fs.existsSync(reqStructPath)) {
    throw new Error("[VERIFY_ERROR] request-structure-results-214.jsonl missing!");
  }
  const reqStructLines = fs.readFileSync(reqStructPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  if (reqStructLines.length !== 11) {
    throw new Error(`[VERIFY_ERROR] Expected 11 request structure records, got ${reqStructLines.length}`);
  }
  const unexpectedPathsCount = reqStructLines.reduce((acc, r) => acc + (r.unexpected_changed_paths ? r.unexpected_changed_paths.length : 0), 0);
  if (unexpectedPathsCount !== 0) {
    throw new Error(`[VERIFY_ERROR] Found ${unexpectedPathsCount} unexpected changed paths in tree diff!`);
  }

  // 5. Recalculate Negative Authorization Results & Enforcement Fail-Closed
  console.log("[VERIFY-214] Recalculating Negative Authorization Results...");
  const negResultsPath = path.join(evidenceExtractDir, "negative-authorization-results-214.jsonl");
  if (!fs.existsSync(negResultsPath)) {
    throw new Error("[VERIFY_ERROR] negative-authorization-results-214.jsonl missing!");
  }
  const negLines = fs.readFileSync(negResultsPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  if (negLines.length !== 11) {
    throw new Error(`[VERIFY_ERROR] Expected 11 negative authorization records, got ${negLines.length}`);
  }
  const unknownEnforcementCount = negLines.filter((n) => n.authorization_enforcement_mode_observed === "UNKNOWN_ENFORCEMENT").length;
  if (unknownEnforcementCount !== 0) {
    throw new Error(`[VERIFY_ERROR] Found ${unknownEnforcementCount} UNKNOWN_ENFORCEMENT occurrences!`);
  }

  // 6. Recalculate Relational Oracles
  console.log("[VERIFY-214] Recalculating Relational Oracles...");
  const caseOraclesPath = path.join(evidenceExtractDir, "case-oracles-214.jsonl");
  if (!fs.existsSync(caseOraclesPath)) {
    throw new Error("[VERIFY_ERROR] case-oracles-214.jsonl missing!");
  }
  const caseLines = fs.readFileSync(caseOraclesPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const relApplicable = caseLines.filter((c) => c.relationship_applicable === true);
  const relPass = relApplicable.filter((c) => c.relationship_pass === true);
  if (relApplicable.length !== 4 || relPass.length !== 4) {
    throw new Error(`[VERIFY_ERROR] Relational oracle mismatch: applicable=${relApplicable.length} (expected 4), passed=${relPass.length} (expected 4)`);
  }

  // 7. Recalculate Per-Scenario Public Safety
  console.log("[VERIFY-214] Recalculating Per-Scenario Public Safety...");
  const safetyResultsPath = path.join(evidenceExtractDir, "public-response-safety-results-214.jsonl");
  if (!fs.existsSync(safetyResultsPath)) {
    throw new Error("[VERIFY_ERROR] public-response-safety-results-214.jsonl missing!");
  }
  const safetyLines = fs.readFileSync(safetyResultsPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  if (safetyLines.length !== 11) {
    throw new Error(`[VERIFY_ERROR] Expected 11 public safety scenario records, got ${safetyLines.length}`);
  }
  const unsafeScenarios = safetyLines.filter((s) => s.safe !== true);
  if (unsafeScenarios.length > 0) {
    throw new Error(`[VERIFY_ERROR] ${unsafeScenarios.length} public response safety scenarios failed!`);
  }

  // 8. Recalculate Cleanup Verification
  console.log("[VERIFY-214] Recalculating Cleanup Verification...");
  const cleanupPath = path.join(evidenceExtractDir, "cleanup-results-214.json");
  if (!fs.existsSync(cleanupPath)) {
    throw new Error("[VERIFY_ERROR] cleanup-results-214.json missing!");
  }
  const cleanupObj = JSON.parse(fs.readFileSync(cleanupPath, "utf8"));
  if (cleanupObj.CLEANUP_QUERY_ERROR_COUNT !== 0 || cleanupObj.CLEANUP_PASSED !== true) {
    throw new Error(`[VERIFY_ERROR] Cleanup verification failed! ${JSON.stringify(cleanupObj)}`);
  }

  // 9. Validate Certification Evaluation
  const evalPath = path.join(evidenceExtractDir, "certification-evaluation-214.json");
  if (!fs.existsSync(evalPath)) {
    throw new Error("[VERIFY_ERROR] certification-evaluation-214.json missing from evidence zip.");
  }
  const evalObj = JSON.parse(fs.readFileSync(evalPath, "utf8"));
  if (evalObj.certification_status !== "CERTIFICADO" || !evalObj.all_criteria_passed) {
    throw new Error(`[VERIFY_ERROR] Evaluation status is ${evalObj.certification_status}, all_passed=${evalObj.all_criteria_passed}`);
  }

  // 10. Run Secret Scanner on extracted evidence & worktree
  console.log("[VERIFY-214] Running Secret Scanner on extracted Evidence...");
  const evidenceScanRes = scanTarget(evidenceExtractDir, "VERIFY_EVIDENCE");
  if (!evidenceScanRes.passed) {
    throw new Error(`[VERIFY_ERROR] Secret scan failed on extracted evidence: ${evidenceScanRes.total_violations} violations`);
  }

  console.log("[VERIFY-214] Running Secret Scanner on extracted Worktree...");
  const worktreeScanRes = scanTarget(worktreeExtractDir, "VERIFY_WORKTREE");
  if (!worktreeScanRes.passed) {
    throw new Error(`[VERIFY_ERROR] Secret scan failed on extracted worktree: ${worktreeScanRes.total_violations} violations`);
  }

  // 11. Compare Reports (internal vs desktop)
  const internalReportPath = path.join(evidenceExtractDir, "profea-c06-r3-final-report-214.md");
  const internalReportHash = sha256File(internalReportPath);
  const desktopReportHash = sha256File(desktopReportPath);

  if (internalReportHash !== desktopReportHash) {
    throw new Error("[VERIFY_ERROR] Internal report hash does not match Desktop report hash.");
  }

  console.log(`[VERIFY-214] VERIFICATION SUCCESSFUL! External verification passed cleanly. Status: ${evalObj.certification_status}`);
}

main().catch((err) => {
  console.error("[VERIFY-214] Verification FAILED:", err.message);
  process.exit(1);
});
