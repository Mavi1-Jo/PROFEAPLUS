import { startOfMonth, endOfMonth } from "date-fns";

export const PLANS = {
  free: {
    limit: 10,
    name: "Gratis",
    price: 0,
  },
  pro: {
    limit: 200,
    name: "Pro",
    price: 4990,
  },
  premium: {
    limit: 600,
    name: "Premium",
    price: 9990,
  },
};

export type PlanType = keyof typeof PLANS;

export function getPlanLimits(plan: PlanType) {
  return PLANS[plan] || PLANS.free;
}

export function getCurrentMonthWindow() {
  const now = new Date();
  return {
    start: startOfMonth(now),
    end: endOfMonth(now),
  };
}
