import "server-only";

import { createServiceClient } from "@/lib/supabase/service";
import { grantMonthlyCredits, CreditError, type CreditPlanType } from "@/lib/credits";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import { isAiCreditsEnforcementEnabled } from "@/lib/ai-credits-rollout";
import { FREE_TRIAL_CREDITS } from "@/lib/plans";

// ── Admin detection ──────────────────────────────────────────────────────────
// Internal emails always resolve to "admin" plan regardless of profiles.plan.
const INTERNAL_ADMIN_EMAILS = new Set(["jorge.vitar.n@gmail.com"]);

function getEnvAllowlistEmails(): string[] {
  return (process.env.ADMIN_EMAIL_ALLOWLIST ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

// ── Plan mapping ─────────────────────────────────────────────────────────────
// Maps profiles.plan (canonical billing source) → CreditPlanType.
// Legacy plans: pro ($4990) → aula, premium ($9990) → potencia.
// Future credit-native plans pass through directly.
const PLAN_TO_CREDIT_PLAN: Record<string, CreditPlanType> = {
  // Free / legacy free
  free: "free",

  // Aula tier (native + legacy aliases)
  aula: "aula",
  pro: "aula",
  essential: "aula",
  basic: "aula",
  starter: "aula",

  // Avanza tier
  avanza: "avanza",
  professional: "avanza",

  // Potencia tier
  potencia: "potencia",
  premium: "potencia",
  power: "potencia",
  full: "potencia",

  // Demo / trial
  demo: "demo",
  pilot: "demo",
  piloto: "demo",
  trial: "demo",
};

// ── Types ────────────────────────────────────────────────────────────────────

export type ResolvedUserCreditPlan = {
  planType: CreditPlanType;
  source: "admin_internal" | "admin_env" | "admin_db" | "profile";
  rawPlan: string;
  isPaid: boolean;
  isAdmin: boolean;
};

export type CreditPeriod = {
  periodStart: Date;
  periodEnd: Date;
  periodYear: number;
  periodMonth: number; // 1-indexed
};

export type EnsureMonthlyCreditsResult = {
  ok: boolean;
  enabled: boolean;
  planType?: CreditPlanType;
  granted?: boolean;
  creditsGranted?: number;
  reason?: string;
};

// ── getCurrentCreditPeriod ───────────────────────────────────────────────────
// Returns calendar-month boundaries. Can be aligned to billing cycle later.

export function getCurrentCreditPeriod(now?: Date): CreditPeriod {
  const d = now ?? new Date();
  const year = d.getFullYear();
  const month = d.getMonth(); // 0-indexed
  return {
    periodStart: new Date(year, month, 1),
    periodEnd: new Date(year, month + 1, 1),
    periodYear: year,
    periodMonth: month + 1,
  };
}

// ── resolveUserCreditPlan ────────────────────────────────────────────────────
// Resolves the effective CreditPlanType for a user.
// Admin detection takes priority over profiles.plan.

export async function resolveUserCreditPlan(
  userId: string
): Promise<ResolvedUserCreditPlan> {
  const supabase = createServiceClient();

  // Attempt to get email for admin detection.
  let email: string | null = null;
  try {
    const { data } = await supabase.auth.admin.getUserById(userId);
    email = data?.user?.email ?? null;
  } catch {
    // Non-fatal: email-based admin checks will be skipped.
  }

  if (email) {
    const normalized = email.toLowerCase();

    // 1. Hardcoded internal admin (takes priority over everything)
    if (INTERNAL_ADMIN_EMAILS.has(normalized)) {
      return { planType: "admin", source: "admin_internal", rawPlan: "admin", isPaid: true, isAdmin: true };
    }

    // 2. ADMIN_EMAIL_ALLOWLIST env var (server bootstrap / emergency)
    if (getEnvAllowlistEmails().includes(normalized)) {
      return { planType: "admin", source: "admin_env", rawPlan: "admin", isPaid: true, isAdmin: true };
    }

    // 3. admin_users table (canonical DB admin list)
    const { data: adminRow } = await supabase
      .from("admin_users")
      .select("role, is_active")
      .eq("email", normalized)
      .eq("is_active", true)
      .maybeSingle();

    if (adminRow) {
      return { planType: "admin", source: "admin_db", rawPlan: "admin", isPaid: true, isAdmin: true };
    }
  }

  // Resolve from profiles.plan
  const { data: profile } = await supabase
    .from("profiles")
    .select("plan")
    .eq("user_id", userId)
    .single();

  const rawPlan = profile?.plan ?? "free";
  const planType: CreditPlanType = PLAN_TO_CREDIT_PLAN[rawPlan] ?? "free";

  return {
    planType,
    source: "profile",
    rawPlan,
    isPaid: planType !== "free",
    isAdmin: false,
  };
}

// ── ensureFreeTrialCredits ───────────────────────────────────────────────────
// Idempotently grants 100 one-time trial credits for free-plan users.
// Uses source_type='promo' + metadata.kind='free_trial' as the idempotency key.

type FreeTrialResult = { ok: boolean; granted: boolean; creditsGranted?: number };

async function ensureFreeTrialCredits(userId: string): Promise<FreeTrialResult> {
  const supabase = createServiceClient();

  // 1. Ensure wallet exists (RPC creates it if absent)
  const { error: walletErr } = await supabase.rpc("profea_ensure_credit_wallet", {
    p_user_id: userId,
  });
  if (walletErr) {
    console.error("[ai-credits-plan-bridge] ensureFreeTrialCredits wallet error:", safeErrorInfo(walletErr));
    return { ok: false, granted: false };
  }

  // 2. Check if trial lot already exists (idempotent)
  const { data: existing, error: checkErr } = await supabase
    .from("credit_lots")
    .select("id")
    .eq("user_id", userId)
    .eq("source_type", "promo")
    .contains("metadata", { kind: "free_trial" })
    .maybeSingle();

  if (checkErr) {
    console.error("[ai-credits-plan-bridge] ensureFreeTrialCredits check error:", safeErrorInfo(checkErr));
    return { ok: false, granted: false };
  }

  if (existing) {
    return { ok: true, granted: false };
  }

  // 3. Insert trial lot (service_role bypasses RLS)
  const expiresAt = new Date();
  expiresAt.setFullYear(expiresAt.getFullYear() + 1);

  const { error: insertErr } = await supabase.from("credit_lots").insert({
    user_id: userId,
    source_type: "promo",
    credits_granted: FREE_TRIAL_CREDITS,
    credits_remaining: FREE_TRIAL_CREDITS,
    expires_at: expiresAt.toISOString(),
    metadata: { kind: "free_trial" },
  });

  if (insertErr) {
    console.error("[ai-credits-plan-bridge] ensureFreeTrialCredits insert error:", safeErrorInfo(insertErr));
    return { ok: false, granted: false };
  }

  // Update cached wallet balance: read current balance then add trial credits.
  const { data: walletRow } = await supabase
    .from("credit_wallets")
    .select("balance")
    .eq("user_id", userId)
    .single();

  const newBalance = (walletRow?.balance ?? 0) + FREE_TRIAL_CREDITS;
  const { error: balanceErr } = await supabase
    .from("credit_wallets")
    .update({ balance: newBalance })
    .eq("user_id", userId);

  if (balanceErr) {
    // Non-fatal: lot exists, balance will be reconciled on next sync.
    console.error("[ai-credits-plan-bridge] ensureFreeTrialCredits balance update error:", safeErrorInfo(balanceErr));
  }

  return { ok: true, granted: true, creditsGranted: FREE_TRIAL_CREDITS };
}

// ── ensureMonthlyCreditsForUser ──────────────────────────────────────────────
// Idempotently grants monthly credits before each AI operation.
// Returns ok=false when traffic should fall back to the legacy usage system.

export async function ensureMonthlyCreditsForUser(
  userId: string
): Promise<EnsureMonthlyCreditsResult> {
  if (!isAiCreditsEnforcementEnabled()) {
    return { ok: false, enabled: false, reason: "enforcement_disabled" };
  }

  let resolved: ResolvedUserCreditPlan;
  try {
    resolved = await resolveUserCreditPlan(userId);
  } catch (err) {
    console.error("[ai-credits-plan-bridge] resolveUserCreditPlan failed:", safeErrorInfo(err));
    return { ok: false, enabled: true, reason: "plan_resolution_failed" };
  }

  // Free plan gets one-time trial credits (100 cr) instead of monthly grants.
  if (resolved.planType === "free") {
    const trial = await ensureFreeTrialCredits(userId);
    if (trial.ok) {
      return {
        ok: true,
        enabled: true,
        planType: "free",
        granted: trial.granted,
        creditsGranted: trial.creditsGranted,
      };
    }
    return { ok: false, enabled: true, planType: "free", reason: "free_trial_failed" };
  }

  const { periodStart, periodEnd } = getCurrentCreditPeriod();

  try {
    const grantResult = await grantMonthlyCredits({
      userId,
      planType: resolved.planType,
      periodStart,
      periodEnd,
      source: "plan_renewal",
    });

    return {
      ok: true,
      enabled: true,
      planType: resolved.planType,
      granted: !grantResult.idempotent,
      creditsGranted: grantResult.creditsGranted,
    };
  } catch (err) {
    if (err instanceof CreditError && err.code === "CREDIT_ENGINE_UNAVAILABLE") {
      return { ok: false, enabled: true, planType: resolved.planType, reason: "CREDIT_ENGINE_UNAVAILABLE" };
    }
    console.error("[ai-credits-plan-bridge] grantMonthlyCredits failed:", safeErrorInfo(err));
    return { ok: false, enabled: true, planType: resolved.planType, reason: "grant_failed" };
  }
}
