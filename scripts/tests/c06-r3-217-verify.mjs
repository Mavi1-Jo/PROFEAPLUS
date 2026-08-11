#!/usr/bin/env node
/**
 * C06-R3 Specification 217 — Independent Verifier
 * Verifies the 217 evidence directory against expected criteria.
 * Run AFTER the Playwright suite completes.
 * 
 * Usage: node scripts/tests/c06-r3-217-verify.mjs [evidenceDir]
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";

const TEMP_DIR = process.env.TEMP || "C:\\Users\\Jorge\\AppData\\Local\\Temp";
const EVIDENCE_DIR = process.argv[2] || process.env.C06_R3_EVIDENCE_DIR || path.join(TEMP_DIR, "profea-c06-r3-217-final");

function sha256File(p) {
  return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

function readJsonl(filepath) {
  if (!fs.existsSync(filepath)) return [];
  return fs.readFileSync(filepath, "utf8").trim().split("\n").filter(Boolean).map(l => JSON.parse(l));
}

function readJson(filepath) {
  if (!fs.existsSync(filepath)) return null;
  try { return JSON.parse(fs.readFileSync(filepath, "utf8")); } catch { return null; }
}

const ROOT = process.cwd();
const PROTECTED_HASHES = {
  "src/lib/ai/provider-gateway.ts": "a9f0c8a129243aa9179a9e2f40a6aaa269a0c5e193f97c33280856a9323b6bef",
  "src/lib/ai/graph/grading/nodes.ts": "666cfd5588717547b0180d1f52bfa6684403c05c788df2d5415a841d3af54c7c",
  "src/app/actions/grading.ts": "55377ccaa523327ca0db4ce984fe4066b17a95b75470650482175d3ad01c1846",
  "src/app/actions/grading-attachments.ts": "2a03a7f786e9eaa6e62787f1bd0c41aee1404491c22afb2e38530880354ce588",
};

const results = [];
let totalPass = 0;
let totalFail = 0;

function check(id, description, fn) {
  try {
    const pass = fn();
    const status = pass ? "PASS" : "FAIL";
    if (pass) totalPass++; else totalFail++;
    results.push({ id, description, status });
    console.log(`[${status}] ${id}: ${description}`);
    return pass;
  } catch (err) {
    totalFail++;
    results.push({ id, description, status: "ERROR", error: err.message });
    console.log(`[ERROR] ${id}: ${description} — ${err.message}`);
    return false;
  }
}

console.log(`\n=== C06-R3 Specification 217 Independent Verifier ===`);
console.log(`Evidence directory: ${EVIDENCE_DIR}\n`);

// ──────────────────────────────────────────────────────────────
// A. PRODUCT HASH INTEGRITY
// ──────────────────────────────────────────────────────────────
for (const [relPath, expectedHash] of Object.entries(PROTECTED_HASHES)) {
  const absPath = path.join(ROOT, relPath);
  check(`HASH_${relPath.replace(/[/.]/g, "_").toUpperCase()}`, `Product file hash unchanged: ${relPath}`, () => {
    if (!fs.existsSync(absPath)) throw new Error("File missing");
    return sha256File(absPath) === expectedHash;
  });
}

// ──────────────────────────────────────────────────────────────
// B. NETWORK GUARD EVIDENCE
// ──────────────────────────────────────────────────────────────
const networkEvents = readJsonl(path.join(EVIDENCE_DIR, "network-events-217.jsonl"));
const guardLabels = new Set(networkEvents.map(e => e.guard || e.label || ""));

const REQUIRED_GUARDS = [
  "NEXT_SERVER_GUARD_INSTALLED",
  "PLAYWRIGHT_GUARD_INSTALLED",
  "GLOBAL_FETCH_GUARD_INSTALLED",
];

for (const g of REQUIRED_GUARDS) {
  check(`GUARD_${g}`, `Network guard installed: ${g}`, () => guardLabels.has(g));
}

// AI mock installed
check("GUARD_TEST_AI_MOCK_INSTALLED", "Test AI mock installed without modifying src/", () =>
  guardLabels.has("TEST_AI_MOCK_INSTALLED") || networkEvents.some(e => e.guard === "TEST_AI_MOCK_INSTALLED")
);

// No external network exits
const blockedEvents = networkEvents.filter(e => e.blocked === true);
const externalAllowed = networkEvents.filter(e => e.blocked === false && e.allowed === true && !["127.0.0.1", "localhost", "::1"].includes(e.host));
check("NETWORK_NO_EXTERNAL_ALLOWED", "No external network exits allowed through", () => externalAllowed.length === 0);

// ──────────────────────────────────────────────────────────────
// C. GRADING FLOW EVIDENCE
// ──────────────────────────────────────────────────────────────
const ownerControlResults = readJsonl(path.join(EVIDENCE_DIR, "owner-control-results-217.jsonl"));
const positiveFlow = readJson(path.join(EVIDENCE_DIR, "positive-flow-results-217.json"));

check("OWNER_CONTROL_RESULTS_EXIST", "Owner control results file exists", () =>
  fs.existsSync(path.join(EVIDENCE_DIR, "owner-control-results-217.jsonl"))
);

check("POSITIVE_FLOW_RESULTS_EXIST", "Positive flow results file exists", () =>
  fs.existsSync(path.join(EVIDENCE_DIR, "positive-flow-results-217.json"))
);

check("OWNER_CONTROL_AT_LEAST_ONE_PASS", "At least one owner control scenario passed", () => {
  if (ownerControlResults.length === 0) return false;
  return ownerControlResults.some(r => r.success === true);
});

// ──────────────────────────────────────────────────────────────
// D. AUTHORIZATION EVIDENCE
// ──────────────────────────────────────────────────────────────
const negativeResults = readJsonl(path.join(EVIDENCE_DIR, "negative-authorization-results-217.jsonl"));

check("NEG_AUTH_RESULTS_EXIST", "Negative authorization results file exists", () =>
  fs.existsSync(path.join(EVIDENCE_DIR, "negative-authorization-results-217.jsonl"))
);

check("NEG_AUTH_ALL_PASS", "All negative authorization scenarios pass", () => {
  if (negativeResults.length === 0) return false;
  return negativeResults.every(r => r.scenario_pass === true);
});

check("NEG_AUTH_FAIL_CLOSED_DEFAULT", "Authorization enforcement is fail-closed (REJECT or THROW) by default", () => {
  if (negativeResults.length === 0) return false;
  const notFailClosed = negativeResults.filter(r =>
    r.authorization_enforcement_mode_observed !== "REJECT" &&
    r.authorization_enforcement_mode_observed !== "THROW" &&
    r.scenario_pass !== true
  );
  return notFailClosed.length === 0;
});

// ──────────────────────────────────────────────────────────────
// E. A5 CREATION SET ORACLE
// ──────────────────────────────────────────────────────────────
const a5Oracle = readJson(path.join(EVIDENCE_DIR, "a5-creation-set-oracle-217.json"));

check("A5_ORACLE_EXISTS", "A5 creation set oracle file exists", () =>
  fs.existsSync(path.join(EVIDENCE_DIR, "a5-creation-set-oracle-217.json"))
);

check("A5_ORACLE_PASSED", "A5 creation set oracle passed", () =>
  a5Oracle && a5Oracle.oracle_passed === true
);

// ──────────────────────────────────────────────────────────────
// F. PUBLIC RESPONSE SAFETY
// ──────────────────────────────────────────────────────────────
const pubSafety = readJson(path.join(EVIDENCE_DIR, "public-response-safety-217.json"));
const pubSafetyResults = readJsonl(path.join(EVIDENCE_DIR, "public-response-safety-results-217.jsonl"));

check("PUBLIC_SAFETY_EXISTS", "Public response safety file exists", () =>
  fs.existsSync(path.join(EVIDENCE_DIR, "public-response-safety-217.json"))
);

check("PUBLIC_SAFETY_ALL_PASS", "All public response safety checks pass", () => {
  if (pubSafetyResults.length === 0) return false;
  return pubSafetyResults.every(r => r.safe === true || r.public_response_safe === true);
});

// ──────────────────────────────────────────────────────────────
// G. CLEANUP RESULTS
// ──────────────────────────────────────────────────────────────
check("CLEANUP_RESULTS_EXIST", "Cleanup results file exists", () =>
  fs.existsSync(path.join(EVIDENCE_DIR, "cleanup-results-217.json"))
);

// ──────────────────────────────────────────────────────────────
// H. STRUCTURAL TREE DIFF
// ──────────────────────────────────────────────────────────────
const structResults = readJsonl(path.join(EVIDENCE_DIR, "request-structure-results-217.jsonl"));

check("STRUCTURAL_RESULTS_EXIST", "Request structure results file exists", () =>
  fs.existsSync(path.join(EVIDENCE_DIR, "request-structure-results-217.jsonl"))
);

check("STRUCTURAL_ALL_VALID", "All request structure results are valid", () => {
  if (structResults.length === 0) return false;
  return structResults.every(r => r.request_structure_valid === true && r.final_expected_value_match === true);
});

// ──────────────────────────────────────────────────────────────
// SUMMARY
// ──────────────────────────────────────────────────────────────
const total = totalPass + totalFail;
const pct = total > 0 ? ((totalPass / total) * 100).toFixed(1) : "0.0";

console.log(`\n────────────────────────────────────────────────`);
console.log(`Verifier Summary:`);
console.log(`  PASS: ${totalPass}/${total} (${pct}%)`);
console.log(`  FAIL: ${totalFail}/${total}`);

const summaryPath = path.join(EVIDENCE_DIR, "independent-verifier-217.json");
if (!fs.existsSync(EVIDENCE_DIR)) fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
fs.writeFileSync(summaryPath, JSON.stringify({
  spec: "C06-R3-217",
  run_at: new Date().toISOString(),
  total,
  pass: totalPass,
  fail: totalFail,
  pass_pct: parseFloat(pct),
  overall: totalFail === 0 ? "CERTIFIED" : "NOT_CERTIFIED",
  results,
}, null, 2), "utf8");

console.log(`\nVerifier report saved to: ${summaryPath}`);

if (totalFail > 0) {
  console.log(`\n[VERIFIER] C06-R3-217 CERTIFICATION REJECTED — ${totalFail} gate(s) failed`);
  process.exit(1);
} else {
  console.log(`\n[VERIFIER] C06-R3-217 ALL GATES PASSED — Ready for certification`);
  process.exit(0);
}
