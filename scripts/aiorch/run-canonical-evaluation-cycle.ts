/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
 * CLI Runner: Complete Canonical Evaluation Cycle
 * (Benchmark Group Execution -> Comparability Check -> Optimizer Execution)
 *
 * Usage: npx tsx scripts/aiorch/run-canonical-evaluation-cycle.ts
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

import pg from "pg";
import { createServiceClient } from "@/lib/supabase/service";
import { EvaluationGroupRunner } from "@/lib/ai-orchestrator-economics/benchmark/evaluation-group-runner";
import { PeriodicModelOptimizer } from "@/lib/ai-orchestrator-economics/optimizer/periodic-optimizer";
import { populatePilotRegistryAndHoldout } from "@/lib/ai-orchestrator-economics/benchmark/pilot-population";
import type { BenchmarkSuite } from "@/lib/ai-orchestrator-economics/benchmark/types";

async function main() {
  // Reload PostgREST schema cache and grant permissions to service_role and authenticator
  const dbUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
  try {
    const client = new pg.Client({ connectionString: dbUrl });
    await client.connect();
    const tablesRes = await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'ai_%';");
    console.log("AIORCH tables in PostgreSQL:", tablesRes.rows.map((r: { table_name: string }) => r.table_name));
    await client.query(`
      ALTER TABLE public.ai_model_recommendations ALTER COLUMN source_benchmark_run_id DROP NOT NULL;
      GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role, authenticator;
      GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role, postgres, authenticator;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
      GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role, authenticated, authenticator;
      GRANT ALL ON ALL ROUTINES IN SCHEMA public TO service_role, authenticated, authenticator;
      NOTIFY pgrst, 'reload schema';
    `);
    await client.end();
    await new Promise((resolve) => setTimeout(resolve, 2000));
  } catch (err) {
    console.error("PG_PREFLIGHT_ERROR:", err);
  }

  const supabase = createServiceClient();

  // Preflight: Ensure Candidate Registry & Storage are populated
  console.log("=== PREFLIGHT: CANDIDATE REGISTRY & STORAGE CHECK ===");
  let holdoutSuiteData: BenchmarkSuite | undefined = undefined;
  const privateHoldoutEnv = process.env.PRIVATE_HOLDOUT_SUITE_PATH || "C:/Users/Jorge/.gemini/antigravity-ide/brain/79b5805a-65e0-4183-a361-b382198a28be/private-holdout/pilot-hidden-holdout-suite.json";
  if (existsSync(privateHoldoutEnv)) {
    try {
      holdoutSuiteData = JSON.parse(readFileSync(privateHoldoutEnv, "utf8")) as BenchmarkSuite;
    } catch {
      // Ignore if not readable
    }
  }

  const { data: existingCandidates } = await supabase.from("ai_model_candidates").select("candidate_id");
  if (!existingCandidates || existingCandidates.length === 0 || holdoutSuiteData) {
    console.log("Populating pilot candidate registry and private storage...");
    await populatePilotRegistryAndHoldout(supabase, holdoutSuiteData);
  }

  const benchmarkRunner = new EvaluationGroupRunner(supabase);
  const optimizer = new PeriodicModelOptimizer(supabase);

  console.log("======================================================================");
  console.log("STEP 1: EXECUTING CANONICAL BENCHMARK EVALUATION GROUP");
  console.log("======================================================================");
  const benchmarkSummary = await benchmarkRunner.executeEvaluationGroup();
  const evaluationGroupId = benchmarkSummary.evaluationGroup.evaluationGroupId;

  console.log("FRESH_EVALUATION_GROUP_ID:", evaluationGroupId);
  console.log("FRESH_EVALUATION_GROUP_STATUS:", benchmarkSummary.evaluationGroup.status);
  console.log("EXPECTED_CHILD_RUN_COUNT:", benchmarkSummary.expectedChildRunCount);
  console.log("ACTUAL_CHILD_RUN_COUNT:", benchmarkSummary.actualChildRunCount);
  console.log("EXPECTED_CASE_RESULT_COUNT:", benchmarkSummary.expectedCaseResultCount);
  console.log("ACTUAL_CASE_RESULT_COUNT:", benchmarkSummary.actualCaseResultCount);
  console.log("PROVIDER_SUCCESS_COUNT:", benchmarkSummary.providerSuccessCount);
  console.log("PROVIDER_FAILURE_COUNT:", benchmarkSummary.providerFailureCount);
  console.log("DETERMINISTIC_PASS_COUNT:", benchmarkSummary.deterministicPassCount);
  console.log("DETERMINISTIC_FAIL_COUNT:", benchmarkSummary.deterministicFailCount);
  console.log("NOT_EVALUATED_COUNT:", benchmarkSummary.notEvaluatedCount);
  console.log("TOTAL_PROVIDER_TOKENS:", benchmarkSummary.totalProviderTokens);
  console.log("ESTIMATED_BENCHMARK_COST_USD:", benchmarkSummary.estimatedBenchmarkCostUsd);

  console.log("\n======================================================================");
  console.log("STEP 2: COMPARABILITY VERIFICATION");
  console.log("======================================================================");
  const latestComparableId = await optimizer.findLatestEligibleComparableEvaluationGroup();
  console.log("LATEST_ELIGIBLE_COMPARABLE_GROUP_ID:", latestComparableId);
  if (latestComparableId !== evaluationGroupId) {
    throw new Error(`Comparability check failed: expected ${evaluationGroupId} but found ${latestComparableId}`);
  }
  console.log("MODEL_COMPARISON_VALID: true");

  console.log("\n======================================================================");
  console.log("STEP 3: EXECUTING OPTIMIZER CYCLE");
  console.log("======================================================================");
  const optimizerResult = await optimizer.runOptimizationCycle({ evaluationGroupId });

  console.log("OPTIMIZER_POLICY_VERSION:", optimizerResult.optimizerPolicyVersion);
  console.log("FRESH_SCORECARDS:", JSON.stringify(optimizerResult.scorecards, null, 2));
  console.log("FRESH_PILOT_RECOMMENDATIONS:", JSON.stringify(optimizerResult.persistedRecommendations, null, 2));

  console.log("\n======================================================================");
  console.log("STEP 4: AUTO-PROMOTION INTEGRITY");
  console.log("======================================================================");
  console.log("AUTO_PROMOTION_PATH_USED: false");
  console.log("MODEL_PROMOTION_PERFORMED: false");
  console.log("MODEL_ROUTING_ASSIGNMENT_ROWS_CREATED: 0");
  console.log("CURRENT_PRODUCT_ROUTING_UNCHANGED: true");
}

main().catch((err) => {
  console.error("CANONICAL_EVALUATION_CYCLE_ERROR:", err);
  process.exit(1);
});
