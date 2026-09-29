// Server-only monthly AI Credits grant job helpers.
// Do not import from client components.

import "server-only";

import { createServiceClient } from "@/lib/supabase/service";
import { isAiCreditsEnforcementEnabled } from "@/lib/ai-credits-rollout";
import { ensureMonthlyCreditsForUser } from "@/lib/ai-credits-plan-bridge";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

// ── Types ─────────────────────────────────────────────────────────────────────

export type MonthlyGrantJobResult = {
  ok: boolean;
  enforcementEnabled: boolean;
  scanned: number;
  granted: number;
  skipped: number;
  failed: number;
  errors: Array<{
    userId: string;
    message: string;
  }>;
};

// ── runMonthlyAiCreditGrants ──────────────────────────────────────────────────
// Iterates users with an active (non-free) plan and calls
// ensureMonthlyCreditsForUser for each one.
//
// Safety guarantees:
//   - No-op when AI_CREDITS_ENFORCEMENT_ENABLED !== "true".
//   - Idempotent: ensureMonthlyCreditsForUser / grantMonthlyCredits uses a
//     UNIQUE constraint on (user_id, period_year, period_month) — safe to run
//     multiple times per month.
//   - One user failure never aborts the rest of the batch.
//   - Batch capped at 500 to avoid Vercel function timeouts.
//   - dryRun=true scans candidates but skips all actual grants.

export async function runMonthlyAiCreditGrants(input?: {
  limit?: number;
  dryRun?: boolean;
}): Promise<MonthlyGrantJobResult> {
  if (!isAiCreditsEnforcementEnabled()) {
    return {
      ok: true,
      enforcementEnabled: false,
      scanned: 0,
      granted: 0,
      skipped: 0,
      failed: 0,
      errors: [],
    };
  }

  const limit = Math.min(input?.limit ?? 100, 500);
  const dryRun = input?.dryRun ?? false;

  const serviceClient = createServiceClient();

  // Candidates: all users with a non-free plan (canonical source: profiles.plan).
  // This includes: pro, premium, aula, avanza, potencia, demo, pilot, piloto, trial.
  // profiles.plan is kept in sync by the MercadoPago webhook (authorized → plan,
  // cancelled/paused → free). Service role client to bypass RLS.
  const { data: candidates, error: queryError } = await serviceClient
    .from("profiles")
    .select("user_id")
    .neq("plan", "free")
    .limit(limit);

  if (queryError) {
    console.error("[monthly-grants] profiles query failed:", safeErrorInfo(queryError));
    return {
      ok: false,
      enforcementEnabled: true,
      scanned: 0,
      granted: 0,
      skipped: 0,
      failed: 1,
      errors: [{ userId: "QUERY_ERROR", message: queryError.message }],
    };
  }

  const rows = candidates ?? [];
  let granted = 0;
  let skipped = 0;
  let failed = 0;
  const errors: Array<{ userId: string; message: string }> = [];

  for (const row of rows) {
    const userId = row.user_id as string;

    if (dryRun) {
      skipped++;
      continue;
    }

    try {
      const result = await ensureMonthlyCreditsForUser(userId);

      if (!result.ok) {
        // ok=false covers: enforcement_disabled (won't happen here), free_plan,
        // plan_resolution_failed, CREDIT_ENGINE_UNAVAILABLE, grant_failed.
        skipped++;
        continue;
      }

      if (result.granted) {
        granted++;
      } else {
        // ok=true but granted=false → idempotent (already granted this period)
        skipped++;
      }
    } catch (err) {
      failed++;
      errors.push({
        userId,
        message: err instanceof Error ? err.message : "unknown error",
      });
    }
  }

  return {
    ok: true,
    enforcementEnabled: true,
    scanned: rows.length,
    granted,
    skipped,
    failed,
    errors,
  };
}
