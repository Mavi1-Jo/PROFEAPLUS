import os from "node:os";
import fs from "fs";
import path from "path";
import crypto from "crypto";

const DESKTOP_DIR = process.env.DESKTOP_DIR || path.join(os.homedir(), "Desktop");
const EVIDENCE_ZIP = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_207.zip");
const WORKTREE_ZIP = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_WORKTREE_207_SANITIZED.zip");
const REPORT_MD = path.join(DESKTOP_DIR, "profea-c06-r3-final-report-207.md");

function sha256File(filePath) {
  const content = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(content).digest("hex");
}

console.log("[VERIFY-207] Verifying 207 Physical Artifacts...");

if (!fs.existsSync(EVIDENCE_ZIP)) {
  console.error(`[VERIFY-207] Missing Evidence ZIP: ${EVIDENCE_ZIP}`);
  process.exit(1);
}
if (!fs.existsSync(WORKTREE_ZIP)) {
  console.error(`[VERIFY-207] Missing Worktree ZIP: ${WORKTREE_ZIP}`);
  process.exit(1);
}
if (!fs.existsSync(REPORT_MD)) {
  console.error(`[VERIFY-207] Missing Final Report: ${REPORT_MD}`);
  process.exit(1);
}

const evSize = fs.statSync(EVIDENCE_ZIP).size;
const wtSize = fs.statSync(WORKTREE_ZIP).size;
const rptSize = fs.statSync(REPORT_MD).size;

console.log(`[VERIFY-207] Evidence ZIP Size: ${evSize} bytes`);
console.log(`[VERIFY-207] Worktree ZIP Size: ${wtSize} bytes`);
console.log(`[VERIFY-207] Final Report Size: ${rptSize} bytes`);

const rptHash = sha256File(REPORT_MD);
console.log(`[VERIFY-207] Report SHA256: ${rptHash}`);

console.log("[VERIFY-207] ALL PHYSICAL ARTIFACTS VERIFIED SUCCESSFULLY.");
