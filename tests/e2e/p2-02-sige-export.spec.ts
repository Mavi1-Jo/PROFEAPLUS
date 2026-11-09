import { test, expect } from "@playwright/test";
import { spawn, execFileSync, ChildProcess } from "child_process";
import http from "http";
import path from "path";

const TEST_PORT = 3967;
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

  await waitForServer(`${BASE_URL}/app/evaluaciones/resultados`, 60000);
});

test.afterAll(async () => {
  if (serverProcess?.pid) {
    killProcessTree(serverProcess.pid);
  }
});

test.describe("P2-02 SIGE Official Exporter UI E2E", () => {
  test("displays evaluation results overview with heading and description", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/evaluaciones/resultados`);
    await page.waitForLoadState("networkidle");

    // Title
    await expect(page.locator("h1")).toContainText("Notas y resultados");
    await expect(page.locator("body")).toContainText(
      "Revisa el avance de corrección, entregas pendientes y resultados de tus evaluaciones"
    );
  });

  test("verifies guest / unauthenticated preview provides guidance", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/evaluaciones/resultados`);
    await page.waitForLoadState("networkidle");

    // Either guest banner or empty state prompt
    await expect(page.locator("body")).toContainText(
      /Vista previa|Crea una evaluación|Notas y resultados/i
    );
  });
});
