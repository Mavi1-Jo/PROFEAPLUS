import path from "node:path";
import { fileURLToPath } from "node:url";

export const RISK_ORDER = Object.freeze({ low: 0, medium: 1, high: 2, critical: 3 });
export const DECISION_CLASSES = Object.freeze(["mechanical", "technical", "architecture", "security"]);
export const HUMAN_CLASSES = Object.freeze(["product", "commercial", "legal", "production", "destructive"]);

const norm = (v) => String(v ?? "").replaceAll("\\", "/").replace(/^\.\//, "").toLowerCase();

export function riskFloorForFiles(files = []) {
  let floor = "low";
  const high = [
    /^supabase\//,
    /^src\/app\/api\//,
    /^src\/app\/actions\//,
    /^src\/lib\/(?:ai|ai-safety|ai-orchestration|multimodal|supabase)(?:\/|$)/,
    /^src\/lib\/(?:profea-usage|usage|plans|data-limits|monthly-usage-aggregation|mercadopago|mercadopago-webhook|ai-credit[^/]*|ai-credits[^/]*)\.ts$/,
    /^src\/(?:lib|app)\/.*(?:auth|security|rls|ownership|payments?|billing|legal|privacy)\b/,
    /(?:^|\/)(?:middleware|proxy)\.(?:ts|js)$/,
    /(?:^|\/)(?:package|package-lock)\.json$/,
  ];
  const medium = [/^src\//, /^tests\//, /^next\.config\./, /^vitest\.config\./, /^playwright\.config\./];
  for (const f0 of files) {
    const f = norm(f0);
    if (high.some((re) => re.test(f))) return "high";
    if (medium.some((re) => re.test(f))) floor = "medium";
  }
  return floor;
}

export function riskAtLeast(actual, required) {
  return Number.isInteger(RISK_ORDER[actual]) && Number.isInteger(RISK_ORDER[required]) &&
    RISK_ORDER[actual] >= RISK_ORDER[required];
}

export function pathInsideWriteRoots(file, roots = []) {
  const f = norm(file).replace(/\/+$/, "");
  return roots.some((r0) => {
    const r = norm(r0).replace(/\/+$/, "");
    return !!r && (f === r || f.startsWith(r + "/"));
  });
}

export function admission(input = {}) {
  const cls = String(input.decisionClass ?? "");
  const sourceStatus = String(input.sourceStatus ?? "CURRENT_CONSISTENT");
  const veto = [];
  if (HUMAN_CLASSES.includes(cls)) veto.push(`decisionClass:${cls}`);
  if (!DECISION_CLASSES.includes(cls) && !HUMAN_CLASSES.includes(cls)) veto.push("unknownDecisionClass");
  if (!["CURRENT_CONSISTENT", "NOT_APPLICABLE"].includes(sourceStatus)) veto.push(`source:${sourceStatus}`);
  for (const [key, val] of Object.entries({
    changesGoal: input.changesGoal,
    changesCriteria: input.changesCriteria,
    outsideEnvelope: input.outsideEnvelope,
    production: input.production,
    remote: input.remote,
    destructive: input.destructive,
    irreversible: input.irreversible,
    credentials: input.credentials,
    weakensSecurity: input.weakensSecurity,
  })) if (val === true) veto.push(key);
  return { decision: veto.length ? "HUMAN_REQUIRED" : "AUTO_ALLOWED", veto };
}

export const SCORE_WEIGHTS = Object.freeze({
  correctness: 30,
  securityPrivacy: 25,
  architectureFit: 15,
  regressionSafety: 15,
  maintainability: 10,
  simplicityCost: 5,
});

export function scoreCandidate(scores = {}) {
  let weighted = 0, denom = 0;
  for (const [k, weight] of Object.entries(SCORE_WEIGHTS)) {
    const v = Number(scores[k]);
    if (!Number.isFinite(v) || v < 0 || v > 5) throw new Error(`${k} must be 0..5`);
    weighted += v * weight;
    denom += 5 * weight;
  }
  return Number((weighted / denom * 100).toFixed(2));
}

import { runSecretSelftest } from "./profea-guard.mjs";
import { runSemanticDriftTest } from "./profea-semantic-drift-test.mjs";

function selftest() {
  const tests = [];
  const ok = (name, condition, detail = null) => tests.push({ name, pass: !!condition, detail });
  ok("risk-docs-low", riskFloorForFiles(["docs/a.md"]) === "low");
  ok("risk-src-medium", riskFloorForFiles(["src/components/a.tsx"]) === "medium");
  ok("risk-supabase-high", riskFloorForFiles(["supabase/migrations/x.sql"]) === "high");
  ok("risk-ai-high", riskFloorForFiles(["src/lib/ai/gateway.ts"]) === "high");
  ok("risk-monthly-planning-high", riskFloorForFiles(["src/app/actions/monthly-planning.ts"]) === "high");
  ok("risk-test-prep-high", riskFloorForFiles(["src/app/actions/test-prep.ts"]) === "high");
  ok("risk-usage-high", riskFloorForFiles(["src/lib/profea-usage.ts"]) === "high");
  ok("risk-courses-action-high", riskFloorForFiles(["src/app/actions/courses.ts"]) === "high");
  ok("root-inside", pathInsideWriteRoots("src/a/b.ts", ["src/a"]));
  ok("root-outside", !pathInsideWriteRoots("src/b/x.ts", ["src/a"]));
  ok("auto-technical", admission({ decisionClass: "technical", sourceStatus: "CURRENT_CONSISTENT" }).decision === "AUTO_ALLOWED");
  ok("human-product", admission({ decisionClass: "product", sourceStatus: "CURRENT_CONSISTENT" }).decision === "HUMAN_REQUIRED");
  ok("human-conflict", admission({ decisionClass: "technical", sourceStatus: "CONTRADICTORY" }).decision === "HUMAN_REQUIRED");
  ok("human-goal-change", admission({ decisionClass: "technical", sourceStatus: "CURRENT_CONSISTENT", changesGoal: true }).decision === "HUMAN_REQUIRED");
  const score = scoreCandidate({ correctness: 5, securityPrivacy: 5, architectureFit: 4, regressionSafety: 4, maintainability: 4, simplicityCost: 3 });
  ok("score-bounds", score > 0 && score <= 100, score);

  const secretSelftest = runSecretSelftest();
  ok("secret-guard-selftest", secretSelftest.result === "SECRET_GUARD_SELFTEST_PASS");

  const driftSelftest = runSemanticDriftTest();
  ok("semantic-drift-selftest", driftSelftest.result === "SEMANTIC_DRIFT_TEST_PASS");

  return {
    result: tests.every((t) => t.pass) ? "GOVERNOR_SELFTEST_PASS" : "GOVERNOR_SELFTEST_FAIL",
    secretReadPlatformBypassDetected: secretSelftest.secretReadPlatformBypassDetected,
    secretReadEnforcement: secretSelftest.secretReadEnforcement,
    canonicalAttachmentModel: driftSelftest.canonicalAttachmentModel,
    persistentAttachmentRequirementActive: driftSelftest.persistentAttachmentRequirementActive,
    semanticDriftBlocked: driftSelftest.semanticDriftBlocked,
    tests
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain && process.argv[2] === "selftest") {
  const out = selftest();
  console.log(JSON.stringify(out, null, 2));
  process.exit(out.result === "GOVERNOR_SELFTEST_PASS" ? 0 : 1);
}

