import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";
import { scanTreeForSecrets } from "./scan-c06-r3-artifacts-220.mjs";
import {
  runStaticPrechecks,
  validateOwnerGradingReturnProof,
  validateProviderEvents,
  validateBuilderCommandResults,
} from "./build-c06-r3-evidence-220.mjs";

const DESKTOP_DIR = path.join(process.env.USERPROFILE || "C:\\Users\\Jorge", "Desktop");
const EVIDENCE_ZIP_PATH = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_220.zip");
const WORKTREE_ZIP_PATH = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_WORKTREE_220_SANITIZED.zip");
const REPORT_PATH = path.join(DESKTOP_DIR, "profea-c06-r3-final-report-220.md");

const TEMP_DIR = process.env.TEMP || "C:\\Users\\Jorge\\AppData\\Local\\Temp";
const EXTRACT_EVIDENCE_DIR = path.join(TEMP_DIR, "profea-c06-r3-220-verifier-evidence");
const EXTRACT_WORKTREE_DIR = path.join(TEMP_DIR, "profea-c06-r3-220-verifier-worktree");

export function sha256Buffer(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export function sha256String(str) {
  return crypto.createHash("sha256").update(str).digest("hex");
}

export function unzipFolder(srcZip, destDir) {
  if (fs.existsSync(destDir)) fs.rmSync(destDir, { recursive: true, force: true });
  fs.mkdirSync(destDir, { recursive: true });
  const psCmd = `Expand-Archive -Path '${srcZip}' -DestinationPath '${destDir}' -Force`;
  execFileSync("powershell.exe", ["-NoProfile", "-Command", psCmd]);
}

export function listAndValidateZipEntries(zipFilePath) {
  if (!fs.existsSync(zipFilePath)) {
    return { valid: false, reason: "Zip file missing" };
  }

  const psCmd = `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::OpenRead('${zipFilePath}').Entries.FullName`;
  let output = "";
  try {
    output = execFileSync("powershell.exe", ["-NoProfile", "-Command", psCmd], { encoding: "utf8" });
  } catch (err) {
    return { valid: false, error: String(err) };
  }

  const entries = output.split("\n").map((e) => e.trim()).filter(Boolean);

  let pathTraversalCount = 0;
  let absolutePathCount = 0;
  let driveLetterCount = 0;

  const rawEntries = new Set();
  let duplicateRawCount = 0;

  const normalizedEntries = new Set();
  let duplicateNormalizedCount = 0;

  for (const raw of entries) {
    if (rawEntries.has(raw)) duplicateRawCount++;
    rawEntries.add(raw);

    // Normalize per segment
    const rawNormalizedSlashes = raw.replace(/\\/g, "/");
    const segments = rawNormalizedSlashes.split("/").map((seg) => {
      let s = seg.normalize("NFC").toLowerCase().trim();
      while (s.endsWith(".") || s.endsWith(" ")) {
        s = s.slice(0, -1).trim();
      }
      return s;
    });

    if (segments.includes("..") || rawNormalizedSlashes.includes("..")) {
      pathTraversalCount++;
    }

    const filteredSegments = segments.filter((s) => s !== "" && s !== ".");
    const normPath = filteredSegments.join("/");

    if (normalizedEntries.has(normPath)) duplicateNormalizedCount++;
    normalizedEntries.add(normPath);

    if (/^\//.test(rawNormalizedSlashes) || /^\\/.test(raw)) {
      pathTraversalCount++;
      absolutePathCount++;
    }

    if (/^[a-zA-Z]:/.test(raw)) {
      absolutePathCount++;
      driveLetterCount++;
    }
  }

  const valid =
    pathTraversalCount === 0 &&
    absolutePathCount === 0 &&
    driveLetterCount === 0 &&
    duplicateRawCount === 0 &&
    duplicateNormalizedCount === 0;

  return {
    valid,
    total_entries: entries.length,
    PATH_TRAVERSAL_ENTRY_COUNT: pathTraversalCount,
    ABSOLUTE_PATH_ENTRY_COUNT: absolutePathCount,
    DRIVE_LETTER_ENTRY_COUNT: driveLetterCount,
    DUPLICATE_RAW_ENTRY_COUNT: duplicateRawCount,
    DUPLICATE_NORMALIZED_ENTRY_COUNT: duplicateNormalizedCount,
  };
}

export function validateEvidenceInventory(extractedEvidenceDir) {
  const invPath = path.join(extractedEvidenceDir, "artifact-inventory-220.tsv");
  if (!fs.existsSync(invPath)) return { valid: false, reason: "Inventory missing" };

  const content = fs.readFileSync(invPath, "utf8").trim();
  const lines = content.split("\n").filter((l) => l.trim());
  const rows = lines.slice(1).map((l) => l.split("\t"));

  const invMap = new Map();
  let duplicateCount = 0;
  for (const r of rows) {
    if (r.length >= 3) {
      if (invMap.has(r[0])) duplicateCount++;
      invMap.set(r[0], { size: Number(r[1]), sha: r[2] });
    }
  }

  const physicalMap = new Map();
  function walk(d) {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, ent.name);
      const rel = path.relative(extractedEvidenceDir, full).replace(/\\/g, "/");
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) {
        if (rel === "artifact-inventory-220.tsv") continue;
        const buf = fs.readFileSync(full);
        physicalMap.set(rel, { size: buf.length, sha: sha256Buffer(buf) });
      }
    }
  }
  walk(extractedEvidenceDir);

  let uninventoriedCount = 0;
  let missingCount = 0;
  let sizeMismatchCount = 0;
  let hashMismatchCount = 0;

  for (const [rel, invData] of invMap.entries()) {
    const phys = physicalMap.get(rel);
    if (!phys) {
      missingCount++;
    } else {
      if (phys.size !== invData.size) sizeMismatchCount++;
      if (phys.sha !== invData.sha) hashMismatchCount++;
    }
  }

  for (const [rel] of physicalMap.entries()) {
    if (!invMap.has(rel)) uninventoriedCount++;
  }

  const valid =
    rows.length === physicalMap.size &&
    uninventoriedCount === 0 &&
    missingCount === 0 &&
    sizeMismatchCount === 0 &&
    hashMismatchCount === 0 &&
    duplicateCount === 0;

  return {
    valid,
    EVIDENCE_INVENTORY_ROW_COUNT: rows.length,
    EVIDENCE_ACTUAL_NON_SELF_FILE_COUNT: physicalMap.size,
    EVIDENCE_UNINVENTORIED_FILE_COUNT: uninventoriedCount,
    EVIDENCE_MISSING_FILE_COUNT: missingCount,
    EVIDENCE_SIZE_MISMATCH_COUNT: sizeMismatchCount,
    EVIDENCE_INVENTORY_HASH_MISMATCH_COUNT: hashMismatchCount,
    EVIDENCE_DUPLICATE_INVENTORY_PATH_COUNT: duplicateCount,
  };
}

export function validateWorktreeManifest(extractedWorktreeDir, manifestFilePath) {
  if (!fs.existsSync(extractedWorktreeDir) || !fs.existsSync(manifestFilePath)) {
    return { valid: false, reason: "Worktree or manifest missing" };
  }

  const content = fs.readFileSync(manifestFilePath, "utf8").trim();
  const lines = content.split("\n").filter((l) => l.trim());
  const rows = lines.slice(1).map((l) => l.split("\t"));

  const manifestMap = new Map();
  let duplicateCount = 0;
  for (const r of rows) {
    if (r.length >= 3) {
      if (manifestMap.has(r[0])) duplicateCount++;
      manifestMap.set(r[0], { size: Number(r[1]), sha: r[2] });
    }
  }

  const physicalMap = new Map();
  function walk(d) {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, ent.name);
      const rel = path.relative(extractedWorktreeDir, full).replace(/\\/g, "/");
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) {
        const buf = fs.readFileSync(full);
        physicalMap.set(rel, { size: buf.length, sha: sha256Buffer(buf) });
      }
    }
  }
  walk(extractedWorktreeDir);

  let missingCount = 0;
  let extraCount = 0;
  let sizeMismatchCount = 0;
  let hashMismatchCount = 0;

  for (const [rel, manData] of manifestMap.entries()) {
    const phys = physicalMap.get(rel);
    if (!phys) {
      missingCount++;
    } else {
      if (phys.size !== manData.size) sizeMismatchCount++;
      if (phys.sha !== manData.sha) hashMismatchCount++;
    }
  }

  for (const [rel] of physicalMap.entries()) {
    if (!manifestMap.has(rel)) extraCount++;
  }

  const envLocalPresent = fs.existsSync(path.join(extractedWorktreeDir, ".env.local"));
  const envExamplePresent = fs.existsSync(path.join(extractedWorktreeDir, ".env.example"));

  const valid =
    rows.length === physicalMap.size &&
    missingCount === 0 &&
    extraCount === 0 &&
    sizeMismatchCount === 0 &&
    hashMismatchCount === 0 &&
    duplicateCount === 0 &&
    !envLocalPresent &&
    envExamplePresent;

  return {
    valid,
    WORKTREE_MANIFEST_ROW_COUNT: rows.length,
    WORKTREE_ACTUAL_FILE_COUNT: physicalMap.size,
    WORKTREE_MISSING_FILE_COUNT: missingCount,
    WORKTREE_EXTRA_FILE_COUNT: extraCount,
    WORKTREE_SIZE_MISMATCH_COUNT: sizeMismatchCount,
    WORKTREE_HASH_MISMATCH_COUNT: hashMismatchCount,
    WORKTREE_DUPLICATE_MANIFEST_PATH_COUNT: duplicateCount,
    ENV_LOCAL_PRESENT: envLocalPresent,
    ENV_EXAMPLE_PRESENT: envExamplePresent,
  };
}

export function recomputeA1A5Correlation(extractedEvidenceDir) {
  const domLogP = path.join(extractedEvidenceDir, "server-domain-events-220.jsonl");
  const negLogP = path.join(extractedEvidenceDir, "negative-authorization-results-220.jsonl");
  
  let ipcLogP = path.join(extractedEvidenceDir, "ipc-window-log-220.jsonl");
  if (!fs.existsSync(ipcLogP)) {
    ipcLogP = path.join(extractedEvidenceDir, "ipc-window-log-220.json");
  }

  if (!fs.existsSync(domLogP) || !fs.existsSync(negLogP) || !fs.existsSync(ipcLogP)) {
    return { valid: false, reason: "Domain events, negative authorization results or IPC window log missing" };
  }

  try {
    const domLines = fs.readFileSync(domLogP, "utf8").trim().split("\n").filter((l) => l.trim());
    const negLines = fs.readFileSync(negLogP, "utf8").trim().split("\n").filter((l) => l.trim());

    const ipcContent = fs.readFileSync(ipcLogP, "utf8").trim();
    let windows = [];
    if (ipcContent.startsWith("[")) {
      windows = JSON.parse(ipcContent);
    } else {
      windows = ipcContent.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
    }

    const a1Windows = windows.filter((w) => w.scenario_id === "A1" && w.status === "CLOSED");
    const a5Windows = windows.filter((w) => w.scenario_id === "A5" && w.status === "CLOSED");

    if (a1Windows.length !== 1 || a5Windows.length !== 1) {
      return { valid: false, reason: `Window counts invalid: A1=${a1Windows.length}, A5=${a5Windows.length}` };
    }

    const winA1 = a1Windows[0];
    const winA5 = a5Windows[0];

    let malformedCount = 0;
    let playwrightWrittenServerEvents = 0;
    let syntheticServerEvents = 0;

    const domainEvents = [];
    for (const l of domLines) {
      try {
        const ev = JSON.parse(l);
        if (ev.source === "PLAYWRIGHT_SPEC") playwrightWrittenServerEvents++;
        if (ev.source === "SYNTHETIC") syntheticServerEvents++;
        domainEvents.push(ev);
      } catch {
        malformedCount++;
      }
    }

    function countExactMatches(win) {
      const open = new Date(win.window_opened_at || 0).getTime();
      const close = new Date(win.window_closed_at || 0).getTime();
      if (!isFinite(open) || open <= 0 || !isFinite(close) || close <= 0) return 0;

      return domainEvents.filter((e) => {
        const evTime = new Date(e.event_timestamp || e.timestamp || 0).getTime();
        return (
          e.scenario_id === win.scenario_id &&
          e.action_sha256 === win.action_sha256 &&
          e.nonce_sha256 === win.nonce_sha256 &&
          e.error_name === "AttachmentActionError" &&
          e.source === "NEXT_SERVER_ERROR_HOOK" &&
          isFinite(evTime) &&
          evTime >= open &&
          evTime <= close
        );
      }).length;
    }

    const a1ExactCount = countExactMatches(winA1);
    const a5ExactCount = countExactMatches(winA5);

    let unknownEnforcementCount = 0;
    let maskedDomainCorrelatedCount = 0;
    let maskedDomainUncorrelatedCount = 0;

    for (const l of negLines) {
      try {
        const r = JSON.parse(l);
        if (r.authorization_enforcement_mode_observed === "UNKNOWN_ENFORCEMENT") unknownEnforcementCount++;
        if (r.authorization_enforcement_mode_observed === "MASKED_DOMAIN_REJECTION") {
          if (r.scenario_id === "A1" && a1ExactCount === 1) maskedDomainCorrelatedCount++;
          else if (r.scenario_id === "A5" && a5ExactCount === 1) maskedDomainCorrelatedCount++;
          else maskedDomainUncorrelatedCount++;
        }
      } catch {
        malformedCount++;
      }
    }

    const valid =
      a1Windows.length === 1 &&
      a5Windows.length === 1 &&
      a1ExactCount === 1 &&
      a5ExactCount === 1 &&
      maskedDomainCorrelatedCount === 2 &&
      maskedDomainUncorrelatedCount === 0 &&
      playwrightWrittenServerEvents === 0 &&
      syntheticServerEvents === 0 &&
      unknownEnforcementCount === 0 &&
      malformedCount === 0;

    return {
      valid,
      A1_WINDOW_COUNT: a1Windows.length,
      A5_WINDOW_COUNT: a5Windows.length,
      A1_EXACT_CORRELATED_EVENT_COUNT: a1ExactCount,
      A5_EXACT_CORRELATED_EVENT_COUNT: a5ExactCount,
      MASKED_DOMAIN_CORRELATED_EVENT_COUNT: maskedDomainCorrelatedCount,
      MASKED_DOMAIN_UNCORRELATED_EVENT_COUNT: maskedDomainUncorrelatedCount,
      PLAYWRIGHT_WRITTEN_SERVER_EVENT_COUNT: playwrightWrittenServerEvents,
      SYNTHETIC_SERVER_EVENT_COUNT: syntheticServerEvents,
      UNKNOWN_ENFORCEMENT_COUNT: unknownEnforcementCount,
      MALFORMED_DOMAIN_EVENT_COUNT: malformedCount,
    };
  } catch (err) {
    return { valid: false, error: String(err) };
  }
}

export function recomputeNetworkMetrics(extractedEvidenceDir) {
  const netLogP = path.join(extractedEvidenceDir, "network-events-220.jsonl");
  if (!fs.existsSync(netLogP)) return { valid: false, reason: "Network events log missing" };

  try {
    const lines = fs.readFileSync(netLogP, "utf8").trim().split("\n").filter((l) => l.trim());
    let externalAttempts = 0;
    let externalSuccesses = 0;
    let localSupabaseConnections = 0;
    let unknownClassifications = 0;
    let networkGuardDeniesForProvider = 0;
    let malformedCount = 0;
    let unknownEventTypeCount = 0;

    const allowedLocalHosts = new Set(["127.0.0.1", "localhost", "::1"]);
    const recognizedGuardDenies = new Set([
      "NETWORK_GUARD_DENY",
      "TEST_AI_MOCK_DENY",
      "GLOBAL_FETCH_GUARD_DENY",
      "UNDICI_REQUEST_GUARD_DENY",
    ]);

    for (const l of lines) {
      try {
        const ev = JSON.parse(l);

        const host = String(ev.host || ev.hostname || "").trim().toLowerCase();
        const port = Number(ev.port || (ev.url && ev.url.includes(":54321") ? 54321 : 0));
        const isExactLocalSupabase = allowedLocalHosts.has(host) && port === 54321 && ev.allowed === true && ev.blocked === false;

        if (isExactLocalSupabase) {
          localSupabaseConnections++;
        } else {
          externalAttempts++;
          if (ev.connected || (ev.status >= 200 && ev.status < 400)) externalSuccesses++;
        }

        if (ev.classification === "UNKNOWN" || !ev.classification) unknownClassifications++;
        if (ev.guard && recognizedGuardDenies.has(ev.guard)) networkGuardDeniesForProvider++;

        if (ev.event_type !== "NETWORK_EVENT" && ev.event_type !== "EXTERNAL_NETWORK_ATTEMPT" && ev.event_type !== "SUPABASE_NETWORK_EVENT") {
          unknownEventTypeCount++;
        }
      } catch {
        malformedCount++;
      }
    }

    const valid =
      externalAttempts === 0 &&
      externalSuccesses === 0 &&
      localSupabaseConnections > 0 &&
      unknownClassifications === 0 &&
      networkGuardDeniesForProvider === 0 &&
      malformedCount === 0 &&
      unknownEventTypeCount === 0;

    return {
      valid,
      EXTERNAL_CONNECTION_ATTEMPT_COUNT: externalAttempts,
      EXTERNAL_CONNECTION_SUCCESS_COUNT: externalSuccesses,
      LOCAL_SUPABASE_CONNECTION_COUNT: localSupabaseConnections,
      NETWORK_EVENT_UNKNOWN_CLASSIFICATION_COUNT: unknownClassifications,
      NETWORK_GUARD_DENY_COUNT_FOR_PROVIDER: networkGuardDeniesForProvider,
      MALFORMED_NETWORK_EVENT_COUNT: malformedCount,
      UNKNOWN_NETWORK_EVENT_TYPE_COUNT: unknownEventTypeCount,
    };
  } catch (err) {
    return { valid: false, error: String(err) };
  }
}

export function validateFullC06Metrics(extractedEvidenceDir, extractedWorktreeDir) {
  try {
    const pwReportP = path.join(extractedEvidenceDir, "playwright-c06-r3-report-220.json");
    const ownerLogP = path.join(extractedEvidenceDir, "owner-control-results-220.jsonl");
    const negLogP = path.join(extractedEvidenceDir, "negative-authorization-results-220.jsonl");
    const reqLogP = path.join(extractedEvidenceDir, "request-structure-results-220.jsonl");
    const relLogP = path.join(extractedEvidenceDir, "relationship-oracles-220.jsonl");
    const sideLogP = path.join(extractedEvidenceDir, "side-effect-oracles-220.jsonl");
    const pubResLogP = path.join(extractedEvidenceDir, "public-response-safety-results-220.jsonl");
    const pubLogP = path.join(extractedEvidenceDir, "public-response-safety-220.json");
    const a5OracleP = path.join(extractedEvidenceDir, "a5-creation-set-oracle-220.json");
    const cleanupP = path.join(extractedEvidenceDir, "cleanup-results-220.json");

    if (
      !fs.existsSync(pwReportP) ||
      !fs.existsSync(ownerLogP) ||
      !fs.existsSync(negLogP) ||
      !fs.existsSync(reqLogP) ||
      !fs.existsSync(relLogP) ||
      !fs.existsSync(sideLogP) ||
      !fs.existsSync(pubResLogP) ||
      !fs.existsSync(pubLogP) ||
      !fs.existsSync(a5OracleP) ||
      !fs.existsSync(cleanupP)
    ) {
      return { valid: false, reason: "One or more required metric files missing" };
    }

    // 1. Playwright report (STRICT FIELD CHECKS, NO DEFAULTS)
    const pwReport = JSON.parse(fs.readFileSync(pwReportP, "utf8"));
    if (!pwReport.stats || typeof pwReport.stats.expected !== "number" || typeof pwReport.stats.unexpected !== "number" || typeof pwReport.stats.skipped !== "number") {
      return { valid: false, reason: "Playwright report stats fields missing" };
    }
    const pwTestCount = pwReport.stats.expected;
    const pwUnexpected = pwReport.stats.unexpected;
    const pwSkipped = pwReport.stats.skipped;

    // 2. Owner controls
    const ownerControls = fs.readFileSync(ownerLogP, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const ownerRecordCount = ownerControls.length;
    const ownerSuccessCount = ownerControls.filter((c) => c.success === true).length;
    const distinctOwnerOps = new Set(ownerControls.map((c) => c.operation)).size;

    // 3. Authorization & Request Structure
    const negativeResults = fs.readFileSync(negLogP, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const reqResults = fs.readFileSync(reqLogP, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const negRecordCount = negativeResults.length;
    const distinctNegScenarios = new Set(negativeResults.map((r) => r.scenario_id)).size;
    const reqStructValidCount = reqResults.filter((r) => r.request_structure_valid === true).length;
    const structFinalValueMatchCount = negativeResults.filter((r) => r.structural_final_value_match === true).length;
    const authEnforcementPassCount = negativeResults.filter((r) => r.authorization_enforcement_pass === true).length;
    const scenarioPassCount = negativeResults.filter((r) => r.scenario_passed === true).length;

    // 4. Relationships
    const relOracles = fs.readFileSync(relLogP, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const relRecordCount = relOracles.length;
    const relPassCount = relOracles.filter((r) => r.oracle_passed === true).length;

    // 5. Side effects
    const sideEffectOracles = fs.readFileSync(sideLogP, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const sideRecordCount = sideEffectOracles.length;
    const sidePassCount = sideEffectOracles.filter((s) => s.oracle_passed === true).length;
    const distinctScenarioTablePairs = new Set(sideEffectOracles.map((s) => `${s.scenario_id}:${s.table_name}`)).size;

    // 6. Public safety (STRICT FIELD CHECKS, NO DEFAULTS)
    const pubResList = fs.readFileSync(pubResLogP, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const pubJson = JSON.parse(fs.readFileSync(pubLogP, "utf8"));
    const pubRecordCount = pubResList.length;
    const pubPassCount = pubResList.filter((p) => p.passed === true).length;
    if (typeof pubJson.ALL_PUBLIC_ERRORS_SAFE !== "boolean" || typeof pubJson.RECALCULATED_REAL_SUM_EXPOSURE_COUNT !== "number") {
      return { valid: false, reason: "Public safety fields missing" };
    }
    const allPublicErrorsSafe = pubJson.ALL_PUBLIC_ERRORS_SAFE === true && pubJson.RECALCULATED_REAL_SUM_EXPOSURE_COUNT === 0;

    // 7. A5 Creation Set Oracle (STRICT FIELD CHECKS, NO DEFAULTS)
    const a5Json = JSON.parse(fs.readFileSync(a5OracleP, "utf8"));
    if (typeof a5Json.A5_ATTACHMENT_SET_DELTA !== "number" || typeof a5Json.A5_STORAGE_SET_DELTA !== "number") {
      return { valid: false, reason: "A5 creation set oracle fields missing" };
    }
    const a5AttachmentSetDelta = a5Json.A5_ATTACHMENT_SET_DELTA;
    const a5StorageSetDelta = a5Json.A5_STORAGE_SET_DELTA;

    // 8. Cleanup Results (STRICT FIELD CHECKS, NO DEFAULTS)
    const cleanupJson = JSON.parse(fs.readFileSync(cleanupP, "utf8"));
    if (typeof cleanupJson.CLEANUP_PASSED !== "boolean" || typeof cleanupJson.CLEANUP_QUERY_ERROR_COUNT !== "number" || typeof cleanupJson.TEMP_FILE_COUNT_FINAL !== "number") {
      return { valid: false, reason: "Cleanup results fields missing" };
    }
    const cleanupPassed = cleanupJson.CLEANUP_PASSED === true;
    const cleanupQueryErrorCount = cleanupJson.CLEANUP_QUERY_ERROR_COUNT;
    const tempFileCountFinal = cleanupJson.TEMP_FILE_COUNT_FINAL;

    // 9. Recursive namespace scan on extracted Worktree (Accepts directory OR file path!)
    const worktreeTarget = extractedWorktreeDir || EXTRACT_WORKTREE_DIR;
    let legacyCount = 0;
    let foreignPathCount = 0;

    function scanCodeForNamespace(targetPath) {
      if (!fs.existsSync(targetPath)) return;
      const stat = fs.statSync(targetPath);
      if (stat.isFile()) {
        if (/\.(ts|tsx|js|cjs|mjs)$/i.test(targetPath)) {
          const text = fs.readFileSync(targetPath, "utf8");
          for (const p of ["213", "214", "215", "216", "217", "218", "219"]) {
            const m1 = text.match(new RegExp("EvidenceCollector" + p, "g"));
            if (m1) legacyCount += m1.length;
            const m2 = text.match(new RegExp("profea-c06-r3-" + p + "-final", "g"));
            if (m2) foreignPathCount += m2.length;
          }
        }
        return;
      }

      if (stat.isDirectory()) {
        const entries = fs.readdirSync(targetPath, { withFileTypes: true });
        for (const ent of entries) {
          const fullP = path.join(targetPath, ent.name);
          if (ent.isDirectory()) {
            if (ent.name !== "node_modules" && ent.name !== ".next" && ent.name !== ".git") {
              scanCodeForNamespace(fullP);
            }
          } else if (ent.isFile() && /\.(ts|tsx|js|cjs|mjs)$/i.test(ent.name)) {
            scanCodeForNamespace(fullP);
          }
        }
      }
    }

    scanCodeForNamespace(path.join(worktreeTarget, "tests/e2e"));
    scanCodeForNamespace(path.join(worktreeTarget, "scripts/tests"));
    scanCodeForNamespace(path.join(worktreeTarget, "src"));
    scanCodeForNamespace(path.join(worktreeTarget, "playwright.c06-r3.config.ts"));

    const valid =
      pwTestCount === 4 &&
      pwUnexpected === 0 &&
      pwSkipped === 0 &&
      ownerRecordCount === 4 &&
      ownerSuccessCount === 4 &&
      distinctOwnerOps === 4 &&
      negRecordCount === 11 &&
      distinctNegScenarios === 11 &&
      reqStructValidCount === 11 &&
      structFinalValueMatchCount === 11 &&
      authEnforcementPassCount === 11 &&
      scenarioPassCount === 11 &&
      relRecordCount === 4 &&
      relPassCount === 4 &&
      sideRecordCount === 44 &&
      sidePassCount === 44 &&
      distinctScenarioTablePairs === 44 &&
      pubRecordCount === 11 &&
      pubPassCount === 11 &&
      allPublicErrorsSafe &&
      a5AttachmentSetDelta === 0 &&
      a5StorageSetDelta === 0 &&
      cleanupPassed &&
      cleanupQueryErrorCount === 0 &&
      tempFileCountFinal === 0 &&
      legacyCount === 0 &&
      foreignPathCount === 0;

    return {
      valid,
      PLAYWRIGHT_TEST_COUNT: pwTestCount,
      PLAYWRIGHT_UNEXPECTED_COUNT: pwUnexpected,
      PLAYWRIGHT_SKIPPED_COUNT: pwSkipped,
      OWNER_CONTROL_RECORD_COUNT: ownerRecordCount,
      OWNER_CONTROL_SUCCESS_COUNT: ownerSuccessCount,
      DISTINCT_OWNER_OPERATION_COUNT: distinctOwnerOps,
      NEGATIVE_SCENARIO_RECORD_COUNT: negRecordCount,
      DISTINCT_NEGATIVE_SCENARIO_COUNT: distinctNegScenarios,
      REQUEST_STRUCTURE_VALID_COUNT: reqStructValidCount,
      STRUCTURAL_FINAL_VALUE_MATCH_COUNT: structFinalValueMatchCount,
      AUTHORIZATION_ENFORCEMENT_PASS_COUNT: authEnforcementPassCount,
      SCENARIO_PASS_COUNT: scenarioPassCount,
      RELATIONSHIP_ORACLE_RECORD_COUNT: relRecordCount,
      RELATIONSHIP_ORACLE_PASS_COUNT: relPassCount,
      SIDE_EFFECT_ORACLE_RECORD_COUNT: sideRecordCount,
      SIDE_EFFECT_ORACLE_PASS_COUNT: sidePassCount,
      DISTINCT_SCENARIO_TABLE_PAIR_COUNT: distinctScenarioTablePairs,
      PUBLIC_SAFETY_RECORD_COUNT: pubRecordCount,
      PUBLIC_SAFETY_PASS_COUNT: pubPassCount,
      ALL_PUBLIC_ERRORS_SAFE: allPublicErrorsSafe,
      A5_ATTACHMENT_SET_DELTA: a5AttachmentSetDelta,
      A5_STORAGE_SET_DELTA: a5StorageSetDelta,
      CLEANUP_PASSED: cleanupPassed,
      CLEANUP_QUERY_ERROR_COUNT: cleanupQueryErrorCount,
      TEMP_FILE_COUNT_FINAL: tempFileCountFinal,
      LEGACY_EVIDENCE_COLLECTOR_COUNT: legacyCount,
      FOREIGN_VERSION_RUNTIME_PATH_COUNT: foreignPathCount,
    };
  } catch (err) {
    return { valid: false, error: String(err) };
  }
}

export function evaluateExtractedArtifacts(extractedEvidenceDir, extractedWorktreeDir, options = {}) {
  const allChecks = [];

  function runCheck(checkId, description, fn) {
    try {
      const res = fn();
      const passed = res && (res.valid === true || res.passed === true);
      allChecks.push({ check_id: checkId, description, passed, result: res });
    } catch (err) {
      allChecks.push({ check_id: checkId, description, passed: false, error: String(err) });
    }
  }

  // 1. ZIP Entries Inspection
  runCheck("ZIP_ENTRIES_SAFETY", "Pre-extraction ZIP entries inspection clean", () => {
    const evPath = options.evidenceZipPath || EVIDENCE_ZIP_PATH;
    const wtPath = options.worktreeZipPath || WORKTREE_ZIP_PATH;
    const c1 = listAndValidateZipEntries(evPath);
    const c2 = listAndValidateZipEntries(wtPath);
    return { valid: c1.valid && c2.valid, c1, c2 };
  });

  // 2. Static Prechecks on extracted Worktree
  runCheck("AST_STATIC_PRECHECKS", "AST static prechecks on extracted Worktree clean", () => {
    return runStaticPrechecks(extractedWorktreeDir, { ignoreProtectedHashes: options.ignoreProtectedHashes });
  });

  // 3. Evidence Inventory exactness
  runCheck("EVIDENCE_INVENTORY_EXACT", "Evidence inventory matches extracted physical files exactly", () => {
    return validateEvidenceInventory(extractedEvidenceDir);
  });

  // 4. Worktree Manifest exactness
  runCheck("WORKTREE_MANIFEST_EXACT", "Worktree manifest matches extracted physical files exactly", () => {
    return validateWorktreeManifest(extractedWorktreeDir, path.join(extractedEvidenceDir, "worktree-manifest-220.tsv"));
  });

  // 5. Owner Grading Return Proof
  runCheck("OWNER_GRADING_RETURN_PROOF", "Owner grading return proof schema and properties valid", () => {
    return validateOwnerGradingReturnProof(path.join(extractedEvidenceDir, "owner-grading-return-proof-220.json"));
  });

  // 6. Provider Events Fail-Closed
  runCheck("PROVIDER_EVENTS_FAIL_CLOSED", "Provider events 2 correlated interceptions clean", () => {
    return validateProviderEvents(
      path.join(extractedEvidenceDir, "ai-provider-events-220.jsonl"),
      path.join(extractedEvidenceDir, "active-provider-window-220.json")
    );
  });

  // 7. Builder Command Results
  runCheck("BUILDER_COMMAND_LOG_EXACT", "16 builder command results exact monotonic sequence", () => {
    return validateBuilderCommandResults(path.join(extractedEvidenceDir, "command-results-220.jsonl"));
  });

  // 8. A1 and A5 Correlation recomputed from IPC log
  runCheck("A1_A5_CORRELATION_RECOMPUTED", "A1 and A5 exact domain event correlation recomputed cleanly", () => {
    return recomputeA1A5Correlation(extractedEvidenceDir);
  });

  // 9. Network Metrics recomputed
  runCheck("NETWORK_METRICS_RECOMPUTED", "Physical network events recomputed cleanly", () => {
    return recomputeNetworkMetrics(extractedEvidenceDir);
  });

  // 10. Full C06 Metrics
  runCheck("FULL_C06_METRICS_VALID", "Full C06-R3 metrics verified cleanly from physical files", () => {
    return validateFullC06Metrics(extractedEvidenceDir, extractedWorktreeDir);
  });

  // 11. Secret Scanner on Evidence
  runCheck("SECRET_SCAN_EVIDENCE", "Post-extraction secret scanner on Evidence tree clean", () => {
    return scanTreeForSecrets(extractedEvidenceDir, { allowlist: options.allowlist });
  });

  // 12. Secret Scanner on Worktree
  runCheck("SECRET_SCAN_WORKTREE", "Post-extraction secret scanner on Worktree tree clean", () => {
    return scanTreeForSecrets(extractedWorktreeDir, { allowlist: options.allowlist });
  });

  const failedCheckIds = allChecks.filter((c) => !c.passed).map((c) => c.check_id);
  const passed = allChecks.length === 12 && failedCheckIds.length === 0;
  const certification = passed ? "CERTIFICADO" : "NO_CERTIFICADO";

  return {
    all_checks: allChecks,
    failed_check_ids: failedCheckIds,
    passed,
    certification,
  };
}

async function main() {
  console.log("\n=== C06-R3 Specification 220 Read-Only Independent Semantic Verifier ===");

  if (!fs.existsSync(EVIDENCE_ZIP_PATH)) {
    console.error(`[VERIFIER_ERROR] Evidence ZIP missing: ${EVIDENCE_ZIP_PATH}`);
    process.exit(1);
  }
  if (!fs.existsSync(WORKTREE_ZIP_PATH)) {
    console.error(`[VERIFIER_ERROR] Worktree ZIP missing: ${WORKTREE_ZIP_PATH}`);
    process.exit(1);
  }

  // SECTION 6 REQUIREMENT: Validate BOTH ZIPs BEFORE ANY EXTRACTION!
  const evidenceZipCheck = listAndValidateZipEntries(EVIDENCE_ZIP_PATH);
  const worktreeZipCheck = listAndValidateZipEntries(WORKTREE_ZIP_PATH);

  if (!evidenceZipCheck.valid || !worktreeZipCheck.valid) {
    console.error("[VERIFIER_ERROR] ZIP pre-extraction inspection failed! Stopping before extraction.", { evidenceZipCheck, worktreeZipCheck });
    process.exit(1);
  }

  // ONLY THEN extract Evidence and Worktree ZIPs
  unzipFolder(EVIDENCE_ZIP_PATH, EXTRACT_EVIDENCE_DIR);
  unzipFolder(WORKTREE_ZIP_PATH, EXTRACT_WORKTREE_DIR);

  console.log("[VERIFIER] Both Desktop ZIPs passed pre-extraction inspection & extracted successfully.");

  const evaluation = evaluateExtractedArtifacts(EXTRACT_EVIDENCE_DIR, EXTRACT_WORKTREE_DIR, {
    evidenceZipPath: EVIDENCE_ZIP_PATH,
    worktreeZipPath: WORKTREE_ZIP_PATH,
  });

  for (const c of evaluation.all_checks) {
    if (c.passed) {
      console.log(`[PASS] ${c.check_id}: ${c.description}`);
    } else {
      console.log(`[FAIL] ${c.check_id}: ${c.description} (Error: ${c.error || JSON.stringify(c.result)})`);
    }
  }

  const allPassed = evaluation.passed;
  const passedCount = evaluation.all_checks.filter((c) => c.passed).length;
  const totalCount = evaluation.all_checks.length;

  console.log("\n────────────────────────────────────────────────");
  console.log(`Verifier Summary:`);
  console.log(`  PASS: ${passedCount}/${totalCount} (${((passedCount / totalCount) * 100).toFixed(1)}%)`);
  console.log(`  FAIL: ${evaluation.failed_check_ids.length}/${totalCount}`);

  const reportContent = `# PROFE A+ — Reporte de Certificación Final C06-R3-220

## Identificación de Artefactos de Entrada
- EVIDENCE_ZIP_SHA256=${sha256Buffer(fs.readFileSync(EVIDENCE_ZIP_PATH))}
- WORKTREE_ZIP_SHA256=${sha256Buffer(fs.readFileSync(WORKTREE_ZIP_PATH))}
- EXTERNAL_VERIFIER_EXIT_CODE=${allPassed ? 0 : 1}

## Decisión de Certificación
- CERTIFICATION=${evaluation.certification}
- ALL_CRITERIA_PASSED=${allPassed ? "True" : "False"}
- PASSED_GATES=${passedCount}/${totalCount} (${((passedCount / totalCount) * 100).toFixed(1)}%)
- FAILED_CRITERIA=${evaluation.failed_check_ids.length === 0 ? "None" : evaluation.failed_check_ids.join(", ")}

## Estado Protegido
- C06_R1_STATUS=PROVEN
- C06_R2_STATUS=PROVEN
- C06_R3_STATUS=${allPassed ? "PROVEN" : "IMPLEMENTED_NOT_PROVEN"}
- C06_R4_STATUS=NOT_PROVEN
- COMPLETION_06_STATUS=NOT_PROVEN

## Próximo Paso
NEXT_ACTION=${allPassed ? "C06-R4-MULTIMODAL-TEACHER-REVIEW-APPROVAL" : "C06-R3-220-BLOCKERS-MUST-BE-RESOLVED"}
`;

  fs.writeFileSync(REPORT_PATH, reportContent, "utf8");
  console.log(`\nFinal Report generated on Desktop: ${REPORT_PATH}`);

  if (allPassed) {
    console.log("\n[VERIFIER] C06-R3-220 CERTIFICATION SUCCESSFUL!");
    process.exit(0);
  } else {
    console.error(`\n[VERIFIER] C06-R3-220 CERTIFICATION REJECTED — ${evaluation.failed_check_ids.length} gate(s) failed`);
    process.exit(1);
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  await main();
}
