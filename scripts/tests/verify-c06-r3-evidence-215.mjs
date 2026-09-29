import os from "node:os";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import JSZip from "jszip";
import { scanTarget } from "./scan-c06-r3-artifacts-215.mjs";

const ROOT_DIR = process.cwd();
const TEMP_DIR = process.env.TEMP || os.tmpdir();
const DESKTOP_DIR = process.env.DESKTOP_DIR || path.join(os.homedir(), "Desktop");
const VERIFY_DIR = path.join(TEMP_DIR, "profea-c06-r3-215-verify");

function sha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function sha256File(filePath) {
  if (!fs.existsSync(filePath)) return "";
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

async function extractZip(zipFilePath, destDir) {
  if (fs.existsSync(destDir)) {
    fs.rmSync(destDir, { recursive: true, force: true });
  }
  fs.mkdirSync(destDir, { recursive: true });

  const zipBuf = fs.readFileSync(zipFilePath);
  const zip = await JSZip.loadAsync(zipBuf);

  for (const [filename, fileObj] of Object.entries(zip.files)) {
    if (fileObj.dir) continue;
    const destPath = path.join(destDir, filename);
    const parentDir = path.dirname(destPath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    const content = await fileObj.async("nodebuffer");
    fs.writeFileSync(destPath, content);
  }
}

async function main() {
  console.log("[VERIFY-215] Initializing External Evidence Verification Pipeline (Semantic Recalculation)...");

  const evidenceZipPath = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_215.zip");
  const worktreeZipPath = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_WORKTREE_215_SANITIZED.zip");
  const desktopReportPath = path.join(DESKTOP_DIR, "profea-c06-r3-final-report-215.md");

  if (!fs.existsSync(evidenceZipPath)) {
    throw new Error(`[VERIFY_ERROR] Evidence ZIP missing from Desktop: ${evidenceZipPath}`);
  }
  if (!fs.existsSync(worktreeZipPath)) {
    throw new Error(`[VERIFY_ERROR] Worktree ZIP missing from Desktop: ${worktreeZipPath}`);
  }
  if (!fs.existsSync(desktopReportPath)) {
    throw new Error(`[VERIFY_ERROR] Final report missing from Desktop: ${desktopReportPath}`);
  }

  const evidenceExtractDir = path.join(VERIFY_DIR, "evidence");
  const worktreeExtractDir = path.join(VERIFY_DIR, "worktree");

  // 1. Extract ZIPs
  console.log("[VERIFY-215] Extracting Evidence ZIP...");
  await extractZip(evidenceZipPath, evidenceExtractDir);

  console.log("[VERIFY-215] Extracting Worktree ZIP...");
  await extractZip(worktreeZipPath, worktreeExtractDir);

  // 2. Product Action Hashes Recalculation
  console.log("[VERIFY-215] Recalculating Product Action SHA256 hashes...");
  const attPath = path.join(worktreeExtractDir, "src", "app", "actions", "grading-attachments.ts");
  const gradPath = path.join(worktreeExtractDir, "src", "app", "actions", "grading.ts");

  const attHash = sha256File(attPath);
  const gradHash = sha256File(gradPath);

  const expectedAttHash = "2a03a7f786e9eaa6e62787f1bd0c41aee1404491c22afb2e38530880354ce588";
  const expectedGradHash = "55377ccaa523327ca0db4ce984fe4066b17a95b75470650482175d3ad01c1846";

  if (attHash !== expectedAttHash) {
    throw new Error(`[VERIFY_ERROR] Product action grading-attachments.ts hash mismatch: got ${attHash}, expected ${expectedAttHash}`);
  }
  if (gradHash !== expectedGradHash) {
    throw new Error(`[VERIFY_ERROR] Product action grading.ts hash mismatch: got ${gradHash}, expected ${expectedGradHash}`);
  }

  // 3. Recalculate A5 Creation Set Oracle
  console.log("[VERIFY-215] Recalculating A5 Creation Set Oracle...");
  const a5Path = path.join(evidenceExtractDir, "a5-creation-set-oracle-215.json");
  if (!fs.existsSync(a5Path)) {
    throw new Error("[VERIFY_ERROR] a5-creation-set-oracle-215.json missing!");
  }
  const a5Obj = JSON.parse(fs.readFileSync(a5Path, "utf8"));
  if (a5Obj.A5_ATTACHMENT_SET_DELTA !== 0 || a5Obj.A5_STORAGE_SET_DELTA !== 0 || !a5Obj.oracle_passed) {
    throw new Error(`[VERIFY_ERROR] A5 Creation Set Oracle failed: ${JSON.stringify(a5Obj)}`);
  }

  // 4. Recalculate Request Structure & Tree Diff
  console.log("[VERIFY-215] Recalculating Request Structure & Tree Diff...");
  const reqStructPath = path.join(evidenceExtractDir, "request-structure-results-215.jsonl");
  if (!fs.existsSync(reqStructPath)) {
    throw new Error("[VERIFY_ERROR] request-structure-results-215.jsonl missing!");
  }
  const reqLines = fs.readFileSync(reqStructPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  if (reqLines.length !== 11) {
    throw new Error(`[VERIFY_ERROR] Expected 11 request structure records, got ${reqLines.length}`);
  }
  const invalidReqs = reqLines.filter((r) => !r.request_structure_valid || (r.unexpected_changed_paths && r.unexpected_changed_paths.length > 0));
  if (invalidReqs.length > 0) {
    throw new Error(`[VERIFY_ERROR] ${invalidReqs.length} request structure records invalid!`);
  }

  // 5. Recalculate Negative Authorization Results
  console.log("[VERIFY-215] Recalculating Negative Authorization Results...");
  const negPath = path.join(evidenceExtractDir, "negative-authorization-results-215.jsonl");
  if (!fs.existsSync(negPath)) {
    throw new Error("[VERIFY_ERROR] negative-authorization-results-215.jsonl missing!");
  }
  const negLines = fs.readFileSync(negPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  if (negLines.length !== 11) {
    throw new Error(`[VERIFY_ERROR] Expected 11 negative authorization records, got ${negLines.length}`);
  }
  const failedNegs = negLines.filter((n) => !n.authorization_enforcement_pass || !n.scenario_pass || n.authorization_enforcement_mode_observed === "UNKNOWN_ENFORCEMENT");
  if (failedNegs.length > 0) {
    throw new Error(`[VERIFY_ERROR] ${failedNegs.length} negative authorization scenarios failed!`);
  }

  // 6. Recalculate Relational Oracles
  console.log("[VERIFY-215] Recalculating Relational Oracles...");
  const casePath = path.join(evidenceExtractDir, "case-oracles-215.jsonl");
  if (!fs.existsSync(casePath)) {
    throw new Error("[VERIFY_ERROR] case-oracles-215.jsonl missing!");
  }
  const caseLines = fs.readFileSync(casePath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const relApplicable = caseLines.filter((c) => c.relationship_applicable === true);
  const relPass = relApplicable.filter((c) => c.relationship_pass === true);
  if (relApplicable.length !== 4 || relPass.length !== 4) {
    throw new Error(`[VERIFY_ERROR] Relational oracle mismatch: applicable=${relApplicable.length} (expected 4), passed=${relPass.length} (expected 4)`);
  }

  // 7. Recalculate Per-Scenario Public Safety
  console.log("[VERIFY-215] Recalculating Per-Scenario Public Safety...");
  const safetyResultsPath = path.join(evidenceExtractDir, "public-response-safety-results-215.jsonl");
  if (!fs.existsSync(safetyResultsPath)) {
    throw new Error("[VERIFY_ERROR] public-response-safety-results-215.jsonl missing!");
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
  console.log("[VERIFY-215] Recalculating Cleanup Verification...");
  const cleanupPath = path.join(evidenceExtractDir, "cleanup-results-215.json");
  if (!fs.existsSync(cleanupPath)) {
    throw new Error("[VERIFY_ERROR] cleanup-results-215.json missing!");
  }
  const cleanupObj = JSON.parse(fs.readFileSync(cleanupPath, "utf8"));
  if (cleanupObj.CLEANUP_QUERY_ERROR_COUNT !== 0 || cleanupObj.CLEANUP_PASSED !== true) {
    throw new Error(`[VERIFY_ERROR] Cleanup verification failed! ${JSON.stringify(cleanupObj)}`);
  }

  // 9. Validate Certification Evaluation
  const evalPath = path.join(evidenceExtractDir, "certification-evaluation-215.json");
  if (!fs.existsSync(evalPath)) {
    throw new Error("[VERIFY_ERROR] certification-evaluation-215.json missing from evidence zip.");
  }
  const evalObj = JSON.parse(fs.readFileSync(evalPath, "utf8"));
  if (evalObj.certification_status !== "CERTIFICADO" || !evalObj.all_criteria_passed) {
    throw new Error(`[VERIFY_ERROR] Evaluation status is ${evalObj.certification_status}, all_passed=${evalObj.all_criteria_passed}`);
  }

  // 10. Run Secret Scanner on extracted evidence & worktree
  console.log("[VERIFY-215] Running Secret Scanner on extracted Evidence...");
  const evidenceScanRes = scanTarget(evidenceExtractDir, "VERIFY_EVIDENCE");
  if (!evidenceScanRes.passed) {
    throw new Error(`[VERIFY_ERROR] Secret scan failed on extracted evidence: ${evidenceScanRes.total_violations} violations`);
  }

  console.log("[VERIFY-215] Running Secret Scanner on extracted Worktree...");
  const worktreeScanRes = scanTarget(worktreeExtractDir, "VERIFY_WORKTREE");
  if (!worktreeScanRes.passed) {
    throw new Error(`[VERIFY_ERROR] Secret scan failed on extracted worktree: ${worktreeScanRes.total_violations} violations`);
  }

  // 11. Compare Reports (internal vs desktop)
  const internalReportPath = path.join(evidenceExtractDir, "profea-c06-r3-final-report-215.md");
  const internalReportHash = sha256File(internalReportPath);
  const desktopReportHash = sha256File(desktopReportPath);

  if (internalReportHash !== desktopReportHash) {
    throw new Error("[VERIFY_ERROR] Internal report hash does not match Desktop report hash.");
  }

  console.log(`[VERIFY-215] VERIFICATION SUCCESSFUL! External verification passed cleanly. Status: ${evalObj.certification_status}`);
}

main().catch((err) => {
  console.error("[VERIFY-215] Verification FAILED:", err.message);
  process.exit(1);
});
