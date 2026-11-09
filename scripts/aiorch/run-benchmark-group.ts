/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
 * CLI Runner: Run Fresh Benchmark Evaluation Group
 *
 * Usage: npx tsx scripts/aiorch/run-benchmark-group.ts
 */

import { readFileSync, existsSync } from "node:fs";

// Enforce strictly local Supabase loopback for benchmark execution
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
process.env.DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
process.env.SUPABASE_SERVICE_ROLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

// Load GEMINI_API_KEY from .env.local if present
if (existsSync(".env.local")) {
  const envContent = readFileSync(".env.local", "utf8");
  for (const line of envContent.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^["'](.*)["']$/, "$1");
      if (key === "GEMINI_API_KEY" && !process.env.GEMINI_API_KEY) {
        process.env.GEMINI_API_KEY = val;
      }
    }
  }
}

import { createServiceClient } from "@/lib/supabase/service";
import { EvaluationGroupRunner } from "@/lib/ai-orchestrator-economics/benchmark/evaluation-group-runner";

async function main() {
  const supabase = createServiceClient();
  const runner = new EvaluationGroupRunner(supabase);

  console.log("=== EXECUTING CANONICAL BENCHMARK EVALUATION GROUP ===");
  const summary = await runner.executeEvaluationGroup();

  console.log("FRESH_EVALUATION_GROUP_ID:", summary.evaluationGroup.evaluationGroupId);
  console.log("FRESH_EVALUATION_GROUP_STATUS:", summary.evaluationGroup.status);
  console.log("EXPECTED_CHILD_RUN_COUNT:", summary.expectedChildRunCount);
  console.log("ACTUAL_CHILD_RUN_COUNT:", summary.actualChildRunCount);
  console.log("EXPECTED_CASE_RESULT_COUNT:", summary.expectedCaseResultCount);
  console.log("ACTUAL_CASE_RESULT_COUNT:", summary.actualCaseResultCount);
  console.log("PROVIDER_SUCCESS_COUNT:", summary.providerSuccessCount);
  console.log("PROVIDER_FAILURE_COUNT:", summary.providerFailureCount);
  console.log("DETERMINISTIC_PASS_COUNT:", summary.deterministicPassCount);
  console.log("DETERMINISTIC_FAIL_COUNT:", summary.deterministicFailCount);
  console.log("NOT_EVALUATED_COUNT:", summary.notEvaluatedCount);
  console.log("TOTAL_PROVIDER_TOKENS:", summary.totalProviderTokens);
  console.log("ESTIMATED_BENCHMARK_COST_USD:", summary.estimatedBenchmarkCostUsd);
  console.log("POLICY_VERSION:", summary.policyVersion);
  console.log("POLICY_HASH:", summary.policyHash);
}

main().catch((err) => {
  console.error("BENCHMARK_GROUP_RUNNER_ERROR:", err);
  process.exit(1);
});
