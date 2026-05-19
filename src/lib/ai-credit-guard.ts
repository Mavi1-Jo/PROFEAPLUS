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
// Falls back to the legacy usage system if the credit engine migration is not yet applied.
// Throws a friendly Error if the user has insufficient credits.
export async function runWithAiCredits<T>(input: {
  userId: string;
  operationType: string;
  legacyEventType: string;
  mode?: CreditMode;
  metadata?: Record<string, unknown>;
  execute: () => Promise<T>;
}): Promise<RunWithAiCreditsResult<T>> {
  const { userId, operationType, legacyEventType, mode, metadata, execute } = input;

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
    // Any other CreditError (table not found, RPC not found, engine error) → legacy fallback.
    // Safe degradation during the gradual rollout while migration may not be applied yet.
    if (err instanceof CreditError) {
      console.warn("[ai-credit-guard] Credit engine unavailable, falling back to legacy:", err.code, err.message);
      return runLegacyFallback({ userId, legacyEventType, execute });
    }
    throw err;
  }

  // Phase 2: execute AI (reservation is live)
  let result: T;
  try {
    result = await execute();
  } catch (aiError) {
    // AI failed → refund reserved credits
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

  // Phase 3: commit (AI succeeded, finalize credit consumption)
  let finalCredits: number | undefined;
  let balanceAfter: number | undefined;
  try {
    const commit = await commitCredits({ reservationId: reservation.reservationId });
    finalCredits = commit.finalCredits;
    balanceAfter = commit.balanceAfter;
  } catch (commitErr) {
    // Commit failed but AI already ran successfully — reservation expires in 15 min automatically.
    console.warn("[ai-credit-guard] Commit failed, reservation will expire:", commitErr);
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
