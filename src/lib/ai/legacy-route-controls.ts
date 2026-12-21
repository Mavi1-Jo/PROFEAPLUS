import { AiorchCutoverError } from "@/lib/ai-orchestration/runtime-router/cutover-authority";
import { getControlPlaneBudgetGuard } from "@/lib/ai-orchestration/control-plane/budget-guard";
import { estimateAiRequestCostUsd, hasKnownPricingRate } from "@/lib/ai/token-cost-estimator";

/**
 * PROFEA-717/718 -- controles por pais, firewall economico y reserva de presupuesto
 * para la ruta AI Gateway legacy (la unica ruta de produccion).
 *
 * - Firewall economico (tarifa conocida, salida acotada, costo peor-caso): SIEMPRE se aplica.
 * - Pais y reserva de presupuesto: modo AI_LEGACY_ROUTE_CONTROLS
 *     "enforce" (bloquea) | "observe" (default: evalua, registra y NO bloquea).
 *   Se pasa a "enforce" cuando el Owner verifica que los perfiles productivos tienen
 *   procedencia de pais autoritativa y que existe presupuesto del plano de control.
 */
export type LegacyControlsMode = "enforce" | "observe";

export function resolveLegacyControlsMode(): LegacyControlsMode {
  return process.env.AI_LEGACY_ROUTE_CONTROLS === "enforce" ? "enforce" : "observe";
}

export const MAX_LEGACY_OUTPUT_TOKENS = 8192;
export const DEFAULT_LEGACY_OUTPUT_TOKENS = 2048;

export interface LegacyRouteControlsInput {
  readonly operation: string;
  readonly model: string;
  readonly provider: string;
  readonly userId?: string | null;
  readonly correlationId?: string | null;
  readonly runtimeEnv: string;
  readonly estimatedInputTokens: number;
  readonly maxOutputTokens?: number;
  readonly resolveCountry: (userId: string) => Promise<string>;
}

export interface LegacyRouteControlsResult {
  readonly worstCaseCostUsd: number;
  readonly countryCode: string | null;
  /** Libera la reserva (success=true confirma consumo con el costo real). */
  readonly settle: (success: boolean, actualCostUsd?: number) => Promise<void>;
}

const noopSettle = async () => {};

export function assertEconomicFirewall(input: Pick<LegacyRouteControlsInput, "model" | "provider" | "operation" | "estimatedInputTokens" | "maxOutputTokens">): number {
  if (!Number.isFinite(input.estimatedInputTokens) || input.estimatedInputTokens <= 0) {
    throw new AiorchCutoverError("AIORCH_ECONOMIC_DENIAL", "Input token estimate is unknown or zero. Economic firewall fails closed.");
  }
  if (!hasKnownPricingRate(input.model)) {
    throw new AiorchCutoverError("AIORCH_ECONOMIC_DENIAL", `Model '${input.model}' pricing rate is unknown. Economic firewall fails closed.`);
  }
  const max = input.maxOutputTokens;
  if (max !== undefined && (typeof max !== "number" || !Number.isFinite(max) || max <= 0 || max > MAX_LEGACY_OUTPUT_TOKENS)) {
    throw new AiorchCutoverError("AIORCH_ECONOMIC_DENIAL", `Unbounded or invalid maxOutputTokens fails closed. Max output exposure must be bounded <= ${MAX_LEGACY_OUTPUT_TOKENS}.`);
  }
  const worst = estimateAiRequestCostUsd(input.estimatedInputTokens, max ?? DEFAULT_LEGACY_OUTPUT_TOKENS, {
    provider: input.provider,
    model: input.model,
    operation: input.operation,
  });
  if (!Number.isFinite(worst) || worst <= 0) {
    throw new AiorchCutoverError("AIORCH_ECONOMIC_DENIAL", "Calculated worst-case cost exposure is invalid. Economic firewall fails closed.");
  }
  return worst;
}

export async function runLegacyRouteControls(input: LegacyRouteControlsInput): Promise<LegacyRouteControlsResult> {
  const mode = resolveLegacyControlsMode();

  // 1. Firewall economico: siempre.
  const worstCaseCostUsd = assertEconomicFirewall(input);

  // 2. Pais (solo cuando hay usuario: llamadas de sistema no tienen cuenta).
  let countryCode: string | null = null;
  if (input.userId && input.userId.trim() !== "") {
    countryCode = await input.resolveCountry(input.userId);
    if (countryCode === "UNKNOWN") {
      if (mode === "enforce") {
        throw new AiorchCutoverError("AIORCH_COUNTRY_BLOCKED", "Execution blocked: account country is UNKNOWN. Inference requires an explicit, authoritative country.");
      }
      console.warn("[AI_LEGACY_CONTROLS] observe: country UNKNOWN would be blocked under enforce", { operation: input.operation });
    }
  }

  // 3. Reserva de presupuesto.
  if (input.runtimeEnv === "local" && mode !== "enforce") {
    return { worstCaseCostUsd, countryCode, settle: noopSettle };
  }
  const guard = getControlPlaneBudgetGuard();
  const workerId = input.userId || "gateway-worker";
  let reservationId: string | null = null;
  try {
    const res = await guard.reserveBudget(input.runtimeEnv, workerId, input.correlationId || null, worstCaseCostUsd);
    if (!res.reserved) {
      if (mode === "enforce") {
        throw new AiorchCutoverError("AIORCH_BUDGET_EXHAUSTED", `Budget reservation denied: ${res.rejectionReason || "BUDGET_EXHAUSTED"}`);
      }
      console.warn("[AI_LEGACY_CONTROLS] observe: budget reservation would be denied under enforce", { operation: input.operation, reason: res.rejectionReason });
    } else {
      reservationId = res.reservationId;
      if (reservationId) await guard.dispatchReservation(reservationId, workerId);
    }
  } catch (err) {
    if (err instanceof AiorchCutoverError) throw err;
    if (mode === "enforce") {
      throw new AiorchCutoverError("AIORCH_BUDGET_GUARD_ERROR", `Budget guard execution failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    console.warn("[AI_LEGACY_CONTROLS] observe: budget guard error would block under enforce", { operation: input.operation });
  }

  return {
    worstCaseCostUsd,
    countryCode,
    settle: async (success, actualCostUsd) => {
      if (!reservationId) return;
      try {
        await guard.releaseReservation(reservationId, success, success ? actualCostUsd : undefined);
      } catch {
        console.warn("[AI_LEGACY_CONTROLS] failed to settle budget reservation");
      }
    },
  };
}
