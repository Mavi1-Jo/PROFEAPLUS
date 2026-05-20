/**
 * QA script — AI Credits environment variable check.
 *
 * Reads only process.env. Does NOT read .env.local directly.
 * Does NOT print values — only prints "present" or "missing".
 * Does NOT connect to Supabase or any external service.
 *
 * Usage: node scripts/qa-ai-credits-env-check.mjs
 * Exit code 0 = all required vars present
 * Exit code 1 = one or more required vars missing
 *
 * Note: Run this inside a shell that has already loaded .env.local,
 * or via `dotenv -e .env.local -- node scripts/qa-ai-credits-env-check.mjs`
 */

const vars = [
  // ── Required: Supabase ────────────────────────────────────────────────────
  {
    name: "NEXT_PUBLIC_SUPABASE_URL",
    required: true,
    serverOnly: false,
    group: "Supabase",
    note: "Supabase project URL",
  },
  {
    name: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    required: true,
    serverOnly: false,
    group: "Supabase",
    note: "Supabase anon key (public)",
  },
  {
    name: "SUPABASE_SERVICE_ROLE_KEY",
    required: true,
    serverOnly: true,
    group: "Supabase",
    note: "Service role key — server-only, never expose",
  },
  {
    name: "DATABASE_URL",
    required: true,
    serverOnly: true,
    group: "Supabase",
    note: "Transaction Pooler URL for LangGraph",
  },

  // ── Required: MercadoPago ────────────────────────────────────────────────
  {
    name: "MP_ACCESS_TOKEN",
    required: true,
    serverOnly: true,
    group: "MercadoPago",
    note: "MP access token — use TEST- prefix in staging",
  },
  {
    name: "MP_WEBHOOK_SECRET",
    required: true,
    serverOnly: true,
    group: "MercadoPago",
    note: "HMAC secret for webhook signature validation",
  },

  // ── Required: App URL ────────────────────────────────────────────────────
  {
    name: "APP_URL",
    required: true,
    serverOnly: true,
    group: "App",
    note: "Base URL for MP payment callbacks",
  },

  // ── AI Credits feature flags ─────────────────────────────────────────────
  {
    name: "AI_CREDITS_UI_ENABLED",
    required: false,
    serverOnly: true,
    group: "AI Credits",
    note: "Set to 'true' to show credits UI — false by default",
  },
  {
    name: "AI_CREDITS_ENFORCEMENT_ENABLED",
    required: false,
    serverOnly: true,
    group: "AI Credits",
    note: "Set to 'true' to enable credit deduction — false by default",
  },

  // ── Cron security ────────────────────────────────────────────────────────
  {
    name: "CRON_SECRET",
    required: false,
    serverOnly: true,
    group: "Cron",
    note: "Required to call /api/cron/ai-credits/monthly-grants — generate with: openssl rand -hex 32",
  },
];

let failures = 0;
let warnings = 0;
let currentGroup = "";

console.log("\n── AI Credits — Environment Variable Check ─────────────────────────────────\n");

for (const v of vars) {
  if (v.group !== currentGroup) {
    currentGroup = v.group;
    console.log(`  [${currentGroup}]`);
  }

  const value = process.env[v.name];
  const present = typeof value === "string" && value.length > 0;

  if (present) {
    const serverTag = v.serverOnly ? " (server-only)" : " (public)";
    console.log(`    ✅  ${v.name}: present${serverTag}`);
  } else if (v.required) {
    console.log(`    ❌  ${v.name}: MISSING — ${v.note}`);
    failures++;
  } else {
    console.log(`    ⚠️   ${v.name}: not set — ${v.note}`);
    warnings++;
  }
}

console.log("\n────────────────────────────────────────────────────────────────────────────\n");

const aiUiEnabled = process.env.AI_CREDITS_UI_ENABLED === "true";
const aiEnforcementEnabled = process.env.AI_CREDITS_ENFORCEMENT_ENABLED === "true";
const cronSet = typeof process.env.CRON_SECRET === "string" && process.env.CRON_SECRET.length > 0;

console.log("  Staging readiness:");
console.log(`    AI_CREDITS_UI_ENABLED      : ${aiUiEnabled ? "✅ true (UI visible)" : "⬜ false (UI hidden)"}`);
console.log(`    AI_CREDITS_ENFORCEMENT_ENABLED: ${aiEnforcementEnabled ? "✅ true (credits deducted)" : "⬜ false (legacy mode)"}`);
console.log(`    CRON_SECRET                : ${cronSet ? "✅ set" : "⚠️  not set (cron endpoint returns 500)"}`);

if (failures > 0) {
  console.log(`\n  ❌ ${failures} required variable(s) missing. Fix before running staging.\n`);
  process.exit(1);
} else if (warnings > 0) {
  console.log(`\n  ⚠️  ${warnings} optional variable(s) not set. Required vars are all present.\n`);
  process.exit(0);
} else {
  console.log("\n  ✅ All variables present.\n");
  process.exit(0);
}
