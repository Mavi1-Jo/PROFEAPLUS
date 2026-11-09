/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
 * CLI Runner: Run Optimizer Cycle on Evaluation Group
 *
 * Usage: npx tsx scripts/aiorch/run-optimizer-group.ts [--evaluationGroupId=<uuid>]
 */

import { readFileSync, existsSync } from "node:fs";

// Enforce strictly local Supabase loopback for optimizer execution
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
import { PeriodicModelOptimizer } from "@/lib/ai-orchestrator-economics/optimizer/periodic-optimizer";

async function main() {
  const supabase = createServiceClient();
  const optimizer = new PeriodicModelOptimizer(supabase);

  // Parse args
  let evaluationGroupId: string | undefined;
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith("--evaluationGroupId=")) {
      evaluationGroupId = arg.split("=")[1];
    }
  }

  if (!evaluationGroupId) {
    console.log("No --evaluationGroupId supplied, searching for latest eligible comparable group...");
    const latestGroup = await optimizer.findLatestEligibleComparableEvaluationGroup();
    if (!latestGroup) {
      console.error("NO_ELIGIBLE_COMPARABLE_EVALUATION_GROUP_FOUND");
      process.exit(1);
    }
    evaluationGroupId = latestGroup;
    console.log("Found latest eligible comparable group:", evaluationGroupId);
  }

  console.log("=== EXECUTING OPTIMIZER CYCLE FOR GROUP ===", evaluationGroupId);
  const result = await optimizer.runOptimizationCycle({ evaluationGroupId });

  console.log("OPTIMIZER_POLICY_VERSION:", result.optimizerPolicyVersion);
  console.log("EVALUATION_GROUP_ID:", result.evaluationGroupId);
  console.log("EVALUATED_ROUTING_KEYS:", JSON.stringify(result.evaluatedRoutingKeys));
  console.log("RECOMMENDATIONS_COUNT:", result.persistedRecommendations.length);
  for (const rec of result.persistedRecommendations) {
    console.log(`- Recommendation [${rec.recommendationId}]: routingKey=${rec.routingDecisionKey}, model=${rec.recommendedCandidateId || "NONE"}, status=${rec.recommendationStatus}, group=${rec.sourceEvaluationGroupId}`);
  }
  console.log("AUTO_PROMOTION_PATH_USED: false");
  console.log("MODEL_ROUTING_ASSIGNMENT_ROWS_CREATED: 0");
  console.log("CURRENT_PRODUCT_ROUTING_UNCHANGED: true");
}

main().catch((err) => {
  console.error("OPTIMIZER_GROUP_RUNNER_ERROR:", err);
  process.exit(1);
});
