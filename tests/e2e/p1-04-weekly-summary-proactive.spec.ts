import { test, expect, type Cookie } from "@playwright/test";
import { spawn, spawnSync, execFileSync, ChildProcess } from "child_process";
import http from "http";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import { getPreviousWeekRange } from "@/lib/week-range";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "@/lib/legal/legal-versions";
import { seedCanonicalLegal } from "./helpers/seed-legal";

const TEST_PORT = 3960;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const API_URL = "http://127.0.0.1:54321";
const ANON_KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_ID = "00000000-0000-4000-a094-000000000077";
const COURSE_ID = "00000000-0000-4000-a094-000000000177";
const SUMMARY_ID = "00000000-0000-4000-a094-000000000277";

let serverProcess: ChildProcess | null = null;
let authCookies: Cookie[] = [];
const prevRange = getPreviousWeekRange();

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

  // Seed Teacher user
  await adminClient.auth.admin.deleteUser(TEACHER_ID).catch(() => null);
  await adminClient.auth.admin.createUser({
    id: TEACHER_ID,
    email: "teacher_proactive_e2e@profea.local",
    password: "Password123!",
    email_confirm: true,
    user_metadata: legalMeta,
  });

  await seedCanonicalLegal(DB_URL, [TEACHER_ID]);

  // Seed Entitlement
  await pg.query(`
    INSERT INTO public.user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
    VALUES ('${TEACHER_ID}', 'profea_plus', 'active', false, NOW(), NOW())
    ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active';
  `);

  // Clean data
  await pg.query(`DELETE FROM public.weekly_summaries WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.courses WHERE user_id = '${TEACHER_ID}';`);

  // Seed Course
  await pg.query(`
    INSERT INTO public.courses (id, user_id, name, level)
    VALUES ('${COURSE_ID}', '${TEACHER_ID}', 'Ciencias Naturales 7° Básico E2E', '7° Básico')
    ON CONFLICT (id) DO NOTHING;
  `);

  // Seed previous week summary in 'draft' status
  await pg.query(`
    INSERT INTO public.weekly_summaries (
      id, user_id, week_start, week_end, status, summary_text
    ) VALUES (
      '${SUMMARY_ID}',
      '${TEACHER_ID}',
      '${prevRange.weekStart}',
      '${prevRange.weekEnd}',
      'draft',
      'Análisis preliminar de la semana: 3 evaluaciones registradas, 1 alerta formativa atendida.'
    );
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

  // Authenticate via UI
  const loginPage = await browser.newPage();
  await loginPage.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
  await loginPage.fill('input[type="email"]', "teacher_proactive_e2e@profea.local");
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
  await pg.query(`DELETE FROM public.weekly_summaries WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.courses WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.user_entitlements WHERE user_id = '${TEACHER_ID}';`);
  await pg.end();
});

test.describe("P1-04: Proactive In-App Weekly Summary Prompt E2E", () => {
  test.describe.configure({ mode: "serial" });

  test("1. Dashboard displays proactive in-app banner with honest copy and safe-off declaration", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app`, { waitUntil: "networkidle" });

    // Assert banner presence and exact canonical heading
    const banner = page.locator("#proactive-weekly-summary-banner");
    await expect(banner).toBeVisible();
    await expect(banner.locator("text=Tu resumen pedagógico de la semana anterior está listo para revisar")).toBeVisible();
    await expect(banner.getByText("In-App", { exact: true })).toBeVisible();
    await expect(banner.locator("text=Recordatorio dentro de Profe A+. Nada se enviará sin tu aprobación.")).toBeVisible();

    // Verify safe-off assertion: no automated external delivery claims
    await expect(banner.getByText("PROACTIVE_IN_APP_PROMPT")).toHaveCount(0);
    await expect(banner.locator('a:has-text("Revisar Resumen")')).toBeVisible();

    await context.close();
  });

  test("2. Clicking 'Revisar Resumen' navigates directly to weekly summary view", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app`, { waitUntil: "networkidle" });
    await page.click('#proactive-weekly-summary-banner a:has-text("Revisar Resumen")');

    await page.waitForURL("**/app/resumen-semanal**", { timeout: 10000 });
    await expect(page.locator("h1:has-text('Resumen semanal')")).toBeVisible();

    // Check that the previous week summary card is present in draft status
    await expect(page.locator("text=Borrador").first()).toBeVisible();

    await context.close();
  });

  test("3. Teacher marks previous week summary as reviewed", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/resumen-semanal`, { waitUntil: "networkidle" });

    // Expand card if not expanded
    const toggleBtn = page.locator('button:has-text("Ver detalle")').first();
    if (await toggleBtn.isVisible()) {
      await toggleBtn.click();
    }

    // Click "Marcar revisado"
    const markBtn = page.locator('button:has-text("Marcar revisado")').first();
    await expect(markBtn).toBeVisible({ timeout: 5000 });
    await markBtn.click();

    // Expect status badge to change to "Revisado"
    await expect(page.locator("text=Revisado").first()).toBeVisible({ timeout: 10000 });

    await context.close();
  });

  test("4. Returning to dashboard hides the proactive banner after review", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app`, { waitUntil: "networkidle" });

    // Banner should no longer exist since summary status is 'reviewed'
    await expect(page.locator("#proactive-weekly-summary-banner")).toHaveCount(0);

    await context.close();
  });

  test("5. Mobile viewport responsiveness (390x844)", async ({ browser }) => {
    // Re-seed unreviewed summary to check mobile layout
    const pg = new PgClient({ connectionString: DB_URL });
    await pg.connect();
    await pg.query(`
      UPDATE public.weekly_summaries 
      SET status = 'draft', reviewed_at = NULL 
      WHERE id = '${SUMMARY_ID}';
    `);
    await pg.end();

    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
    });
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app`, { waitUntil: "networkidle" });

    const banner = page.locator("#proactive-weekly-summary-banner");
    await expect(banner).toBeVisible();
    await expect(banner.locator("text=Tu resumen pedagógico de la semana anterior está listo para revisar")).toBeVisible();
    await expect(banner.locator('a:has-text("Revisar Resumen")')).toBeVisible();

    // Dismiss banner using the X button
    await banner.locator('button[aria-label="Cerrar recordatorio"]').click();
    await expect(banner).toHaveCount(0);

    await context.close();
  });
});
