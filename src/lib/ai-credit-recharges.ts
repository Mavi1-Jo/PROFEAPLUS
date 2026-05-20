// Server-only helpers for AI Credits recharge payments.
// Do not import from client components.

import { applyCreditRecharge, CreditError } from "@/lib/credits";

// ── Product codes ─────────────────────────────────────────────────────────────
// NOTE: Actual codes in DB migration differ from the original design doc.
// Design doc expected: credits_1000 / credits_3000 / credits_6000
// Actual migration codes: recharge_1000_90d / recharge_3000_90d / recharge_6000_90d

export type CreditRechargeProductCode =
  | "recharge_1000_90d"
  | "recharge_3000_90d"
  | "recharge_6000_90d";

export const CREDIT_RECHARGE_CATALOG: Record<
  CreditRechargeProductCode,
  { displayName: string; credits: number; priceCLP: number; expiresAfterDays: number }
> = {
  recharge_1000_90d: {
    displayName: "+1.000 Créditos IA",
    credits: 1000,
    priceCLP: 4990,
    expiresAfterDays: 90,
  },
  recharge_3000_90d: {
    displayName: "+3.000 Créditos IA",
    credits: 3000,
    priceCLP: 11990,
    expiresAfterDays: 90,
  },
  recharge_6000_90d: {
    displayName: "+6.000 Créditos IA",
    credits: 6000,
    priceCLP: 19990,
    expiresAfterDays: 90,
  },
};

const VALID_CODES = new Set<string>(Object.keys(CREDIT_RECHARGE_CATALOG));

export function isCreditRechargeProductCode(code: unknown): code is CreditRechargeProductCode {
  return typeof code === "string" && VALID_CODES.has(code);
}

// ── Metadata helpers ──────────────────────────────────────────────────────────
// MercadoPago may return metadata keys in snake_case in webhook payloads,
// even when they were set in camelCase. Both forms are accepted here.

export function isCreditRechargeMetadata(
  metadata: unknown
): metadata is { kind: "ai_credit_recharge"; userId: string; productCode: string } {
  if (!metadata || typeof metadata !== "object") return false;
  const m = metadata as Record<string, unknown>;
  const kind = m.kind;
  const userId = m.userId ?? m.user_id;
  const productCode = m.productCode ?? m.product_code;
  return (
    kind === "ai_credit_recharge" &&
    typeof userId === "string" &&
    userId.length > 0 &&
    typeof productCode === "string" &&
    productCode.length > 0
  );
}

export function extractRechargeMetadata(
  metadata: Record<string, unknown>
): { userId: string; productCode: string } | null {
  const userId = (metadata.userId ?? metadata.user_id) as string | undefined;
  const productCode = (metadata.productCode ?? metadata.product_code) as string | undefined;
  if (!userId || !productCode) return null;
  return { userId, productCode };
}

export function buildCreditRechargeMetadata(input: {
  userId: string;
  productCode: string;
}): { kind: "ai_credit_recharge"; userId: string; productCode: string } {
  return {
    kind: "ai_credit_recharge",
    userId: input.userId,
    productCode: input.productCode,
  };
}

// ── applyApprovedCreditRechargePayment ────────────────────────────────────────
// Applies an approved MercadoPago payment as an AI Credits recharge.
// Idempotent: safe to call multiple times with the same paymentId.

export async function applyApprovedCreditRechargePayment(input: {
  paymentId: string;
  userId: string;
  productCode: string;
  metadata?: Record<string, unknown>;
}): Promise<{
  ok: true;
  idempotent?: boolean;
  creditsGranted?: number;
  balanceAfter?: number;
}> {
  const { paymentId, userId, productCode, metadata } = input;

  if (!isCreditRechargeProductCode(productCode)) {
    console.error(`[ai-credits-recharge] invalid metadata — unknown productCode: ${productCode}`);
    throw new CreditError(
      "RECHARGE_PRODUCT_NOT_FOUND",
      `Product '${productCode}' not in catalog`
    );
  }

  const result = await applyCreditRecharge({
    userId,
    productCode,
    paymentId,
    metadata: metadata ?? {},
  });

  if (result.idempotent) {
    console.info(`[ai-credits-recharge] payment already applied: paymentId=${paymentId}`);
  } else {
    console.info(
      `[ai-credits-recharge] recharge applied: paymentId=${paymentId} → ${result.creditsGranted} Créditos IA`
    );
  }

  return {
    ok: true,
    idempotent: result.idempotent,
    creditsGranted: result.creditsGranted,
    balanceAfter: result.balanceAfter,
  };
}
