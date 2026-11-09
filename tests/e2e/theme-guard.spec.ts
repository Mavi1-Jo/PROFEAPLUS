import { test, expect } from "@playwright/test";
import { spawn, type ChildProcess } from "child_process";
import http from "http";

const TEST_PORT = 3988;
const BASE_URL = process.env.TEST_BASE_URL || `http://localhost:${TEST_PORT}`;

let serverProcess: ChildProcess | null = null;

function waitForServer(url: string, timeoutMs = 60000): Promise<void> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      http
        .get(url, (res) => {
          if (res.statusCode && res.statusCode < 500) {
            resolve();
          } else {
            setTimeout(check, 500);
          }
        })
        .on("error", () => {
          if (Date.now() - start > timeoutMs) {
            reject(new Error(`Timed out waiting for server at ${url}`));
          } else {
            setTimeout(check, 500);
          }
        });
    };
    check();
  });
}

test.describe.configure({ mode: "serial" });

test.describe("PROFE A+ — Canonical Dark Theme & Visual Regression Guard", () => {
  test.beforeAll(async () => {
    // Check if server is already running (e.g. externally on BASE_URL)
    let alreadyRunning = false;
    try {
      await waitForServer(`${BASE_URL}/login`, 2000);
      alreadyRunning = true;
    } catch {
      alreadyRunning = false;
    }

    if (!alreadyRunning) {
      serverProcess = spawn(
        "npx",
        ["next", "dev", "-p", String(TEST_PORT), "-H", "localhost", "--webpack"],
        {
          cwd: process.cwd(),
          shell: true,
          env: {
            ...process.env,
            PORT: String(TEST_PORT),
          },
        }
      );
      await waitForServer(`${BASE_URL}/login`, 45000);
    }
  });

  test.afterAll(async () => {
    if (serverProcess && serverProcess.pid) {
      try {
        if (process.platform === "win32") {
          spawn("taskkill", ["/pid", String(serverProcess.pid), "/T", "/F"]);
        } else {
          serverProcess.kill("SIGTERM");
        }
      } catch {
        // ignore
      }
    }
  });

  test("Caso A: First visit with clean profile opens in DARK theme by default (FIRST_VISIT_DARK)", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: "light", // Even if browser OS prefers light, canonical default MUST be dark
    });
    const page = await context.newPage();

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });

    // Root html must have class 'dark'
    const htmlClasses = await page.locator("html").getAttribute("class");
    expect(htmlClasses).toContain("dark");

    // Computed background must correspond to dark token (not pure white rgb(255, 255, 255))
    const bodyBg = await page.evaluate(() =>
      window.getComputedStyle(document.body).backgroundColor
    );
    expect(bodyBg).not.toBe("rgb(255, 255, 255)");

    // No severe hydration error
    const severeHydration = consoleErrors.filter(
      (e) =>
        e.toLowerCase().includes("hydration failed") ||
        e.toLowerCase().includes("minified react error #418") ||
        e.toLowerCase().includes("minified react error #423")
    );
    expect(severeHydration.length).toBe(0);

    await context.close();
  });

  test("Visual Output: Verify dark theme semantic tokens on /login, /app, /app/cursos and /app/automatizaciones", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();

    // 2a. /login
    await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveClass(/dark/);
    const loginTokens = await page.evaluate(() => {
      const style = window.getComputedStyle(document.documentElement);
      return {
        bg: style.getPropertyValue("--background").trim(),
        card: style.getPropertyValue("--card").trim(),
        bodyBg: window.getComputedStyle(document.body).backgroundColor,
      };
    });
    expect(loginTokens.bg.includes("0.145") || loginTokens.bg.includes("2.75")).toBe(true);
    expect(loginTokens.bodyBg).not.toBe("rgb(255, 255, 255)");
    expect(loginTokens.bodyBg).not.toContain("100");

    // 2b. /app dashboard
    await page.goto(`${BASE_URL}/app`, { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator("text=Buenos días, Profe").first()).toBeVisible();
    await expect(page.locator("text=Accesos Rápidos").first()).toBeVisible();
    const appTokens = await page.evaluate(() => {
      const style = window.getComputedStyle(document.documentElement);
      return {
        bg: style.getPropertyValue("--background").trim(),
        card: style.getPropertyValue("--card").trim(),
        sidebar: style.getPropertyValue("--sidebar").trim(),
      };
    });
    expect(appTokens.bg.includes("0.145") || appTokens.bg.includes("2.75")).toBe(true);
    expect(appTokens.card.includes("0.205") || appTokens.card.includes("7.78")).toBe(true);
    expect(appTokens.sidebar.includes("0.205") || appTokens.sidebar.includes("7.78")).toBe(true);

    // 2c. /app/cursos
    await page.goto(`${BASE_URL}/app/cursos`, { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(
      page.getByRole("heading", { name: "Mis cursos" })
    ).toBeVisible();

    // 2d. /app/automatizaciones (Flow Builder canvas/templates)
    await page.goto(`${BASE_URL}/app/automatizaciones`, {
      waitUntil: "networkidle",
    });
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(
      page.locator("text=Centro de Automatizaciones").first()
    ).toBeVisible();
    await expect(
      page.locator("text=+ Crear flujo personalizado").first()
    ).toBeVisible();

    await context.close();
  });

  test("Caso B & C: User chooses LIGHT via toggle, light persists after reload (LIGHT_TOGGLE & LIGHT_PERSISTENCE)", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveClass(/dark/);

    // Locate toggle using semantic accessible role and label
    const modeToggle = page.getByRole("button", { name: "Cambiar tema" });
    await expect(modeToggle).toBeVisible();

    // Caso B: Click real toggle to switch to LIGHT mode
    await modeToggle.click();

    // HTML must switch to light (no 'dark' class)
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    // Verify localStorage has stored 'light'
    const storedTheme = await page.evaluate(() =>
      localStorage.getItem("theme")
    );
    expect(storedTheme).toBe("light");

    // Caso C: Reload page — light preference must persist
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    const persistedTheme = await page.evaluate(() =>
      localStorage.getItem("theme")
    );
    expect(persistedTheme).toBe("light");

    await context.close();
  });

  test("Caso D: User toggles back to DARK via real toggle and dark persists after reload (DARK_PERSISTENCE)", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveClass(/dark/);

    const modeToggle = page.getByRole("button", { name: "Cambiar tema" });
    await expect(modeToggle).toBeVisible();

    // Step 1: Switch to light using real toggle
    await modeToggle.click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");

    // Step 2: Switch back to dark using real toggle
    await modeToggle.click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");

    // Step 3: Reload page — dark preference must persist
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveClass(/dark/);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");

    await context.close();
  });
});
