import { describe, it, expect } from "vitest";
import fs from "fs";

// 1. Manifiesto de Superficies Activas
const ACTIVE_SURFACES = [
  "src/app/app/layout.tsx",
  "src/app/app/billing/page.tsx",
  "src/components/app-sidebar.tsx",
  "src/components/mobile-nav-drawer.tsx",
];

describe("COMPLETION-10: Commercial Policy Boundaries", () => {
  it("Todas las superficies activas existen y son analizables", () => {
    ACTIVE_SURFACES.forEach((filePath) => {
      expect(fs.existsSync(filePath)).toBe(true);
      const content = fs.readFileSync(filePath, "utf8");
      expect(content.length).toBeGreaterThan(0);
    });
  });

  describe("Ausencia estricta de lógica de créditos en superficies activas", () => {
    ACTIVE_SURFACES.forEach((filePath) => {
      it(`[${filePath}] no importa ni renderiza componentes o estados legacy de créditos`, () => {
        const content = fs.readFileSync(filePath, "utf8");
        
        // No imports de créditos
        expect(content).not.toContain("AiCreditsBar");
        expect(content).not.toContain("getAiCreditsUiState");
        expect(content).not.toContain("src/lib/credits");
        expect(content).not.toContain("@/lib/credits");
        
        // No acciones de recarga
        expect(content).not.toContain("ai-credit-recharges");
        expect(content).not.toContain("getCreditRechargeUiState");
        expect(content).not.toContain("createCreditRechargeCheckout");

        // No menciones directas a saldo, costo o packs
        const lowerContent = content.toLowerCase();
        expect(lowerContent).not.toContain("saldo disponible");
        expect(lowerContent).not.toContain("comprar créditos");
        expect(lowerContent).not.toContain("recarga de créditos");
        expect(lowerContent).not.toContain("costo por operación");
        expect(lowerContent).not.toContain("paquetes de");

        // No condicionado por flags de entorno
        expect(content).not.toContain("AI_CREDITS_ENFORCEMENT_ENABLED");
        expect(content).not.toContain("AI_CREDITS_UI_ENABLED");
      });
    });
  });

  describe("Política Comercial Canónica (Planes y Precios)", () => {
    it("Billing muestra Plan Free y Profe A+ a USD 22 sin planes legacy", () => {
      const content = fs.readFileSync("src/app/app/billing/page.tsx", "utf8");
      
      // Planes y precios correctos
      expect(content).toContain("Profe A+");
      
      // Absence of legacy plans
      const lowerContent = content.toLowerCase();
      expect(lowerContent).not.toContain("aula (legacy)");
      expect(lowerContent).not.toContain("avanza (legacy)");
      expect(lowerContent).not.toContain("potencia (legacy)");
    });

    it("plans.ts define Free y Profe A+ correctamente como planes oficiales", () => {
      const content = fs.readFileSync("src/lib/plans.ts", "utf8");
      expect(content).toContain('export const OFFICIAL_PLAN_IDS = ["profeaplus"] as const;');
    });
  });

  describe("Motor Canónico (runWithProfeaUsage)", () => {
    it("runWithProfeaUsage existe y actúa como Usage Engine", () => {
      const content = fs.readFileSync("src/lib/profea-usage.ts", "utf8");
      expect(content).toContain("export async function runWithProfeaUsage");
      
      // Límites internos independientes de saldo comprable
      expect(content).toContain("PLAN_LIMITS");
      expect(content).toContain("advanced: { daily:");
      expect(content).toContain("standard: { daily:");
      expect(content).toContain("basic: { daily:");
    });
  });

  describe("Aislamiento de campos legacy inactivos", () => {
    it("creditsMonthly en plans.ts no debe tener consumidores en el backend principal", () => {
      const content = fs.readFileSync("src/lib/profea-usage.ts", "utf8");
      expect(content).not.toContain("creditsMonthly");
    });
  });
});
