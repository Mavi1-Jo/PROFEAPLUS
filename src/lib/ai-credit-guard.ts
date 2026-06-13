// Server-only helper for gradual AI Credits rollout.
// Do not import from client components.

import {
  CreditError,
  estimateCredits,
  reserveCredits,
  commitCredits,
  refundCredits,
  type CreditMode,
  type CreditReservationResult,
} from "@/lib/credits";
import { assertWithinPlanLimit, recordUsageEvent } from "@/lib/usage";
import { isAiCreditsEnforcementEnabled } from "@/lib/ai-credits-rollout";
import { ensureMonthlyCreditsForUser } from "@/lib/ai-credits-plan-bridge";

export type RunWithAiCreditsResult<T> = {
  result: T;
  credits: {
    engine: "credits" | "legacy";
    reservationId?: string;
    estimatedCredits?: number;
    finalCredits?: number;
    balanceAfter?: number;
  };
};

// Wraps an AI call with the full reserve → execute → commit/refund cycle.
// Falls back to the legacy usage system only when the credit engine migration is not yet
// applied (CREDIT_ENGINE_UNAVAILABLE). Other credit errors surface as user-visible errors.
export async function runWithAiCredits<T>(input: {
  userId: string;
  operationType: string;
  legacyEventType: string;
  mode?: CreditMode;
  metadata?: Record<string, unknown>;
  execute: () => Promise<T>;
}): Promise<RunWithAiCreditsResult<T>> {
  const { userId, operationType, legacyEventType, mode, metadata, execute } = input;

  // Feature flag: when disabled, all AI operations use the legacy usage system.
  if (!isAiCreditsEnforcementEnabled()) {
    return runLegacyFallback({ userId, legacyEventType, execute });
  }

  // Idempotently grant monthly credits before reserving.
  // Returns ok=false for free plan, engine unavailable, or any grant failure → legacy.
  const ensureResult = await ensureMonthlyCreditsForUser(userId);
  if (!ensureResult.ok) {
    console.info(
      "[ai-credit-guard] ensureMonthlyCredits not ok, falling back to legacy:",
      ensureResult.reason
    );
    return runLegacyFallback({ userId, legacyEventType, execute });
  }

  // Phase 1: estimate credits + reserve (validates balance)
  let reservation: CreditReservationResult | undefined;
  try {
    const estimate = await estimateCredits(operationType, mode ?? "standard");
    reservation = await reserveCredits({
      userId,
      operationType,
      estimatedCredits: estimate.creditsEstimate,
      mode: mode ?? "standard",
      metadata,
    });
  } catch (err) {
    if (err instanceof CreditError && err.code === "INSUFFICIENT_CREDITS") {
      throw new Error(
        "No tienes Créditos IA suficientes para esta operación. Puedes revisar tu saldo, cambiar a modo ahorro o recargar Créditos IA."
      );
    }
    // Migration not applied yet → safe legacy fallback
    if (err instanceof CreditError && err.code === "CREDIT_ENGINE_UNAVAILABLE") {
      console.warn("[ai-credit-guard] Credit engine unavailable, falling back to legacy:", err.message);
      return runLegacyFallback({ userId, legacyEventType, execute });
    }
    // Any other CreditError is a real error (bad operationType, engine error, etc.) — surface it.
    if (err instanceof CreditError) {
      console.error("[ai-credit-guard] Credit engine error:", err.code, err.message);
      throw new Error(
        "No pudimos validar tus Créditos IA en este momento. Intenta nuevamente."
      );
    }
    throw err;
  }

  // Phase 2: execute AI (reservation is live)
  let result: T;
  try {
    result = await execute();
  } catch (aiError) {
    // AI failed → refund reserved credits before rethrowing
    try {
      await refundCredits({
        reservationId: reservation.reservationId,
        reason: "generation_failed",
        metadata: { operationType, ...metadata },
      });
    } catch (refundErr) {
      console.warn("[ai-credit-guard] Refund failed after AI error:", refundErr);
    }
    throw aiError;
  }

  // Phase 3: commit (AI succeeded — finalize credit consumption)
  let finalCredits: number | undefined;
  let balanceAfter: number | undefined;
  try {
    const commit = await commitCredits({ reservationId: reservation.reservationId });
    finalCredits = commit.finalCredits;
    balanceAfter = commit.balanceAfter;
  } catch (commitErr) {
    // Commit failed after a successful AI run — credits are in an inconsistent state.
    // Attempt to refund so the user's balance is restored and they can retry.
    console.error("[ai-credit-guard] Commit failed after successful AI execution:", commitErr);
    try {
      await refundCredits({
        reservationId: reservation.reservationId,
        reason: "commit_failed",
        metadata: { operationType, ...metadata },
      });
    } catch (refundErr) {
      console.error("[ai-credit-guard] Refund also failed after commit failure:", refundErr);
      throw new Error(
        "La generación terminó, pero no pudimos cerrar correctamente el uso de Créditos IA. Intenta nuevamente o contacta soporte."
      );
    }
    throw new Error(
      "La generación terminó, pero no pudimos confirmar el uso de Créditos IA. No se descontaron créditos; intenta nuevamente."
    );
  }

  return {
    result,
    credits: {
      engine: "credits",
      reservationId: reservation.reservationId,
      estimatedCredits: reservation.estimatedCredits,
      finalCredits,
      balanceAfter,
    },
  };
}

async function runLegacyFallback<T>(input: {
  userId: string;
  legacyEventType: string;
  execute: () => Promise<T>;
}): Promise<RunWithAiCreditsResult<T>> {
  const { userId, legacyEventType, execute } = input;

  const withinLimit = await assertWithinPlanLimit(userId, legacyEventType, 1);
  if (!withinLimit) {
    throw new Error(
      "Has alcanzado el límite de uso de IA de tu plan. Puedes esperar al próximo ciclo o mejorar tu plan."
    );
  }

  const result = await execute();
  await recordUsageEvent(userId, legacyEventType, 1);

  return { result, credits: { engine: "legacy" } };
}
