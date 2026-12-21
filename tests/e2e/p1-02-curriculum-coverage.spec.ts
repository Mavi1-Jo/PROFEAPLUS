import { test, expect, type Cookie } from "@playwright/test";
import { spawn, spawnSync, execFileSync, ChildProcess } from "child_process";
import http from "http";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "@/lib/legal/legal-versions";
import { seedCanonicalLegal } from "./helpers/seed-legal";

const TEST_PORT = 3959;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const API_URL = "http://127.0.0.1:54321";
const ANON_KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_ID = "00000000-0000-4000-a092-000000000088";
const COURSE_ID = "00000000-0000-4000-a092-000000000188";
const COURSE_NO_CAT_ID = "00000000-0000-4000-a092-000000000288";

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

  // Seed Teacher user
  await adminClient.auth.admin.deleteUser(TEACHER_ID).catch(() => null);
  await adminClient.auth.admin.createUser({
    id: TEACHER_ID,
    email: "teacher_curriculum_e2e@profea.local",
    password: "Password123!",
    email_confirm: true,
    user_metadata: legalMeta,
  });

  await seedCanonicalLegal(DB_URL, [TEACHER_ID]);

  // Seed Entitlement (Profe A+ active to permit courses)
  await pg.query(`
    INSERT INTO public.user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
    VALUES ('${TEACHER_ID}', 'profea_plus', 'active', false, NOW(), NOW())
    ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active';
  `);

  // Clean data
  await pg.query(`DELETE FROM public.teaching_resources WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.evaluations WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.courses WHERE user_id = '${TEACHER_ID}';`);

  // Seed Course 1: Lenguaje 6° Básico (matches baseline OAs)
  await pg.query(`
    INSERT INTO public.courses (id, user_id, name, level)
    VALUES ('${COURSE_ID}', '${TEACHER_ID}', 'Lenguaje 6° Básico E2E', '6° Básico')
    ON CONFLICT (id) DO NOTHING;
  `);

  // Seed Course 2: Sin catálogo específico
  await pg.query(`
    INSERT INTO public.courses (id, user_id, name, level)
    VALUES ('${COURSE_NO_CAT_ID}', '${TEACHER_ID}', 'Taller General E2E', 'Nivel Especial')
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

  // Authenticate via UI
  const loginPage = await browser.newPage();
  await loginPage.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
  await loginPage.fill('input[type="email"]', "teacher_curriculum_e2e@profea.local");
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
  await pg.query(`DELETE FROM public.teaching_resources WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.evaluations WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.courses WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.user_entitlements WHERE user_id = '${TEACHER_ID}';`);
  await pg.end();
});

test.describe("P1-02: Visual Curriculum Coverage E2E", () => {
  test.describe.configure({ mode: "serial" });

  test("1. Initial state displays 0% coverage and canonical baseline disclaimer without misleading claims", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/cursos/${COURSE_ID}`, { waitUntil: "networkidle" });

    // Assert header and canonical wording
    await expect(page.locator("text=Progreso de Objetivos de Aprendizaje configurados")).toBeVisible();
    await expect(page.getByText("0%", { exact: true })).toBeVisible();
    await expect(page.locator("text=0 de 2 OAs trabajados")).toBeVisible();
    await expect(page.locator("text=6 OAs (Ref. MINEDUC)")).toBeVisible();
    await expect(page.locator("text=Cobertura referencial de OAs base configurados. No representa la totalidad del currículum nacional.")).toBeVisible();

    // Verify STRICT negative assertion: Must NOT claim full national curriculum
    const pageContent = await page.content();
    expect(pageContent).not.toContain("Cobertura completa del currículum nacional");

    await context.close();
  });

  test("2. Parcial coverage: inserting evaluation updates coverage dynamically", async ({ browser }) => {
    // Insert evaluation covering OA 01
    const pg = new PgClient({ connectionString: DB_URL });
    await pg.connect();
    await pg.query(`
      INSERT INTO public.evaluations (id, user_id, course_id, title, assessment_number, status, oa_codes)
      VALUES (
        'aaaaaaaa-aaaa-4000-a092-000000000001',
        '${TEACHER_ID}',
        '${COURSE_ID}',
        'Prueba Lectura Inicial',
        'EV-01',
        'closed',
        '["OA 01"]'::jsonb
      );
    `);
    await pg.end();

    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/cursos/${COURSE_ID}`, { waitUntil: "networkidle" });

    // 1 of 2 is 50%
    await expect(page.getByText("50%", { exact: true })).toBeVisible();
    await expect(page.locator("text=1 de 2 OAs trabajados")).toBeVisible();

    // OA 01 should show as covered badge
    const oa1Badge = page.locator('span:has-text("Cubierto")');
    await expect(oa1Badge.first()).toBeVisible();

    await context.close();
  });

  test("3. Manual OA creation: teacher adds a custom objective and count expands", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/cursos/${COURSE_ID}`, { waitUntil: "networkidle" });

    // Click "Añadir OA Manual"
    await page.click('button:has-text("Añadir OA Manual")');

    // Fill dialog
    await page.fill('input#oa-code', "OA 99");
    await page.fill('textarea#oa-desc', "Comprensión de artículos de divulgación científica");

    // Submit
    await page.click('button:has-text("Guardar Objetivo")');

    // Verify it appears in list
    await expect(page.locator("text=OA 99")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=Manual").first()).toBeVisible();

    await context.close();
  });

  test("4. 100% coverage: marking all configured OAs updates UI to 100%", async ({ browser }) => {
    const pg = new PgClient({ connectionString: DB_URL });
    await pg.connect();
    // Insert evaluation covering remaining OA 05 and OA 99
    await pg.query(`
      INSERT INTO public.evaluations (id, user_id, course_id, title, assessment_number, status, oa_codes)
      VALUES (
        'bbbbbbbb-bbbb-4000-a092-000000000002',
        '${TEACHER_ID}',
        '${COURSE_ID}',
        'Evaluación Integral OAs',
        'EV-02',
        'closed',
        '["OA 05", "OA 99"]'::jsonb
      );
    `);
    await pg.end();

    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/cursos/${COURSE_ID}`, { waitUntil: "networkidle" });

    // All 3 OAs (2 baseline + 1 manual) are now covered -> 100%
    await expect(page.getByText("100%", { exact: true })).toBeVisible();
    await expect(page.locator("text=3 de 3 OAs trabajados")).toBeVisible();

    await context.close();
  });

  test("5. Course without catalogue: handled gracefully with 0 OAs notice", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/cursos/${COURSE_NO_CAT_ID}`, { waitUntil: "networkidle" });

    // Should indicate 0 OAs configured and offer manual addition
    await expect(page.locator("text=Este curso no tiene un catálogo referencial automático asignado.")).toBeVisible();
    await expect(page.locator('button:has-text("Añadir OA Manual")').first()).toBeVisible();

    await context.close();
  });

  test("6. Mobile viewport responsiveness (390x844)", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
    });
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/cursos/${COURSE_ID}`, { waitUntil: "networkidle" });

    // Card and progress elements must be visible without horizontal clipping
    await expect(page.locator("text=Progreso de Objetivos de Aprendizaje configurados")).toBeVisible();
    await expect(page.getByText("100%", { exact: true })).toBeVisible();
    await expect(page.locator('button:has-text("Añadir OA Manual")').first()).toBeVisible();

    await context.close();
  });
});
