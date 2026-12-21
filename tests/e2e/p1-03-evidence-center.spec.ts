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

const TEST_PORT = 3963;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const API_URL = "http://127.0.0.1:54321";
const ANON_KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_ID = "00000000-0000-4000-a093-000000000088";
const COURSE_ID = "00000000-0000-4000-a093-000000000188";
const STUDENT_ID = "00000000-0000-4000-a093-000000000288";
const EVALUATION_ID = "00000000-0000-4000-a093-000000000388";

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
    email: "teacher_evidence_e2e@profea.local",
    password: "Password123!",
    email_confirm: true,
    user_metadata: legalMeta,
  });

  await seedCanonicalLegal(DB_URL, [TEACHER_ID]);

  // Seed Entitlement (Profe A+ active)
  await pg.query(`
    INSERT INTO public.user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
    VALUES ('${TEACHER_ID}', 'profea_plus', 'active', false, NOW(), NOW())
    ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active';
  `);

  // Clean data
  await pg.query(`DELETE FROM public.evidence_items WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.grading_records WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.evaluation_students WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.evaluations WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.students WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.courses WHERE user_id = '${TEACHER_ID}';`);

  // Seed Course
  await pg.query(`
    INSERT INTO public.courses (id, user_id, name, level)
    VALUES ('${COURSE_ID}', '${TEACHER_ID}', 'Lenguaje 6° Básico Evidencias', '6° Básico')
    ON CONFLICT (id) DO NOTHING;
  `);

  // Seed Student
  await pg.query(`
    INSERT INTO public.students (id, user_id, course_id, first_name, last_name)
    VALUES ('${STUDENT_ID}', '${TEACHER_ID}', '${COURSE_ID}', 'Valentina', 'Muñoz Soto')
    ON CONFLICT (id) DO NOTHING;
  `);

  // Seed Evaluation
  await pg.query(`
    INSERT INTO public.evaluations (id, user_id, course_id, title, assessment_type, oa_codes)
    VALUES (
      '${EVALUATION_ID}',
      '${TEACHER_ID}',
      '${COURSE_ID}',
      'Prueba Lectura Comprensiva',
      'test',
      '["OA 01", "OA 03"]'::jsonb
    )
    ON CONFLICT (id) DO NOTHING;
  `);

  // Seed Evidence Item 1 (Initial Assessment Result)
  await pg.query(`
    INSERT INTO public.evidence_items (
      id, user_id, course_id, student_id, title, evidence_type, content, curriculum_alignment, privacy_level
    ) VALUES (
      '00000000-0000-4000-a093-000000000555',
      '${TEACHER_ID}',
      '${COURSE_ID}',
      '${STUDENT_ID}',
      'Evaluación: Prueba Lectura Comprensiva',
      'ASSESSMENT_RESULT',
      '{"score": 6.2, "percentage": 89, "narrative": "Excelente dominio de inferencias globales."}'::jsonb,
      '{"oa_ids": ["OA 01", "OA 03"]}'::jsonb,
      'STANDARD'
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
  await loginPage.fill('input[type="email"]', "teacher_evidence_e2e@profea.local");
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
  await pg.query(`DELETE FROM public.evidence_items WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.grading_records WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.evaluation_students WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.evaluations WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.students WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.courses WHERE user_id = '${TEACHER_ID}';`);
  await pg.query(`DELETE FROM public.user_entitlements WHERE user_id = '${TEACHER_ID}';`);
  await pg.end();
});

test.describe("P1-03: Evidence Center & Longitudinal Portfolio E2E", () => {
  test.describe.configure({ mode: "serial" });

  test("1. Initial state displays longitudinal portfolio with historical evaluation grade and teacher-only guard", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/cursos/${COURSE_ID}/alumno/${STUDENT_ID}`, { waitUntil: "networkidle" });

    // Header & guard check
    await expect(page.locator("text=Portafolio Longitudinal & Centro de Evidencias")).toBeVisible();
    await expect(page.locator("text=Uso pedagógico docente exclusivo. No expone portal ni vista de apoderado ni estudiante.")).toBeVisible();

    // Summary KPIs check
    await expect(page.locator("text=Total Evidencias")).toBeVisible();
    await expect(page.locator("text=Trayectoria / Tendencia")).toBeVisible();

    // The evaluation item should be rendered in the timeline
    await expect(page.locator("text=Evaluación: Prueba Lectura Comprensiva")).toBeVisible();
    await expect(page.locator("text=OA 01").first()).toBeVisible();
    await expect(page.locator("text=OA 03").first()).toBeVisible();

    // Verify negative assertion: no Student/Family portal exposed
    const pageContent = await page.content();
    expect(pageContent).not.toContain("Portal del Estudiante");
    expect(pageContent).not.toContain("Portal del Apoderado");

    await context.close();
  });

  test("2. Teacher registers a manual pedagogical observation with OA alignment", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/cursos/${COURSE_ID}/alumno/${STUDENT_ID}`, { waitUntil: "networkidle" });

    // Click register evidence button
    await page.click('button:has-text("Registrar Evidencia")');

    // Fill form
    await page.fill('input#evi-title', "Observación de Expresión Oral");
    await page.fill('textarea#evi-desc', "Estudiante presenta exposición oral con excelente dicción y estructura clara.");
    await page.fill('input#evi-oas', "OA 01, OA 05");

    // Submit
    await page.click('button:has-text("Guardar Evidencia")');

    // Verify dialog closes and new evidence item appears
    await expect(page.locator("text=Observación de Expresión Oral")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=Estudiante presenta exposición oral con excelente dicción y estructura clara.")).toBeVisible();
    await expect(page.locator("text=OA 05").first()).toBeVisible();

    await context.close();
  });

  test("3. Longitudinal filters allow viewing evaluations, observations, or all", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/cursos/${COURSE_ID}/alumno/${STUDENT_ID}`, { waitUntil: "networkidle" });

    const section = page.locator("#evidence-center-section");

    // Both should be visible initially
    await expect(section.locator("text=Evaluación: Prueba Lectura Comprensiva")).toBeVisible();
    await expect(section.locator("text=Observación de Expresión Oral")).toBeVisible();

    // Click "Evaluaciones" filter within section
    await section.locator('button:has-text("Evaluaciones")').click();
    await expect(section.locator("text=Evaluación: Prueba Lectura Comprensiva")).toBeVisible();
    await expect(section.locator("text=Observación de Expresión Oral")).not.toBeVisible();

    // Click "Observaciones" filter within section
    await section.locator('button:has-text("Observaciones")').click();
    await expect(section.locator("text=Observación de Expresión Oral")).toBeVisible();
    await expect(section.locator("text=Evaluación: Prueba Lectura Comprensiva")).not.toBeVisible();

    // Click "Todas" filter within section
    await section.locator('button:has-text("Todas")').click();
    await expect(section.locator("text=Evaluación: Prueba Lectura Comprensiva")).toBeVisible();
    await expect(section.locator("text=Observación de Expresión Oral")).toBeVisible();

    await context.close();
  });

  test("4. Teacher can delete a manual evidence item", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/cursos/${COURSE_ID}/alumno/${STUDENT_ID}`, { waitUntil: "networkidle" });

    const section = page.locator("#evidence-center-section");
    await expect(section.locator("text=Observación de Expresión Oral")).toBeVisible();

    // Click delete button for the manual observation specifically
    page.once("dialog", (dialog) => dialog.accept());
    await section.locator('div.p-3\\.5:has-text("Observación de Expresión Oral")').locator('button[aria-label="Eliminar evidencia"]').click();

    // Verify it is removed
    await expect(section.locator("text=Observación de Expresión Oral")).not.toBeVisible({ timeout: 10000 });

    // Evaluation item remains untouched
    await expect(section.locator("text=Evaluación: Prueba Lectura Comprensiva")).toBeVisible();

    await context.close();
  });

  test("5. Mobile viewport responsiveness (390x844)", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
    });
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/cursos/${COURSE_ID}/alumno/${STUDENT_ID}`, { waitUntil: "networkidle" });

    // Assert key cards and buttons fit mobile view without horizontal scrolling breaks
    await expect(page.locator("text=Portafolio Longitudinal & Centro de Evidencias")).toBeVisible();
    await expect(page.locator('button:has-text("Registrar Evidencia")')).toBeVisible();
    await expect(page.locator("text=Evaluación: Prueba Lectura Comprensiva")).toBeVisible();

    await context.close();
  });
});
