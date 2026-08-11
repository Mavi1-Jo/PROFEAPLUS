/**
 * supplement-stage-selftest.mjs
 * Deterministic selftest for tools/profea-closure/controller.mjs
 * command: supplement-stage-evidence
 *
 * Tests A-N as required by the Stage11 Hotfix contract.
 * Operates entirely in a tmp sandbox clone of .profea-closure.
 * Does NOT touch Product, src, supabase, remote systems, or Production.
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const REPO_ROOT = process.cwd();

function sha256(str) { return crypto.createHash("sha256").update(str).digest("hex"); }
function sha256File(fp) { return sha256(fs.readFileSync(fp, "utf8")); }
function randHex(n = 4) { return crypto.randomBytes(n).toString("hex"); }

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "profea-supplement-selftest-"));

let passed = 0;
let failed = 0;

function assert(condition, msg) {
  if (!condition) throw new Error("ASSERTION FAILED: " + msg);
}

try {
  const realClosure = path.join(REPO_ROOT, ".profea-closure");
  fs.cpSync(realClosure, tmpDir, { recursive: true });

  const masterState = JSON.parse(fs.readFileSync(path.join(tmpDir, "MASTER_STATE.json"), "utf8"));
  const completedStage = 11;
  assert(
    (masterState.completed_stages || []).includes(completedStage),
    "Stage 11 must be in completed_stages for selftest"
  );

  const stageEvidenceDir = path.join(tmpDir, "evidence", "stage-11");
  const realAcceptancePath = path.join(stageEvidenceDir, "stage-acceptance.json");
  assert(fs.existsSync(realAcceptancePath), "stage-acceptance.json must exist for stage 11");

  const realAcceptance = JSON.parse(fs.readFileSync(realAcceptancePath, "utf8"));
  const realAcceptanceId = realAcceptance.provenance?.receiptId;
  const certifiedProductHash = realAcceptance.productPlaneHash;
  const originalLoopId = realAcceptance.provenance?.sourceLoopId;

  const loopEvidenceDir = path.join(REPO_ROOT, ".profea-loop", "evidence");
  const bundleFiles = fs.existsSync(loopEvidenceDir)
    ? fs.readdirSync(loopEvidenceDir).filter(f => f.startsWith("bundle-") && f.endsWith(".json"))
    : [];
  assert(bundleFiles.length > 0, "At least one bundle file must exist in .profea-loop/evidence");

  let realBundleName = null;
  let realBundlePath = null;
  let realBundle = null;
  for (const bf of bundleFiles) {
    const bp = path.join(loopEvidenceDir, bf);
    const b = JSON.parse(fs.readFileSync(bp, "utf8"));
    if (b.loopId === originalLoopId && String(b.stageId) === "11") {
      realBundleName = bf;
      realBundlePath = bp;
      realBundle = b;
      break;
    }
  }
  assert(realBundleName !== null, "Must find a bundle for loop " + originalLoopId + " stage 11");

  const realBundleOriginalContent = fs.readFileSync(realBundlePath, "utf8");

  function makeValidSupplementBundle(overrides = {}) {
    const b = JSON.parse(JSON.stringify(realBundle));
    b.bundleId = "bundle-supplement-test-" + randHex(8);
    Object.assign(b, overrides);
    return b;
  }

  function writeBundle(bundle) {
    const name = bundle.bundleId + ".json";
    const fullPath = path.join(REPO_ROOT, ".profea-loop", "evidence", name);
    fs.writeFileSync(fullPath, JSON.stringify(bundle, null, 2) + "\n", "utf8");
    return { name, relPath: ".profea-loop/evidence/" + name, fullPath };
  }

  function cleanBundle(fullPath) {
    try { if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath); } catch {}
  }

  const env = { ...process.env, CLOSURE_DIR_OVERRIDE: tmpDir };

  function runController(args) {
    try {
      const stdout = execFileSync(
        "node",
        ["tools/profea-closure/controller.mjs", ...args],
        { cwd: REPO_ROOT, env, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }
      );
      return { code: 0, stdout };
    } catch (err) {
      return { code: err.status || 1, stderr: err.stderr || err.message };
    }
  }

  function sandboxCurrentStage() {
    return JSON.parse(fs.readFileSync(path.join(tmpDir, "CURRENT_STAGE.json"), "utf8"));
  }
  function sandboxMasterReqsSha() {
    return sha256(fs.readFileSync(path.join(tmpDir, "MASTER_REQUIREMENTS.json"), "utf8"));
  }
  function sandboxMasterRouteSha() {
    return sha256(fs.readFileSync(path.join(tmpDir, "MASTER_ROUTE.json"), "utf8"));
  }
  function sandboxOldAcceptanceSha() {
    return sha256(fs.readFileSync(path.join(stageEvidenceDir, "stage-acceptance.json"), "utf8"));
  }

  const preReqsSha = sandboxMasterReqsSha();
  const preRouteSha = sandboxMasterRouteSha();
  const preAcceptanceSha = sandboxOldAcceptanceSha();
  const preCurrentStage = sandboxCurrentStage();

  function assertFormalStateUnchanged() {
    assert(sandboxMasterReqsSha() === preReqsSha, "MASTER_REQUIREMENTS mutated");
    assert(sandboxMasterRouteSha() === preRouteSha, "MASTER_ROUTE mutated");
    assert(sandboxOldAcceptanceSha() === preAcceptanceSha, "Stage 11 acceptance mutated");
    const curr = sandboxCurrentStage();
    assert(curr.stage_id === preCurrentStage.stage_id, "CURRENT_STAGE stage_id mutated");
    assert(curr.status === preCurrentStage.status, "CURRENT_STAGE status mutated");
  }

  function runTest(label, fn) {
    try {
      fn();
      console.log("  PASS: " + label);
      passed++;
    } catch (err) {
      console.error("  FAIL: " + label + " -- " + err.message);
      failed++;
    }
  }

  console.log("\n=== supplement-stage-selftest.mjs ===\n");

  // A - Valid bundle -> PASS
  runTest("A. Valid supplemental bundle -> PASS", () => {
    const b = makeValidSupplementBundle();
    const { relPath, fullPath } = writeBundle(b);
    try {
      const r = runController([
        "supplement-stage-evidence",
        "--stage", String(completedStage),
        "--prior-acceptance", realAcceptanceId,
        "--certification-bundle", relPath,
        "--reason", "POST_CLOSURE_EVIDENCE_SUPPLEMENT"
      ]);
      assert(r.code === 0, "Expected exit 0, got " + r.code + " stderr: " + (r.stderr || ""));
      const out = JSON.parse(r.stdout);
      assert(out.status === "SUPPLEMENT_RECERTIFICATION_PASS", "Expected PASS status");
      assert(out.recertifiesStage === completedStage, "recertifiesStage mismatch");
      assert(out.priorAcceptanceId === realAcceptanceId, "priorAcceptanceId mismatch");
      assert(typeof out.receiptId === "string" && out.receiptId.startsWith("stage-recertification-"), "Invalid receiptId");
      assert(out.receiptPath.startsWith(".profea-closure/evidence/stage-11/"), "receiptPath wrong location");
      assert(out.masterRequirementsMutated === false, "masterRequirementsMutated must be false");
      assert(out.masterRouteMutated === false, "masterRouteMutated must be false");
      assert(out.currentStageMutated === false, "currentStageMutated must be false");
      assert(out.historicalAcceptanceMutated === false, "historicalAcceptanceMutated must be false");
      assert(out.historicalBundleMutated === false, "historicalBundleMutated must be false");
    } finally { cleanBundle(fullPath); }
    assertFormalStateUnchanged();
  });

  // B - CURRENT_STAGE unchanged
  runTest("B. CURRENT_STAGE preserved", () => {
    const curr = sandboxCurrentStage();
    assert(curr.stage_id === preCurrentStage.stage_id, "stage_id changed");
    assert(curr.status === preCurrentStage.status, "status changed");
  });

  // C - MASTER_REQUIREMENTS byte-identical
  runTest("C. MASTER_REQUIREMENTS byte-identical", () => {
    assert(sandboxMasterReqsSha() === preReqsSha, "MASTER_REQUIREMENTS changed");
  });

  // D - MASTER_ROUTE byte-identical
  runTest("D. MASTER_ROUTE byte-identical", () => {
    assert(sandboxMasterRouteSha() === preRouteSha, "MASTER_ROUTE changed");
  });

  // E - Old acceptance byte-identical
  runTest("E. Old stage-acceptance.json byte-identical", () => {
    assert(sandboxOldAcceptanceSha() === preAcceptanceSha, "Old acceptance file changed");
  });

  // F - Old bundle byte-identical
  runTest("F. Old certification bundle file byte-identical", () => {
    const afterContent = fs.readFileSync(realBundlePath, "utf8");
    assert(afterContent === realBundleOriginalContent, "Old bundle file was mutated");
  });

  // G - Product hash mismatch -> DENIED
  runTest("G. Bundle finalProductPlaneHash mismatch -> DENIED", () => {
    const b = makeValidSupplementBundle({ finalProductPlaneHash: "0".repeat(64) });
    const { relPath, fullPath } = writeBundle(b);
    try {
      const r = runController([
        "supplement-stage-evidence", "--stage", String(completedStage),
        "--prior-acceptance", realAcceptanceId,
        "--certification-bundle", relPath, "--reason", "POST_CLOSURE_EVIDENCE_SUPPLEMENT"
      ]);
      assert(r.code !== 0, "Expected non-zero exit for product hash mismatch");
      assert((r.stderr || "").includes("SUPPLEMENT_DENIED"), "Expected SUPPLEMENT_DENIED in stderr");
    } finally { cleanBundle(fullPath); }
    assertFormalStateUnchanged();
  });

  // H - Invalid bundle (no provenance) -> DENIED
  runTest("H. Invalid bundle (no provenance.generatedByController) -> DENIED", () => {
    const b = makeValidSupplementBundle();
    delete b.provenance;
    const { relPath, fullPath } = writeBundle(b);
    try {
      const r = runController([
        "supplement-stage-evidence", "--stage", String(completedStage),
        "--prior-acceptance", realAcceptanceId,
        "--certification-bundle", relPath, "--reason", "POST_CLOSURE_EVIDENCE_SUPPLEMENT"
      ]);
      assert(r.code !== 0, "Expected non-zero exit for missing provenance");
      assert((r.stderr || "").includes("SUPPLEMENT_DENIED"), "Expected SUPPLEMENT_DENIED");
    } finally { cleanBundle(fullPath); }
    assertFormalStateUnchanged();
  });

  // I - Wrong stageId in bundle -> DENIED
  runTest("I. Bundle stageId mismatch -> DENIED", () => {
    const b = makeValidSupplementBundle({ stageId: 99 });
    const { relPath, fullPath } = writeBundle(b);
    try {
      const r = runController([
        "supplement-stage-evidence", "--stage", String(completedStage),
        "--prior-acceptance", realAcceptanceId,
        "--certification-bundle", relPath, "--reason", "POST_CLOSURE_EVIDENCE_SUPPLEMENT"
      ]);
      assert(r.code !== 0, "Expected non-zero exit for wrong stageId");
      assert((r.stderr || "").includes("SUPPLEMENT_DENIED"), "Expected SUPPLEMENT_DENIED");
    } finally { cleanBundle(fullPath); }
    assertFormalStateUnchanged();
  });

  // J - Stage not in completed_stages -> DENIED
  runTest("J. Stage not in completed_stages -> DENIED", () => {
    const b = makeValidSupplementBundle({ stageId: 99 });
    const { relPath, fullPath } = writeBundle(b);
    try {
      const r = runController([
        "supplement-stage-evidence", "--stage", "99",
        "--prior-acceptance", realAcceptanceId,
        "--certification-bundle", relPath, "--reason", "POST_CLOSURE_EVIDENCE_SUPPLEMENT"
      ]);
      assert(r.code !== 0, "Expected non-zero exit for non-completed stage");
      assert((r.stderr || "").includes("SUPPLEMENT_DENIED"), "Expected SUPPLEMENT_DENIED");
    } finally { cleanBundle(fullPath); }
    assertFormalStateUnchanged();
  });

  // K - Wrong prior acceptance ID -> DENIED
  runTest("K. Wrong --prior-acceptance id -> DENIED", () => {
    const b = makeValidSupplementBundle();
    const { relPath, fullPath } = writeBundle(b);
    try {
      const r = runController([
        "supplement-stage-evidence", "--stage", String(completedStage),
        "--prior-acceptance", "acceptance-11-WRONG-ID",
        "--certification-bundle", relPath, "--reason", "POST_CLOSURE_EVIDENCE_SUPPLEMENT"
      ]);
      assert(r.code !== 0, "Expected non-zero exit for wrong prior-acceptance");
      assert((r.stderr || "").includes("SUPPLEMENT_DENIED"), "Expected SUPPLEMENT_DENIED");
    } finally { cleanBundle(fullPath); }
    assertFormalStateUnchanged();
  });

  // L - Bundle loopId mismatch -> DENIED
  runTest("L. Bundle loopId mismatch -> DENIED", () => {
    const b = makeValidSupplementBundle({ loopId: "loop-WRONG-LOOP-ID" });
    const { relPath, fullPath } = writeBundle(b);
    try {
      const r = runController([
        "supplement-stage-evidence", "--stage", String(completedStage),
        "--prior-acceptance", realAcceptanceId,
        "--certification-bundle", relPath, "--reason", "POST_CLOSURE_EVIDENCE_SUPPLEMENT"
      ]);
      assert(r.code !== 0, "Expected non-zero exit for loopId mismatch");
      assert((r.stderr || "").includes("SUPPLEMENT_DENIED"), "Expected SUPPLEMENT_DENIED");
    } finally { cleanBundle(fullPath); }
    assertFormalStateUnchanged();
  });

  // M - No remote/production access (structural source check)
  runTest("M. No remote/production access (structural)", () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, "tools", "profea-closure", "controller.mjs"), "utf8");
    const startIdx = src.indexOf('} else if (command === "supplement-stage-evidence")');
    const endIdx = src.indexOf('} else {\n    console.error("Unknown closure command:', startIdx);
    assert(startIdx !== -1, "supplement-stage-evidence block not found");
    assert(endIdx !== -1, "end of supplement block not found");
    const block = src.slice(startIdx, endIdx);
    assert(!block.includes("fetch("), "Block contains fetch()");
    assert(!block.includes("https://"), "Block references HTTPS URL");
    assert(!block.includes("supabase"), "Block references supabase");
    assert(block.includes("remoteAccessPerformed: false"), "remoteAccessPerformed not hardcoded false");
    assert(block.includes("productionAccessPerformed: false"), "productionAccessPerformed not hardcoded false");
  });

  // N - Duplicate supplemental -> DENIED (idempotency)
  runTest("N. Duplicate supplemental bundle -> DENIED (idempotency)", () => {
    const b = makeValidSupplementBundle();
    const { relPath, fullPath } = writeBundle(b);
    try {
      const r1 = runController([
        "supplement-stage-evidence", "--stage", String(completedStage),
        "--prior-acceptance", realAcceptanceId,
        "--certification-bundle", relPath, "--reason", "POST_CLOSURE_EVIDENCE_SUPPLEMENT"
      ]);
      assert(r1.code === 0, "First call must succeed, got: " + (r1.stderr || ""));

      const r2 = runController([
        "supplement-stage-evidence", "--stage", String(completedStage),
        "--prior-acceptance", realAcceptanceId,
        "--certification-bundle", relPath, "--reason", "POST_CLOSURE_EVIDENCE_SUPPLEMENT"
      ]);
      assert(r2.code !== 0, "Duplicate call must fail");
      assert((r2.stderr || "").includes("SUPPLEMENT_DENIED"), "Expected SUPPLEMENT_DENIED for duplicate");
    } finally { cleanBundle(fullPath); }
    assertFormalStateUnchanged();
  });

  // Summary
  console.log("\n" + "=".repeat(48));
  console.log("supplement-stage-selftest summary:");
  console.log("  PASS: " + passed);
  console.log("  FAIL: " + failed);
  console.log("=".repeat(48) + "\n");

  if (failed > 0) {
    console.error(JSON.stringify({ result: "SUPPLEMENT_SELFTEST_FAIL", passed, failed }));
    process.exit(1);
  }

  console.log(JSON.stringify({
    result: "SUPPLEMENT_SELFTEST_PASS",
    passed,
    failed,
    casesTested: ["A","B","C","D","E","F","G","H","I","J","K","L","M","N"]
  }, null, 2));

} catch (err) {
  console.error(JSON.stringify({ result: "SUPPLEMENT_SELFTEST_ERROR", error: err.message }));
  process.exit(1);
} finally {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
}
