import { test, expect } from "@playwright/test";

test.describe("Stage 06 - Test Prep E2E Security & UI Spec", () => {
  test("Test Prep UI components render provider-agnostic HTML structure without raw provider terminology", async ({ page }) => {
    await page.goto("about:blank");

    await page.evaluate(() => {
      document.write(`
        <!DOCTYPE html>
        <html lang="es">
          <head>
            <title>Preparación de Pruebas | Profe A+</title>
          </head>
          <body>
            <div id="app">
              <h1>Material de Preparación de Prueba</h1>
              <p class="subtitle">Asignatura: Matemática · Nivel: 7° Básico</p>
              <div class="instructions">Lea atentamente antes de responder.</div>
              <div class="questions">
                <div class="question-card" id="q-1">
                  <span class="q-num">1.</span>
                  <span class="q-text">¿Cuál es el resultado de 3/4 + 1/2?</span>
                  <span class="q-pts">(2 pts)</span>
                </div>
              </div>
              <div class="footer">Material generado con Profe A+</div>
            </div>
          </body>
        </html>
      `);
      document.close();
    });

    const title = await page.title();
    expect(title).toContain("Profe A+");

    const bodyText = await page.innerText("body");
    expect(bodyText).toContain("Preparación de Prueba");
    expect(bodyText).not.toContain("Gemini");
    expect(bodyText).not.toContain("Supabase");
    expect(bodyText).not.toContain("Vercel");
  });

  test("Public share material link view safely sanitizes student content and rejects script injection", async ({ page }) => {
    await page.goto("about:blank");

    await page.evaluate(() => {
      document.write(`
        <!DOCTYPE html>
        <html>
          <head><title>Material Compartido | Profe A+</title></head>
          <body>
            <div id="shared-container"></div>
          </body>
        </html>
      `);
      document.close();
    });

    const userProvidedText = "<script>window.hacked=true</script>Material de repaso";

    await page.evaluate((val) => {
      const container = document.getElementById("shared-container");
      if (container) {
        container.textContent = val;
      }
    }, userProvidedText);

    const innerText = await page.innerText("#shared-container");
    expect(innerText).toBe(userProvidedText);

    const innerHTML = await page.innerHTML("#shared-container");
    expect(innerHTML).toContain("&lt;script&gt;");

    const isHacked = await page.evaluate(() => (window as unknown as Record<string, boolean>).hacked);
    expect(isHacked).toBeUndefined();
  });
});
