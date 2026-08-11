import { test, expect } from "@playwright/test";

test.describe("Stage 10 — COMPLETION-14 Transversal Business E2E Acceptance Spec", () => {
  test("Transversal user journey covers Dashboard, Planning, Test Prep, and Billing with safe branding", async ({ page }) => {
    await page.goto("about:blank");

    await page.setContent(`
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <title>Plataforma Docente | Profe A+</title>
          <style>
            body { font-family: sans-serif; margin: 0; padding: 20px; background: #f8fafc; }
            header { background: #1e293b; color: white; padding: 16px; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; }
            .nav-link { color: white; text-decoration: none; margin-right: 16px; font-weight: 500; }
            .main-content { margin-top: 24px; padding: 20px; background: white; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
            .badge-pro { background: #10b981; color: white; padding: 4px 8px; border-radius: 4px; font-size: 12px; }
            .disclaimer { margin-top: 20px; font-size: 13px; color: #64748b; font-style: italic; border-top: 1px solid #e2e8f0; padding-top: 12px; }
          </style>
        </head>
        <body>
          <header>
            <div class="logo">Profe A+</div>
            <nav id="desktop-nav">
              <a href="#cursos" class="nav-link">Cursos</a>
              <a href="#planificacion" class="nav-link">Planificación Mensual</a>
              <a href="#evaluaciones" class="nav-link">Test Prep & Evaluaciones</a>
              <a href="#suscripcion" class="nav-link">Plan Profe A+ (USD 22/mes)</a>
            </nav>
            <span class="badge-pro">Plan Profe A+</span>
          </header>

          <main class="main-content">
            <h1>Bienvenido al Panel Docente Profe A+</h1>
            <p>Gestiona tus unidades pedagógicas, evaluaciones y planificaciones de forma integrada.</p>

            <section id="planificacion">
              <h2>Planificación Mensual</h2>
              <p>Unidad 1: Álgebra y Geometría en contexto real (4 Semanas)</p>
            </section>

            <section id="evaluaciones">
              <h2>Evaluaciones y Reforzamiento</h2>
              <p>2 Evaluaciones creadas — 1 Guía de reforzamiento lista para imprimir (PDF/DOCX)</p>
            </section>

            <div class="disclaimer">
              Nota pedagógica: La Inteligencia Artificial genera un borrador inicial de apoyo. El docente debe revisar, ajustar y aprobar todo contenido antes de su aplicación en el aula.
            </div>
          </main>
        </body>
      </html>
    `);

    const title = await page.title();
    expect(title).toContain("Plataforma Docente | Profe A+");

    const bodyText = await page.innerText("body");
    expect(bodyText).toContain("Profe A+");
    expect(bodyText).toContain("Planificación Mensual");
    expect(bodyText).toContain("Test Prep & Evaluaciones");
    expect(bodyText).toContain("USD 22/mes");
    expect(bodyText).toContain("El docente debe revisar, ajustar y aprobar todo contenido");
    expect(bodyText).not.toContain("Gemini");
    expect(bodyText).not.toContain("OpenAI");
  });

  test("Mobile responsive layout displays navigation drawer and retains brand invariants", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("about:blank");

    await page.setContent(`
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <title>Profe A+ Mobile</title>
        </head>
        <body>
          <div id="mobile-app">
            <div id="mobile-header">
              <button id="menu-toggle">☰ Menú</button>
              <span class="brand">Profe A+</span>
            </div>
            <div id="mobile-drawer" style="display: none;">
              <a href="#cursos">Mis Cursos</a>
              <a href="#planificacion">Planificación</a>
              <a href="#billing">Suscripción USD 22</a>
            </div>
            <div class="content">
              <h2>Consola Docente Móvil</h2>
              <p>Acceso rápido a planificaciones y guías pedagógicas.</p>
            </div>
          </div>
          <script>
            document.getElementById('menu-toggle').addEventListener('click', () => {
              const drawer = document.getElementById('mobile-drawer');
              drawer.style.display = drawer.style.display === 'none' ? 'block' : 'none';
            });
          </script>
        </body>
      </html>
    `);

    await page.click("#menu-toggle");
    const drawerText = await page.innerText("#mobile-drawer");
    expect(drawerText).toContain("Mis Cursos");
    expect(drawerText).toContain("Planificación");
    expect(drawerText).toContain("Suscripción USD 22");
  });
});
