import { describe, it, expect } from "vitest";
import * as fs from "fs";

import * as path from "path";

async function runTests() {
  console.log("Running Private Persistence Contract Tests...");
  let failed = false;

  const migrationsDir = path.join(process.cwd(), "supabase/migrations");
  const files = fs.readdirSync(migrationsDir);
  const migrationFile = files.find(f => f.includes("create_aulaguard_shadow_evidence.sql"));

  if (!migrationFile) {
    console.error("❌ Migration file not found");
    throw new Error("Test assertion failed via process.exit");
  }

  const sql = fs.readFileSync(path.join(migrationsDir, migrationFile), "utf-8").toLowerCase();

  const mustNotContain = [
    "user_id",
    "tenant_id",
    "prompt text",
    "output text",
    "payload jsonb",
    "metadata jsonb",
    "using (true)",
    "ai_gateway_metrics"
  ];

  for (const forbidden of mustNotContain) {
    if (sql.includes(forbidden)) {
      console.error(`❌ SQL contains forbidden string: ${forbidden}`);
      failed = true;
    }
  }

  const mustContain = [
    "public.aulaguard_shadow_evidence",
    "enable row level security",
    "force row level security",
    "revoke all on table public.aulaguard_shadow_evidence from anon",
    "revoke all on table public.aulaguard_shadow_evidence from authenticated",
    "event_id text primary key",
    "contains_raw_input boolean not null default false check (contains_raw_input = false)",
    "contains_raw_output boolean not null default false check (contains_raw_output = false)",
    "contains_student_data boolean not null default false check (contains_student_data = false)",
    "expires_at timestamptz not null",
    "schema_version text not null check (schema_version = '1')"
  ];

  for (const required of mustContain) {
    if (!sql.includes(required.toLowerCase())) {
      console.error(`❌ SQL is missing required string: ${required}`);
      failed = true;
    }
  }

  if (failed) {
    throw new Error("Test assertion failed via process.exit");
  } else {
    console.log("✅ All Private Persistence Contract tests passed.");
  }
}

describe("private-persistence-contract", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
