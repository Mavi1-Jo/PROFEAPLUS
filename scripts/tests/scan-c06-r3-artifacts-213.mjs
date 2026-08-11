import fs from "fs";
import path from "path";

export function scanTarget(targetDir, scanName = "TARGET") {
  if (!targetDir || typeof targetDir !== "string" || targetDir.trim() === "") {
    throw new Error("[SCANNER_ERROR] targetDir must be an explicit non-empty string path.");
  }

  const absTargetDir = path.resolve(targetDir);
  if (!fs.existsSync(absTargetDir)) {
    throw new Error(`[SCANNER_ERROR] Target path does not exist: ${absTargetDir}`);
  }

  const violations = [];
  let scannedFileCount = 0;

  function walk(currentDir) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(absTargetDir, fullPath).replace(/\\/g, "/");

      if (entry.isDirectory()) {
        if (
          relPath === ".git" || relPath.startsWith(".git/") ||
          relPath === "node_modules" || relPath.startsWith("node_modules/")
        ) {
          continue;
        }
        walk(fullPath);
      } else if (entry.isFile()) {
        scannedFileCount++;
        const fileName = entry.name;

        // Rule 1: Forbidden environment files
        if (
          fileName === ".env" ||
          fileName === ".env.local" ||
          (fileName.startsWith(".env.") && fileName.endsWith(".local"))
        ) {
          violations.push({ file: relPath, rule: "FORBIDDEN_ENV_LOCAL_FILE" });
        }

        // Skip binary files
        if (
          fileName.endsWith(".png") ||
          fileName.endsWith(".jpg") ||
          fileName.endsWith(".jpeg") ||
          fileName.endsWith(".pdf") ||
          fileName.endsWith(".zip") ||
          fileName.endsWith(".ico") ||
          fileName.endsWith(".woff2")
        ) {
          continue;
        }

        try {
          const content = fs.readFileSync(fullPath, "utf8");

          // Rule 2: Database URLs with passwords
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
                violations.push({ file: relPath, rule: "DATABASE_URL_WITH_PASSWORD" });
                break;
              }
            }
          }

          // Rule 3: Gemini API Keys
          if (content.match(/AIzaSy[A-Za-z0-9_-]{35}/)) {
            violations.push({ file: relPath, rule: "GEMINI_API_KEY" });
          }

          // Rule 4: MercadoPago Tokens
          if (content.match(/(?:TEST|APP_USR)-[0-9]{8,}-[0-9]{6,}-[0-9a-f]{32}/i)) {
            violations.push({ file: relPath, rule: "MERCADOPAGO_TOKEN" });
          }

          // Rule 5: Private Keys
          const pkHeader = "-----BEGIN " + "PRIVATE KEY-----";
          const rsaHeader = "-----BEGIN RSA " + "PRIVATE KEY-----";
          const ecHeader = "-----BEGIN EC " + "PRIVATE KEY-----";
          if (content.includes(pkHeader) || content.includes(rsaHeader) || content.includes(ecHeader)) {
            violations.push({ file: relPath, rule: "PRIVATE_KEY" });
          }

          // Rule 6: Raw Signed URLs
          if (!relPath.endsWith(".test.ts") && !relPath.endsWith(".spec.ts")) {
            const signUrlPart = "storage/v1/object" + "/sign/";
            const objPathPart = "/storage/v1/" + "object/";
            const tokenParamPart = "tok" + "en=";
            if (content.includes(signUrlPart) || (content.includes(objPathPart) && content.includes(tokenParamPart))) {
              violations.push({ file: relPath, rule: "RAW_SIGNED_URL" });
            }
          }

          // Rule 7: Auth Cookie Values
          if (content.match(/sb-[a-z0-9]+-auth-token=eyJ[A-Za-z0-9._-]+/i)) {
            violations.push({ file: relPath, rule: "AUTH_COOKIE_VALUE" });
          }

          // Rule 8: Service Role Key Assignments
          if (
            content.match(/SUPABASE_SERVICE_ROLE_KEY\s*=\s*["']?eyJ[A-Za-z0-9._-]+["']?/i) ||
            content.match(/service_role_key\s*:\s*["']?eyJ[A-Za-z0-9._-]+["']?/i)
          ) {
            violations.push({ file: relPath, rule: "SERVICE_ROLE_KEY_ASSIGNMENT" });
          }

          // Rule 9: MercadoPago Webhook Secrets
          if (content.match(/MP_WEBHOOK_SECRET\s*=\s*["']?[A-Za-z0-9_-]{10,}["']?/i)) {
            violations.push({ file: relPath, rule: "MERCADOPAGO_WEBHOOK_SECRET" });
          }

          // Rule 10 & 11: Action ID exposure and unhashed raw UUIDs in evidence data files
          const isEvidenceDataFile =
            (relPath.endsWith(".json") || relPath.endsWith(".jsonl") || relPath.endsWith(".txt") || relPath.endsWith(".md")) &&
            !relPath.startsWith("sources/") &&
            !relPath.startsWith("docs/") &&
            !relPath.startsWith("src/") &&
            !relPath.startsWith("tests/") &&
            !relPath.startsWith("scripts/") &&
            !relPath.includes("manifest") &&
            !relPath.includes("-204.") &&
            !relPath.includes("-205.") &&
            !relPath.includes("-206.") &&
            !relPath.includes("-207.") &&
            !relPath.includes("-208.") &&
            !relPath.includes("-209.") &&
            !relPath.includes("-210.") &&
            !relPath.includes("-211.") &&
            !relPath.includes("-212.");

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
        } catch {
          // ignore unreadable
        }
      }
    }
  }

  walk(absTargetDir);

  return {
    scan_name: scanName,
    scanned_path: absTargetDir,
    scanned_file_count: scannedFileCount,
    total_violations: violations.length,
    passed: violations.length === 0,
    violations,
  };
}

if (process.argv[1] && process.argv[1].includes("scan-c06-r3-artifacts-213.mjs")) {
  const targetDir = process.argv[2];
  if (!targetDir || targetDir.trim() === "") {
    console.error("[SCANNER_ERROR] Target directory parameter is REQUIRED.");
    process.exit(1);
  }
  const res = scanTarget(targetDir, "STANDALONE_SCAN");
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.passed ? 0 : 1);
}
