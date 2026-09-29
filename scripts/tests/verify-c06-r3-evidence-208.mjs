import os from "node:os";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";

const TEMP_DIR = process.env.TEMP || os.tmpdir();
const VERIFY_DIR = path.join(TEMP_DIR, "profea-c06-r3-208-verify");
const DESKTOP_DIR = process.env.DESKTOP_DIR || path.join(os.homedir(), "Desktop");

const EVIDENCE_ZIP = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_208.zip");
const WORKTREE_ZIP = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_WORKTREE_208_SANITIZED.zip");
const DESKTOP_REPORT = path.join(DESKTOP_DIR, "profea-c06-r3-final-report-208.md");

function sha256File(filePath) {
  if (!fs.existsSync(filePath)) return "";
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

async function main() {
  console.log("[VERIFY-208] Starting verification of physical Desktop artifacts...");

  if (!fs.existsSync(EVIDENCE_ZIP)) {
    throw new Error(`[VERIFY_FAILURE] Missing Evidence ZIP: ${EVIDENCE_ZIP}`);
  }
  if (!fs.existsSync(WORKTREE_ZIP)) {
    throw new Error(`[VERIFY_FAILURE] Missing Worktree ZIP: ${WORKTREE_ZIP}`);
  }
  if (!fs.existsSync(DESKTOP_REPORT)) {
    throw new Error(`[VERIFY_FAILURE] Missing Desktop Report: ${DESKTOP_REPORT}`);
  }

  // Clean verify directory
  if (fs.existsSync(VERIFY_DIR)) {
    fs.rmSync(VERIFY_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(VERIFY_DIR, { recursive: true });

  console.log("[VERIFY-208] Extracting Evidence ZIP...");
  execSync(`powershell -Command "Expand-Archive -Path '${EVIDENCE_ZIP}' -DestinationPath '${VERIFY_DIR}' -Force"`, {
    stdio: "inherit",
  });

  const requiredFiles = [
    "baseline-git-status-208.txt",
    "baseline-file-manifest-208.tsv",
    "baseline-deleted-paths-208.tsv",
    "final-freeze-manifest-208.tsv",
    "post-run-manifest-208.tsv",
    "certification-evaluation-208.json",
    "profea-c06-r3-final-report-208.md",
    "argument-alias-map-208.json",
    "observed-rsc-exchanges-208.jsonl",
    "action-template-map-208.json",
    "owner-control-results-208.jsonl",
    "negative-authorization-results-208.jsonl",
    "case-oracles-208.jsonl",
    "attachment-oracles-208.jsonl",
    "storage-oracles-208.jsonl",
    "side-effect-oracles-208.jsonl",
    "side-effects-discovery-208.json",
    "cleanup-results-208.json",
    "playwright-c06-r3-stdout-208.txt",
    "playwright-c06-r3-stderr-208.txt",
    "playwright-c06-r3-report-208.json",
    "network-events-208.jsonl",
  ];

  for (const rf of requiredFiles) {
    const fullP = path.join(VERIFY_DIR, rf);
    if (!fs.existsSync(fullP)) {
      throw new Error(`[VERIFY_FAILURE] Evidence ZIP missing required file: ${rf}`);
    }
  }

  // Verify Desktop Report Hash matches extracted Evidence Report Hash
  const desktopHash = sha256File(DESKTOP_REPORT);
  const internalHash = sha256File(path.join(VERIFY_DIR, "profea-c06-r3-final-report-208.md"));

  if (desktopHash !== internalHash) {
    throw new Error(`[VERIFY_FAILURE] Desktop report hash (${desktopHash}) does not match internal report hash (${internalHash})!`);
  }

  // Check certification-evaluation-208.json
  const certPath = path.join(VERIFY_DIR, "certification-evaluation-208.json");
  const certData = JSON.parse(fs.readFileSync(certPath, "utf8"));
  if (!certData.all_criteria_passed) {
    throw new Error(`[VERIFY_FAILURE] Certification evaluation has unpassed criteria!`);
  }

  console.log(`[VERIFY-208] Verification PASSED cleanly! All ${certData.total_criteria} criteria verified.`);
}

main().catch((err) => {
  console.error("[VERIFY-208] Verification failed:", err);
  process.exit(1);
});
