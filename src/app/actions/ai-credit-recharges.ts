"use server";

import { createClient } from "@/lib/supabase/server";
import { mpClient } from "@/lib/mercadopago";
import { Preference } from "mercadopago";
import { randomUUID } from "crypto";
import {
  buildCreditRechargeMetadata,
  CREDIT_RECHARGE_CATALOG,
  isCreditRechargeProductCode,
  type CreditRechargeProductCode,
} from "@/lib/ai-credit-recharges";
import { getCreditBalance, CreditError } from "@/lib/credits";
import {
  isAiCreditsUiEnabled,
  isAiCreditsEnforcementEnabled,
} from "@/lib/ai-credits-rollout";

// ── Types ─────────────────────────────────────────────────────────────────────

export type CreditRechargeUiState =
  | {
      available: false;
      reason:
        | "ui_disabled"
        | "enforcement_disabled"
        | "engine_unavailable"
        | "not_authenticated";
      message: string;
    }
  | {
      available: true;
      products: Array<{
        code: CreditRechargeProductCode;
        displayName: string;
        credits: number;
        priceCLP: number;
        expiresAfterDays: number;
      }>;
    };

// ── getCreditRechargeUiState ──────────────────────────────────────────────────
// Safe read-only helper. Never throws.
// Returns available:false when flags are off or engine is unreachable.

export async function getCreditRechargeUiState(): Promise<CreditRechargeUiState> {
  try {
    if (!isAiCreditsUiEnabled()) {
      return {
        available: false,
        reason: "ui_disabled",
        message: "La UI de Créditos IA está desactivada.",
      };
    }
    if (!isAiCreditsEnforcementEnabled()) {
      return {
        available: false,
        reason: "enforcement_disabled",
        message: "El motor de Créditos IA no está activo aún.",
      };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return {
        available: false,
        reason: "not_authenticated",
        message: "Inicia sesión para comprar recargas.",
      };
    }

    // Verify engine is reachable before offering purchase
    try {
      await getCreditBalance(user.id);
    } catch (err) {
      if (err instanceof CreditError && err.code === "CREDIT_ENGINE_UNAVAILABLE") {
        return {
          available: false,
          reason: "engine_unavailable",
          message: "El motor de Créditos IA no está disponible temporalmente.",
        };
      }
      // Other errors (e.g. no wallet yet) don't block — product list is static
    }

    const products = Object.entries(CREDIT_RECHARGE_CATALOG).map(([code, p]) => ({
      code: code as CreditRechargeProductCode,
      displayName: p.displayName,
      credits: p.credits,
      priceCLP: p.priceCLP,
      expiresAfterDays: p.expiresAfterDays,
    }));

    return { available: true, products };
  } catch {
    return {
      available: false,
      reason: "engine_unavailable",
      message: "Error verificando disponibilidad.",
    };
  }
}

// ── createCreditRechargeCheckout ──────────────────────────────────────────────
// Creates a MercadoPago Preference (one-time payment) for an AI Credits recharge.
// Guards: both flags + reachable engine required before creating a Preference.
// This action does NOT apply credits — that happens in the webhook after MP confirms.

export async function createCreditRechargeCheckout(
  productCode: string
): Promise<{ url: string }> {
  throw new Error("El sistema de recargas ha sido deshabilitado. La cuenta operará bajo el nuevo modelo Profe A+.");
}
