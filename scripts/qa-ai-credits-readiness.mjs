/**
 * QA script — AI Credits system readiness check.
 *
 * Non-destructive: reads files only, no network calls, no DB access.
 * No .env.local reads, no secret printing.
 *
 * Usage: node scripts/qa-ai-credits-readiness.mjs
 * Exit code 0 = all PASS, exit code 1 = one or more FAIL.
 */

import { existsSync, readFileSync } from "fs";
import { join } from "path";

const ROOT = process.cwd();
const results = [];
let failures = 0;

function pass(name, detail = "") {
  console.log(`  ✅ PASS  ${name}${detail ? " — " + detail : ""}`);
  results.push({ name, ok: true });
}

function fail(name, detail = "") {
  console.log(`  ❌ FAIL  ${name}${detail ? " — " + detail : ""}`);
  results.push({ name, ok: false });
  failures++;
}

function read(rel) {
  const abs = join(ROOT, rel);
  if (!existsSync(abs)) return null;
  return readFileSync(abs, "utf-8");
}

function check(name, condition, failDetail = "") {
  if (condition) pass(name);
  else fail(name, failDetail);
}

function fileExists(name, rel) {
  check(name, existsSync(join(ROOT, rel)), `missing: ${rel}`);
}

function fileContains(name, rel, pattern) {
  const src = read(rel);
  if (src === null) { fail(name, `file missing: ${rel}`); return; }
  const ok = pattern instanceof RegExp ? pattern.test(src) : src.includes(pattern);
  check(name, ok, `pattern not found in ${rel}: ${String(pattern)}`);
}

function fileNotContains(name, rel, pattern) {
  const src = read(rel);
  if (src === null) { fail(name, `file missing: ${rel}`); return; }
  const found = pattern instanceof RegExp ? pattern.test(src) : src.includes(pattern);
  check(name, !found, `forbidden pattern found in ${rel}: ${String(pattern)}`);
}

function dirContains(name, globs, pattern) {
  let found = false;
  for (const g of globs) {
    const src = read(g);
    if (src && (pattern instanceof RegExp ? pattern.test(src) : src.includes(pattern))) {
      found = true;
      break;
    }
  }
  check(name, found, `pattern not found in any of: ${globs.join(", ")}`);
}

function dirNotContains(name, globs, pattern, detail = "") {
  for (const g of globs) {
    const src = read(g);
    if (src && (pattern instanceof RegExp ? pattern.test(src) : src.includes(pattern))) {
      fail(name, `forbidden pattern "${String(pattern)}" found in ${g}${detail ? " — " + detail : ""}`);
      return;
    }
  }
  pass(name);
}

// ── Migration files ───────────────────────────────────────────────────────────
console.log("\n── Migraciones ─────────────────────────────────────────────────────────────");
fileExists("Migration: ai_credits_system", "supabase/migrations/20260518000000_ai_credits_system.sql");
fileExists("Migration: ai_credits_engine_functions", "supabase/migrations/20260518001000_ai_credits_engine_functions.sql");
fileContains("Migration: credit_wallets table", "supabase/migrations/20260518000000_ai_credits_system.sql", "credit_wallets");
fileContains("Migration: credit_lots table", "supabase/migrations/20260518000000_ai_credits_system.sql", "credit_lots");
fileContains("Migration: credit_ledger table", "supabase/migrations/20260518000000_ai_credits_system.sql", "credit_ledger");
fileContains("Migration: credit_reservations table", "supabase/migrations/20260518000000_ai_credits_system.sql", "credit_reservations");
fileContains("Migration: monthly_credit_grants table", "supabase/migrations/20260518000000_ai_credits_system.sql", "monthly_credit_grants");
fileContains("Migration: credit_recharge_products table", "supabase/migrations/20260518000000_ai_credits_system.sql", "credit_recharge_products");
fileContains("Migration: credit_recharge_purchases table", "supabase/migrations/20260518000000_ai_credits_system.sql", "credit_recharge_purchases");

// ── RPC / DB functions ────────────────────────────────────────────────────────
console.log("\n── RPC / Funciones BD ──────────────────────────────────────────────────────");
fileContains("RPC: profea_get_credit_balance", "supabase/migrations/20260518001000_ai_credits_engine_functions.sql", "profea_get_credit_balance");

// ── Core library files ────────────────────────────────────────────────────────
console.log("\n── Archivos de librería ────────────────────────────────────────────────────");
fileExists("credits.ts", "src/lib/credits.ts");
fileExists("ai-credit-guard.ts", "src/lib/ai-credit-guard.ts");
fileExists("ai-credits-rollout.ts", "src/lib/ai-credits-rollout.ts");
fileExists("ai-credits-plan-bridge.ts", "src/lib/ai-credits-plan-bridge.ts");
fileExists("ai-credits-monthly-grants.ts", "src/lib/ai-credits-monthly-grants.ts");
fileExists("ai-credit-recharges.ts", "src/lib/ai-credit-recharges.ts");

// ── Feature flags ─────────────────────────────────────────────────────────────
console.log("\n── Feature flags ───────────────────────────────────────────────────────────");
fileContains("Flag: AI_CREDITS_ENFORCEMENT_ENABLED", "src/lib/ai-credits-rollout.ts", "AI_CREDITS_ENFORCEMENT_ENABLED");
fileContains("Flag: AI_CREDITS_UI_ENABLED", "src/lib/ai-credits-rollout.ts", "AI_CREDITS_UI_ENABLED");
fileContains("Flag: default false enforcement", "src/lib/ai-credits-rollout.ts", /=== "true"/);

// ── Plan bridge correctness ───────────────────────────────────────────────────
console.log("\n── Plan bridge ─────────────────────────────────────────────────────────────");
fileContains("resolveUserCreditPlan exists", "src/lib/ai-credits-plan-bridge.ts", "resolveUserCreditPlan");
fileContains("resolveUserCreditPlan uses user_id", "src/lib/ai-credits-plan-bridge.ts", '.eq("user_id", userId)');
fileNotContains("resolveUserCreditPlan NOT using .eq(id)", "src/lib/ai-credits-plan-bridge.ts", '.eq("id", userId)');
fileContains("ensureMonthlyCreditsForUser exists", "src/lib/ai-credits-plan-bridge.ts", "ensureMonthlyCreditsForUser");
fileNotContains("legacy INTERNAL_ADMIN_EMAILS authority absent", "src/lib/ai-credits-plan-bridge.ts", "INTERNAL_ADMIN_EMAILS");
fileNotContains("no hardcoded personal admin email", "src/lib/ai-credits-plan-bridge.ts", "@gmail.com");
fileContains("Plan mapping: pro → aula", "src/lib/ai-credits-plan-bridge.ts", 'pro: "aula"');
fileContains("Plan mapping: premium → potencia", "src/lib/ai-credits-plan-bridge.ts", 'premium: "potencia"');
fileContains("Plan mapping: aula", "src/lib/ai-credits-plan-bridge.ts", 'aula: "aula"');
fileContains("Plan mapping: avanza", "src/lib/ai-credits-plan-bridge.ts", 'avanza: "avanza"');
fileContains("Plan mapping: potencia", "src/lib/ai-credits-plan-bridge.ts", 'potencia: "potencia"');

// ── runWithAiCredits ──────────────────────────────────────────────────────────
console.log("\n── runWithAiCredits helper ─────────────────────────────────────────────────");
fileContains("runWithAiCredits: exists", "src/lib/ai-credit-guard.ts", "runWithAiCredits");
fileContains("runWithAiCredits: calls ensureMonthlyCredits", "src/lib/ai-credit-guard.ts", "ensureMonthlyCreditsForUser");
fileContains("runWithAiCredits: respects enforcement flag", "src/lib/ai-credit-guard.ts", "isAiCreditsEnforcementEnabled");

// ── AI module integrations ────────────────────────────────────────────────────
console.log("\n── Módulos IA — integración runWithAiCredits ────────────────────────────────");
const aiModules = [
  ["messages.ts", "src/app/actions/messages.ts"],
  ["quality-checks.ts", "src/app/actions/quality-checks.ts"],
  ["reinforcement.ts", "src/app/actions/reinforcement.ts"],
  ["question-bank.ts", "src/app/actions/question-bank.ts"],
  ["resources.ts", "src/app/actions/resources.ts"],
  ["institutional-documents.ts", "src/app/actions/institutional-documents.ts"],
  ["weekly-summary.ts", "src/app/actions/weekly-summary.ts"],
];
for (const [label, rel] of aiModules) {
  fileContains(`${label}: uses runWithAiCredits`, rel, "runWithAiCredits");
}
fileContains("report.ts: uses ensureMonthlyCreditsForUser", "src/app/actions/report.ts", "ensureMonthlyCreditsForUser");
fileContains("report.ts: isNewReportGeneration guard", "src/app/actions/report.ts", "isNewReportGeneration");

// ── Correct operationTypes ────────────────────────────────────────────────────
console.log("\n── Módulos IA — operationTypes correctos ────────────────────────────────────");
fileContains("messages.ts: generate_message_short", "src/app/actions/messages.ts", "generate_message_short");
fileContains("quality-checks.ts: run_quality_check", "src/app/actions/quality-checks.ts", "run_quality_check");
fileContains("reinforcement.ts: generate_reinforcement_suggestion", "src/app/actions/reinforcement.ts", "generate_reinforcement_suggestion");
fileContains("report.ts: generate_report_full", "src/app/actions/report.ts", "generate_report_full");
fileContains("question-bank.ts: generate_question_bank", "src/app/actions/question-bank.ts", "generate_question_bank");
fileContains("resources.ts: generate_teaching_resource_guide", "src/app/actions/resources.ts", "generate_teaching_resource_guide");
fileContains("resources.ts: generate_teaching_resource_simple", "src/app/actions/resources.ts", "generate_teaching_resource_simple");
fileContains("institutional-documents.ts: generate_institutional_document", "src/app/actions/institutional-documents.ts", "generate_institutional_document");
fileContains("weekly-summary.ts: generate_weekly_summary", "src/app/actions/weekly-summary.ts", "generate_weekly_summary");

// ── Forbidden operationTypes ──────────────────────────────────────────────────
console.log("\n── Módulos IA — operationTypes PROHIBIDOS ───────────────────────────────────");
const allAiSrcs = aiModules.map(([, r]) => r).concat(["src/app/actions/report.ts"]);
dirNotContains("No 'generate_student_report'", allAiSrcs, "generate_student_report");
dirNotContains("No 'generate_resource' bare", allAiSrcs, /operationType:\s*["']generate_resource["']/);
dirNotContains("No 'generate_document' bare", allAiSrcs, /operationType:\s*["']generate_document["']/);
dirNotContains("No 'generate_summary' bare", allAiSrcs, /operationType:\s*["']generate_summary["']/);

// ── No "tokens" in UI ─────────────────────────────────────────────────────────
console.log("\n── UI — sin 'tokens' ────────────────────────────────────────────────────────");
const uiFiles = [
  "src/components/ai-credits/ai-credits-bar.tsx",
  "src/components/ai-credits/ai-credit-confirmation-dialog.tsx",
  "src/components/billing/ai-credit-recharge-section.tsx",
  "src/components/billing/ai-credit-history-section.tsx",
  "src/app/app/billing/page.tsx",
];
for (const rel of uiFiles) {
  dirNotContains(`No "tokens" in ${rel.split("/").pop()}`, [rel], /\btokens?\b/i, "use 'créditos' instead");
}

// ── Recharge product codes ────────────────────────────────────────────────────
console.log("\n── Recargas — product codes ────────────────────────────────────────────────");
fileContains("recharge_1000_90d defined", "src/lib/ai-credit-recharges.ts", "recharge_1000_90d");
fileContains("recharge_3000_90d defined", "src/lib/ai-credit-recharges.ts", "recharge_3000_90d");
fileContains("recharge_6000_90d defined", "src/lib/ai-credit-recharges.ts", "recharge_6000_90d");
fileContains("recharge uses Preference (not PreApproval)", "src/app/actions/ai-credit-recharges.ts", "Preference");
fileNotContains("recharge does NOT use PreApproval", "src/app/actions/ai-credit-recharges.ts", "PreApproval");

// ── Webhook ───────────────────────────────────────────────────────────────────
console.log("\n── Webhook MercadoPago ─────────────────────────────────────────────────────");
fileContains("webhook: listens 'payment'", "src/app/api/payments/webhook/route.ts", '"payment"');
fileContains("webhook: listens preapproval", "src/app/api/payments/webhook/route.ts", "preapproval");
fileContains("webhook: checks status approved", "src/app/api/payments/webhook/route.ts", '"approved"');
fileContains("webhook: uses paymentId for idempotency", "src/app/api/payments/webhook/route.ts", "paymentId");
fileContains("webhook: calls applyCreditRecharge", "src/app/api/payments/webhook/route.ts", "applyCreditRecharge");
fileContains("webhook: guards recharge with isCreditRechargeMetadata", "src/app/api/payments/webhook/route.ts", "isCreditRechargeMetadata");
fileContains("recharges helper: defines ai_credit_recharge kind", "src/lib/ai-credit-recharges.ts", "ai_credit_recharge");
fileContains("applyCreditRecharge: uses paymentId idempotency", "src/lib/ai-credit-recharges.ts", "paymentId");
fileContains("applyCreditRecharge: validates productCode catalog", "src/lib/ai-credit-recharges.ts", "isCreditRechargeProductCode");

// ── Cron endpoint ─────────────────────────────────────────────────────────────
console.log("\n── Cron endpoint ───────────────────────────────────────────────────────────");
fileExists("cron route exists", "src/app/api/cron/ai-credits/monthly-grants/route.ts");
fileContains("cron: CRON_SECRET guard", "src/app/api/cron/ai-credits/monthly-grants/route.ts", "CRON_SECRET");
fileContains("cron: 500 cron_not_configured", "src/app/api/cron/ai-credits/monthly-grants/route.ts", "cron_not_configured");
fileContains("cron: 401 unauthorized", "src/app/api/cron/ai-credits/monthly-grants/route.ts", "unauthorized");
fileContains("cron: dryRun support", "src/app/api/cron/ai-credits/monthly-grants/route.ts", "dryRun");
fileContains("cron: calls runMonthlyAiCreditGrants", "src/app/api/cron/ai-credits/monthly-grants/route.ts", "runMonthlyAiCreditGrants");
fileContains("monthly-grants: batch limit cap", "src/lib/ai-credits-monthly-grants.ts", "Math.min");
fileContains("monthly-grants: uses user_id from profiles", "src/lib/ai-credits-monthly-grants.ts", "user_id");
fileContains("monthly-grants: filters non-free", "src/lib/ai-credits-monthly-grants.ts", "neq");
fileNotContains("cron response: no user IDs exposed", "src/app/api/cron/ai-credits/monthly-grants/route.ts", /result\.errors\[/);

// ── UI sections ───────────────────────────────────────────────────────────────
console.log("\n── UI sections ─────────────────────────────────────────────────────────────");
fileExists("AiCreditRechargeSection", "src/components/billing/ai-credit-recharge-section.tsx");
fileExists("AiCreditHistorySection", "src/components/billing/ai-credit-history-section.tsx");
fileExists("AiCreditConfirmationDialog", "src/components/ai-credits/ai-credit-confirmation-dialog.tsx");
fileContains("billing page: imports history section", "src/app/app/billing/page.tsx", "AiCreditHistorySection");
fileContains("billing page: imports recharge section", "src/app/app/billing/page.tsx", "AiCreditRechargeSection");

// ── Summary ───────────────────────────────────────────────────────────────────
console.log("\n────────────────────────────────────────────────────────────────────────────");
const total = results.length;
const passed = total - failures;
console.log(`\n  Total: ${total} checks — ${passed} PASS / ${failures} FAIL\n`);

if (failures > 0) {
  console.log("  ❌ QA FAILED — review FAIL items above before activating flags.\n");
  process.exit(1);
} else {
  console.log("  ✅ QA PASSED — system is ready for staging activation.\n");
  process.exit(0);
}
