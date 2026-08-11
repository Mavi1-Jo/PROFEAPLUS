import fs from "fs";
import path from "path";

export function scanTarget(targetDir, scanName = "TARGET_SCAN") {
  const absTargetDir = path.resolve(targetDir);
  if (!fs.existsSync(absTargetDir)) {
    return {
      scan_name: scanName,
      scanned_path: absTargetDir,
      scanned_file_count: 0,
      unreadable_file_count: 1,
      total_violations: 1,
      passed: false,
      error: `Directory not found: ${absTargetDir}`,
      violations: [{ file: targetDir, rule: "DIRECTORY_NOT_FOUND" }],
    };
  }

  const violations = [];
  let scannedFileCount = 0;
  let unreadableFileCount = 0;

  function walk(currentDir) {
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch (err) {
      unreadableFileCount++;
      violations.push({ file: currentDir, rule: "UNREADABLE_DIRECTORY", detail: err.message });
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(absTargetDir, fullPath).replace(/\\/g, "/");

      if (entry.isDirectory()) {
        if (
          entry.name === ".git" ||
          entry.name === "node_modules" ||
          entry.name === ".next" ||
          entry.name === "test-results"
        ) {
          continue;
        }
        walk(fullPath);
      } else if (entry.isFile()) {
        scannedFileCount++;
        const fileName = entry.name.toLowerCase();

        // Rule 1: .env.local strictly forbidden
        if (fileName === ".env.local" || relPath.endsWith("/.env.local")) {
          violations.push({ file: relPath, rule: "FORBIDDEN_ENV_LOCAL_FILE" });
          continue;
        }

        // Ignore binary assets
        if (
          fileName.endsWith(".png") ||
          fileName.endsWith(".jpg") ||
          fileName.endsWith(".pdf") ||
          fileName.endsWith(".zip") ||
          fileName.endsWith(".ico") ||
          fileName.endsWith(".woff2") ||
          fileName.endsWith(".eot")
        ) {
          continue;
        }

        let content = "";
        try {
          content = fs.readFileSync(fullPath, "utf8");
        } catch (err) {
          unreadableFileCount++;
          violations.push({ file: relPath, rule: "UNREADABLE_FILE", detail: err.message });
          continue;
        }

        // Rule 2: Database Password exposure
        const dbUrlMatches = content.match(/postgres(?:ql)?:\/\/[^:\s"']+:[^@\s"']+@[^\s"']+/gi);
        if (dbUrlMatches) {
          for (const matchStr of dbUrlMatches) {
            if (
              !matchStr.includes("postgres:postgres@127.0.0.1") &&
              !matchStr.includes("postgres:postgres@localhost") &&
              !matchStr.includes("PASSWORD") &&
              !matchStr.includes("PWD") &&
              !matchStr.includes("Pass%23word") &&
              !matchStr.includes("<pass>") &&
              !matchStr.includes("<password>") &&
              !matchStr.includes("TU_PASSWORD") &&
              !matchStr.includes("[PASSWORD]") &&
              !matchStr.includes("<ref>") &&
              !matchStr.includes("[PROJECT_REF]") &&
              !matchStr.includes("REF:PWD")
            ) {
              violations.push({ file: relPath, rule: "DATABASE_PASSWORD_IN_URI" });
              break;
            }
          }
        }

        // Rule 3: Service Role Key exposure (literal eyJ...)
        if (content.match(/SUPABASE_SERVICE_ROLE_KEY\s*=\s*["']?eyJ[A-Za-z0-9._-]+["']?/i)) {
          if (!relPath.startsWith("docs/") && !relPath.startsWith("sources/") && fileName !== ".env.example") {
            violations.push({ file: relPath, rule: "SUPABASE_SERVICE_ROLE_KEY" });
          }
        }

        // Rule 4: Anon Key exposure (literal eyJ...)
        if (content.match(/NEXT_PUBLIC_SUPABASE_ANON_KEY\s*=\s*["']?eyJ[A-Za-z0-9._-]+["']?/i)) {
          if (!relPath.startsWith("docs/") && !relPath.startsWith("sources/") && fileName !== ".env.example") {
            violations.push({ file: relPath, rule: "SUPABASE_ANON_KEY" });
          }
        }

        // Rule 5: MercadoPago Secret exposure
        if (content.match(/MERCADOPAGO_WEBHOOK_SECRET\s*=\s*["']?[A-Za-z0-9_-]{16,}["']?/i)) {
          if (!relPath.startsWith("docs/") && !relPath.startsWith("sources/") && fileName !== ".env.example") {
            violations.push({ file: relPath, rule: "MERCADOPAGO_WEBHOOK_SECRET" });
          }
        }

        // Evidence Data File rules: RAW Action ID & Raw Unhashed UUID checks
        const isEvidenceDataFile =
          (relPath.endsWith(".json") || relPath.endsWith(".jsonl") || relPath.endsWith(".txt") || relPath.endsWith(".md")) &&
          !relPath.startsWith("sources/") &&
          !relPath.startsWith("docs/") &&
          !relPath.startsWith("src/") &&
          !relPath.startsWith("tests/") &&
          !relPath.startsWith("scripts/") &&
          !relPath.includes("manifest") &&
          !relPath.includes("command-results") &&
          !relPath.includes("-204.");

        if (isEvidenceDataFile) {
          const rawActionIdMatch =
            content.match(/"action_id"\s*:\s*"[0-9a-f]{40}"/i) ||
            content.match(/"Next-Action"\s*:\s*"[0-9a-f]{40}"/i);
          if (rawActionIdMatch) {
            violations.push({ file: relPath, rule: "RAW_ACTION_ID_EXPOSED" });
          }

          const rawUuidMatch = content.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
          if (rawUuidMatch) {
            violations.push({ file: relPath, rule: "UNHASHED_RAW_UUID" });
          }
        }
      }
    }
  }

  walk(absTargetDir);

  const passed = violations.length === 0 && unreadableFileCount === 0;

  return {
    scan_name: scanName,
    scanned_path: absTargetDir,
    scanned_file_count: scannedFileCount,
    unreadable_file_count: unreadableFileCount,
    total_violations: violations.length,
    passed,
    violations,
  };
}

if (process.argv[1] && process.argv[1].includes("scan-c06-r3-artifacts-216.mjs")) {
  const targetDir = process.argv[2];
  if (!targetDir || targetDir.trim() === "") {
    console.error("[SCANNER_ERROR] Target directory parameter is REQUIRED.");
    process.exit(1);
  }
  const res = scanTarget(targetDir, "STANDALONE_SCAN");
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.passed ? 0 : 1);
}
