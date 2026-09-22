import { test, expect, type Cookie } from "@playwright/test";
import { spawn, spawnSync, execFileSync, ChildProcess } from "child_process";
import http from "http";
import path from "path";
import fs from "fs";
import { createClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "@/lib/legal/legal-versions";

const TEST_PORT = 3958;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const API_URL = "http://127.0.0.1:54321";
const ANON_KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_ID = "00000000-0000-4000-a096-000000000099";
const COURSE_ID = "00000000-0000-4000-a096-000000000199";
const STUDENT_ID = "00000000-0000-4000-a096-000000001099";

let serverProcess: ChildProcess | null = null;
let authCookies: Cookie[] = [];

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
      } else {
        setTimeout(check, 500);
      }
    }

    check();
  });
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(180_000);
  const pg = new PgClient({ connectionString: DB_URL });
  await pg.connect();

  const adminClient = createClient(API_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const legalMeta = {
    termsAccepted: true,
    termsVersion: LEGAL_TERMS_VERSION,
    privacyAccepted: true,
    privacyVersion: LEGAL_PRIVACY_VERSION,
    teacherResponsibilityAccepted: true,
    teacherResponsibilityVersion: LEGAL_TEACHER_RESPONSIBILITY_VERSION,
  };

  // Seed Teacher user with metadata
  await adminClient.auth.admin.deleteUser(TEACHER_ID).catch(() => null);
  await adminClient.auth.admin.createUser({
    id: TEACHER_ID,
    email: "teacher_consent_e2e@profea.local",
    password: "Password123!",
    email_confirm: true,
    user_metadata: legalMeta,
  });

  // Seed Entitlement
  await pg.query(`
    INSERT INTO public.user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
    VALUES ('${TEACHER_ID}', 'profea_plus', 'active', false, NOW(), NOW())
    ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active';
  `);

  // Clean data
  await pg.query(`DELETE FROM public.guardian_consent_links WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.students WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.courses WHERE user_id = '${TEACHER_ID}';`);

  // Seed Course
  await pg.query(`
    INSERT INTO public.courses (id, user_id, name, level)
    VALUES ('${COURSE_ID}', '${TEACHER_ID}', '6° Básico Consent E2E', '6° Básico')
    ON CONFLICT (id) DO NOTHING;
  `);

  // Seed Student with PENDING consent
  await pg.query(`
    INSERT INTO public.students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_consent_status)
    VALUES ('${STUDENT_ID}', '${TEACHER_ID}', '${COURSE_ID}', 'Valeria', 'Contreras', 'Patricia Morales', '+56987654321', 'PENDING')
    ON CONFLICT (id) DO NOTHING;
  `);

  await pg.end();

  const mockPath = path
    .join(process.cwd(), "tests", "e2e", "helpers", "p0-ai-provider-mock.cjs")
    .replace(/\\/g, "/");

  const serverEnv: NodeJS.ProcessEnv = {
    ...process.env,
    PORT: String(TEST_PORT),
    HOSTNAME: "127.0.0.1",
    NEXT_PUBLIC_SUPABASE_URL: API_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE_KEY,
    DATABASE_URL: DB_URL,
    NODE_ENV: "production",
    NODE_OPTIONS: `--require ${mockPath}`,
  };

  const buildResult = spawnSync("npm", ["run", "build"], {
    shell: true,
    env: serverEnv,
    stdio: "pipe",
  });
  if (buildResult.status !== 0) {
    throw new Error(`Next.js build failed: ${buildResult.stderr?.toString()}`);
  }

  serverProcess = spawn("npx", ["next", "start", "-p", String(TEST_PORT)], {
    shell: true,
    env: serverEnv,
    stdio: "pipe",
  });

  await waitForServer(`${BASE_URL}/login`, 45000);

  // Login via UI to acquire genuine auth cookies
  const loginPage = await browser.newPage();
  await loginPage.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
  await loginPage.fill('input[type="email"]', "teacher_consent_e2e@profea.local");
  await loginPage.fill('input[type="password"]', "Password123!");
  await loginPage.click('button[type="submit"]');
  await loginPage.waitForURL("**/app**", { timeout: 20000 });
  authCookies = await loginPage.context().cookies();
  await loginPage.close();
});

test.afterAll(async () => {
  if (serverProcess?.pid) {
    killProcessTree(serverProcess.pid);
  }

  const pg = new PgClient({ connectionString: DB_URL });
  await pg.connect();
  await pg.query(`DELETE FROM public.guardian_consent_links WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.students WHERE id = '${STUDENT_ID}';`);
  await pg.query(`DELETE FROM public.courses WHERE id = '${COURSE_ID}';`);
  await pg.query(`DELETE FROM public.user_entitlements WHERE user_id = '${TEACHER_ID}';`);
  await pg.end();
});

test.describe("P1-06: Teacher-Controlled Web Guardian Consent E2E Flow", () => {
  test.describe.configure({ mode: "serial" });
  let generatedConsentUrl = "";

  test("1. Teacher opens student profile and generates secure consent link", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/cursos/${COURSE_ID}/alumno/${STUDENT_ID}`, {
      waitUntil: "networkidle",
    });

    // Check student name and initial state
    await expect(page.locator("h1")).toContainText("Valeria");
    await expect(page.getByRole("button", { name: "Consentimiento" })).toBeVisible();

    // Click Consentimiento button
    await page.getByRole("button", { name: "Consentimiento" }).click();

    // Dialog opens
    await expect(page.locator("text=Consentimiento Familiar")).toBeVisible();
    await expect(page.locator("text=Generar Enlace de Consentimiento")).toBeVisible();

    // Generate link
    await page.click('button:has-text("Generar Enlace de Consentimiento")');

    // Wait for link generation
    const inputLocator = page.locator('input[readonly]');
    await expect(inputLocator).toBeVisible({ timeout: 10000 });
    const fullUrl = await inputLocator.inputValue();
    expect(fullUrl).toContain("/consentimiento/");
    generatedConsentUrl = fullUrl;

    await context.close();
  });

  test("2. Guardian accesses public consent page on mobile viewport and authorizes communications", async ({ browser }) => {
    expect(generatedConsentUrl).toBeTruthy();

    // Mobile viewport: 390x844 (iPhone)
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();

    // Anonymous navigation to public link
    await page.goto(generatedConsentUrl, { waitUntil: "networkidle" });

    // Verify public branding and security badge
    await expect(page.locator("header").getByText("PROFE A+")).toBeVisible();
    await expect(page.locator("text=Canal Seguro")).toBeVisible();

    // Verify student details
    await expect(page.locator("text=Valeria C.")).toBeVisible();
    await expect(page.locator("text=6° Básico Consent E2E")).toBeVisible();

    // Verify contact inputs are present
    const nameInput = page.locator("#guardian-name");
    await expect(nameInput).toHaveValue("Patricia Morales");

    // Click Authorize button
    await page.click('button:has-text("Autorizar Comunicaciones Escolares")');

    // Confirm success screen
    await expect(page.locator("text=Consentimiento Confirmado")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=Ha autorizado las comunicaciones escolares")).toBeVisible();
    await expect(page.locator("text=Estado: Autorizado")).toBeVisible();

    await context.close();
  });

  test("3. Replay protection: guardian reloads page and sees already resolved state", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto(generatedConsentUrl, { waitUntil: "networkidle" });

    // Must show already confirmed state
    await expect(page.locator("text=Consentimiento Confirmado")).toBeVisible();
    // Form buttons must NOT be present
    await expect(page.locator('button:has-text("Autorizar Comunicaciones Escolares")')).toHaveCount(0);

    await context.close();
  });

  test("4. Teacher sees updated GRANTED status in student profile", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/cursos/${COURSE_ID}/alumno/${STUDENT_ID}`, {
      waitUntil: "networkidle",
    });

    // Verify status updated to Autorizado
    await expect(page.locator("text=Autorizado").first()).toBeVisible({ timeout: 10000 });

    await context.close();
  });

  test("5. Adversarial: invalid or non-existent token renders safe 404 card without leaking data", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/consentimiento/completely_fake_invalid_token_1234567890`, {
      waitUntil: "networkidle",
    });

    await expect(page.locator("text=Enlace no encontrado")).toBeVisible();
    await expect(page.locator("text=Valeria")).toHaveCount(0);

    await context.close();
  });
});
