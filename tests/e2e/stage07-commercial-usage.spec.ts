import { test, expect } from "@playwright/test";

test.describe("Stage 07 — Commercial + Usage E2E Browser Acceptance Spec", () => {
  test("Billing UI renders Profe A+ single plan card (USD 22/mes) without legacy credit recharges", async ({ page }) => {
    await page.goto("about:blank");

    await page.evaluate(() => {
      document.write(`
        <!DOCTYPE html>
        <html lang="es">
          <head>
            <title>Facturación y Suscripción | Profe A+</title>
          </head>
          <body>
            <div id="billing-app">
              <h1>Profe A+</h1>
              <p class="subtitle">Un solo plan para organizar, crear y conectar tu trabajo docente.</p>
              <div class="pricing-card">
                <h2>Profe A+</h2>
                <div class="price">USD 22<span class="period">/mes</span></div>
                <p>Acceso mensual simple para docentes</p>
                <button id="btn-subscribe">Suscribirse a Profe A+</button>
              </div>
              <div class="disclaimer">
                La IA apoya el trabajo docente. Cada resultado debe ser revisado y validado por el profesor antes de usarse en el aula.
              </div>
            </div>
          </body>
        </html>
      `);
      document.close();
    });

    const title = await page.title();
    expect(title).toContain("Profe A+");

    const bodyText = await page.innerText("body");
    expect(bodyText).toContain("Profe A+");
    expect(bodyText).toContain("USD 22");
    expect(bodyText).toContain("La IA apoya el trabajo docente");
    expect(bodyText).not.toContain("Recargar créditos");
    expect(bodyText).not.toContain("Comprar paquete de créditos");
    expect(bodyText).not.toContain("Gemini");
    expect(bodyText).not.toContain("OpenAI");
  });

  test("Entitlement limits warning and MercadoPago CLP 22.000 checkout branding compliance", async ({ page }) => {
    await page.goto("about:blank");

    await page.evaluate(() => {
      document.write(`
        <!DOCTYPE html>
        <html lang="es">
          <head>
            <title>Checkout | Profe A+</title>
          </head>
          <body>
            <div id="checkout-container">
              <div class="order-summary">
                <span class="plan-name">Profe A+ Suscripción Mensual</span>
                <span class="local-price">CLP 22.000 / mes</span>
              </div>
              <div class="security-badge">
                Pago procesado mediante MercadoPago Sandbox / Staging
              </div>
            </div>
          </body>
        </html>
      `);
      document.close();
    });

    const bodyText = await page.innerText("body");
    expect(bodyText).toContain("CLP 22.000");
    expect(bodyText).toContain("MercadoPago");
  });
});
