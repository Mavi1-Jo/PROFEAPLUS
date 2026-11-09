import { test, expect } from "@playwright/test";
import { spawn, execFileSync, ChildProcess } from "child_process";
import http from "http";
import { createClient, Session } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "@/lib/legal/legal-versions";

const TEST_PORT = 3943;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const API_URL = "http://127.0.0.1:54321";
const ANON_KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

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
          res.resume();
        })
        .on("error", () => {
          retry();
        });
    }

    function retry() {
      if (Date.now() - startTime > timeoutMs) {
        reject(new Error(`Timed out waiting for server at ${url}`));
      } else {
        setTimeout(check, 500);
      }
    }

    check();
  });
}

interface TestUserFixture {
  id: string;
  email: string;
  password: string;
  session: Session;
}

async function provisionTestFixture(): Promise<TestUserFixture> {
  const adminClient = createClient(API_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const pgClient = new PgClient({ connectionString: DB_URL });
  await pgClient.connect();

  const timestamp = Date.now();
  const email = `teacher.aimodes.${timestamp}@example.test`;
  const password = "TeacherPass2026!";

  const legalMeta = {
    termsAccepted: true,
    termsVersion: LEGAL_TERMS_VERSION,
    privacyAccepted: true,
    privacyVersion: LEGAL_PRIVACY_VERSION,
    teacherResponsibilityAccepted: true,
    teacherResponsibilityVersion: LEGAL_TEACHER_RESPONSIBILITY_VERSION,
  };

  const { data: authData, error: authErr } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: legalMeta,
  });

  if (authErr || !authData.user) {
    await pgClient.end();
    throw new Error(`Failed to create test user: ${authErr?.message || "No user data"}`);
  }

  const userId = authData.user.id;

  // Insert a test course for this user
  await pgClient.query(
    `INSERT INTO courses (id, user_id, name, level, created_at)
     VALUES ($1, $2, $3, $4, NOW())`,
    [crypto.randomUUID(), userId, "7° Básico Lenguaje", "7° Básico"]
  );

  // Set profea_plus entitlement
  await pgClient.query(
    `INSERT INTO user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
     VALUES ($1, 'profea_plus', 'active', false, NOW(), NOW())
     ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active', is_admin_override = false`,
    [userId]
  );

  await pgClient.end();

  // Sign in to get session
  const pubClient = createClient(API_URL, ANON_KEY);
  const { data: signData, error: signErr } = await pubClient.auth.signInWithPassword({
    email,
    password,
  });

  if (signErr || !signData.session) {
    throw new Error(`Failed to sign in test user: ${signErr?.message}`);
  }

  return { id: userId, email, password, session: signData.session };
}

test.describe("Stage 12 — Real Authenticated Product AI Modes Generator Browser Acceptance", () => {
  let fixture: TestUserFixture;

  test.beforeAll(async () => {
    fixture = await provisionTestFixture();

    const serverEnv: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: "production",
    };

    serverProcess = spawn("npx", ["next", "start", "-p", String(TEST_PORT)], {
      shell: true,
      env: serverEnv,
      stdio: "pipe",
    });

    await waitForServer(`${BASE_URL}/login`, 45000);
  });

  test.afterAll(async () => {
    if (serverProcess?.pid) {
      killProcessTree(serverProcess.pid);
      serverProcess = null;
    }
  });

  test("1. Primary Generator (/app/recursos) — Authenticated Real Product UI AI Modes Decoupling", async ({ page, context }) => {
    // 1. Set canonical @supabase/ssr session cookies across possible ref prefixes
    const base64Value = "base64-" + Buffer.from(JSON.stringify(fixture.session)).toString("base64");
    const cookieNames = [
      "sb-jbwbmdvuqxiladqdtjcq-auth-token",
      "sb-127-auth-token",
      "sb-localhost-auth-token",
    ];

    const cookies = cookieNames.map((name) => ({
      name,
      value: base64Value,
      domain: "127.0.0.1",
      path: "/",
      httpOnly: false,
      sameSite: "Lax" as const,
    }));

    await context.addCookies(cookies);

    // 2. Navigate to Primary Generator: /app/recursos
    await page.goto(`${BASE_URL}/app/recursos`, { waitUntil: "networkidle" });
    await expect(page).toHaveURL(`${BASE_URL}/app/recursos`);

    // 3. Open Real Generator Accordion rendered by Next.js Product Component
    const accordionBtn = page.getByRole("button", { name: /generar recurso con ia/i });
    await expect(accordionBtn).toBeVisible({ timeout: 15000 });
    await accordionBtn.click();

    // 4. Locate Real AiModeSelector buttons in generator DOM
    const rapidoBtn = page.locator('button:has-text("Rápido")').first();
    const recomendadoBtn = page.locator('button:has-text("Recomendado")').first();
    const avanzadoBtn = page.locator('button:has-text("Avanzado")').first();

    // 5. Verify all three canonical decoupled modes are rendered in real DOM
    await expect(rapidoBtn).toBeVisible({ timeout: 10000 });
    await expect(recomendadoBtn).toBeVisible({ timeout: 10000 });
    await expect(avanzadoBtn).toBeVisible({ timeout: 10000 });

    // 6. Test interactive selection between modes and assert state updates
    // Default is Recomendado (has bg-primary)
    await expect(recomendadoBtn).toHaveClass(/bg-primary/);

    // Click Rápido
    await rapidoBtn.click();
    await expect(rapidoBtn).toHaveClass(/bg-primary/);
    await expect(recomendadoBtn).not.toHaveClass(/bg-primary/);

    // Click Avanzado
    await avanzadoBtn.click();
    await expect(avanzadoBtn).toHaveClass(/bg-primary/);
    await expect(rapidoBtn).not.toHaveClass(/bg-primary/);

    // Click Recomendado again
    await recomendadoBtn.click();
    await expect(recomendadoBtn).toHaveClass(/bg-primary/);
    await expect(avanzadoBtn).not.toHaveClass(/bg-primary/);

    // 7. Assert decoupling: NO credit, balance, recharge, or per-operation price in selector UI
    const container = rapidoBtn.locator("../..");
    const selectorText = await container.innerText();
    expect(selectorText).not.toContain("saldo de créditos");
    expect(selectorText).not.toContain("créditos disponibles");
    expect(selectorText).not.toContain("recargar créditos");
    expect(selectorText).not.toContain("comprar créditos");
    expect(selectorText).not.toContain("costo por operación");
    expect(selectorText).not.toContain("precio en créditos");
  });

  test("2. Secondary Independent Generator Module (/app/banco-preguntas) — Shared Selector Propagation", async ({ page, context }) => {
    // 1. Ensure authenticated session cookies
    const base64Value = "base64-" + Buffer.from(JSON.stringify(fixture.session)).toString("base64");
    const cookieNames = [
      "sb-jbwbmdvuqxiladqdtjcq-auth-token",
      "sb-127-auth-token",
      "sb-localhost-auth-token",
    ];

    const cookies = cookieNames.map((name) => ({
      name,
      value: base64Value,
      domain: "127.0.0.1",
      path: "/",
      httpOnly: false,
      sameSite: "Lax" as const,
    }));

    await context.addCookies(cookies);

    // 2. Navigate to Secondary Generator: /app/banco-preguntas
    await page.goto(`${BASE_URL}/app/banco-preguntas`, { waitUntil: "networkidle" });
    await expect(page).toHaveURL(`${BASE_URL}/app/banco-preguntas`);

    // 3. Open Generator Accordion in second independent module
    const accordionBtn = page.getByRole("button", { name: /generar preguntas con ia/i });
    await expect(accordionBtn).toBeVisible({ timeout: 15000 });
    await accordionBtn.click();

    // 4. Locate Real AiModeSelector in DOM of second module
    const rapidoBtn = page.locator('button:has-text("Rápido")').first();
    const recomendadoBtn = page.locator('button:has-text("Recomendado")').first();
    const avanzadoBtn = page.locator('button:has-text("Avanzado")').first();

    await expect(rapidoBtn).toBeVisible({ timeout: 10000 });
    await expect(recomendadoBtn).toBeVisible({ timeout: 10000 });
    await expect(avanzadoBtn).toBeVisible({ timeout: 10000 });

    // 5. Test selection in secondary module
    await avanzadoBtn.click();
    await expect(avanzadoBtn).toHaveClass(/bg-primary/);

    // 6. Assert credit decoupling in secondary module
    const container = rapidoBtn.locator("../..");
    const selectorText = await container.innerText();
    expect(selectorText).not.toContain("saldo de créditos");
    expect(selectorText).not.toContain("créditos disponibles");
    expect(selectorText).not.toContain("recargar créditos");
    expect(selectorText).not.toContain("comprar créditos");
    expect(selectorText).not.toContain("costo por operación");
  });
});
