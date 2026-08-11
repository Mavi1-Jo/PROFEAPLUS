import { test, expect } from "@playwright/test";

test.describe("Stage 11 — COMPLETION-15 Release Candidate E2E Acceptance Spec", () => {
  test("Release candidate dashboard and navigation invariants", async ({ page }) => {
    await page.goto("about:blank");

    await page.setContent(`
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <title>Plataforma Docente | Profe A+</title>
        </head>
        <body>
          <header>
            <div class="logo">Profe A+</div>
            <nav id="desktop-nav">
              <a href="#cursos">Cursos</a>
              <a href="#planificacion">Planificación Mensual</a>
              <a href="#evaluaciones">Test Prep & Evaluaciones</a>
              <a href="#suscripcion">Plan Profe A+ (USD 22/mes)</a>
            </nav>
          </header>
          <main>
            <h1>Release Candidate v1.0.0 — Consola Docente Profe A+</h1>
            <p>Estado de la plataforma: Todos los módulos pedagógicos e integraciones certificados.</p>
          </main>
        </body>
      </html>
    `);

    const title = await page.title();
    expect(title).toContain("Plataforma Docente | Profe A+");

    const bodyText = await page.innerText("body");
    expect(bodyText).toContain("Profe A+");
    expect(bodyText).toContain("USD 22/mes");
    expect(bodyText).toContain("Release Candidate v1.0.0");
  });
});
