import os from "node:os";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import JSZip from "jszip";
import { scanTarget } from "./scan-c06-r3-artifacts-210.mjs";

const DESKTOP_DIR = process.env.DESKTOP_DIR || path.join(os.homedir(), "Desktop");
const TEMP_DIR = process.env.TEMP || os.tmpdir();
const VERIFY_DIR = path.join(TEMP_DIR, "profea-c06-r3-210-verify");

function sha256File(filePath) {
  if (!fs.existsSync(filePath)) return "";
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

async function main() {
  console.log("[VERIFY-210] Starting verification of physical Desktop artifacts...");

  const evidenceZipPath = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_210.zip");
  const worktreeZipPath = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_WORKTREE_210_SANITIZED.zip");
  const reportPath = path.join(DESKTOP_DIR, "profea-c06-r3-final-report-210.md");

  if (!fs.existsSync(evidenceZipPath)) throw new Error(`[VERIFY_FAILURE] Missing Evidence ZIP: ${evidenceZipPath}`);
  if (!fs.existsSync(worktreeZipPath)) throw new Error(`[VERIFY_FAILURE] Missing Worktree ZIP: ${worktreeZipPath}`);
  if (!fs.existsSync(reportPath)) throw new Error(`[VERIFY_FAILURE] Missing Final Report: ${reportPath}`);

  if (fs.existsSync(VERIFY_DIR)) {
    fs.rmSync(VERIFY_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(VERIFY_DIR, { recursive: true });

  const evidenceExtractedDir = path.join(VERIFY_DIR, "evidence");
  const worktreeExtractedDir = path.join(VERIFY_DIR, "worktree");

  // 1. Extract Evidence ZIP & check zip entry properties
  console.log("[VERIFY-210] Extracting Evidence ZIP...");
  const evidenceZipBuf = fs.readFileSync(evidenceZipPath);
  const evidenceZip = await JSZip.loadAsync(evidenceZipBuf);

  let evidenceDirEntryCount = 0;
  for (const [entryPath, entryObj] of Object.entries(evidenceZip.files)) {
    if (entryObj.dir) evidenceDirEntryCount++;
    const destPath = path.join(evidenceExtractedDir, entryPath);
    if (entryObj.dir) {
      fs.mkdirSync(destPath, { recursive: true });
    } else {
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      const content = await entryObj.async("nodebuffer");
      fs.writeFileSync(destPath, content);
    }
  }

  // 2. Extract Worktree ZIP & check zip entry properties
  console.log("[VERIFY-210] Extracting Worktree ZIP...");
  const worktreeZipBuf = fs.readFileSync(worktreeZipPath);
  const worktreeZip = await JSZip.loadAsync(worktreeZipBuf);

  let worktreeDirEntryCount = 0;
  let worktreeFileEntryCount = 0;
  const worktreeZipPathSet = new Set();

  for (const [entryPath, entryObj] of Object.entries(worktreeZip.files)) {
    if (entryObj.dir) {
      worktreeDirEntryCount++;
    } else {
      worktreeFileEntryCount++;
      worktreeZipPathSet.add(entryPath);

      const destPath = path.join(worktreeExtractedDir, entryPath);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      const content = await entryObj.async("nodebuffer");
      fs.writeFileSync(destPath, content);
    }
  }

  if (worktreeDirEntryCount !== 0) {
    throw new Error(`[VERIFY_FAILURE] WORKTREE_ZIP_DIRECTORY_ENTRY_COUNT expected 0, got ${worktreeDirEntryCount}`);
  }

  if (worktreeZipPathSet.has(".env.local")) {
    throw new Error(`[VERIFY_FAILURE] ENV_LOCAL_PRESENT_IN_WORKTREE is true! .env.local must be excluded from worktree zip.`);
  }

  if (!worktreeZipPathSet.has(".env.example")) {
    throw new Error(`[VERIFY_FAILURE] ENV_EXAMPLE_PRESENT is false! .env.example must be included in worktree zip.`);
  }

  // 3. Secret Scanner on Extracted Artifacts
  console.log("[VERIFY-210] Running secret scanner on extracted evidence and worktree...");
  const evScan = scanTarget(evidenceExtractedDir, "EXTRACTED_EVIDENCE");
  if (!evScan.passed) {
    throw new Error(`[VERIFY_FAILURE] Secret scan failed on extracted evidence: ${JSON.stringify(evScan.violations)}`);
  }

  const wtScan = scanTarget(worktreeExtractedDir, "EXTRACTED_WORKTREE");
  if (!wtScan.passed) {
    throw new Error(`[VERIFY_FAILURE] Secret scan failed on extracted worktree: ${JSON.stringify(wtScan.violations)}`);
  }

  // 4. Verify Evaluator & Criteria
  console.log("[VERIFY-210] Validating certification evaluation file...");
  const evalPath = path.join(evidenceExtractedDir, "certification-evaluation-210.json");
  if (!fs.existsSync(evalPath)) throw new Error(`[VERIFY_FAILURE] Missing certification-evaluation-210.json`);

  const evalObj = JSON.parse(fs.readFileSync(evalPath, "utf8"));
  if (evalObj.certification_status !== "CERTIFICADO" || !evalObj.all_criteria_passed) {
    throw new Error(`[VERIFY_FAILURE] certification-evaluation-210.json is not CERTIFICADO or has failing criteria.`);
  }

  // 5. Compare Worktree ZIP file count with post-run manifest
  const postRunManifestPath = path.join(evidenceExtractedDir, "post-run-manifest-210.tsv");
  if (!fs.existsSync(postRunManifestPath)) throw new Error(`[VERIFY_FAILURE] Missing post-run-manifest-210.tsv`);

  const manifestLines = fs.readFileSync(postRunManifestPath, "utf8").trim().split("\n").filter((l) => l.length > 0);
  const manifestFileCount = manifestLines.length;

  if (worktreeFileEntryCount !== manifestFileCount) {
    throw new Error(`[VERIFY_FAILURE] WORKTREE_ZIP_FILE_ENTRY_COUNT (${worktreeFileEntryCount}) does not match post-run manifest entry count (${manifestFileCount})!`);
  }

  // Verify hash of each file in Worktree ZIP
  for (const line of manifestLines) {
    const parts = line.split("\t");
    const relPath = parts[0];
    const expectedHash = parts[1];

    const extractedFilePath = path.join(worktreeExtractedDir, relPath);
    if (!fs.existsSync(extractedFilePath)) {
      throw new Error(`[VERIFY_FAILURE] File from manifest missing in extracted worktree: ${relPath}`);
    }

    const actualHash = sha256File(extractedFilePath);
    if (actualHash !== expectedHash) {
      throw new Error(`[VERIFY_FAILURE] Hash mismatch for ${relPath}: expected ${expectedHash}, got ${actualHash}`);
    }
  }

  console.log("[VERIFY-210] Verification PASSED cleanly! All physical Desktop artifacts validated.");
}

main().catch((err) => {
  console.error("[VERIFY-210] Verification failed:", err);
  process.exit(1);
});
