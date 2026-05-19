// Server-only credit engine wrapper.
// Do not import this file from client components.

import { createServiceClient } from "@/lib/supabase/service";
import { startOfMonth, endOfMonth } from "date-fns";

// ============================================================
// Types
// ============================================================

export type CreditPlanType =
  | "free"
  | "aula"
  | "avanza"
  | "potencia"
  | "admin"
  | "demo";

export type CreditMode =
  | "ahorro"
  | "standard"
  | "completo"
  | "presentacion"
  | "presentacion_imagenes";

export interface CreditBalance {
  balance: number;
  planType: CreditPlanType;
  monthlyGrant: number;
  periodStart: string | null;
  periodEnd: string | null;
  usedThisPeriod: number;
  activeLots: Array<{
    id: string;
    sourceType: string;
    creditsRemaining: number;
    expiresAt: string | null;
  }>;
}

export interface CreditEstimate {
  operationType: string;
  displayName: string;
  module: string;
  creditsEstimate: number;
  creditsMin: number;
  creditsMax: number;
  requiresConfirmation: boolean;
  hasAhorroMode: boolean;
  ahorroEstimate: number | null;
  hasCompletoMode: boolean;
  completoEstimate: number | null;
  mode: CreditMode;
  modelTier: string;
}

export interface CreditReservationResult {
  ok: boolean;
  idempotent: boolean;
  reservationId: string;
  estimatedCredits: number;
  balanceAfter: number;
  expiresAt: string;
  lotsUsed: number;
}

export interface CreditCommitResult {
  ok: boolean;
  idempotent: boolean;
  reservationId: string;
  estimatedCredits: number;
  finalCredits: number;
  refunded: number;
  balanceAfter: number;
}

export interface CreditRefundResult {
  ok: boolean;
  idempotent: boolean;
  reservationId: string;
  refunded: number;
  balanceAfter: number;
  reason: string;
}

export interface CreditGrantResult {
  ok: boolean;
  idempotent: boolean;
  creditsGranted: number;
  balanceAfter: number;
  lotId: string | null;
  planType: CreditPlanType;
}

export interface CreditRechargeResult {
  ok: boolean;
  idempotent: boolean;
  creditsGranted: number;
  balanceAfter: number;
  expiresAt: string;
  lotId: string | null;
}

// ============================================================
// CreditError — error tipado del motor de créditos
// ============================================================

export class CreditError extends Error {
  code: string;
  details?: unknown;

  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.name = "CreditError";
    this.code = code;
    this.details = details;
  }
}

const KNOWN_CODES = [
  "INSUFFICIENT_CREDITS",
  "INVALID_PLAN_TYPE",
  "INVALID_OPERATION_TYPE",
  "CREDIT_LOTS_INCONSISTENT",
  "RESERVATION_NOT_FOUND",
  "RESERVATION_NOT_PENDING",
  "RECHARGE_PRODUCT_NOT_FOUND",
  "INVALID_INPUT",
  "INVALID_MODE",
  "CREDIT_ENGINE_UNAVAILABLE",
] as const;

// Detects Supabase/PostgREST errors that indicate the credit engine migration
// has not been applied yet (tables or functions don't exist in the DB).
function isSupabaseMissingCreditSchemaError(error: {
  message?: string;
  details?: string;
  code?: string;
}): boolean {
  const text = `${error.message ?? ""} ${error.details ?? ""} ${error.code ?? ""}`.toLowerCase();
  return (
    text.includes("could not find the function") ||
    text.includes("function public.profea_") ||
    text.includes("does not exist") ||
    text.includes("schema cache") ||
    text.includes("ai_operation_catalog") ||
    text.includes("credit_wallets") ||
    text.includes("credit_lots") ||
    text.includes("credit_ledger") ||
    text.includes("profea_reserve_credits") ||
    text.includes("pgrst202") ||
    text.includes("42p01") ||
    text.includes("42883")
  );
}

function mapRpcError(error: {
  message?: string;
  details?: string;
  code?: string;
}): CreditError {
  if (isSupabaseMissingCreditSchemaError(error)) {
    return new CreditError(
      "CREDIT_ENGINE_UNAVAILABLE",
      "El motor de Créditos IA aún no está disponible en la base de datos.",
      error
    );
  }
  const msg = error.message ?? "Unknown credit engine error";
  for (const code of KNOWN_CODES) {
    if (msg.startsWith(code)) {
      return new CreditError(code, msg, error);
    }
  }
  return new CreditError("CREDIT_ENGINE_ERROR", msg, error);
}

// ============================================================
// Helpers internos
// ============================================================

function buildIdempotencyKey(prefix: string, ...parts: (string | number)[]): string {
  return `${prefix}:${parts.join(":")}`;
}

// ============================================================
// getCreditBalance
// Devuelve saldo consolidado y lotes del usuario.
// ============================================================

export async function getCreditBalance(userId: string): Promise<CreditBalance> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("profea_get_credit_balance", {
    p_user_id: userId,
  });
  if (error) throw mapRpcError(error);

  const raw = data as {
    balance: number;
    plan_type: CreditPlanType;
    monthly_grant: number;
    period_start: string | null;
    period_end: string | null;
    used_this_period: number;
    active_lots: Array<{
      id: string;
      source_type: string;
      credits_remaining: number;
      expires_at: string | null;
    }>;
  };

  return {
    balance: raw.balance,
    planType: raw.plan_type,
    monthlyGrant: raw.monthly_grant,
    periodStart: raw.period_start,
    periodEnd: raw.period_end,
    usedThisPeriod: raw.used_this_period,
    activeLots: (raw.active_lots ?? []).map((lot) => ({
      id: lot.id,
      sourceType: lot.source_type,
      creditsRemaining: lot.credits_remaining,
      expiresAt: lot.expires_at,
    })),
  };
}

// ============================================================
// estimateCredits
// Consulta ai_operation_catalog. No inserta nada.
// ============================================================

export async function estimateCredits(
  operationType: string,
  mode: CreditMode = "standard"
): Promise<CreditEstimate> {
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("ai_operation_catalog")
    .select("*")
    .eq("operation_type", operationType)
    .eq("active", true)
    .single();

  if (error) {
    if (isSupabaseMissingCreditSchemaError(error)) {
      throw new CreditError(
        "CREDIT_ENGINE_UNAVAILABLE",
        "El motor de Créditos IA aún no está disponible en la base de datos.",
        error
      );
    }
    // PGRST116 = PostgREST "The result contains 0 rows" from .single() → operation not found
    if (error.code === "PGRST116") {
      throw new CreditError(
        "INVALID_OPERATION_TYPE",
        `Operation '${operationType}' not found or inactive`,
        error
      );
    }
    throw mapRpcError(error);
  }

  if (!data) {
    throw new CreditError(
      "INVALID_OPERATION_TYPE",
      `Operation '${operationType}' not found or inactive`
    );
  }

  let creditsEstimate: number = data.credits_estimate;
  if (mode === "ahorro" && data.has_ahorro_mode && data.credits_ahorro_estimate != null) {
    creditsEstimate = data.credits_ahorro_estimate;
  } else if (mode === "completo" && data.has_completo_mode && data.credits_completo_estimate != null) {
    creditsEstimate = data.credits_completo_estimate;
  }

  return {
    operationType: data.operation_type,
    displayName: data.display_name,
    module: data.module,
    creditsEstimate,
    creditsMin: data.credits_min,
    creditsMax: data.credits_max,
    requiresConfirmation: data.requires_confirmation,
    hasAhorroMode: data.has_ahorro_mode,
    ahorroEstimate: data.credits_ahorro_estimate ?? null,
    hasCompletoMode: data.has_completo_mode,
    completoEstimate: data.credits_completo_estimate ?? null,
    mode,
    modelTier: data.model_tier,
  };
}

// ============================================================
// reserveCredits
// Reserva créditos antes de invocar IA (FIFO por vencimiento).
// ============================================================

export async function reserveCredits(input: {
  userId: string;
  operationType: string;
  estimatedCredits?: number;
  mode?: CreditMode;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
}): Promise<CreditReservationResult> {
  const supabase = createServiceClient();

  let estimatedCredits = input.estimatedCredits;
  if (!estimatedCredits) {
    const est = await estimateCredits(input.operationType, input.mode ?? "standard");
    estimatedCredits = est.creditsEstimate;
  }

  const idempotencyKey = input.idempotencyKey ?? crypto.randomUUID();

  const { data, error } = await supabase.rpc("profea_reserve_credits", {
    p_user_id:           input.userId,
    p_operation_type:    input.operationType,
    p_estimated_credits: estimatedCredits,
    p_mode:              input.mode ?? "standard",
    p_idempotency_key:   idempotencyKey,
    p_metadata:          input.metadata ?? {},
  });

  if (error) throw mapRpcError(error);

  const raw = data as {
    ok: boolean;
    idempotent: boolean;
    reservation_id: string;
    estimated_credits: number;
    balance_after: number;
    expires_at: string;
    lots_used: number;
  };

  return {
    ok: raw.ok,
    idempotent: raw.idempotent,
    reservationId: raw.reservation_id,
    estimatedCredits: raw.estimated_credits,
    balanceAfter: raw.balance_after,
    expiresAt: raw.expires_at,
    lotsUsed: raw.lots_used,
  };
}

// ============================================================
// commitCredits
// Confirma reserva tras éxito de la IA.
// ============================================================

export async function commitCredits(input: {
  reservationId: string;
  finalCredits?: number;
  metadata?: Record<string, unknown>;
}): Promise<CreditCommitResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("profea_commit_credits", {
    p_reservation_id: input.reservationId,
    p_final_credits:  input.finalCredits ?? null,
    p_metadata:       input.metadata ?? {},
  });

  if (error) throw mapRpcError(error);

  const raw = data as {
    ok: boolean;
    idempotent: boolean;
    reservation_id: string;
    estimated_credits: number;
    final_credits: number;
    refunded: number;
    balance_after: number;
  };

  return {
    ok: raw.ok,
    idempotent: raw.idempotent,
    reservationId: raw.reservation_id,
    estimatedCredits: raw.estimated_credits,
    finalCredits: raw.final_credits,
    refunded: raw.refunded,
    balanceAfter: raw.balance_after,
  };
}

// ============================================================
// refundCredits
// Reembolsa totalmente una reserva si falla la generación IA.
// ============================================================

export async function refundCredits(input: {
  reservationId: string;
  reason?: string;
  metadata?: Record<string, unknown>;
}): Promise<CreditRefundResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("profea_refund_credits", {
    p_reservation_id: input.reservationId,
    p_reason:         input.reason ?? "generation_failed",
    p_metadata:       input.metadata ?? {},
  });

  if (error) throw mapRpcError(error);

  const raw = data as {
    ok: boolean;
    idempotent: boolean;
    reservation_id: string;
    refunded: number;
    balance_after: number;
    reason: string;
  };

  return {
    ok: raw.ok,
    idempotent: raw.idempotent,
    reservationId: raw.reservation_id,
    refunded: raw.refunded,
    balanceAfter: raw.balance_after,
    reason: raw.reason,
  };
}

// ============================================================
// grantMonthlyCredits
// Otorga créditos mensuales según plan. Idempotente por período.
// ============================================================

export async function grantMonthlyCredits(input: {
  userId: string;
  planType: CreditPlanType;
  periodStart?: Date;
  periodEnd?: Date;
  source?: "plan_renewal" | "plan_activation" | "manual" | "correction" | "promo";
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
}): Promise<CreditGrantResult> {
  const supabase = createServiceClient();

  const now = new Date();
  const periodStart = input.periodStart ?? startOfMonth(now);
  const periodEnd   = input.periodEnd   ?? endOfMonth(now);

  const idempotencyKey =
    input.idempotencyKey ??
    buildIdempotencyKey(
      "monthly",
      input.userId,
      input.planType,
      periodStart.getFullYear(),
      periodStart.getMonth() + 1
    );

  const { data, error } = await supabase.rpc("profea_grant_monthly_credits", {
    p_user_id:         input.userId,
    p_plan_type:       input.planType,
    p_period_start:    periodStart.toISOString(),
    p_period_end:      periodEnd.toISOString(),
    p_source:          input.source ?? "plan_renewal",
    p_idempotency_key: idempotencyKey,
    p_metadata:        input.metadata ?? {},
  });

  if (error) throw mapRpcError(error);

  const raw = data as {
    ok: boolean;
    idempotent: boolean;
    credits_granted: number;
    balance_after: number;
    lot_id: string | null;
    plan_type: CreditPlanType;
  };

  return {
    ok: raw.ok,
    idempotent: raw.idempotent,
    creditsGranted: raw.credits_granted,
    balanceAfter: raw.balance_after,
    lotId: raw.lot_id ?? null,
    planType: raw.plan_type,
  };
}

// ============================================================
// applyCreditRecharge
// Aplica recarga one-shot tras pago aprobado. Idempotente por paymentId.
// ============================================================

export async function applyCreditRecharge(input: {
  userId: string;
  productCode: string;
  paymentId: string;
  metadata?: Record<string, unknown>;
}): Promise<CreditRechargeResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("profea_apply_credit_recharge", {
    p_user_id:      input.userId,
    p_product_code: input.productCode,
    p_payment_id:   input.paymentId,
    p_metadata:     input.metadata ?? {},
  });

  if (error) throw mapRpcError(error);

  const raw = data as {
    ok: boolean;
    idempotent: boolean;
    credits_granted: number;
    balance_after: number;
    expires_at: string;
    lot_id: string;
  };

  return {
    ok: raw.ok,
    idempotent: raw.idempotent,
    creditsGranted: raw.credits_granted,
    balanceAfter: raw.balance_after,
    expiresAt: raw.expires_at,
    lotId: raw.lot_id,
  };
}
