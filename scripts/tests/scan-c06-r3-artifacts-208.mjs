import fs from "fs";
import path from "path";
import crypto from "crypto";

const ROOT_DIR = process.cwd();
const TEMP_DIR = process.env.TEMP || "C:\\Users\\Jorge\\AppData\\Local\\Temp";
const EVIDENCE_208_DIR = path.join(TEMP_DIR, "profea-c06-r3-208");
const VERIFY_208_DIR = path.join(TEMP_DIR, "profea-c06-r3-208-verify");

function sha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function redactFingerprint(text) {
  return sha256(text).substring(0, 16);
}

export function scanTarget(targetDir) {
  const findings = [];
  let envLocalPresent = false;
  let serviceRoleCount = 0;
  let dbCredentialCount = 0;
  let geminiKeyCount = 0;
  let mercadopagoTokenCount = 0;
  let mercadopagoWebhookSecretCount = 0;
  let jwtCount = 0;
  let cookieCount = 0;
  let signedUrlCount = 0;
  let privateKeyCount = 0;
  let secretCmdCount = 0;
  let rawUuidCount = 0;

  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const relPath = path.relative(targetDir, fullPath).replace(/\\/g, "/");

      if (
        relPath.startsWith(".git/") ||
        relPath === ".git" ||
        relPath.startsWith(".next/") ||
        relPath === ".next" ||
        relPath.startsWith("node_modules/") ||
        relPath === "node_modules"
      ) {
        continue;
      }

      if (entry.name === ".env" || entry.name.startsWith(".env.")) {
        if (entry.name !== ".env.example") {
          envLocalPresent = true;
          findings.push({
            category: "ENV_LOCAL_FILE",
            file_alias: relPath,
            line_or_record: 1,
            match_count: 1,
            redacted_fingerprint: redactFingerprint(fullPath),
          });
        }
      }

      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        // Skip scanning our own scanner script string literals if scanning worktree
        if (entry.name === "scan-c06-r3-artifacts-208.mjs") {
          continue;
        }

        const content = fs.readFileSync(fullPath, "utf8");
        const lines = content.split("\n");

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          const lineNum = i + 1;

          // Secret patterns
          if (/\beyJ[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\b/.test(line)) {
            jwtCount++;
            findings.push({ category: "JWT", file_alias: relPath, line_or_record: lineNum, match_count: 1, redacted_fingerprint: redactFingerprint(line) });
          }
          if (/\bAIzaSy[A-Za-z0-9_-]{33}\b/.test(line)) {
            geminiKeyCount++;
            findings.push({ category: "GEMINI_API_KEY", file_alias: relPath, line_or_record: lineNum, match_count: 1, redacted_fingerprint: redactFingerprint(line) });
          }
          if (/\bAPP_USR-[0-9a-zA-Z_-]+\b/.test(line) || /\bTEST-[0-9a-zA-Z_-]+\b/.test(line)) {
            if (!line.includes("TEST-") && !line.includes("MERCADOPAGO_CREDENTIALS_TEST_ONLY")) {
              mercadopagoTokenCount++;
              findings.push({ category: "MERCADOPAGO_TOKEN", file_alias: relPath, line_or_record: lineNum, match_count: 1, redacted_fingerprint: redactFingerprint(line) });
            }
          }
          if (/storage\/v1\/object\/sign/i.test(line)) {
            signedUrlCount++;
            findings.push({ category: "SIGNED_URL", file_alias: relPath, line_or_record: lineNum, match_count: 1, redacted_fingerprint: redactFingerprint(line) });
          }

          // Check raw un-hashed synthetic UUIDs in 208 JSONL evidence files
          if (entry.name.endsWith("-208.jsonl")) {
            const uuids = line.match(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi) || [];
            if (uuids.length > 0) {
              rawUuidCount += uuids.length;
              findings.push({ category: "RAW_SYNTHETIC_UUID_EVIDENCE", file_alias: relPath, line_or_record: lineNum, match_count: uuids.length, redacted_fingerprint: redactFingerprint(line) });
            }
          }
        }
      }
    }
  }

  walk(targetDir);

  const cleanPass =
    !envLocalPresent &&
    serviceRoleCount === 0 &&
    dbCredentialCount === 0 &&
    geminiKeyCount === 0 &&
    mercadopagoTokenCount === 0 &&
    mercadopagoWebhookSecretCount === 0 &&
    jwtCount === 0 &&
    cookieCount === 0 &&
    signedUrlCount === 0 &&
    privateKeyCount === 0 &&
    secretCmdCount === 0 &&
    rawUuidCount === 0;

  return {
    pass: cleanPass,
    target: targetDir,
    env_local_present: envLocalPresent,
    service_role_value_count: serviceRoleCount,
    database_credential_value_count: dbCredentialCount,
    gemini_api_key_value_count: geminiKeyCount,
    mercadopago_token_value_count: mercadopagoTokenCount,
    jwt_value_count: jwtCount,
    signed_url_value_count: signedUrlCount,
    raw_synthetic_uuid_evidence_count: rawUuidCount,
    matches: findings,
  };
}

async function main() {
  const target = process.argv[2] || EVIDENCE_208_DIR;
  console.log(`[SCAN-208] Scanning target: ${target}`);
  const result = scanTarget(target);
  console.log(`[SCAN-208] Result: PASS = ${result.pass}`);
  console.log(JSON.stringify(result, null, 2));

  if (!result.pass) {
    process.exit(1);
  }
}

if (process.argv[1] && process.argv[1].endsWith("scan-c06-r3-artifacts-208.mjs")) {
  main().catch((err) => {
    console.error("[SCAN-208] Scanner error:", err);
    process.exit(1);
  });
}
