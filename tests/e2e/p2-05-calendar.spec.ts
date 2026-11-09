import { test, expect } from "@playwright/test";
import { spawn, execFileSync, ChildProcess } from "child_process";
import http from "http";
import path from "path";

const TEST_PORT = 3968;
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

  await waitForServer(`${BASE_URL}/app/calendario`, 60000);
});

test.afterAll(async () => {
  if (serverProcess?.pid) {
    killProcessTree(serverProcess.pid);
  }
});

test.describe("P2-05 Unified Teacher Calendar & RFC 5545 ICS Export E2E", () => {
  test("displays calendar header, filters, and action buttons", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/calendario`);
    await page.waitForLoadState("networkidle");

    // Title
    await expect(page.locator("h1")).toContainText("Calendario Docente Unificado");

    // View container
    await expect(page.locator('[data-testid="teacher-calendar-view"]')).toBeVisible();

    // Action buttons
    await expect(page.getByRole("button", { name: /¿Cómo Sincronizar\?/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Exportar Calendario \(\.ics\)/i })).toBeVisible();

    // Filter buttons inside calendar view
    const calendarView = page.locator('[data-testid="teacher-calendar-view"]');
    await expect(calendarView.getByRole("button", { name: /Todos/i })).toBeVisible();
    await expect(calendarView.getByRole("button", { name: /Evaluaciones/i })).toBeVisible();
    await expect(calendarView.getByRole("button", { name: /Planificación/i })).toBeVisible();
    await expect(calendarView.getByRole("button", { name: /Tareas/i })).toBeVisible();
  });

  test("opens sync modal explaining Google Calendar, Outlook, and Apple Calendar steps", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/calendario`);
    await page.waitForLoadState("networkidle");

    await page.getByRole("button", { name: /¿Cómo Sincronizar\?/i }).click();

    // Verify modal text
    await expect(page.locator("body")).toContainText("Cómo sincronizar con tu calendario");
    await expect(page.locator("body")).toContainText("RFC 5545");
    await expect(page.locator("body")).toContainText("Google Calendar");
    await expect(page.locator("body")).toContainText("Microsoft Outlook");
    await expect(page.locator("body")).toContainText("Apple Calendar");

    // Close modal
    await page.getByRole("button", { name: /Entendido/i }).click();
    await expect(page.locator("body")).not.toContainText("Cómo sincronizar con tu calendario");
  });

  test("triggers RFC 5545 .ics calendar download and confirms success feedback", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/calendario`);
    await page.waitForLoadState("networkidle");

    // Setup download listener
    const downloadPromise = page.waitForEvent("download");

    await page.getByRole("button", { name: /Exportar Calendario \(\.ics\)/i }).click();

    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/profea_calendario_docente_.*\.ics/);

    // Verify confirmation banner
    await expect(page.locator("body")).toContainText("Archivo .ics descargado exitosamente");
  });
});
