import { startOfMonth, endOfMonth } from "date-fns";

// ── Planes oficiales Profe A+ ─────────────────────────────────────────────────
// Fuente de verdad para precios, créditos IA mensuales y nombres visibles en UI.
// El nuevo plan único es PROFEA+. Los planes anteriores se marcan como legacy
// y se mantienen por compatibilidad en la base de datos.
export const PLANS = {
  free: {
    limit: 10,
    creditsMonthly: 0,
    name: "Gratis",
    price: 0,
  },
  profeaplus: {
    limit: 50000, // Uso justo mensual estimado
    creditsMonthly: 0, // Ya no usa créditos explícitos
    name: "Profe A+",
    price: 22, // USD
  },
  aula: {
    limit: 2000,
    creditsMonthly: 2000,
    name: "Aula (Legacy)",
    price: 7990,
  },
  avanza: {
    limit: 6000,
    creditsMonthly: 6000,
    name: "Avanza (Legacy)",
    price: 14990,
  },
  potencia: {
    limit: 15000,
    creditsMonthly: 15000,
    name: "Potencia (Legacy)",
    price: 24990,
  },
  // Legacy — solo para compatibilidad con profiles.plan existentes en BD.
  pro: {
    limit: 2000,
    creditsMonthly: 2000,
    name: "Aula (Legacy)",
    price: 7990,
  },
  premium: {
    limit: 15000,
    creditsMonthly: 15000,
    name: "Potencia (Legacy)",
    price: 24990,
  },
};

// Créditos gratis otorgados una sola vez al registrarse (~10 acciones livianas).
export const FREE_TRIAL_CREDITS = 100;

export const CANONICAL_PRICING_POLICY = {
  planId: "profea_plus",
  displayCurrency: "USD",
  displayMonthlyPrice: 22,
  checkoutByMarket: {
    CL: {
      provider: "mercadopago",
      currency: "CLP",
      monthlyAmount: 22000,
      pricingPolicy: "FIXED_LOCAL_PRICE",
    },
  },
} as const;

export const CANONICAL_MP_PLAN_AMOUNT = CANONICAL_PRICING_POLICY.checkoutByMarket.CL.monthlyAmount;
export const CANONICAL_MP_PLAN_CURRENCY = CANONICAL_PRICING_POLICY.checkoutByMarket.CL.currency;

export const OFFICIAL_PLAN_IDS = ["profeaplus"] as const;
export type OfficialPlanId = (typeof OFFICIAL_PLAN_IDS)[number];

// Maps legacy plan IDs stored in profiles.plan to the canonical official plan ID.
export const LEGACY_PLAN_ID_MAP: Record<string, OfficialPlanId | "aula" | "potencia" | "avanza"> = {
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
