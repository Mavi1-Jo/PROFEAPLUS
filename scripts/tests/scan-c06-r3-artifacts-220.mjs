import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const EVIDENCE_DIR = process.argv[2] || process.env.C06_R3_EVIDENCE_DIR || path.join(process.env.TEMP || "C:\\Users\\Jorge\\AppData\\Local\\Temp", "profea-c06-r3-220-final");
const WORKTREE_STAGING_DIR = process.argv[3] || path.join(process.env.TEMP || "C:\\Users\\Jorge\\AppData\\Local\\Temp", "profea-c06-r3-220-worktree-staging");

const TEXT_FILE_EXTENSIONS = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
  ".json", ".jsonl", ".md", ".txt", ".tsv", ".csv",
  ".yaml", ".yml", ".env", ".sql", ".html", ".css",
  ".scss", ".xml", ".toml", ""
]);

const SENSITIVE_KEYS = new Set([
  "password", "secret", "token", "access_token", "refresh_token",
  "authorization", "cookie", "private_key", "database_url", "service_role", "anon_key"
]);

const EMBEDDED_JSON_KEYS = new Set(["request_body", "payload", "body_json", "body"]);

export function sha256(str) {
  return crypto.createHash("sha256").update(str).digest("hex");
}

export function classifySecretFinding(lineContent, filePath) {
  const line = lineContent.trim();
  const lineHash = sha256(line);

  // 1. Forbidden .env check
  const fileName = path.basename(filePath);
  if (fileName.startsWith(".env") && fileName !== ".env.example") {
    return { rule_id: "FORBIDDEN_ENV_FILE", category: ".env prohibido", severity: "CRITICAL", lineHash };
  }

  // 2. JWT check
  if (/eyJ[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*/.test(line)) {
    return { rule_id: "JWT_SECRET", category: "JWT", severity: "HIGH", lineHash };
  }

  // 3. Connection Strings
  if (/(postgres|postgresql|mongodb|mysql|redis):\/\/[^:\s]+:[^@\s]+@[^\s]+/i.test(line) || /DATABASE_URL\s*=\s*['"]?[^\s"']+/i.test(line)) {
    return { rule_id: "DATABASE_URL_SECRET", category: "DATABASE_URL", severity: "CRITICAL", lineHash };
  }

  // 4. Supabase Service Role Key
  if (/SUPABASE_SERVICE_ROLE_KEY\s*=\s*['"]?eyJ[A-Za-z0-9-_=]+/i.test(line) || (/service_role/i.test(line) && /eyJ[A-Za-z0-9-_=]+/.test(line))) {
    return { rule_id: "SUPABASE_SERVICE_ROLE_KEY", category: "Service Role Key", severity: "CRITICAL", lineHash };
  }

  // 5. Supabase Anon Key
  if (/NEXT_PUBLIC_SUPABASE_ANON_KEY\s*=\s*['"]?eyJ[A-Za-z0-9-_=]+/i.test(line)) {
    return { rule_id: "SUPABASE_ANON_KEY", category: "Anon Key", severity: "HIGH", lineHash };
  }

  // 6. Google API Key
  if (/AIzaSy[A-Za-z0-9-_]{33}/.test(line)) {
    return { rule_id: "GOOGLE_API_KEY", category: "Google API Key", severity: "CRITICAL", lineHash };
  }

  // 7. Private Key PEM
  if (/-----BEGIN\s+(RSA|EC|PRIVATE)\s+KEY-----/i.test(line)) {
    return { rule_id: "PRIVATE_KEY_PEM", category: "Private Key PEM", severity: "CRITICAL", lineHash };
  }

  // 8. Authorization Header
  if (/authorization\s*:\s*['"]?(bearer|basic)\s+[A-Za-z0-9-_=.]+/i.test(line)) {
    return { rule_id: "AUTHORIZATION_HEADER", category: "Authorization Header", severity: "HIGH", lineHash };
  }

  // 9. Cookie Header
  if (/cookie\s*:\s*['"]?[^'"]+=\s*eyJ[A-Za-z0-9-_=]+/i.test(line)) {
    return { rule_id: "COOKIE_SECRET", category: "Cookie Header", severity: "HIGH", lineHash };
  }

  // 10. Raw Request Body / Embedded JSON Secret
  if (/(request_body|payload|body_json)\s*[:=]\s*['"]?\{.*"(password|token|secret)"/i.test(line)) {
    return { rule_id: "RAW_REQUEST_BODY_SECRET", category: "Raw Request Body", severity: "HIGH", lineHash };
  }

  // 11. Password or Access/Refresh Token assignment
  if (/(password|secret|access_token|refresh_token)\s*[:=]\s*['"]?[A-Za-z0-9-_!@#$%^&*()]{16,}['"]?/i.test(line)) {
    return { rule_id: "PASSWORD_OR_TOKEN_SECRET", category: "Password/Token Secret", severity: "HIGH", lineHash };
  }

  // 12. Signed URL
  if (/https?:\/\/[^\s]+\?X-Amz-Signature=[A-Za-z0-9]+/i.test(line) || /https?:\/\/[^\s]+\/storage\/v1\/object\/sign\/[^\s]+/i.test(line) || /https?:\/\/[^\s]+\?token=[A-Za-z0-9-_.]+/i.test(line)) {
    return { rule_id: "SIGNED_URL_SECRET", category: "Signed URL", severity: "MEDIUM", lineHash };
  }

  return null;
}

export function scanStructuredJsonValue(val, pathStr = "") {
  const findings = [];
  if (!val || typeof val !== "object") return findings;

  for (const [k, v] of Object.entries(val)) {
    const keyLower = k.toLowerCase();
    const currentPath = pathStr ? `${pathStr}.${k}` : k;

    if (SENSITIVE_KEYS.has(keyLower)) {
      if (typeof v === "string" && v.length > 0) {
        findings.push({
          rule_id: "STRUCTURED_SECRET_KEY",
          key: k,
          path: currentPath,
          severity: "HIGH",
          lineHash: sha256(currentPath),
        });
      }
    }

    if (EMBEDDED_JSON_KEYS.has(keyLower) && typeof v === "string") {
      try {
        const parsedNested = JSON.parse(v);
        findings.push(...scanStructuredJsonValue(parsedNested, currentPath));
      } catch {
        const classResult = classifySecretFinding(v, "embedded_json");
        if (classResult) {
          findings.push({
            rule_id: "EMBEDDED_STRING_SECRET",
            key: k,
            path: currentPath,
            severity: classResult.severity,
            lineHash: classResult.lineHash,
          });
        }
      }
    } else if (typeof v === "object" && v !== null) {
      findings.push(...scanStructuredJsonValue(v, currentPath));
    }
  }
  return findings;
}

export function scanTreeForSecrets(targetDir, options = {}) {
  const allowlist = options.allowlist || [];
  const findings = [];
  const exceptions = [];

  function isExactAllowed(relPath, ruleId, lineHash) {
    return allowlist.some((a) => a.relative_path === relPath && a.rule_id === ruleId && a.line_sha256 === lineHash);
  }

  function walkDir(dir) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const ent of entries) {
      const fullPath = path.join(dir, ent.name);
      if (ent.name === ".git" || ent.name === "node_modules" || ent.name === ".next") continue;

      if (ent.isDirectory()) {
        walkDir(fullPath);
      } else if (ent.isFile()) {
        const relPath = path.relative(targetDir, fullPath).replace(/\\/g, "/");
        const ext = path.extname(fullPath).toLowerCase();
        const isTextFile = TEXT_FILE_EXTENSIONS.has(ext);

        let content = "";
        if (isTextFile) {
          try {
            const rawBuffer = fs.readFileSync(fullPath);
            const decoder = new TextDecoder("utf-8", { fatal: true });
            content = decoder.decode(rawBuffer);
          } catch (err) {
            findings.push({
              relative_path: relPath,
              rule_id: "UNREADABLE_FILE",
              line_number: 0,
              line_sha256: sha256(String(err)),
              severity: "CRITICAL",
            });
            continue;
          }
        } else {
          try {
            const rawBuffer = fs.readFileSync(fullPath);
            content = rawBuffer.toString("latin1");
          } catch {
            continue;
          }
        }

        if (ext === ".json" || ext === ".jsonl") {
          const lines = content.split("\n").filter((l) => l.trim());
          lines.forEach((line, idx) => {
            const lineNum = idx + 1;
            try {
              const parsed = JSON.parse(line);
              const structFindings = scanStructuredJsonValue(parsed);
              for (const sf of structFindings) {
                const lineHash = sf.lineHash;
                if (isExactAllowed(relPath, sf.rule_id, lineHash)) {
                  exceptions.push({ relative_path: relPath, rule_id: sf.rule_id, line_number: lineNum, line_sha256: lineHash });
                } else {
                  findings.push({ relative_path: relPath, rule_id: sf.rule_id, line_number: lineNum, line_sha256: lineHash, severity: sf.severity });
                }
              }
            } catch {
              // Standard line scan if line is not JSON
            }
          });
        }

        const lines = content.split("\n");
        lines.forEach((line, idx) => {
          const lineNum = idx + 1;
          const classification = classifySecretFinding(line, fullPath);
          if (classification) {
            const lineHash = sha256(line.trim());
            if (isExactAllowed(relPath, classification.rule_id, lineHash)) {
              exceptions.push({
                relative_path: relPath,
                rule_id: classification.rule_id,
                line_number: lineNum,
                line_sha256: lineHash,
                reason: "Exact allowlist matched",
              });
            } else {
              findings.push({
                relative_path: relPath,
                rule_id: classification.rule_id,
                line_number: lineNum,
                line_sha256: lineHash,
                severity: classification.severity,
              });
            }
          }
        });
      }
    }
  }

  walkDir(targetDir);

  return {
    total_findings: findings.length,
    total_exceptions: exceptions.length,
    findings,
    exceptions,
    passed: findings.length === 0,
  };
}

// Section 11: Fixed validateInventoryAgainstTree accepting selfInventoryRelativePath
export function validateInventoryAgainstTree(treeDir, inventoryFilePath, selfInventoryRelativePath = "artifact-inventory-220.tsv") {
  if (!fs.existsSync(treeDir) || !fs.existsSync(inventoryFilePath)) {
    return { valid: false, reason: "Tree or inventory missing" };
  }

  const invContent = fs.readFileSync(inventoryFilePath, "utf8").trim();
  const invLines = invContent.split("\n").filter((l) => l.trim());
  const rows = invLines.slice(1).map((l) => l.split("\t"));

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
      const rel = path.relative(treeDir, full).replace(/\\/g, "/");
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) {
        // Section 11: Exclude ONLY selfInventoryRelativePath (worktree-manifest-220.tsv MUST be included!)
        if (rel === selfInventoryRelativePath) continue;
        const buf = fs.readFileSync(full);
        physicalMap.set(rel, { size: buf.length, sha: sha256(buf) });
      }
    }
  }
  walk(treeDir);

  let missingCount = 0;
  let sizeMismatchCount = 0;
  let hashMismatchCount = 0;
  let uninventoriedCount = 0;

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
    missingCount === 0 &&
    sizeMismatchCount === 0 &&
    hashMismatchCount === 0 &&
    uninventoriedCount === 0 &&
    duplicateCount === 0;

  return {
    valid,
    row_count: rows.length,
    physical_count: physicalMap.size,
    uninventoried_count: uninventoriedCount,
    missing_count: missingCount,
    size_mismatch_count: sizeMismatchCount,
    hash_mismatch_count: hashMismatchCount,
    duplicate_count: duplicateCount,
  };
}

async function main() {
  console.log(`[SCANNER-220] Scanning Evidence Staging: ${EVIDENCE_DIR}`);
  console.log(`[SCANNER-220] Scanning Worktree Staging: ${WORKTREE_STAGING_DIR}`);

  const evidenceScan = scanTreeForSecrets(EVIDENCE_DIR);
  const worktreeScan = scanTreeForSecrets(WORKTREE_STAGING_DIR);

  const totalFindings = evidenceScan.total_findings + worktreeScan.total_findings;
  const totalExceptions = evidenceScan.total_exceptions + worktreeScan.total_exceptions;
  const allFindings = [...evidenceScan.findings, ...worktreeScan.findings];
  const allExceptions = [...evidenceScan.exceptions, ...worktreeScan.exceptions];

  if (!fs.existsSync(EVIDENCE_DIR)) fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

  fs.writeFileSync(path.join(EVIDENCE_DIR, "secret-scan-220.json"), JSON.stringify({ total_findings: totalFindings, total_exceptions: totalExceptions, passed: totalFindings === 0 }, null, 2), "utf8");
  fs.writeFileSync(path.join(EVIDENCE_DIR, "scanner-findings-220.jsonl"), allFindings.map((f) => JSON.stringify(f)).join("\n") + (allFindings.length ? "\n" : ""), "utf8");
  fs.writeFileSync(path.join(EVIDENCE_DIR, "scanner-exceptions-220.json"), JSON.stringify(allExceptions, null, 2), "utf8");

  console.log(`[SCANNER-220] Findings: ${totalFindings}, Exceptions: ${totalExceptions}`);
  if (totalFindings > 0) {
    console.error("[SCANNER-220] Critical findings detected!");
    process.exit(1);
  } else {
    console.log("[SCANNER-220] Pre-packaging scanner PASSED cleanly.");
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  await main();
}
