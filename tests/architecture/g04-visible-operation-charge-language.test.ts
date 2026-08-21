import { describe, it, expect } from "vitest";
import fs from "fs";

describe("G04 — No Visible Per-Operation Charge / Credit Cost Language", () => {
  const MONTHLY_PLAN_BUTTON_FILE =
    "src/components/monthly-planning/monthly-plan-generate-material-button.tsx";

  it("Monthly planning generate material button exists and is readable", () => {
    expect(fs.existsSync(MONTHLY_PLAN_BUTTON_FILE)).toBe(true);
    const content = fs.readFileSync(MONTHLY_PLAN_BUTTON_FILE, "utf8");
    expect(content.length).toBeGreaterThan(0);
  });

  it("Monthly planning generate material button contains NO historical 'Se cobrará...' copy", () => {
    const content = fs.readFileSync(MONTHLY_PLAN_BUTTON_FILE, "utf8");
    const lower = content.toLowerCase();

    // Historical defect strings
    expect(content).not.toContain("Se cobrará una sola vez por el paquete completo");
    expect(content).not.toContain("Se cobrará una sola vez por el paquete semanal seleccionado");
    expect(lower).not.toContain("se cobrará");
    expect(lower).not.toContain("se cobrara");
    expect(lower).not.toContain("costo por operación");
    expect(lower).not.toContain("precio por operación");
    expect(lower).not.toContain("por operación");
    expect(lower).not.toContain("se descontarán");
    expect(lower).not.toContain("descontará créditos");
  });

  it("Monthly planning generate material button renders neutral generation copy", () => {
    const content = fs.readFileSync(MONTHLY_PLAN_BUTTON_FILE, "utf8");
    expect(content).toContain("Se generará el paquete semanal seleccionado.");
    expect(content).toContain("description={`Profe A+ generará: ${selectedLabels}.`}");
  });

  it("Subscription pricing remains valid and distinct from per-operation charging", () => {
    const billingContent = fs.readFileSync("src/app/app/billing/page.tsx", "utf8");
    const cardContent = fs.readFileSync(
      "src/components/subscription/profea-plus-plan-card.tsx",
      "utf8"
    );

    // Subscription pricing is valid
    expect(cardContent).toContain("USD 22");
    expect(cardContent).toContain("/mes");
    expect(billingContent).toContain("Profe A+");

    // Per-operation charging remains absent
    const lowerCard = cardContent.toLowerCase();
    expect(lowerCard).not.toContain("costo por operación");
    expect(lowerCard).not.toContain("se cobrará por");
  });
});
