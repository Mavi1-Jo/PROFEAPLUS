import os from "node:os";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import JSZip from "jszip";
import { scanTarget } from "./scan-c06-r3-artifacts-213.mjs";

const TEMP_DIR = process.env.TEMP || os.tmpdir();
const VERIFY_DIR = path.join(TEMP_DIR, "profea-c06-r3-213-verify");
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
  console.log("[VERIFY-213] Initializing External Evidence Verification Pipeline...");

  const evidenceZipPath = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_213.zip");
  const worktreeZipPath = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_WORKTREE_213_SANITIZED.zip");
  const desktopReportPath = path.join(DESKTOP_DIR, "profea-c06-r3-final-report-213.md");

  const evidenceExtractDir = path.join(VERIFY_DIR, "evidence");
  const worktreeExtractDir = path.join(VERIFY_DIR, "worktree");

  // 1. Extract both ZIPs
  console.log("[VERIFY-213] Extracting Evidence ZIP...");
  await extractZip(evidenceZipPath, evidenceExtractDir);

  console.log("[VERIFY-213] Extracting Worktree ZIP...");
  await extractZip(worktreeZipPath, worktreeExtractDir);

  // 2. Validate Certification Evaluation
  const evalPath = path.join(evidenceExtractDir, "certification-evaluation-213.json");
  if (!fs.existsSync(evalPath)) {
    throw new Error("[VERIFY_ERROR] certification-evaluation-213.json missing from evidence zip.");
  }
  const evalObj = JSON.parse(fs.readFileSync(evalPath, "utf8"));
  if (!evalObj.certification_status) {
    throw new Error("[VERIFY_ERROR] certification_status missing from evaluation.");
  }

  // 3. Validate Artifact Inventory
  const invPath = path.join(evidenceExtractDir, "artifact-inventory-213.tsv");
  if (!fs.existsSync(invPath)) {
    throw new Error("[VERIFY_ERROR] artifact-inventory-213.tsv missing from evidence zip.");
  }
  const invContent = fs.readFileSync(invPath, "utf8");
  const invLines = invContent.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
  if (invLines[0] !== "SELF_EXCLUDED=True") {
    throw new Error("[VERIFY_ERROR] artifact-inventory-213.tsv does not start with SELF_EXCLUDED=True header.");
  }

  const inventoriedFiles = new Set();
  let inventoryHashMismatchCount = 0;

  for (let i = 1; i < invLines.length; i++) {
    const parts = invLines[i].split("\t");
    if (parts.length < 3) continue;
    const [relPath, expectedHash] = parts;
    inventoriedFiles.add(relPath);

    const fullPath = path.join(evidenceExtractDir, relPath);
    if (!fs.existsSync(fullPath)) {
      console.error(`[VERIFY_ERROR] Inventoried file missing: ${relPath}`);
      inventoryHashMismatchCount++;
    } else {
      const actualHash = sha256File(fullPath);
      if (actualHash !== expectedHash) {
        console.error(`[VERIFY_ERROR] Inventory hash mismatch for ${relPath}: expected ${expectedHash}, got ${actualHash}`);
        inventoryHashMismatchCount++;
      }
    }
  }

  let uninventoriedFileCount = 0;
  function checkUninventoried(currentDir) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(evidenceExtractDir, fullPath).replace(/\\/g, "/");

      if (entry.isDirectory()) {
        checkUninventoried(fullPath);
      } else if (entry.isFile()) {
        if (relPath !== "artifact-inventory-213.tsv" && !inventoriedFiles.has(relPath)) {
          console.error(`[VERIFY_ERROR] Uninventoried file found: ${relPath}`);
          uninventoriedFileCount++;
        }
      }
    }
  }
  checkUninventoried(evidenceExtractDir);

  if (inventoryHashMismatchCount > 0 || uninventoriedFileCount > 0) {
    throw new Error(`[VERIFY_ERROR] Inventory verification failed! Uninventoried files: ${uninventoriedFileCount}, Hash mismatches: ${inventoryHashMismatchCount}`);
  }

  // 4. Compare Reports (internal vs desktop)
  const internalReportPath = path.join(evidenceExtractDir, "profea-c06-r3-final-report-213.md");
  const internalReportHash = sha256File(internalReportPath);
  const desktopReportHash = sha256File(desktopReportPath);

  if (internalReportHash !== desktopReportHash) {
    throw new Error("[VERIFY_ERROR] Internal report hash does not match Desktop report hash.");
  }

  // 5. Verify IPC Window Log
  const ipcWindowLogPath = path.join(evidenceExtractDir, "ipc-window-log-213.json");
  if (!fs.existsSync(ipcWindowLogPath)) {
    throw new Error("[VERIFY_ERROR] ipc-window-log-213.json missing from evidence zip.");
  }
  const ipcWindowLog = JSON.parse(fs.readFileSync(ipcWindowLogPath, "utf8"));
  if (!Array.isArray(ipcWindowLog) || ipcWindowLog.length !== 11) {
    throw new Error(`[VERIFY_ERROR] ipc-window-log-213.json expected 11 entries, got ${Array.isArray(ipcWindowLog) ? ipcWindowLog.length : "non-array"}`);
  }
  const openWindows = ipcWindowLog.filter((w) => w.status !== "CLOSED");
  if (openWindows.length > 0) {
    throw new Error(`[VERIFY_ERROR] ${openWindows.length} IPC windows were not properly closed.`);
  }

  // 6. Run Secret Scanner on extracted evidence & worktree
  console.log("[VERIFY-213] Running Secret Scanner on extracted Evidence...");
  const evidenceScanRes = scanTarget(evidenceExtractDir, "VERIFY_EVIDENCE");
  if (!evidenceScanRes.passed) {
    throw new Error(`[VERIFY_ERROR] Secret scan failed on extracted evidence: ${evidenceScanRes.total_violations} violations`);
  }

  console.log("[VERIFY-213] Running Secret Scanner on extracted Worktree...");
  const worktreeScanRes = scanTarget(worktreeExtractDir, "VERIFY_WORKTREE");
  if (!worktreeScanRes.passed) {
    throw new Error(`[VERIFY_ERROR] Secret scan failed on extracted worktree: ${worktreeScanRes.total_violations} violations`);
  }

  // 7. Check Manifests Match & Worktree Physical File Hashes
  const freezeManifestPath = path.join(evidenceExtractDir, "final-freeze-manifest-213.tsv");
  const postRunManifestPath = path.join(evidenceExtractDir, "post-run-manifest-213.tsv");

  const freezeHash = sha256File(freezeManifestPath);
  const postRunHash = sha256File(postRunManifestPath);

  if (freezeHash !== postRunHash) {
    throw new Error("[VERIFY_ERROR] Freeze manifest does not match Post-run manifest.");
  }

  const postRunLines = fs.readFileSync(postRunManifestPath, "utf8").split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
  for (const line of postRunLines) {
    const parts = line.split("\t");
    if (parts.length < 2) continue;
    const [relPath, expectedHash] = parts;
    const fullPath = path.join(worktreeExtractDir, relPath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`[VERIFY_ERROR] Worktree extracted file missing: ${relPath}`);
    }
    const actualHash = sha256File(fullPath);
    if (actualHash !== expectedHash) {
      throw new Error(`[VERIFY_ERROR] Worktree extracted hash mismatch for ${relPath}: expected ${expectedHash}, got ${actualHash}`);
    }
  }

  // 8. Compare Packaged Sources against Extracted Worktree Sources
  const sourcesDir = path.join(evidenceExtractDir, "sources");
  if (fs.existsSync(sourcesDir)) {
    const sourceFiles = fs.readdirSync(sourcesDir);
    for (const sf of sourceFiles) {
      const packagedHash = sha256File(path.join(sourcesDir, sf));
      // Find matching file in worktree
      let found = false;
      function findInWorktree(currentDir) {
        const entries = fs.readdirSync(currentDir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(currentDir, entry.name);
          if (entry.isDirectory()) {
            findInWorktree(fullPath);
          } else if (entry.isFile() && entry.name === sf) {
            const wtHash = sha256File(fullPath);
            if (wtHash === packagedHash) {
              found = true;
            }
          }
        }
      }
      findInWorktree(worktreeExtractDir);
      if (!found) {
        throw new Error(`[VERIFY_ERROR] Packaged source ${sf} does not match any source file in extracted worktree.`);
      }
    }
  }

  console.log(`[VERIFY-213] VERIFICATION SUCCESSFUL! External verification passed cleanly. Status: ${evalObj.certification_status}`);
}

main().catch((err) => {
  console.error("[VERIFY-213] Verification FAILED:", err.message);
  process.exit(1);
});
