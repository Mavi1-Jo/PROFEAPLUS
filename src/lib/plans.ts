import { startOfMonth, endOfMonth } from "date-fns";

// ── Planes oficiales Profe A+ ─────────────────────────────────────────────────
// Fuente de verdad para precios, créditos IA mensuales y nombres visibles en UI.
// Planes legacy (pro, premium) se mantienen como compatibilidad para usuarios
// existentes en BD — no deben mostrarse como planes comerciales finales.
export const PLANS = {
  free: {
    limit: 10,
    creditsMonthly: 0,
    name: "Gratis",
    price: 0,
  },
  aula: {
    limit: 2000,
    creditsMonthly: 2000,
    name: "Aula",
    price: 7990,
  },
  avanza: {
    limit: 6000,
    creditsMonthly: 6000,
    name: "Avanza",
    price: 14990,
  },
  potencia: {
    limit: 15000,
    creditsMonthly: 15000,
    name: "Potencia",
    price: 24990,
  },
  // Legacy — solo para compatibilidad con profiles.plan existentes en BD.
  pro: {
    limit: 2000,
    creditsMonthly: 2000,
    name: "Aula",
    price: 7990,
  },
  premium: {
    limit: 15000,
    creditsMonthly: 15000,
    name: "Potencia",
    price: 24990,
  },
};

// Créditos gratis otorgados una sola vez al registrarse (~10 acciones livianas).
export const FREE_TRIAL_CREDITS = 100;

export const OFFICIAL_PLAN_IDS = ["aula", "avanza", "potencia"] as const;
export type OfficialPlanId = (typeof OFFICIAL_PLAN_IDS)[number];

// Maps legacy plan IDs stored in profiles.plan to the canonical official plan ID.
export const LEGACY_PLAN_ID_MAP: Record<string, OfficialPlanId> = {
  pro: "aula",
  premium: "potencia",
};

export type PlanType = keyof typeof PLANS;

export function getPlanLimits(plan: PlanType) {
  return PLANS[plan] ?? PLANS.free;
}

export function getCurrentMonthWindow() {
  const now = new Date();
  return {
    start: startOfMonth(now),
    end: endOfMonth(now),
  };
}
