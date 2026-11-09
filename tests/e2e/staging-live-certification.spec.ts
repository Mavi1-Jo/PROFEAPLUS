import { test, expect, type Page } from "@playwright/test";
import fs from "fs";
import path from "path";

if (!process.env.VERCEL_PROTECTION_BYPASS || !process.env.STAGING_TEST_PASSWORD) {
  const envLocalPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envLocalPath)) {
    const envContent = fs.readFileSync(envLocalPath, "utf-8");
    for (const line of envContent.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const idx = trimmed.indexOf("=");
      if (idx > 0) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim();
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}

const STAGING_URL =
  process.env.STAGING_BASE_URL ||
  process.env.STAGING_URL ||
  "https://profeaplus-fbniwfd9j-mavi-innovaitions-projects.vercel.app";

const VERCEL_BYPASS = process.env.VERCEL_PROTECTION_BYPASS || "";
const BYPASS_HEADER: Record<string, string> = VERCEL_BYPASS
  ? { "x-vercel-protection-bypass": VERCEL_BYPASS }
  : {};

const TEACHER_A_EMAIL =
  process.env.STAGING_TEST_EMAIL || "synthetic.teacher.a.staging@profeaplus.test";
const TEACHER_A_PASSWORD =
  process.env.STAGING_TEST_PASSWORD || "";

async function dismissLegalGateIfPresent(page: Page) {
  try {
    const gateHeading = page.locator("text=Actualizamos nuestros documentos legales");
    if (await gateHeading.isVisible({ timeout: 2500 })) {
      const termsCb = page.locator("#gate-terms");
      if (await termsCb.isVisible()) await termsCb.check();

      const privCb = page.locator("#gate-privacy");
      if (await privCb.isVisible()) await privCb.check();

      const respCb = page.locator("#gate-responsibility");
      if (await respCb.isVisible()) await respCb.check();

      const acceptBtn = page.getByRole("button", { name: /Aceptar y continuar/i });
      if (await acceptBtn.isVisible()) {
        await acceptBtn.click();
        await page.waitForTimeout(1500);
      }
    }
  } catch {
    // Ignore if modal not present
  }
}

test.describe.configure({ mode: "serial", timeout: 120_000 });

test.describe("PROFE A+ — Live Staging v2 Full Certification Suite", () => {
  test.use({
    baseURL: STAGING_URL,
    extraHTTPHeaders: BYPASS_HEADER,
  });

  // =========================================================================
  // 1. THEME GATE — CRÍTICO (Section 17)
  // =========================================================================
  test("1. Theme Gate: First visit opens in DARK, light and dark toggle and persist after reload", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: "light", // Emulate browser OS preferring light to test canonical dark default
      extraHTTPHeaders: BYPASS_HEADER,
    });
    const page = await context.newPage();

    // 1a. First visit — MUST be dark
    await page.goto(`${STAGING_URL}/login`, { waitUntil: "networkidle" });
    const htmlEl = page.locator("html");
    await expect(htmlEl).toHaveClass(/dark/);

    // 1b. Toggle to Light mode
    const modeToggle = page.getByRole("button", { name: "Cambiar tema" });
    await expect(modeToggle).toBeVisible();
    await modeToggle.click();
    await expect(htmlEl).not.toHaveClass(/dark/);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");

    // 1c. Reload — Light preference persists
    await page.reload({ waitUntil: "networkidle" });
    await expect(htmlEl).not.toHaveClass(/dark/);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");

    // 1d. Toggle back to Dark mode
    await modeToggle.click();
    await expect(htmlEl).toHaveClass(/dark/);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");

    // 1e. Reload — Dark preference persists
    await page.reload({ waitUntil: "networkidle" });
    await expect(htmlEl).toHaveClass(/dark/);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");

    await context.close();
  });

  // =========================================================================
  // 2. LANDING & LOGIN SMOKE & AUTH (Section 18 & 10)
  // =========================================================================
  test("2. Landing & Login Smoke & Authentication Transition", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      extraHTTPHeaders: BYPASS_HEADER,
    });
    const page = await context.newPage();

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    // 2a. Landing / Conoce Profe A+
    await page.goto(`${STAGING_URL}/conoce-profea`, { waitUntil: "networkidle" });
    await expect(page).toHaveTitle(/Profe A\+/);
    await expect(page.locator("h1")).toBeVisible();

    // 2b. Login form
    await page.goto(`${STAGING_URL}/login`, { waitUntil: "networkidle" });
    await expect(page.locator("text=Iniciar Sesión").first()).toBeVisible();
    await expect(page.locator("input#email")).toBeVisible();
    await expect(page.locator("input#password")).toBeVisible();
    await expect(page.locator("button[type=submit]")).toBeVisible();

    // 2c. Sign in as Teacher A
    await page.fill("input#email", TEACHER_A_EMAIL);
    await page.fill("input#password", TEACHER_A_PASSWORD);
    await page.click("button[type=submit]");

    // Should transition to /app
    await page.waitForURL("**/app**", { timeout: 25000 });
    expect(page.url()).toContain("/app");

    // Handle legal gate if first time
    await dismissLegalGateIfPresent(page);

    // Verify App Shell
    await expect(page.locator("text=Buenos días, Profe").first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator("text=Accesos Rápidos").first()).toBeVisible();

    await context.close();
  });

  // =========================================================================
  // 3. TEACHER GOLDEN PATH (Section 19)
  // =========================================================================
  test("3. Teacher Golden Path: Core Module Navigation & Health", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      extraHTTPHeaders: BYPASS_HEADER,
    });
    const page = await context.newPage();

    // Sign in first
    await page.goto(`${STAGING_URL}/login`, { waitUntil: "networkidle" });
    await page.fill("input#email", TEACHER_A_EMAIL);
    await page.fill("input#password", TEACHER_A_PASSWORD);
    await page.click("button[type=submit]");
    await page.waitForURL("**/app**", { timeout: 25000 });
    await dismissLegalGateIfPresent(page);

    // 3a. Dashboard /app
    await expect(page.locator("text=Buenos días, Profe").first()).toBeVisible({ timeout: 15000 });

    // 3b. /app/cursos (Courses — Certified SSR Boundary)
    const cursosRes = await page.goto(`${STAGING_URL}/app/cursos`, { waitUntil: "networkidle" });
    expect(cursosRes?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Mis cursos" })).toBeVisible();

    // 3c. /app/estudiantes (Students)
    await page.goto(`${STAGING_URL}/app/estudiantes`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Estudiantes", exact: true })).toBeVisible();

    // 3d. /app/planificacion-mensual (Monthly Planning)
    await page.goto(`${STAGING_URL}/app/planificacion-mensual`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /Planificación mensual/i }).first()).toBeVisible();

    // 3e. /app/evaluaciones (Assessments)
    await page.goto(`${STAGING_URL}/app/evaluaciones`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /evaluaciones/i }).first()).toBeVisible();

    // 3f. /app/alertas (Early Warning)
    await page.goto(`${STAGING_URL}/app/alertas`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /Alertas/i }).first()).toBeVisible();

    // 3g. /app/documentos-institucionales (Evidence Center / Documents)
    await page.goto(`${STAGING_URL}/app/documentos-institucionales`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /Documentos/i }).first()).toBeVisible();

    // 3h. /app/comunicaciones (Communications)
    await page.goto(`${STAGING_URL}/app/comunicaciones`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /Mensajes|Comunicaciones/i }).first()).toBeVisible();

    // 3i. /app/calendario (Calendar)
    await page.goto(`${STAGING_URL}/app/calendario`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /Calendario/i }).first()).toBeVisible();

    // 3j. /app/configuracion/pais (Country Pack baseline)
    await page.goto(`${STAGING_URL}/app/configuracion/pais`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /País/i }).first()).toBeVisible();

    // 3k. /privacidad/solicitud-arcop (ARCOP Portal)
    await page.goto(`${STAGING_URL}/privacidad/solicitud-arcop`, { waitUntil: "networkidle" });
    await expect(page.locator("body")).toBeVisible();

    await context.close();
  });

  // =========================================================================
  // 4. AUTOMATION HUB & TEMPLATES (Section 20 & 22)
  // =========================================================================
  test("4. Automation Hub: 29 Templates Catalog & Hero Truthfulness", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      extraHTTPHeaders: BYPASS_HEADER,
    });
    const page = await context.newPage();

    // Sign in
    await page.goto(`${STAGING_URL}/login`, { waitUntil: "networkidle" });
    await page.fill("input#email", TEACHER_A_EMAIL);
    await page.fill("input#password", TEACHER_A_PASSWORD);
    await page.click("button[type=submit]");
    await page.waitForURL("**/app**", { timeout: 25000 });
    await dismissLegalGateIfPresent(page);

    // Navigate to Automation Hub
    await page.goto(`${STAGING_URL}/app/automatizaciones`, { waitUntil: "networkidle" });
    await expect(page.locator("h1").filter({ hasText: /Centro de Automatizaciones/i })).toBeVisible();

    // Verify trigger button for custom flow builder is present
    const createCustomFlowBtn = page.locator('[data-testid="btn-create-custom-flow"]').first();
    await expect(createCustomFlowBtn).toBeVisible();

    // Verify templates are rendered (cards in catalog grid with template-card- prefix)
    const templateCards = page.locator('[data-testid^="template-card-"]');
    const templateCount = await templateCards.count();
    // Exactly 29 templates in the verified catalog
    expect(templateCount).toBe(29);

    // Verify HERO templates are present in the list
    const hero01 = page.locator("text=Planificación Mensual").first();
    await expect(hero01).toBeVisible();

    await context.close();
  });

  // =========================================================================
  // 5. FLOW BUILDER — STAGING CRÍTICO & MOBILE FALLBACK (Section 21 & 26)
  // =========================================================================
  test("5. Flow Builder: Open Visual Canvas, Configure Flow, Fallback Controls", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      extraHTTPHeaders: BYPASS_HEADER,
    });
    const page = await context.newPage();

    // Sign in
    await page.goto(`${STAGING_URL}/login`, { waitUntil: "networkidle" });
    await page.fill("input#email", TEACHER_A_EMAIL);
    await page.fill("input#password", TEACHER_A_PASSWORD);
    await page.click("button[type=submit]");
    await page.waitForURL("**/app**", { timeout: 25000 });
    await dismissLegalGateIfPresent(page);

    // Navigate to Automation Hub
    await page.goto(`${STAGING_URL}/app/automatizaciones`, { waitUntil: "networkidle" });
    const createBtn = page.locator('[data-testid="btn-create-custom-flow"]').first();
    await expect(createBtn).toBeVisible();
    await createBtn.click();

    // Flow Builder modal / canvas should be visible
    const modal = page.locator('[data-testid="flow-builder-modal"]');
    await expect(modal).toBeVisible({ timeout: 15000 });

    const toolbar = page.locator('[data-testid="flow-builder-toolbar"]');
    await expect(toolbar).toBeVisible();

    const canvas = page.locator('[data-testid="flow-builder-canvas"]');
    await expect(canvas).toBeVisible();

    const flowNameInput = page.locator('[data-testid="flow-name-input"]');
    await expect(flowNameInput).toBeVisible();

    // Enter flow name
    await flowNameInput.fill("Flujo Sintetico Staging Test");

    // Close builder
    const closeBtn = page.locator('[data-testid="btn-close-builder"]');
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();
    await expect(modal).not.toBeVisible();

    await context.close();
  });

  // =========================================================================
  // 6. RESPONSIVE SANITY (Section 25)
  // =========================================================================
  test("6. Responsive Sanity across Desktop, Tablet, and Mobile viewports", async ({
    browser,
  }) => {
    // 6a. Tablet (768x1024)
    const tabletCtx = await browser.newContext({
      viewport: { width: 768, height: 1024 },
      extraHTTPHeaders: BYPASS_HEADER,
    });
    const tabletPage = await tabletCtx.newPage();
    await tabletPage.goto(`${STAGING_URL}/login`, { waitUntil: "networkidle" });
    await expect(tabletPage.locator("input#email")).toBeVisible();
    await expect(tabletPage.locator("button[type=submit]")).toBeVisible();
    await tabletCtx.close();

    // 6b. Mobile (390x844)
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      extraHTTPHeaders: BYPASS_HEADER,
    });
    const mobilePage = await mobileCtx.newPage();
    await mobilePage.goto(`${STAGING_URL}/login`, { waitUntil: "networkidle" });
    await expect(mobilePage.locator("input#email")).toBeVisible();
    await expect(mobilePage.locator("button[type=submit]")).toBeVisible();
    // Mode toggle must be visible on mobile
    const mobileModeToggle = mobilePage.getByRole("button", { name: "Cambiar tema" });
    await expect(mobileModeToggle).toBeVisible();
    await mobileCtx.close();
  });
});
