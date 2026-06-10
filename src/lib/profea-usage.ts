import { recordUsageEvent } from "@/lib/usage";
import type { CreditMode } from "@/lib/credits";

export type RunWithProfeaUsageResult<T> = {
  result: T;
  credits: {
    engine: "profea_plus_bridge" | "credits" | "legacy";
    reservationId?: string;
    estimatedCredits?: number;
    finalCredits?: number;
    balanceAfter?: number;
    // Metadatos puente requeridos en PROMPT 16.3
    usageMode?: "profea_plus_bridge";
    visibleCredits?: boolean;
    legacyCreditsBypassed?: boolean;
    aiAccess?: "available";
    modelTier?: "current";
  };
};

export async function runWithProfeaUsage<T>(input: {
  userId: string;
  operationType: string;
  legacyEventType: string;
  mode?: CreditMode;
  metadata?: Record<string, unknown>;
  execute: () => Promise<T>;
}): Promise<RunWithProfeaUsageResult<T>> {
  const { userId, operationType, legacyEventType, mode, execute } = input;

  if (!userId) {
    throw new Error("Usuario no autenticado");
  }

  console.info(
    `[profea-usage-bridge] Operation: ${operationType} | User: ${userId} | Mode: ${mode || "standard"}`
  );

  // Ejecutamos la operación real de IA
  const result = await execute();

  // Mantenemos el conteo estadístico para el dashboard administrativo sin bloquear al usuario
  try {
    await recordUsageEvent(userId, legacyEventType, 1);
  } catch (err) {
    console.warn("[profea-usage-bridge] Failed to record usage event (best-effort):", err);
  }

  return {
    result,
    credits: {
      engine: "profea_plus_bridge",
      reservationId: `bridge-${Date.now()}`,
      estimatedCredits: 0,
      finalCredits: 0,
      balanceAfter: 99999, // Neutro inofensivo para la UI antigua si quedara algo
      // Metadatos transitorios de la fase 16.3
      usageMode: "profea_plus_bridge",
      visibleCredits: false,
      legacyCreditsBypassed: true,
      aiAccess: "available",
      modelTier: "current",
    },
  };
}
