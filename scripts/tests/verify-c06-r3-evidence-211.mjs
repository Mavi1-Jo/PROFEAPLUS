import os from "node:os";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import JSZip from "jszip";
import { scanTarget } from "./scan-c06-r3-artifacts-211.mjs";

const TEMP_DIR = process.env.TEMP || os.tmpdir();
const VERIFY_DIR = path.join(TEMP_DIR, "profea-c06-r3-211-verify");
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
  console.log("[VERIFY-211] Initializing External Evidence Verification Pipeline...");

  const evidenceZipPath = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_211.zip");
  const worktreeZipPath = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_WORKTREE_211_SANITIZED.zip");
  const desktopReportPath = path.join(DESKTOP_DIR, "profea-c06-r3-final-report-211.md");

  const evidenceExtractDir = path.join(VERIFY_DIR, "evidence");
  const worktreeExtractDir = path.join(VERIFY_DIR, "worktree");

  // 1. Extract both ZIPs
  console.log("[VERIFY-211] Extracting Evidence ZIP...");
  await extractZip(evidenceZipPath, evidenceExtractDir);

  console.log("[VERIFY-211] Extracting Worktree ZIP...");
  await extractZip(worktreeZipPath, worktreeExtractDir);

  // 2. Validate Certification Evaluation
  const evalPath = path.join(evidenceExtractDir, "certification-evaluation-211.json");
  if (!fs.existsSync(evalPath)) {
    throw new Error("[VERIFY_ERROR] certification-evaluation-211.json missing from evidence zip.");
  }
  const evalObj = JSON.parse(fs.readFileSync(evalPath, "utf8"));
  if (!evalObj.certification_status) {
    throw new Error("[VERIFY_ERROR] certification_status missing from evaluation.");
  }

  // 3. Compare Reports
  const internalReportPath = path.join(evidenceExtractDir, "profea-c06-r3-final-report-211.md");
  const internalReportHash = sha256File(internalReportPath);
  const desktopReportHash = sha256File(desktopReportPath);

  if (internalReportHash !== desktopReportHash) {
    throw new Error("[VERIFY_ERROR] Internal report hash does not match Desktop report hash.");
  }

  // 4. Run Secret Scanner on extracted evidence & worktree
  console.log("[VERIFY-211] Running Secret Scanner on extracted Evidence...");
  const evidenceScanRes = scanTarget(evidenceExtractDir, "VERIFY_EVIDENCE");
  if (!evidenceScanRes.passed) {
    throw new Error(`[VERIFY_ERROR] Secret scan failed on extracted evidence: ${evidenceScanRes.total_violations} violations`);
  }

  console.log("[VERIFY-211] Running Secret Scanner on extracted Worktree...");
  const worktreeScanRes = scanTarget(worktreeExtractDir, "VERIFY_WORKTREE");
  if (!worktreeScanRes.passed) {
    throw new Error(`[VERIFY_ERROR] Secret scan failed on extracted worktree: ${worktreeScanRes.total_violations} violations`);
  }

  // 5. Check manifest match
  const freezeManifestPath = path.join(evidenceExtractDir, "final-freeze-manifest-211.tsv");
  const postRunManifestPath = path.join(evidenceExtractDir, "post-run-manifest-211.tsv");

  const freezeHash = sha256File(freezeManifestPath);
  const postRunHash = sha256File(postRunManifestPath);

  if (freezeHash !== postRunHash) {
    throw new Error("[VERIFY_ERROR] Freeze manifest does not match Post-run manifest.");
  }

  console.log("[VERIFY-211] VERIFICATION SUCCESSFUL! External verification passed cleanly.");
}

main().catch((err) => {
  console.error("[VERIFY-211] Verification FAILED:", err.message);
  process.exit(1);
});
