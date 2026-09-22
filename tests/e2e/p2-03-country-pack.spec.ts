import { test, expect } from "@playwright/test";
import { spawn, execFileSync, ChildProcess } from "child_process";
import http from "http";
import path from "path";

const TEST_PORT = 3966;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

let serverProcess: ChildProcess | null = null;

function killProcessTree(pid?: number) {
  if (!pid) return;
  try {
    if (process.platform === "win32") {
      execFileSync("taskkill.exe", ["/F", "/T", "/PID", String(pid)], { stdio: "ignore" });
    } else {
      process.kill(pid, "SIGKILL");
    }
  } catch {}
}

function waitForServer(url: string, timeoutMs = 45000): Promise<void> {
  const startTime = Date.now();
  return new Promise((resolve, reject) => {
    function check() {
      http
        .get(url, (res) => {
          if (res.statusCode) {
            resolve();
          } else {
            retry();
          }
        })
        .on("error", () => {
          retry();
        });
    }

    function retry() {
      if (Date.now() - startTime > timeoutMs) {
        reject(new Error(`Timeout waiting for server at ${url}`));
        return;
      }
      setTimeout(check, 500);
    }

    check();
  });
}

const API_URL = "http://127.0.0.1:54321";
const ANON_KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

test.beforeAll(async () => {
  const projectRoot = path.resolve(__dirname, "../..");
  const nextBin = path.join(
    projectRoot,
    "node_modules",
    "next",
    "dist",
    "bin",
    "next"
  );

  serverProcess = spawn(
    process.execPath,
    [nextBin, "dev", "-p", String(TEST_PORT), "-H", "127.0.0.1"],
    {
      cwd: projectRoot,
      env: {
        ...process.env,
        PORT: String(TEST_PORT),
        HOSTNAME: "127.0.0.1",
        NEXT_PUBLIC_SUPABASE_URL: API_URL,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY,
        SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE_KEY,
        DATABASE_URL: DB_URL,
        NODE_ENV: "development",
      },
      stdio: "pipe",
    }
  );

  await waitForServer(`${BASE_URL}/app/configuracion/pais`, 60000);
});

test.afterAll(async () => {
  if (serverProcess?.pid) {
    killProcessTree(serverProcess.pid);
  }
});

test.describe("P2-03 Country Pack Regionalization UI E2E", () => {
  test("displays page header, regional badges, and all 5 country cards", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/configuracion/pais`);
    await page.waitForLoadState("networkidle");

    // Title
    await expect(page.locator("h1")).toContainText("País y Localización Regional");

    // Container
    const selector = page.locator('[data-testid="country-pack-selector"]');
    await expect(selector).toBeVisible();

    // 5 Country cards
    await expect(page.locator('[data-testid="country-card-cl"]')).toBeVisible();
    await expect(page.locator('[data-testid="country-card-mx"]')).toBeVisible();
    await expect(page.locator('[data-testid="country-card-co"]')).toBeVisible();
    await expect(page.locator('[data-testid="country-card-pe"]')).toBeVisible();
    await expect(page.locator('[data-testid="country-card-ar"]')).toBeVisible();

    // Active badge on Chile
    await expect(page.locator('[data-testid="country-card-cl"]')).toContainText("ACTIVO");
    await expect(page.locator('[data-testid="country-card-cl"]')).toContainText("OFICIAL GA");
  });

  test("inspects Chile baseline details: 1.0 - 7.0 scale, MINEDUC, Apoderado", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/configuracion/pais`);
    await page.waitForLoadState("networkidle");

    await page.locator('[data-testid="country-card-cl"]').click();

    await expect(page.locator("body")).toContainText("Chile (CL)");
    await expect(page.locator("body")).toContainText("Disponibilidad General (GA)");
    await expect(page.locator("body")).toContainText("MINEDUC");
    await expect(page.locator("body")).toContainText("1 a 7");
    await expect(page.locator("body")).toContainText("4");
    await expect(page.locator("body")).toContainText("CLP");
    await expect(page.locator("body")).toContainText("Apoderado");
  });

  test("switches between country cards dynamically updating grading scales and terminology", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/configuracion/pais`);
    await page.waitForLoadState("networkidle");

    // Select México
    await page.locator('[data-testid="country-card-mx"]').click();
    await expect(page.locator("body")).toContainText("México (MX)");
    await expect(page.locator("body")).toContainText("Marco Piloto Regional");
    await expect(page.locator("body")).toContainText("SEP");
    await expect(page.locator("body")).toContainText("5 a 10");
    await expect(page.locator("body")).toContainText("6");
    await expect(page.locator("body")).toContainText("MXN");

    // Select Colombia
    await page.locator('[data-testid="country-card-co"]').click();
    await expect(page.locator("body")).toContainText("Colombia (CO)");
    await expect(page.locator("body")).toContainText("1 a 5");
    await expect(page.locator("body")).toContainText("3");
    await expect(page.locator("body")).toContainText("COP");
  });
});
