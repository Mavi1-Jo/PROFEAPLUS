import { AsyncLocalStorage } from "node:async_hooks";

/**
 * PROFEA-726: cuando la reserva atomica de cuota concede un nivel degradado
 * (is_degraded / applied_tier "basic"), la ejecucion de IA debe ir al modelo
 * mas barato disponible. El contexto viaja por AsyncLocalStorage desde
 * profea-usage hasta runAiGateway sin cambiar las firmas de los llamadores.
 */
const storage = new AsyncLocalStorage<{ degraded: boolean }>();

/** Modelo Gemini mas barato del catalogo del Gateway (ver PRICING_RATES). */
export const CHEAPEST_GEMINI_MODEL = "gemini-2.5-flash";

export function runWithQuotaTier<T>(degraded: boolean, fn: () => Promise<T>): Promise<T> {
  return storage.run({ degraded }, fn);
}

export function isDegradedQuotaTierActive(): boolean {
  return storage.getStore()?.degraded === true;
}
