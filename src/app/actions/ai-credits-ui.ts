"use server";

import { createClient } from "@/lib/supabase/server";
import { getCreditBalance, estimateCredits, CreditError } from "@/lib/credits";
import { isAiCreditsUiEnabled, isAiCreditsEnforcementEnabled } from "@/lib/ai-credits-rollout";
import { resolveUserCreditPlan, ensureMonthlyCreditsForUser } from "@/lib/ai-credits-plan-bridge";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

// ── Types ────────────────────────────────────────────────────────────────────

export type AiCreditsStatus = "normal" | "accelerated" | "low" | "empty";

export type AiCreditsUiState =
  | {
      visible: false;
      reason:
        | "ui_disabled"
        | "not_authenticated"
        | "legacy_mode"
        | "engine_unavailable"
        | "plan_not_ready";
    }
  | {
      visible: true;
      mode: "credits";
      balance: number;
      monthlyGrant: number;
      usedThisPeriod: number;
      periodStart: string | null;
      periodEnd: string | null;
      planType: "free" | "aula" | "avanza" | "potencia" | "admin" | "demo";
      status: AiCreditsStatus;
      activeLots: Array<{
        sourceType: string;
        creditsRemaining: number;
        expiresAt: string | null;
      }>;
      message: string;
    };

// ── AiOperationEstimate — shape exposed to UI components ─────────────────────

export type AiOperationEstimate = {
  operationType: string;
  displayName: string;
  creditsEstimate: number;
  creditsMin: number;
  creditsMax: number;
  requiresConfirmation: boolean;
  hasAhorroMode: boolean;
  ahorroEstimate: number | null;
  hasCompletoMode: boolean;
  completoEstimate: number | null;
};

export type AiOperationEstimateResult =
  | ({ ok: true } & AiOperationEstimate)
  | {
      ok: false;
      reason:
        | "ui_disabled"
        | "legacy_mode"
        | "engine_unavailable"
        | "not_authenticated"
        | "not_found";
    };

// ── Status calculation ───────────────────────────────────────────────────────

function calculateStatus(
  balance: number,
  monthlyGrant: number,
  usedThisPeriod: number,
  periodStart: string | null,
  periodEnd: string | null
): AiCreditsStatus {
  if (balance <= 0) return "empty";

  if (monthlyGrant > 0) {
    if (balance <= Math.floor(monthlyGrant * 0.15)) return "low";

    if (periodStart && periodEnd) {
      const now = new Date();
      const start = new Date(periodStart);
      const end = new Date(periodEnd);
      const totalMs = end.getTime() - start.getTime();
      const elapsedMs = Math.max(0, now.getTime() - start.getTime());

      if (totalMs > 0 && elapsedMs > 0) {
        const fractionElapsed = Math.min(1, elapsedMs / totalMs);
        const expectedUsage = fractionElapsed * monthlyGrant;
        // Only flag as accelerated when usage is meaningful (>5% of grant)
        // to avoid false positives on day 1.
        if (
          usedThisPeriod > expectedUsage * 1.3 &&
          usedThisPeriod > monthlyGrant * 0.05
        ) {
          return "accelerated";
        }
      }
    }
  }

  return "normal";
}

const STATUS_MESSAGES: Record<AiCreditsStatus, string> = {
  normal: "Ritmo del mes: correcto",
  accelerated: "Estás usando créditos más rápido de lo habitual",
  low: "Te quedan pocos créditos",
  empty: "Sin créditos disponibles",
};

// ── getAiCreditsUiState ──────────────────────────────────────────────────────
// Safe read-only helper. Never throws — returns visible:false on any failure.

export async function getAiCreditsUiState(): Promise<AiCreditsUiState> {
  try {
    if (!isAiCreditsUiEnabled()) {
      return { visible: false, reason: "ui_disabled" };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { visible: false, reason: "not_authenticated" };
    }

    // When enforcement is off, hide the bar to avoid confusing users
    // with a credit balance that isn't being tracked yet.
    if (!isAiCreditsEnforcementEnabled()) {
      return { visible: false, reason: "legacy_mode" };
    }

    // Attempt to resolve plan and ensure monthly credits.
    // Both are no-ops if engine is unavailable; ok=false triggers legacy mode.
    const ensureResult = await ensureMonthlyCreditsForUser(user.id);
    if (!ensureResult.ok) {
      if (ensureResult.reason === "CREDIT_ENGINE_UNAVAILABLE") {
        return { visible: false, reason: "engine_unavailable" };
      }
      if (
        ensureResult.reason === "free_plan_uses_legacy" ||
        ensureResult.reason === "plan_resolution_failed"
      ) {
        return { visible: false, reason: "plan_not_ready" };
      }
      return { visible: false, reason: "plan_not_ready" };
    }

    // Resolve plan type for display
    const resolved = await resolveUserCreditPlan(user.id);

    // Fetch balance — may fail if engine is unavailable
    let balance;
    try {
      balance = await getCreditBalance(user.id);
    } catch (err) {
      if (err instanceof CreditError && err.code === "CREDIT_ENGINE_UNAVAILABLE") {
        return { visible: false, reason: "engine_unavailable" };
      }
      // Any other error: hide the bar rather than breaking the UI
      console.error("[ai-credits-ui] getCreditBalance failed:", safeErrorInfo(err));
      return { visible: false, reason: "engine_unavailable" };
    }

    const status = calculateStatus(
      balance.balance,
      balance.monthlyGrant,
      balance.usedThisPeriod,
      balance.periodStart,
      balance.periodEnd
    );

    return {
      visible: true,
      mode: "credits",
      balance: balance.balance,
      monthlyGrant: balance.monthlyGrant,
      usedThisPeriod: balance.usedThisPeriod,
      periodStart: balance.periodStart,
      periodEnd: balance.periodEnd,
      planType: resolved.planType,
      status,
      activeLots: balance.activeLots
        .filter((lot) => lot.creditsRemaining > 0)
        .map((lot) => ({
          sourceType: lot.sourceType,
          creditsRemaining: lot.creditsRemaining,
          expiresAt: lot.expiresAt,
        })),
      message: STATUS_MESSAGES[status],
    };
  } catch (err) {
    // Top-level safety net: never break the app layout
    console.error("[ai-credits-ui] Unexpected error in getAiCreditsUiState:", safeErrorInfo(err));
    return { visible: false, reason: "engine_unavailable" };
  }
}

// ── getAiOperationEstimateForUi ──────────────────────────────────────────────
// Returns credit cost estimates for a specific operation for use in
// pre-confirmation dialogs. Safe: never throws, returns ok:false on any failure.

export async function getAiOperationEstimateForUi(
  operationType: string
): Promise<AiOperationEstimateResult> {
  try {
    if (!isAiCreditsUiEnabled()) {
      return { ok: false, reason: "ui_disabled" };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { ok: false, reason: "not_authenticated" };
    }

    if (!isAiCreditsEnforcementEnabled()) {
      return { ok: false, reason: "legacy_mode" };
    }

    const estimate = await estimateCredits(operationType, "standard");

    return {
      ok: true,
      operationType: estimate.operationType,
      displayName: estimate.displayName,
      creditsEstimate: estimate.creditsEstimate,
      creditsMin: estimate.creditsMin,
      creditsMax: estimate.creditsMax,
      requiresConfirmation: estimate.requiresConfirmation,
      hasAhorroMode: estimate.hasAhorroMode,
      ahorroEstimate: estimate.ahorroEstimate,
      hasCompletoMode: estimate.hasCompletoMode,
      completoEstimate: estimate.completoEstimate,
    };
  } catch (err) {
    if (err instanceof CreditError) {
      if (
        err.code === "CREDIT_ENGINE_UNAVAILABLE" ||
        err.code === "INVALID_OPERATION_TYPE"
      ) {
        return {
          ok: false,
          reason: err.code === "INVALID_OPERATION_TYPE" ? "not_found" : "engine_unavailable",
        };
      }
    }
    console.error("[ai-credits-ui] getAiOperationEstimateForUi failed:", safeErrorInfo(err));
    return { ok: false, reason: "engine_unavailable" };
  }
}

// ── getAiCreditEstimateWithBalance ───────────────────────────────────────────
// Returns the operation estimate + user's current balance in one round-trip.
// Used by AiCreditEstimateBox to show cost info before the user clicks generate.
// Safe: never throws, returns ok:false on any failure or when system is off.
//
// Uses the authenticated user's Supabase client to query ai_operation_catalog
// directly (not the service client) so the existing RLS policy for authenticated
// users covers the read, avoiding any dependency on the service role key being
// correctly configured in the Vercel Preview environment.
// Balance fetch still uses getCreditBalance (security-definer RPC, safe for any role).

export async function getAiCreditEstimateWithBalance(
  operationType: string
): Promise<{ ok: boolean; estimate: AiOperationEstimate | null; balance: number | null }> {
  try {
    if (!isAiCreditsUiEnabled() || !isAiCreditsEnforcementEnabled()) {
      return { ok: false, estimate: null, balance: null };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { ok: false, estimate: null, balance: null };
    }

    // Query the catalog with the authenticated user's client.
    // RLS policy "Authenticated users can read active AI operations" covers this read.
    // This avoids relying on the service role key bypassing RLS, which may not be
    // configured in all Preview deployments.
    const { data: catalogRow, error: catalogError } = await supabase
      .from("ai_operation_catalog")
      .select(
        "operation_type, display_name, credits_estimate, credits_min, credits_max, requires_confirmation, has_ahorro_mode, credits_ahorro_estimate, has_completo_mode, credits_completo_estimate"
      )
      .eq("operation_type", operationType)
      .eq("active", true)
      .single();

    if (catalogError || !catalogRow) {
      console.error(
        "[ai-credits-ui] getAiCreditEstimateWithBalance catalog error for",
        operationType,
        safeErrorInfo(catalogError)
      );
      return { ok: false, estimate: null, balance: null };
    }

    const estimate: AiOperationEstimate = {
      operationType: catalogRow.operation_type,
      displayName: catalogRow.display_name,
      creditsEstimate: catalogRow.credits_estimate,
      creditsMin: catalogRow.credits_min,
      creditsMax: catalogRow.credits_max,
      requiresConfirmation: catalogRow.requires_confirmation,
      hasAhorroMode: catalogRow.has_ahorro_mode,
      ahorroEstimate: catalogRow.credits_ahorro_estimate ?? null,
      hasCompletoMode: catalogRow.has_completo_mode,
      completoEstimate: catalogRow.credits_completo_estimate ?? null,
    };

    // Balance via security-definer RPC — works regardless of client role.
    let balance: number | null = null;
    try {
      const bal = await getCreditBalance(user.id);
      balance = bal.balance;
    } catch (balErr) {
      console.error("[ai-credits-ui] getAiCreditEstimateWithBalance balance error:", safeErrorInfo(balErr));
      // Non-fatal: box shows estimate without balance info.
    }

    return { ok: true, estimate, balance };
  } catch (err) {
    console.error("[ai-credits-ui] getAiCreditEstimateWithBalance unexpected error:", safeErrorInfo(err));
    return { ok: false, estimate: null, balance: null };
  }
}
