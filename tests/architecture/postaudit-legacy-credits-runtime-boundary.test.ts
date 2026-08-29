import { describe, it as test, expect } from "vitest";
import fs from "fs";
import path from "path";
import { PLANS, CANONICAL_PRICING_POLICY } from "@/lib/plans";
import { AI_MODES_UI } from "@/lib/ai-modes";
import { isAiCreditsUiEnabled, isAiCreditsEnforcementEnabled } from "@/lib/ai-credits-rollout";

function findSourceFiles(dir: string, exts = [".ts", ".tsx"]): string[] {
  let results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(findSourceFiles(fullPath, exts));
    } else if (exts.includes(path.extname(fullPath))) {
      results.push(fullPath.replace(/\\/g, "/"));
    }
  }
  return results;
}

describe("PA06 — Post-Audit Legacy Credits Runtime Boundary & UI Elimination", () => {
  const allAppRoutes = findSourceFiles("src/app");

  test("1. Rollout Flags: AI credits UI and enforcement are strictly disabled in production runtime", () => {
    expect(isAiCreditsUiEnabled()).toBe(false);
    expect(isAiCreditsEnforcementEnabled()).toBe(false);
  });

  test("2. Canonical Plans Contract: Exactly Gratis and Profe A+ visible ($22/mo USD, 22000 CLP)", () => {
    const visiblePlanKeys = Object.keys(PLANS);
    expect(visiblePlanKeys).toContain("free");
    expect(visiblePlanKeys).toContain("profeaplus");

    // Free plan name
    expect(PLANS.free.name).toBe("Gratis");

    // Paid plan name & pricing
    expect(PLANS.profeaplus.name).toBe("Profe A+");
    expect(PLANS.profeaplus.price).toBe(22);
    expect(CANONICAL_PRICING_POLICY.displayMonthlyPrice).toBe(22);
    expect(CANONICAL_PRICING_POLICY.checkoutByMarket.CL.monthlyAmount).toBe(22000);

    // Verify legacy names are not active plan options
    const legacyNames = ["Aula", "Avanza", "Potencia", "Premium"];
    for (const leg of legacyNames) {
      expect(PLANS.free.name).not.toBe(leg);
      expect(PLANS.profeaplus.name).not.toBe(leg);
    }
  });

  test("3. Canonical AI Modes Contract: Rápido, Recomendado, Avanzado decoupled from credits", () => {
    const labels = AI_MODES_UI.map((m) => m.label);
    expect(labels).toEqual(["Rápido", "Recomendado", "Avanzado"]);

    for (const mode of AI_MODES_UI) {
      expect(mode.description.toLowerCase()).not.toContain("crédito");
      expect(mode.description.toLowerCase()).not.toContain("costo");
      expect(mode.description.toLowerCase()).not.toContain("saldo");
    }
  });

  test("4. Recharge Checkout Action: createCreditRechargeCheckout is disabled and fails closed", () => {
    const rechargesPath = path.join(process.cwd(), "src/app/actions/ai-credit-recharges.ts");
    const content = fs.readFileSync(rechargesPath, "utf8");
    expect(content).toContain("throw new Error");
    expect(content).toMatch(/deshabilitado/i);
  });

  test("5. Credit Estimation & UI: getAiCreditEstimateWithBalance fails closed when flags disabled", () => {
    const creditsUiPath = path.join(process.cwd(), "src/app/actions/ai-credits-ui.ts");
    const content = fs.readFileSync(creditsUiPath, "utf8");
    expect(content).toContain("if (!isAiCreditsUiEnabled() || !isAiCreditsEnforcementEnabled())");
    expect(content).toContain("return { ok: false, estimate: null, balance: null }");
  });

  test("6. UI Components: AiCreditsBar renders null and displays no wallet", () => {
    const barPath = path.join(process.cwd(), "src/components/ai-credits/ai-credits-bar.tsx");
    const barContent = fs.readFileSync(barPath, "utf8");
    expect(barContent).toContain("return null;");
  });

  test("7. AI Safe Execution Bridge: runWithAiCredits delegates to runWithProfeaUsage without wallet mutation", () => {
    const guardPath = path.join(process.cwd(), "src/lib/ai-credit-guard.ts");
    const guardContent = fs.readFileSync(guardPath, "utf8");
    expect(guardContent).toContain("runWithProfeaUsage");
    expect(guardContent).not.toContain("reserveCredits");
    expect(guardContent).not.toContain("debitCredits");
  });

  test("8. No active UI routes render wallet balances or per-operation credit costs", () => {
    const userFacingPages = allAppRoutes.filter(
      (p) => !p.includes(".test.") && !p.includes(".spec.") && (p.endsWith("page.tsx") || p.endsWith("layout.tsx"))
    );

    for (const pagePath of userFacingPages) {
      const content = fs.readFileSync(pagePath, "utf8");
      expect(content).not.toMatch(/Saldo de cr[eé]ditos:\s*\d+/i);
      expect(content).not.toMatch(/Costo de operaci[oó]n:\s*\d+\s*cr[eé]ditos/i);
      expect(content).not.toMatch(/Recargar cr[eé]ditos/i);
    }
  });

  test("9. Subscription checkout route preserves Profe A+ plan and rejects topups", () => {
    const checkoutRoutePath = path.join(
      process.cwd(),
      "src/app/api/billing/profea-plus/checkout/route.ts"
    );
    const content = fs.readFileSync(checkoutRoutePath, "utf8");
    expect(content).toContain("Profe A+");
    expect(content).toContain("recharge");
    expect(content).not.toContain("topup_");
  });

  test("10. Webhook route preserves subscription entitlement sync without wallet credit topups", () => {
    const webhookPath = path.join(process.cwd(), "src/app/api/payments/webhook/route.ts");
    const content = fs.readFileSync(webhookPath, "utf8");
    expect(content).toContain("subscription");
    expect(content).not.toMatch(/grantCredits\(/);
  });
});
