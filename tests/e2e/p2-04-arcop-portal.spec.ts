import { test, expect } from "@playwright/test";
import { spawn, execFileSync, ChildProcess } from "child_process";
import http from "http";
import path from "path";

const TEST_PORT = 3965;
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

  await waitForServer(`${BASE_URL}/privacidad/solicitud-arcop`, 60000);
});

test.afterAll(async () => {
  if (serverProcess?.pid) {
    killProcessTree(serverProcess.pid);
  }
});

test.describe("P2-04 ARCOP Data Subject Rights Portal E2E", () => {
  test("displays ARCOP portal header, legal SLA badge and form elements", async ({ page }) => {
    await page.goto(`${BASE_URL}/privacidad/solicitud-arcop`);
    await page.waitForLoadState("networkidle");

    // Title and subtitle
    await expect(page.locator("h1")).toContainText("Portal de Derechos ARCOP");
    await expect(page.locator("body")).toContainText("Ley N° 21.719");
    await expect(page.locator("body")).toContainText("Plazo legal: 15 días hábiles");

    // Tabs
    await expect(page.getByRole("button", { name: /Ingresar Nueva Solicitud/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Consultar Estado con Token/i })).toBeVisible();
  });

  test("submits formal ARCOP petition and verifies status lookup via generated token", async ({ page }) => {
    await page.goto(`${BASE_URL}/privacidad/solicitud-arcop`);
    await page.waitForLoadState("networkidle");

    // Fill the petition form
    await page.locator("select").first().selectOption("APODERADO");
    await page.getByPlaceholder("Ej. Constanza Morales Soto").fill("Carmen Gloria Benítez");
    await page.getByPlaceholder("correo@ejemplo.cl").fill("carmen.benitez@apoderados.cl");
    await page.locator("select").nth(1).selectOption("CANCELACION");
    await page.getByPlaceholder(/Describe con precisión/i).fill(
      "Solicito formalmente la cancelación de todos mis datos personales registrados en el sistema."
    );

    // Submit
    await page.getByRole("button", { name: /Ingresar Solicitud Formal/i }).click();

    // Verify success banner
    await expect(page.locator("h2")).toContainText("¡Solicitud Registrada Exitosamente!");
    await expect(page.locator("body")).toContainText("Fecha Límite Legal (15 días hábiles)");

    // Capture the 64-char token
    const tokenBox = page.locator(".font-mono");
    await expect(tokenBox).toBeVisible();
    const tokenText = (await tokenBox.textContent())?.trim();
    expect(tokenText).toBeDefined();
    expect(tokenText).toHaveLength(64);

    // Switch to tracking tab
    await page.getByRole("button", { name: /Consultar Estado con Token/i }).click();

    // Query status with the token
    await page.getByPlaceholder(/Ingresa tu token de 64 caracteres/i).fill(tokenText!);
    await page.getByRole("button", { name: "Consultar", exact: true }).click();

    // Verify status card
    await expect(page.locator("body")).toContainText("RECEIVED");
    await expect(page.locator("body")).toContainText("CANCELACION");
    await expect(page.locator("body")).toContainText("APODERADO");
    await expect(page.locator("body")).toContainText("Plazo Legal Límite");
  });

  test("rejects invalid tracking tokens fail-closed", async ({ page }) => {
    await page.goto(`${BASE_URL}/privacidad/solicitud-arcop`);
    await page.waitForLoadState("networkidle");

    await page.getByRole("button", { name: /Consultar Estado con Token/i }).click();
    await page.getByPlaceholder(/Ingresa tu token de 64 caracteres/i).fill("token_corto_invalido");
    await page.getByRole("button", { name: "Consultar", exact: true }).click();

    await expect(page.locator("body")).toContainText("Token de seguimiento inválido");
  });
});
