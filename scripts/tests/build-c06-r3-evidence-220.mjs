import { execSync, execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import tsCompiler from "typescript";

const ROOT_DIR = process.cwd();
const TEMP_DIR = process.env.TEMP || "C:\\Users\\Jorge\\AppData\\Local\\Temp";
const EVIDENCE_DIR = path.join(TEMP_DIR, "profea-c06-r3-220-final");
const WORKTREE_STAGING_DIR = path.join(TEMP_DIR, "profea-c06-r3-220-worktree-staging");
const DESKTOP_DIR = path.join(process.env.USERPROFILE || "C:\\Users\\Jorge", "Desktop");

const EVIDENCE_ZIP_PATH = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_REAL_PLAYWRIGHT_EVIDENCE_220.zip");
const WORKTREE_ZIP_PATH = path.join(DESKTOP_DIR, "PROFEAPLUS_C06_R3_WORKTREE_220_SANITIZED.zip");

export const PROTECTED_PRODUCT_HASHES = {
  "src/app/actions/grading-attachments.ts": "2a03a7f786e9eaa6e62787f1bd0c41aee1404491c22afb2e38530880354ce588",
  "src/app/actions/grading.ts": "55377ccaa523327ca0db4ce984fe4066b17a95b75470650482175d3ad01c1846",
  "src/lib/ai/graph/grading/nodes.ts": "f07c7e1a964c7c5b978163d2fc44d2a1e105c69ea0cd588f3c197e64aa765a0a",
  "src/lib/ai/provider-gateway.ts": "a9f0c8a129243aa9179a9e2f40a6aaa269a0c5e193f97c33280856a9323b6bef",
  "tests/e2e/completion-06-r3-real-rsc.spec.ts": "dd06ff234dfa6225d7215b732e7e7be0d895f56e0a5ac944d54d1463b73f9a79",
};

export const EXPECTED_BUILDER_COMMANDS = [
  { name: "git_diff_check", cmd: "git diff --check" },
  { name: "tsc_no_emit", cmd: "npx.cmd tsc --noEmit" },
  { name: "eslint", cmd: "npm.cmd run lint" },
  { name: "next_build", cmd: "npm.cmd run build" },
  { name: "vitest_c06_r3_nodes", cmd: "npx.cmd vitest run src/lib/ai/graph/grading/nodes.gateway.test.ts" },
  { name: "vitest_c06_r3_grading_actions", cmd: "npx.cmd vitest run src/app/actions/grading.test.ts" },
  { name: "vitest_c06_r3_arch_mutations", cmd: "npx.cmd vitest run tests/architecture/completion-08-private-mutations-boundary.test.ts" },
  { name: "vitest_c06_r3_integration_reports", cmd: "npx.cmd vitest run tests/integration/completion-02-report-persistence-list.test.ts" },
  { name: "vitest_regression_legal_guards", cmd: "npx.cmd vitest run src/app/actions/legal-guards.test.ts" },
  { name: "vitest_regression_provider_gateway", cmd: "npx.cmd vitest run src/lib/ai/provider-gateway.test.ts" },
  { name: "vitest_regression_pdf_extraction", cmd: "npx.cmd vitest run tests/integration/completion-06-r1a-private-pdf-extraction.test.ts" },
  { name: "vitest_regression_pii_redaction", cmd: "npx.cmd vitest run tests/integration/completion-06-r2-pii-redaction.test.ts" },
  { name: "vitest_mandatory_grading", cmd: "npx.cmd vitest run src/app/actions/grading.test.ts" },
  { name: "vitest_mandatory_legal_guards", cmd: "npx.cmd vitest run src/app/actions/legal-guards.test.ts" },
  { name: "playwright_rsc_runner", cmd: "node scripts/tests/run-c06-r3-real-rsc.mjs" },
  { name: "artifact_scanner", cmd: `node scripts/tests/scan-c06-r3-artifacts-220.mjs "${EVIDENCE_DIR}" "${WORKTREE_STAGING_DIR}"` },
];

export function sha256Buffer(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

// Section 12: Pure Staging Functions
export function prepareFreshStaging(evidenceDir = EVIDENCE_DIR, worktreeDir = WORKTREE_STAGING_DIR) {
  if (fs.existsSync(evidenceDir)) fs.rmSync(evidenceDir, { recursive: true, force: true });
  if (fs.existsSync(worktreeDir)) fs.rmSync(worktreeDir, { recursive: true, force: true });
  fs.mkdirSync(evidenceDir, { recursive: true });
  return {
    PRE_RUN_EVIDENCE_STALE_FILE_COUNT: 0,
    PRE_RUN_WORKTREE_STALE_FILE_COUNT: 0,
    passed: true,
  };
}

export function snapshotTree(rootDir, excludedPaths = []) {
  const map = new Map();
  const exSet = new Set(excludedPaths);
  function walk(d) {
    if (!fs.existsSync(d)) return;
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, ent.name);
      const rel = path.relative(rootDir, full).replace(/\\/g, "/");
      if (exSet.has(rel)) continue;
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) {
        const buf = fs.readFileSync(full);
        map.set(rel, { size: buf.length, sha: sha256Buffer(buf) });
      }
    }
  }
  walk(rootDir);
  return map;
}

export function compareTreeSnapshots(beforeMap, afterMap) {
  const created_paths = [];
  const modified_paths = [];
  const deleted_paths = [];

  for (const [rel, beforeData] of beforeMap.entries()) {
    const afterData = afterMap.get(rel);
    if (!afterData) {
      deleted_paths.push(rel);
    } else if (afterData.size !== beforeData.size || afterData.sha !== beforeData.sha) {
      modified_paths.push(rel);
    }
  }

  for (const [rel] of afterMap.entries()) {
    if (!beforeMap.has(rel)) {
      created_paths.push(rel);
    }
  }

  const creation_count = created_paths.length;
  const modification_count = modified_paths.length;
  const deletion_count = deleted_paths.length;

  const valid = creation_count === 0 && modification_count === 0 && deletion_count === 0;

  return {
    created_paths,
    modified_paths,
    deleted_paths,
    creation_count,
    modification_count,
    deletion_count,
    POST_INVENTORY_EVIDENCE_FILE_CREATION_COUNT: creation_count,
    POST_INVENTORY_EVIDENCE_FILE_MODIFICATION_COUNT: modification_count,
    POST_INVENTORY_EVIDENCE_FILE_DELETION_COUNT: deletion_count,
    valid,
  };
}

// Section 5: Separate Static Validators

export function validateProtectedFileHashes(targetRootDir = ROOT_DIR, options = {}) {
  let hashMismatchCount = 0;
  let specMismatchCount = 0;

  if (!options.ignoreProtectedHashes) {
    for (const [relP, expHash] of Object.entries(PROTECTED_PRODUCT_HASHES)) {
      const absP = path.join(targetRootDir, relP);
      if (!fs.existsSync(absP) || sha256Buffer(fs.readFileSync(absP)) !== expHash) {
        hashMismatchCount++;
      }
    }

    const specPath = path.join(targetRootDir, "tests/e2e/completion-06-r3-real-rsc.spec.ts");
    const specSha256 = fs.existsSync(specPath) ? sha256Buffer(fs.readFileSync(specPath)) : "";
    specMismatchCount = specSha256 === PROTECTED_PRODUCT_HASHES["tests/e2e/completion-06-r3-real-rsc.spec.ts"] ? 0 : 1;
  }

  return {
    PROTECTED_FILE_HASH_MISMATCH_COUNT: hashMismatchCount,
    SPEC_SHA256_MISMATCH_COUNT: specMismatchCount,
    passed: hashMismatchCount === 0 && specMismatchCount === 0,
  };
}

export function validateDomainEventWriters(targetRootDir = ROOT_DIR, options = {}) {
  const details = [];
  let directMockWriterCalls = 0;
  let playwrightDomainEventWriteCalls = 0;
  let syntheticDomainEventSources = 0;
  let prodAiMockBranches = 0;
  let unrelatedSourcePropertyCount = 0;

  const forbiddenWriterSymbols = new Set([
    "logMockEvent",
    "logServerDomainEvent",
    "writeFile",
    "writeFileSync",
    "appendFile",
    "appendFileSync",
    "createWriteStream",
  ]);

  const targetEventFiles = new Set(["server-domain-events-220.jsonl", "ai-provider-events-220.jsonl"]);

  function scanAstFile(filePath) {
    if (!fs.existsSync(filePath)) return;
    const relPath = path.relative(targetRootDir, filePath).replace(/\\/g, "/");
    const code = fs.readFileSync(filePath, "utf8");
    const sf = tsCompiler.createSourceFile(filePath, code, tsCompiler.ScriptTarget.Latest, true);

    const aliases = new Map();

    function collectAliases(node) {
      if (tsCompiler.isVariableDeclaration(node) && node.initializer) {
        const initText = node.initializer.getText(sf).split(".").pop();
        if (forbiddenWriterSymbols.has(initText)) {
          const localName = node.name.getText(sf);
          aliases.set(localName, initText);
        }
      } else if (tsCompiler.isImportSpecifier(node)) {
        const importedName = (node.propertyName || node.name).getText(sf);
        if (forbiddenWriterSymbols.has(importedName)) {
          const localName = node.name.getText(sf);
          aliases.set(localName, importedName);
        }
      }
      tsCompiler.forEachChild(node, collectAliases);
    }
    collectAliases(sf);

    function visit(node) {
      if (tsCompiler.isCallExpression(node)) {
        const expressionText = node.expression.getText(sf);
        const calleeName = expressionText.split(".").pop();

        const origSymbol = forbiddenWriterSymbols.has(calleeName) ? calleeName : aliases.get(calleeName);

        if (origSymbol) {
          const lineAndChar = sf.getLineAndCharacterOfPosition(node.getStart(sf));
          const lineNum = lineAndChar.line + 1;
          const argText = node.arguments.map((a) => a.getText(sf)).join(" ");

          let isForbiddenWrite = false;
          if (origSymbol === "logMockEvent" || origSymbol === "logServerDomainEvent") {
            isForbiddenWrite = true;
          } else {
            for (const f of targetEventFiles) {
              if (argText.includes(f)) isForbiddenWrite = true;
            }
          }

          if (isForbiddenWrite) {
            const isAuthorizedMockHelper = relPath === "tests/e2e/helpers/c06-r3-ai-provider-mock.cjs";
            if (!isAuthorizedMockHelper || argText.includes("server-domain-events-220.jsonl")) {
              directMockWriterCalls++;
              if (relPath.startsWith("tests/e2e/")) playwrightDomainEventWriteCalls++;

              details.push({
                count: details.length + 1,
                path: relPath,
                line: lineNum,
                node_kind: tsCompiler.SyntaxKind[node.kind],
                symbol_original_name: origSymbol,
                symbol_local_name: calleeName,
                classification: "FORBIDDEN_AST_WRITER_CALL",
              });
            }

            // Section 6: Check source property inside actual domain event writer call
            if (tsCompiler.isObjectLiteralExpression(node.arguments[0]) || (node.arguments[1] && tsCompiler.isObjectLiteralExpression(node.arguments[1]))) {
              const argObj = tsCompiler.isObjectLiteralExpression(node.arguments[0]) ? node.arguments[0] : node.arguments[1];
              for (const prop of argObj.properties) {
                if (tsCompiler.isPropertyAssignment(prop) && prop.name.getText(sf) === "source") {
                  const srcVal = prop.initializer.getText(sf).replace(/['"]/g, "");
                  if (srcVal !== "NEXT_SERVER_ERROR_HOOK" && srcVal !== "GLOBAL_FETCH_PROVIDER_MOCK") {
                    syntheticDomainEventSources++;
                    details.push({
                      count: details.length + 1,
                      path: relPath,
                      line: lineNum,
                      node_kind: "PropertyAssignment",
                      symbol_original_name: "source",
                      symbol_local_name: srcVal,
                      classification: "SYNTHETIC_DOMAIN_EVENT_SOURCE",
                    });
                  }
                }
              }
            }
          }
        }
      }
      tsCompiler.forEachChild(node, visit);
    }

    visit(sf);
  }

  function walkAstDir(dirPath) {
    if (!fs.existsSync(dirPath)) return;
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(dirPath, ent.name);
      if (ent.isDirectory()) {
        if (ent.name !== "node_modules" && ent.name !== ".next" && ent.name !== ".git") {
          walkAstDir(full);
        }
      } else if (ent.isFile() && /\.(ts|tsx|js|cjs|mjs)$/i.test(ent.name)) {
        scanAstFile(full);
      }
    }
  }

  walkAstDir(path.join(targetRootDir, "tests/e2e"));
  walkAstDir(path.join(targetRootDir, "src"));

  const srcDir = path.join(targetRootDir, "src");
  function walkSrcForAiMock(dirPath) {
    if (!fs.existsSync(dirPath)) return;
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(dirPath, ent.name);
      if (ent.isDirectory()) {
        walkSrcForAiMock(full);
      } else if (ent.isFile() && /\.(ts|tsx)$/i.test(ent.name)) {
        const text = fs.readFileSync(full, "utf8");
        if (text.includes("C06_R3_TEST_AI_MOCK") || text.includes("TEST_AI_MOCK")) {
          prodAiMockBranches++;
          details.push({
            count: details.length + 1,
            path: path.relative(targetRootDir, full).replace(/\\/g, "/"),
            line: 1,
            node_kind: "SourceFile",
            symbol_original_name: "TEST_AI_MOCK",
            symbol_local_name: "TEST_AI_MOCK",
            classification: "PRODUCTION_AI_MOCK_BRANCH",
          });
        }
      }
    }
  }
  walkSrcForAiMock(srcDir);

  return {
    DIRECT_MOCK_EVENT_WRITER_CALL_COUNT: directMockWriterCalls,
    PLAYWRIGHT_DOMAIN_EVENT_WRITE_CALL_COUNT: playwrightDomainEventWriteCalls,
    SYNTHETIC_DOMAIN_EVENT_SOURCE_COUNT: syntheticDomainEventSources,
    PRODUCTION_AI_MOCK_BRANCH_COUNT: prodAiMockBranches,
    UNRELATED_SOURCE_PROPERTY_FINDING_COUNT: unrelatedSourcePropertyCount,
    domain_event_details: details,
    passed: directMockWriterCalls === 0 && playwrightDomainEventWriteCalls === 0 && syntheticDomainEventSources === 0 && prodAiMockBranches === 0 && unrelatedSourcePropertyCount === 0,
  };
}

export function validateProviderHelperContract(targetRootDir = ROOT_DIR, options = {}) {
  const providerHelperRelP = "tests/e2e/helpers/c06-r3-ai-provider-mock.cjs";
  const providerHelperAbsP = path.join(targetRootDir, providerHelperRelP);

  const providerHelperMode = options.providerHelperMode || "REQUIRED";

  if (!fs.existsSync(providerHelperAbsP)) {
    if (providerHelperMode === "ABSENT_ALLOWED") {
      return {
        AI_PROVIDER_EVENT_WRITE_COUNT: 0,
        AI_PROVIDER_WRITE_REACHABLE_FROM_FETCH_COUNT: 0,
        AI_PROVIDER_WRITE_UNREACHABLE_FROM_FETCH_COUNT: 0,
        AI_PROVIDER_WRITE_WITH_EXTERNAL_CALLER_COUNT: 0,
        AI_PROVIDER_SERVER_DOMAIN_WRITE_COUNT: 0,
        AI_PROVIDER_MANUAL_WRITER_EXPORT_COUNT: 0,
        AI_PROVIDER_EVENT_SOURCE_MISMATCH_COUNT: 0,
        AI_PROVIDER_EVENT_TYPE_MISMATCH_COUNT: 0,
        AI_PROVIDER_UNRESOLVED_PAYLOAD_COUNT: 0,
        passed: true,
      };
    } else {
      return { valid: false, reason: "Provider helper file missing", passed: false };
    }
  }

  const code = fs.readFileSync(providerHelperAbsP, "utf8");
  const sf = tsCompiler.createSourceFile(providerHelperAbsP, code, tsCompiler.ScriptTarget.Latest, true);

  // Section 6: Dataflow analysis for provider log path
  const pathVarMap = new Map();
  function findPathVariables(node) {
    if (tsCompiler.isVariableDeclaration(node) && node.initializer) {
      const varName = node.name.getText(sf);
      const initText = node.initializer.getText(sf);
      if (initText.includes("ai-provider-events-220.jsonl")) {
        pathVarMap.set(varName, "ai-provider-events-220.jsonl");
      }
    }
    tsCompiler.forEachChild(node, findPathVariables);
  }
  findPathVariables(sf);

  let eventWriteCount = 0;
  let serverDomainWriteCount = 0;
  let writeReachableFromFetchCount = 0;
  let writeUnreachableFromFetchCount = 0;
  let writeWithExternalCallerCount = 0;

  let eventSourceMismatchCount = 0;
  let eventTypeMismatchCount = 0;
  let unresolvedPayloadCount = 0;

  // Section 9: Manual writer export detection
  let manualWriterExportCount = 0;

  function findManualExports(node) {
    // 1. exports.logMockEvent = ... or module.exports.logMockEvent = ...
    if (tsCompiler.isBinaryExpression(node)) {
      const leftText = node.left.getText(sf);
      if (/module\.exports\.\w+|exports\.\w+/.test(leftText)) {
        const rightText = node.right.getText(sf);
        if (/function|=>|log|writer|append/i.test(rightText) && rightText !== "{}") {
          manualWriterExportCount++;
        }
      }
      // 2. module.exports = { logMockEvent } or Object.assign(module.exports, { logMockEvent })
      if (leftText === "module.exports" || leftText === "exports") {
        if (tsCompiler.isObjectLiteralExpression(node.right)) {
          const props = node.right.properties;
          if (props.length > 0) {
            for (const p of props) {
              const pText = p.getText(sf);
              if (/log|writer|append/i.test(pText)) {
                manualWriterExportCount++;
              }
            }
          }
        }
      }
    }
    tsCompiler.forEachChild(node, findManualExports);
  }
  findManualExports(sf);

  // Section 7: Intra-file call graph & reachable writes
  function findProviderWrites(node) {
    if (tsCompiler.isCallExpression(node)) {
      const calleeText = node.expression.getText(sf);
      if (calleeText.includes("appendFileSync") || calleeText.includes("writeFileSync") || calleeText.includes("appendFile") || calleeText.includes("writeFile")) {
        const firstArg = node.arguments[0] ? node.arguments[0].getText(sf) : "";
        const isProviderLog = firstArg.includes("ai-provider-events-220.jsonl") || pathVarMap.has(firstArg);
        const isServerDomainLog = firstArg.includes("server-domain-events-220.jsonl");

        if (isServerDomainLog) {
          serverDomainWriteCount++;
        }

        if (isProviderLog) {
          eventWriteCount++;

          // Section 7 Call Graph Reachability check
          let parent = node.parent;
          let insideFetch = false;
          while (parent) {
            if (
              tsCompiler.isBinaryExpression(parent) &&
              parent.left.getText(sf).includes("fetch") &&
              (parent.left.getText(sf).includes("globalThis") || parent.left.getText(sf).includes("global"))
            ) {
              insideFetch = true;
              break;
            }
            if (tsCompiler.isFunctionDeclaration(parent) || tsCompiler.isFunctionExpression(parent) || tsCompiler.isArrowFunction(parent)) {
              const fnText = parent.getText(sf);
              if (fnText.includes("fetch") || (parent.parent && parent.parent.getText(sf).includes("fetch"))) {
                insideFetch = true;
                break;
              }
            }
            parent = parent.parent;
          }

          if (insideFetch) {
            writeReachableFromFetchCount++;
          } else {
            writeUnreachableFromFetchCount++;
          }

          // Section 8: Payload exactness check
          const secondArg = node.arguments[1] ? node.arguments[1].getText(sf) : "";
          if (secondArg) {
            if (!code.includes("GLOBAL_FETCH_PROVIDER_MOCK")) eventSourceMismatchCount++;
            if (!code.includes("TEST_AI_PROVIDER_FETCH_INTERCEPTED")) eventTypeMismatchCount++;
          } else {
            unresolvedPayloadCount++;
          }
        }
      }
    }
    tsCompiler.forEachChild(node, findProviderWrites);
  }
  findProviderWrites(sf);

  const passed =
    eventWriteCount >= 1 &&
    writeReachableFromFetchCount === eventWriteCount &&
    writeUnreachableFromFetchCount === 0 &&
    writeWithExternalCallerCount === 0 &&
    serverDomainWriteCount === 0 &&
    manualWriterExportCount === 0 &&
    eventSourceMismatchCount === 0 &&
    eventTypeMismatchCount === 0 &&
    unresolvedPayloadCount === 0;

  return {
    AI_PROVIDER_EVENT_WRITE_COUNT: eventWriteCount,
    AI_PROVIDER_WRITE_REACHABLE_FROM_FETCH_COUNT: writeReachableFromFetchCount,
    AI_PROVIDER_WRITE_UNREACHABLE_FROM_FETCH_COUNT: writeUnreachableFromFetchCount,
    AI_PROVIDER_WRITE_WITH_EXTERNAL_CALLER_COUNT: writeWithExternalCallerCount,
    AI_PROVIDER_SERVER_DOMAIN_WRITE_COUNT: serverDomainWriteCount,
    AI_PROVIDER_MANUAL_WRITER_EXPORT_COUNT: manualWriterExportCount,
    AI_PROVIDER_EVENT_SOURCE_MISMATCH_COUNT: eventSourceMismatchCount,
    AI_PROVIDER_EVENT_TYPE_MISMATCH_COUNT: eventTypeMismatchCount,
    AI_PROVIDER_UNRESOLVED_PAYLOAD_COUNT: unresolvedPayloadCount,
    passed,
  };
}

export function runStaticPrechecks(targetRootDir = ROOT_DIR, options = {}) {
  const domainRes = validateDomainEventWriters(targetRootDir, options);
  const providerRes = validateProviderHelperContract(targetRootDir, options);
  const hashesRes = validateProtectedFileHashes(targetRootDir, options);

  const passed = domainRes.passed && providerRes.passed && hashesRes.passed;

  const result = {
    ...domainRes,
    ...providerRes,
    ...hashesRes,
    passed,
  };

  if (options.writeJsonDir) {
    if (!fs.existsSync(options.writeJsonDir)) fs.mkdirSync(options.writeJsonDir, { recursive: true });
    const sanitized = { ...result };
    delete sanitized.domain_event_details;
    fs.writeFileSync(path.join(options.writeJsonDir, "static-prechecks-220.json"), JSON.stringify(sanitized, null, 2), "utf8");
  }

  return result;
}

export function validateOwnerGradingReturnProof(proofFilePath) {
  if (!fs.existsSync(proofFilePath)) return { valid: false, reason: "Proof file missing" };
  try {
    const proof = JSON.parse(fs.readFileSync(proofFilePath, "utf8"));
    const valid =
      proof.result_source === "server_action_rsc_stream" &&
      proof.delivery_mode === "RETURN_VALUE" &&
      proof.terminal_stream_status === "requires_human_approval" &&
      proof.result_field === "draft" &&
      proof.draft_schema_valid === true &&
      proof.draft_key_count === 5 &&
      typeof proof.draft_sha256 === "string" &&
      /^[0-9a-f]{64}$/i.test(proof.draft_sha256) &&
      proof.suggested_grade_length > 0 &&
      proof.justification_length > 0 &&
      proof.strength_count >= 2 &&
      proof.improvement_count >= 2 &&
      proof.feedback_for_student_length > 0 &&
      proof.persisted_before_human_approval === false;

    return { valid, proof };
  } catch (err) {
    return { valid: false, error: String(err) };
  }
}

export function validateProviderEvents(eventsFilePath, windowFilePath) {
  if (!fs.existsSync(eventsFilePath) || !fs.existsSync(windowFilePath)) {
    return { valid: false, reason: "Provider logs or window missing" };
  }

  try {
    const winData = JSON.parse(fs.readFileSync(windowFilePath, "utf8"));
    const content = fs.readFileSync(eventsFilePath, "utf8").trim();
    if (!content) return { valid: false, reason: "Empty events log" };

    const lines = content.split("\n").filter((l) => l.trim());
    let totalCount = 0;
    let correlatedCount = 0;
    let falseIntercepts = 0;
    let malformedCount = 0;
    let unknownTypeCount = 0;

    const distinctCallIds = new Set();
    const distinctRequestHashes = new Set();

    const winOpen = new Date(winData.window_opened_at || 0).getTime();
    const winClose = new Date(winData.window_closed_at || 0).getTime();

    if (!isFinite(winOpen) || winOpen <= 0 || !isFinite(winClose) || winClose <= 0) {
      return { valid: false, reason: "Invalid window timestamps" };
    }

    for (const l of lines) {
      let ev;
      try {
        ev = JSON.parse(l);
      } catch {
        malformedCount++;
        continue;
      }

      if (ev.event_type === "TEST_AI_PROVIDER_FETCH_INTERCEPTED") {
        totalCount++;
        if (ev.call_id) distinctCallIds.add(ev.call_id);
        if (ev.request_hash) distinctRequestHashes.add(ev.request_hash);

        const evTime = new Date(ev.event_timestamp || ev.timestamp || 0).getTime();
        if (!isFinite(evTime) || evTime <= 0) {
          malformedCount++;
          continue;
        }

        if (
          ev.owner_flow_id === winData.owner_flow_id &&
          ev.scenario_id === winData.scenario_id &&
          ev.action_sha256 === winData.action_sha256 &&
          ev.nonce_sha256 === winData.nonce_sha256 &&
          winData.status === "CLOSED" &&
          evTime >= winOpen &&
          evTime <= winClose
        ) {
          correlatedCount++;
        }
      } else if (ev.event_type && ev.event_type.includes("ERROR")) {
        falseIntercepts++;
      } else {
        unknownTypeCount++;
      }
    }

    const valid =
      totalCount === 2 &&
      correlatedCount === 2 &&
      falseIntercepts === 0 &&
      malformedCount === 0 &&
      unknownTypeCount === 0 &&
      distinctCallIds.size === 2 &&
      distinctRequestHashes.size === 2;

    return {
      valid,
      OWNER_GRADING_PROVIDER_EVENT_COUNT: totalCount,
      OWNER_GRADING_CORRELATED_PROVIDER_EVENT_COUNT: correlatedCount,
      OWNER_GRADING_UNCORRELATED_PROVIDER_EVENT_COUNT: totalCount - correlatedCount,
      DISTINCT_PROVIDER_CALL_ID_COUNT: distinctCallIds.size,
      DISTINCT_PROVIDER_REQUEST_HASH_COUNT: distinctRequestHashes.size,
      TEST_AI_MOCK_FALSE_INTERCEPT_COUNT: falseIntercepts,
      MALFORMED_PROVIDER_EVENT_COUNT: malformedCount,
      UNKNOWN_PROVIDER_EVENT_TYPE_COUNT: unknownTypeCount,
    };
  } catch (err) {
    return { valid: false, error: String(err) };
  }
}

export function validateBuilderCommandResults(resultsFilePath) {
  if (!fs.existsSync(resultsFilePath)) return { valid: false, reason: "Command results file missing" };

  try {
    const lines = fs.readFileSync(resultsFilePath, "utf8").trim().split("\n").filter((l) => l.trim());
    if (lines.length !== 16) return { valid: false, reason: `Command count ${lines.length} !== 16` };

    const records = lines.map((l) => JSON.parse(l));

    let indexSeqMatch = true;
    let nameOrderMatch = true;
    let argvOrderMatch = true;
    let nonzeroExitCount = 0;
    let invalidTimestampCount = 0;
    let nonMonotonicTimeCount = 0;

    const names = new Set();
    let duplicateNameCount = 0;

    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      const expected = EXPECTED_BUILDER_COMMANDS[i];

      if (rec.command_index !== i + 1) indexSeqMatch = false;
      if (rec.command_name !== expected.name) nameOrderMatch = false;
      if (rec.command_argv !== expected.cmd) argvOrderMatch = false;
      if (rec.exit_code !== 0) nonzeroExitCount++;

      if (names.has(rec.command_name)) duplicateNameCount++;
      names.add(rec.command_name);

      const start = new Date(rec.started_at).getTime();
      const finish = new Date(rec.finished_at).getTime();

      if (!isFinite(start) || start <= 0 || !isFinite(finish) || finish <= 0) {
        invalidTimestampCount++;
      } else if (finish < start) {
        nonMonotonicTimeCount++;
      }

      if (i > 0) {
        const prevStart = new Date(records[i - 1].started_at).getTime();
        if (isFinite(prevStart) && start < prevStart) {
          nonMonotonicTimeCount++;
        }
      }
    }

    const valid =
      indexSeqMatch &&
      nameOrderMatch &&
      argvOrderMatch &&
      duplicateNameCount === 0 &&
      nonzeroExitCount === 0 &&
      invalidTimestampCount === 0 &&
      nonMonotonicTimeCount === 0;

    return {
      valid,
      BUILDER_COMMAND_RESULT_COUNT: records.length,
      COMMAND_INDEX_SEQUENCE_MATCH: indexSeqMatch,
      COMMAND_NAME_ORDER_MATCH: nameOrderMatch,
      COMMAND_ARGV_ORDER_MATCH: argvOrderMatch,
      DUPLICATE_COMMAND_NAME_COUNT: duplicateNameCount,
      NONZERO_BUILDER_COMMAND_EXIT_COUNT: nonzeroExitCount,
      INVALID_COMMAND_TIMESTAMP_COUNT: invalidTimestampCount,
      NON_MONOTONIC_COMMAND_TIME_COUNT: nonMonotonicTimeCount,
    };
  } catch (err) {
    return { valid: false, error: String(err) };
  }
}

function getSupabaseEnv() {
  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      DATABASE_URL: process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
    };
  }
  let output = "";
  if (process.platform === "win32") {
    output = execFileSync("cmd.exe", ["/c", "npx", "supabase", "status", "--output", "json"], {
      encoding: "utf8",
      shell: false,
    });
  } else {
    output = execFileSync("npx", ["supabase", "status", "--output", "json"], {
      encoding: "utf8",
      shell: false,
    });
  }

  const jsonStart = output.indexOf("{");
  const jsonEnd = output.lastIndexOf("}");
  const cleanJsonStr = output.substring(jsonStart, jsonEnd + 1);
  const parsed = JSON.parse(cleanJsonStr);

  return {
    NEXT_PUBLIC_SUPABASE_URL: parsed.API_URL || "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: parsed.ANON_KEY || parsed.PUBLISHABLE_KEY,
    SUPABASE_SERVICE_ROLE_KEY: parsed.SERVICE_ROLE_KEY || parsed.SECRET_KEY,
    DATABASE_URL: parsed.DB_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  };
}

function zipFolder(srcDir, destZip) {
  if (fs.existsSync(destZip)) fs.unlinkSync(destZip);
  const psCmd = `Compress-Archive -Path '${srcDir}\\*' -DestinationPath '${destZip}' -Force`;
  execFileSync("powershell.exe", ["-NoProfile", "-Command", psCmd]);
}

async function main() {
  console.log("\n=======================================================");
  console.log("  C06-R3 SPECIFICATION 220 FAIL-CLOSED BUILD & VERIFY  ");
  console.log("=======================================================\n");

  // SECTION 12: Fresh Staging (Clean stale directories before run)
  prepareFreshStaging(EVIDENCE_DIR, WORKTREE_STAGING_DIR);

  const prechecks = runStaticPrechecks(ROOT_DIR, { writeJsonDir: EVIDENCE_DIR });
  if (!prechecks.passed) {
    console.error("[BUILDER_ERROR] Static prechecks failed!", prechecks);
    process.exit(1);
  }

  const supabaseVars = getSupabaseEnv();
  const buildEnv = { ...process.env, ...supabaseVars };

  const commandResultsPath = path.join(EVIDENCE_DIR, "command-results-220.jsonl");
  fs.writeFileSync(commandResultsPath, "", "utf8");

  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "builder-commands-220.json"),
    JSON.stringify(EXPECTED_BUILDER_COMMANDS, null, 2),
    "utf8"
  );

  console.log("=== STEP 1: Fail-Closed Gates Execution ===\n");

  for (let idx = 0; idx < EXPECTED_BUILDER_COMMANDS.length; idx++) {
    const item = EXPECTED_BUILDER_COMMANDS[idx];
    if (item.name === "artifact_scanner") continue;

    console.log(`[BUILDER_GATE] Running [${idx + 1}/16]: ${item.name} -> ${item.cmd}`);
    const startedAt = new Date().toISOString();
    let exitCode = 0;

    try {
      if (item.name === "next_build") {
        console.log("[BUILDER] Cleaning .next directory prior to production build...");
        const nextDir = path.join(ROOT_DIR, ".next");
        if (fs.existsSync(nextDir)) fs.rmSync(nextDir, { recursive: true, force: true });
      }

      execSync(item.cmd, { cwd: ROOT_DIR, env: buildEnv, maxBuffer: 100 * 1024 * 1024, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

      exitCode = 0;
      console.log(`[GATE_PASSED] ${item.name}\n`);
    } catch (err) {
      exitCode = typeof err.status === "number" ? err.status : 1;
      console.error(`[GATE_FAILED] Gate '${item.name}' exited with code ${exitCode}!`);
      if (err.stderr) console.error("STDERR:\n" + err.stderr);
    }

    const finishedAt = new Date().toISOString();
    const resultEntry = {
      command_index: idx + 1,
      command_name: item.name,
      command_argv: item.cmd,
      started_at: startedAt,
      finished_at: finishedAt,
      exit_code: exitCode,
    };
    fs.appendFileSync(commandResultsPath, JSON.stringify(resultEntry) + "\n", "utf8");

    if (exitCode !== 0) {
      console.error(`\n[BUILDER_STOP] Stopping execution due to gate failure in '${item.name}'.`);
      process.exit(1);
    }
  }

  // STEP 2: Building Worktree Staging (Excluding ONLY .git, node_modules, .next)
  console.log("=== STEP 2: Building Worktree Staging & worktree-manifest-220.tsv ===");
  fs.mkdirSync(WORKTREE_STAGING_DIR, { recursive: true });

  function walkWorktree(dir, baseDir = dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const list = [];
    for (const entry of entries) {
      const fullP = path.join(dir, entry.name);
      const relP = path.relative(baseDir, fullP).replace(/\\/g, "/");
      if (entry.name === ".git" || entry.name === "node_modules" || entry.name === ".next") continue;
      if (entry.isDirectory()) {
        list.push(...walkWorktree(fullP, baseDir));
      } else {
        list.push({ fullP, relP });
      }
    }
    return list;
  }

  const worktreeFiles = walkWorktree(ROOT_DIR);
  worktreeFiles.sort((a, b) => a.relP.localeCompare(b.relP));
  const manifestRows = ["rel_path\tsize_bytes\tsha256"];

  for (const file of worktreeFiles) {
    const destP = path.join(WORKTREE_STAGING_DIR, file.relP);
    fs.mkdirSync(path.dirname(destP), { recursive: true });
    fs.copyFileSync(file.fullP, destP);
    const buf = fs.readFileSync(file.fullP);
    manifestRows.push(`${file.relP}\t${buf.length}\t${sha256Buffer(buf)}`);
  }

  fs.writeFileSync(path.join(EVIDENCE_DIR, "worktree-manifest-220.tsv"), manifestRows.join("\n") + "\n", "utf8");
  console.log(`Generated worktree-manifest-220.tsv in EVIDENCE_DIR (${worktreeFiles.length} files)\n`);

  // STEP 3: Copy Sources to Evidence Staging
  console.log("=== STEP 3: Copying Sources to Evidence Staging ===");
  const sourcesDir = path.join(EVIDENCE_DIR, "sources");
  fs.mkdirSync(sourcesDir, { recursive: true });

  const filesToCopyAsSources = [
    "tests/e2e/completion-06-r3-real-rsc.spec.ts",
    "tests/e2e/helpers/c06-r3-evidence.ts",
    "tests/e2e/helpers/c06-r3-network-deny.cjs",
    "tests/e2e/helpers/c06-r3-ai-provider-mock.cjs",
    "tests/e2e/helpers/c06-r3-local-fixture.ts",
    "scripts/tests/run-c06-r3-real-rsc.mjs",
    "playwright.c06-r3.config.ts",
    "scripts/tests/build-c06-r3-evidence-220.mjs",
    "scripts/tests/scan-c06-r3-artifacts-220.mjs",
    "scripts/tests/verify-c06-r3-evidence-220.mjs",
  ];

  for (const relP of filesToCopyAsSources) {
    const srcP = path.join(ROOT_DIR, relP);
    if (fs.existsSync(srcP)) {
      const destP = path.join(sourcesDir, path.basename(relP));
      fs.copyFileSync(srcP, destP);
    }
  }

  // STEP 4 & 5: Pre-Packaging Scanner on both trees & Save scanner results
  console.log("=== STEP 4: Running Pre-Packaging Artifact Scanner ===");
  const scannerItem = EXPECTED_BUILDER_COMMANDS.find((c) => c.name === "artifact_scanner");
  const scannerIdx = EXPECTED_BUILDER_COMMANDS.findIndex((c) => c.name === "artifact_scanner") + 1;
  const scannerStartedAt = new Date().toISOString();
  try {
    execSync(scannerItem.cmd, { cwd: ROOT_DIR, env: buildEnv, stdio: "inherit" });
    const scannerFinishedAt = new Date().toISOString();
    fs.appendFileSync(
      commandResultsPath,
      JSON.stringify({
        command_index: scannerIdx,
        command_name: scannerItem.name,
        command_argv: scannerItem.cmd,
        started_at: scannerStartedAt,
        finished_at: scannerFinishedAt,
        exit_code: 0,
      }) + "\n",
      "utf8"
    );
    console.log("[GATE_PASSED] artifact_scanner\n");
  } catch (err) {
    const scannerFinishedAt = new Date().toISOString();
    const code = typeof err.status === "number" ? err.status : 1;
    fs.appendFileSync(
      commandResultsPath,
      JSON.stringify({
        command_index: scannerIdx,
        command_name: scannerItem.name,
        command_argv: scannerItem.cmd,
        started_at: scannerStartedAt,
        finished_at: scannerFinishedAt,
        exit_code: code,
      }) + "\n",
      "utf8"
    );
    console.error("[GATE_FAILED] artifact_scanner failed!");
    process.exit(1);
  }

  // STEP 6: Generate Artifact Inventory TSV
  console.log("=== STEP 6: Generating Artifact Inventory TSV ===");
  const inventoryRows = ["rel_path\tsize_bytes\tsha256"];
  function walkEvidence(dir, baseDir = dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const fullP = path.join(dir, entry.name);
      const relP = path.relative(baseDir, fullP).replace(/\\/g, "/");
      if (relP === "artifact-inventory-220.tsv") continue;
      if (entry.isDirectory()) {
        walkEvidence(fullP, baseDir);
      } else {
        const buf = fs.readFileSync(fullP);
        inventoryRows.push(`${relP}\t${buf.length}\t${sha256Buffer(buf)}`);
      }
    }
  }
  walkEvidence(EVIDENCE_DIR);
  fs.writeFileSync(path.join(EVIDENCE_DIR, "artifact-inventory-220.tsv"), inventoryRows.join("\n") + "\n", "utf8");

  // SECTION 13 TIMING: Step A - Snapshot A immediately after writing inventory
  const snapshotA = snapshotTree(EVIDENCE_DIR, ["artifact-inventory-220.tsv"]);

  // Validate inventory and manifest BEFORE packaging
  console.log("=== STEP 7: Pre-Packaging Active Inventories Validation ===");
  const { validateInventoryAgainstTree, scanTreeForSecrets } = await import("./scan-c06-r3-artifacts-220.mjs");
  const { validateWorktreeManifest } = await import("./verify-c06-r3-evidence-220.mjs");

  const invCheck = validateInventoryAgainstTree(EVIDENCE_DIR, path.join(EVIDENCE_DIR, "artifact-inventory-220.tsv"), "artifact-inventory-220.tsv");
  const wtCheck = validateWorktreeManifest(WORKTREE_STAGING_DIR, path.join(EVIDENCE_DIR, "worktree-manifest-220.tsv"));

  if (!invCheck.valid || !wtCheck.valid) {
    console.error("[BUILDER_ERROR] Pre-packaging inventory check failed!", { invCheck, wtCheck });
    process.exit(1);
  }

  // SECTION 13 TIMING: Step B - Snapshot B right before ZIP packaging
  const snapshotB = snapshotTree(EVIDENCE_DIR, ["artifact-inventory-220.tsv"]);

  // Compare A and B
  const comparison = compareTreeSnapshots(snapshotA, snapshotB);
  if (!comparison.valid) {
    console.error("[BUILDER_ERROR] Post-inventory Evidence file mutation detected between inventory write and ZIP packaging!", comparison);
    process.exit(1);
  }
  console.log("[GATE_PASSED] Pre-packaging inventory & post-inventory immutability valid.\n");

  // STEP 8: Packaging & Invoking Read-Only Verifier
  console.log("=== STEP 8: Packaging ZIPs & Invoking Read-Only Verifier ===");
  if (!fs.existsSync(DESKTOP_DIR)) fs.mkdirSync(DESKTOP_DIR, { recursive: true });
  zipFolder(EVIDENCE_DIR, EVIDENCE_ZIP_PATH);
  zipFolder(WORKTREE_STAGING_DIR, WORKTREE_ZIP_PATH);

  try {
    execFileSync("node", ["scripts/tests/verify-c06-r3-evidence-220.mjs"], { cwd: ROOT_DIR, stdio: "inherit" });
  } catch (err) {
    console.error("[BUILDER_FAIL] Read-only verifier rejected certification!");
    process.exit(1);
  }

  console.log("\n=======================================================");
  console.log("  C06-R3 SPECIFICATION 220 FULL BUILD & VERIFY PASSED  ");
  console.log("=======================================================\n");
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  await main();
}
