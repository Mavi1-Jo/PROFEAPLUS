import os from "node:os";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";
import { scanTarget } from "./scan-c06-r3-artifacts-209.mjs";

const TEMP_DIR = process.env.TEMP || os.tmpdir();
const VERIFY_DIR = path.join(TEMP_DIR, "profea-c06-r3-209-verify");
const DESKTOP_DIR = process.env.DESKTOP_DIR || path.join(os.homedir(), "Desktop");

const EVIDENCE_ZIP = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_209.zip");
const WORKTREE_ZIP = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_WORKTREE_209_SANITIZED.zip");
const DESKTOP_REPORT = path.join(DESKTOP_DIR, "profea-c06-r3-final-report-209.md");

function sha256File(filePath) {
  if (!fs.existsSync(filePath)) return "";
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function countLines(filePath) {
  if (!fs.existsSync(filePath)) return 0;
  return fs.readFileSync(filePath, "utf8").trim().split("\n").filter((l) => l.length > 0).length;
}

async function main() {
  console.log("[VERIFY-209] Starting verification of physical Desktop artifacts...");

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

  console.log("[VERIFY-209] Extracting Evidence ZIP...");
  execSync(`powershell -Command "Expand-Archive -Path '${EVIDENCE_ZIP}' -DestinationPath '${VERIFY_DIR}' -Force"`, {
    stdio: "inherit",
  });

  const requiredFiles = [
    "pre-freeze-git-status-209.txt",
    "baseline-file-manifest-209.tsv",
    "final-freeze-manifest-209.tsv",
    "post-run-manifest-209.tsv",
    "certification-evaluation-209.json",
    "profea-c06-r3-final-report-209.md",
    "action-template-map-209.json",
    "argument-alias-map-209.json",
    "owner-control-results-209.jsonl",
    "positive-flow-results-209.json",
    "negative-authorization-results-209.jsonl",
    "case-oracles-209.jsonl",
    "attachment-oracles-209.jsonl",
    "storage-oracles-209.jsonl",
    "side-effects-discovery-209.json",
    "side-effect-oracles-209.jsonl",
    "command-results-209.jsonl",
    "terminal-evidence-209.txt",
    "network-events-209.jsonl",
    "cleanup-results-209.json",
    "playwright-c06-r3-report-209.json",
  ];

  for (const rf of requiredFiles) {
    const fullP = path.join(VERIFY_DIR, rf);
    if (!fs.existsSync(fullP)) {
      throw new Error(`[VERIFY_FAILURE] Evidence ZIP missing required file: ${rf}`);
    }
  }

  // Verify Desktop Report Hash matches extracted Evidence Report Hash
  const desktopHash = sha256File(DESKTOP_REPORT);
  const internalHash = sha256File(path.join(VERIFY_DIR, "profea-c06-r3-final-report-209.md"));
  if (desktopHash !== internalHash) {
    throw new Error(`[VERIFY_FAILURE] Desktop report hash (${desktopHash}) does not match internal report hash (${internalHash})!`);
  }

  // Check exact single-run record counts
  const ownerCnt = countLines(path.join(VERIFY_DIR, "owner-control-results-209.jsonl"));
  if (ownerCnt !== 4) {
    throw new Error(`[VERIFY_FAILURE] OWNER_CONTROL_RESULT_COUNT expected 4, got ${ownerCnt}`);
  }

  const negCnt = countLines(path.join(VERIFY_DIR, "negative-authorization-results-209.jsonl"));
  if (negCnt !== 11) {
    throw new Error(`[VERIFY_FAILURE] NEGATIVE_AUTHORIZATION_RESULT_COUNT expected 11, got ${negCnt}`);
  }

  const caseCnt = countLines(path.join(VERIFY_DIR, "case-oracles-209.jsonl"));
  if (caseCnt !== 11) {
    throw new Error(`[VERIFY_FAILURE] CASE_ORACLE_SCENARIO_COUNT expected 11, got ${caseCnt}`);
  }

  const attCnt = countLines(path.join(VERIFY_DIR, "attachment-oracles-209.jsonl"));
  if (attCnt !== 11) {
    throw new Error(`[VERIFY_FAILURE] ATTACHMENT_ORACLE_SCENARIO_COUNT expected 11, got ${attCnt}`);
  }

  const stoCnt = countLines(path.join(VERIFY_DIR, "storage-oracles-209.jsonl"));
  if (stoCnt !== 11) {
    throw new Error(`[VERIFY_FAILURE] STORAGE_ORACLE_SCENARIO_COUNT expected 11, got ${stoCnt}`);
  }

  const sideCnt = countLines(path.join(VERIFY_DIR, "side-effect-oracles-209.jsonl"));
  if (sideCnt !== 44) {
    throw new Error(`[VERIFY_FAILURE] SIDE_EFFECT_ORACLE_RECORD_COUNT expected 44, got ${sideCnt}`);
  }

  // Secret scanner on extracted evidence
  console.log("[VERIFY-209] Running secret scanner on extracted evidence...");
  const scanResult = scanTarget(VERIFY_DIR);
  if (!scanResult.pass) {
    throw new Error(`[VERIFY_FAILURE] Secret scanner detected violations in extracted evidence ZIP!`);
  }

  // Check certification-evaluation-209.json
  const certPath = path.join(VERIFY_DIR, "certification-evaluation-209.json");
  const certData = JSON.parse(fs.readFileSync(certPath, "utf8"));
  if (!certData.all_criteria_passed) {
    throw new Error(`[VERIFY_FAILURE] Certification evaluation has unpassed criteria!`);
  }

  console.log(`[VERIFY-209] Verification PASSED cleanly! All ${certData.total_criteria} criteria verified.`);
}

main().catch((err) => {
  console.error("[VERIFY-209] Verification failed:", err);
  process.exit(1);
});
