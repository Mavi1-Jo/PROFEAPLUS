import { test, expect } from "@playwright/test";
import { spawn, execFileSync, ChildProcess } from "child_process";
import http from "http";
import path from "path";

const TEST_PORT = 3969;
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

  await waitForServer(`${BASE_URL}/app/configuracion/integraciones`, 60000);
});

test.afterAll(async () => {
  if (serverProcess?.pid) {
    killProcessTree(serverProcess.pid);
  }
});

test.describe("P2-01 Google Classroom Safe-off & Sandbox Integration E2E", () => {
  test("displays integrations header, Google Classroom card, and roadmap sections", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/configuracion/integraciones`);
    await page.waitForLoadState("domcontentloaded");

    // Title
    await expect(page.locator("h1")).toContainText("Integraciones y LMS Docente");

    // Card
    const classroomCard = page.locator('[data-testid="google-classroom-card"]');
    await expect(classroomCard).toBeVisible();
    await expect(classroomCard).toContainText("Google Classroom");

    // Future integrations roadmap
    await expect(page.locator("body")).toContainText("Microsoft Teams for Education");
    await expect(page.locator("body")).toContainText("Canvas / Moodle LMS");
  });

  test("connects sandbox mode and activates course importer", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/configuracion/integraciones`);
    await page.waitForLoadState("domcontentloaded");

    const classroomCard = page.locator('[data-testid="google-classroom-card"]');

    // Connect Sandbox
    const connectBtn = classroomCard.getByRole("button", { name: /Conectar Modo Sandbox/i });
    if (await connectBtn.isVisible()) {
      await connectBtn.click();
    }

    // Verify badge updates to Sandbox mode
    await expect(classroomCard).toContainText("Modo Sandbox / Prueba");
    await expect(classroomCard.getByRole("button", { name: /Desconectar/i })).toBeVisible();

    // Importer should now be active
    const importer = page.locator('[data-testid="google-classroom-importer"]');
    await expect(importer).toBeVisible();
    await expect(importer.getByRole("button", { name: /Cargar Cursos de Classroom/i })).toBeVisible();
  });

  test("loads mock classroom courses, previews student roster, and imports course into Profe A+", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/configuracion/integraciones`);
    await page.waitForLoadState("domcontentloaded");

    const classroomCard = page.locator('[data-testid="google-classroom-card"]');
    const connectBtn = classroomCard.getByRole("button", { name: /Conectar Modo Sandbox/i });
    if (await connectBtn.isVisible()) {
      await connectBtn.click();
      await page.waitForTimeout(500);
    }

    const importer = page.locator('[data-testid="google-classroom-importer"]');

    // Click fetch courses button
    const fetchBtn = importer.locator('[data-testid="btn-fetch-classroom-courses"]');
    await fetchBtn.click();

    // Expect courses to appear
    const firstCourse = importer.locator('[data-testid="classroom-course-card-mock-course-101"]');
    await expect(firstCourse).toBeVisible();

    // Verify course name input populated
    const nameInput = importer.locator('[data-testid="input-course-name"]');
    await expect(nameInput).toHaveValue(/Lenguaje/);

    // Verify student preview
    await expect(importer).toContainText("Valentina González Soto");

    // Click confirm import
    const importBtn = importer.locator('[data-testid="btn-confirm-import"]');
    await expect(importBtn).toBeVisible();
    await importBtn.click();

    // Verify success feedback
    await expect(importer).toContainText("¡Curso importado exitosamente a Profe A+!");
  });

  test("verifies sidebar navigation contains Integraciones LMS link", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/configuracion/integraciones`);
    await page.waitForLoadState("domcontentloaded");

    const link = page.locator('a[href="/app/configuracion/integraciones"]').first();
    await expect(link).toBeVisible();
  });
});
