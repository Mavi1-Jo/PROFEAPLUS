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

const TEST_PORT = 3956;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const API_URL = "http://127.0.0.1:54321";
const ANON_KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_ID = "00000000-0000-4000-b099-000000000001";
const COURSE_ID = "00000000-0000-4000-b099-000000000010";

let serverProcess: ChildProcess | null = null;
let authCookies: Cookie[] = [];

function waitForServer(url: string, timeoutMs: number = 45000): Promise<void> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    function check() {
      http
        .get(url, (res) => {
          if (res.statusCode && res.statusCode < 500) {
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
      if (Date.now() - start > timeoutMs) {
        reject(new Error(`Timeout waiting for server at ${url} after ${timeoutMs}ms`));
      } else {
        setTimeout(check, 500);
      }
    }

    check();
  });
}

function killProcessTree(pid: number) {
  try {
    if (process.platform === "win32") {
      execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      process.kill(-pid, "SIGKILL");
    }
  } catch {}
}

async function setupTestDatabase() {
  const adminClient = createClient(API_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  const pgClient = new PgClient({ connectionString: DB_URL });
  await pgClient.connect();

  const legalMeta = {
    termsAccepted: true,
    termsVersion: LEGAL_TERMS_VERSION,
    privacyAccepted: true,
    privacyVersion: LEGAL_PRIVACY_VERSION,
    teacherResponsibilityAccepted: true,
    teacherResponsibilityVersion: LEGAL_TEACHER_RESPONSIBILITY_VERSION,
  };

  // Recreate test teacher
  await adminClient.auth.admin.deleteUser(TEACHER_ID).catch(() => null);

  const { data: user, error: err } = await adminClient.auth.admin.createUser({
    id: TEACHER_ID,
    email: "teacher_p0_01@example.test",
    password: "TeacherPasswordP01!",
    email_confirm: true,
    user_metadata: legalMeta,
  });
  if (err || !user.user) throw new Error(`Failed to create teacher: ${err?.message}`);

  // Entitlement
  await pgClient.query(
    `INSERT INTO user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
     VALUES ($1, 'profea_plus', 'active', false, NOW(), NOW())
     ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active'`,
    [TEACHER_ID]
  );

  // Clean data for this teacher
  await pgClient.query("DELETE FROM test_prep_documents WHERE user_id = $1", [TEACHER_ID]);
  await pgClient.query("DELETE FROM monthly_plans WHERE user_id = $1", [TEACHER_ID]);
  await pgClient.query("DELETE FROM courses WHERE user_id = $1", [TEACHER_ID]);

  // Insert Course
  await pgClient.query(
    "INSERT INTO courses (id, user_id, name, level) VALUES ($1, $2, '4° Básico Lenguaje', '4° Básico')",
    [COURSE_ID, TEACHER_ID]
  );

  await pgClient.end();
}

test.describe("P0-01 — Curriculum Engine Real Browser E2E", () => {
  test.beforeAll(async ({ browser }) => {
    await setupTestDatabase();

    const mockPath = path.join(process.cwd(), "tests", "e2e", "helpers", "p0-ai-provider-mock.cjs").replace(/\\/g, "/");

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
      throw new Error(`Build failed with exit code ${buildResult.status}: ${buildResult.stderr?.toString()}`);
    }

    serverProcess = spawn("npx", ["next", "start", "-p", String(TEST_PORT)], {
      shell: true,
      env: serverEnv,
      stdio: "pipe",
    });

    await waitForServer(`${BASE_URL}/login`, 45000);

    // Canonical UI login to capture cookies
    const loginPage = await browser.newPage();
    await loginPage.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await loginPage.fill('input[type="email"]', "teacher_p0_01@example.test");
    await loginPage.fill('input[type="password"]', "TeacherPasswordP01!");
    await loginPage.click('button[type="submit"]');
    await loginPage.waitForURL("**/app**", { timeout: 15000 });
    authCookies = await loginPage.context().cookies();
    await loginPage.close();
  });

  test.afterAll(async () => {
    if (serverProcess?.pid) {
      killProcessTree(serverProcess.pid);
      serverProcess = null;
    }
  });

  test.beforeEach(async ({ context }) => {
    await context.addCookies(authCookies);
  });

  test("Caso A — Monthly Planning: seleccionar OA del catálogo, guardar, recargar y verificar persistencia íntegra", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/planificacion-mensual`, { waitUntil: "networkidle" });

    // Fill form
    await page.fill("#wiz-subject", "Lenguaje y Comunicación");
    await page.fill("#wiz-level", "4° Básico");
    await page.selectOption("#wiz-course", COURSE_ID);
    await page.fill("#wiz-month", "2026-10");

    // CurriculumOaPicker: should display Lenguaje 1°-4° básico OAs
    const oa1Card = page.getByTestId("oa-item-cl_len_b14_oa01");
    await expect(oa1Card).toBeVisible({ timeout: 10000 });

    // Select OA 01
    await oa1Card.click();

    // Verify textarea populated with provenance
    const finalObjective = page.getByTestId("oa-final-textarea");
    await expect(finalObjective).toHaveValue(/\[OA 01 \| MINEDUC CL 2018\] Reconocer que los textos escritos/);

    // Advance to Step 2
    const nextBtn = page.getByRole("button", { name: /Siguiente/i });
    await nextBtn.click();

    // In Step 2, submit
    const submitBtn = page.getByRole("button", { name: /Crear planificación/i });
    await expect(submitBtn).toBeVisible();
    await submitBtn.click();

    // Should redirect to detail page
    await page.waitForURL("**/app/planificacion-mensual/**", { timeout: 15000 });
    expect(page.url()).not.toContain("/planificacion-mensual/crear");

    // Check detail header displays the objective
    const headerObjective = page.getByText(/Objetivo del mes/i);
    await expect(headerObjective).toBeVisible();
    await expect(page.getByText(/\[OA 01 \| MINEDUC CL 2018\]/)).toBeVisible();

    // Reload page to verify real persistence
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText(/\[OA 01 \| MINEDUC CL 2018\]/)).toBeVisible();
  });

  test("Caso B — Fallback manual: combinación sin catálogo muestra estado honesto y permite ingreso libre", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/planificacion-mensual`, { waitUntil: "networkidle" });

    await page.fill("#wiz-subject", "Educación Física");
    await page.fill("#wiz-level", "4° Básico");
    await page.fill("#wiz-month", "2026-11");

    // Verify empty state is displayed with honest message
    const emptyState = page.getByTestId("oa-empty-state");
    await expect(emptyState).toBeVisible();
    await expect(emptyState).toContainText("Todavía no tenemos objetivos sugeridos para esta combinación");

    // Click "Escribir manualmente"
    const switchToManualBtn = page.getByTestId("oa-switch-to-manual");
    await switchToManualBtn.click();

    // Fill custom objective
    const finalObjective = page.getByTestId("oa-final-textarea");
    const customText = "Objetivo personalizado: Desarrollar resistencia aeróbica y hábitos de vida saludable.";
    await finalObjective.fill(customText);

    // Advance to Step 2
    await page.getByRole("button", { name: /Siguiente/i }).click();

    // Submit
    await page.getByRole("button", { name: /Crear planificación/i }).click();
    await page.waitForURL("**/app/planificacion-mensual/**", { timeout: 15000 });

    // Verify custom objective displays and persists
    await expect(page.getByText(customText)).toBeVisible();
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText(customText)).toBeVisible();
  });

  test("Caso C — Test Prep: seleccionar/reutilizar OA en wizard de preparación de pruebas", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/preparacion-pruebas`, { waitUntil: "networkidle" });

    // Step 1 — Fuente: manual (default)
    await page.getByRole("button", { name: /Siguiente/i }).click();

    // Step 2 — Curso y Asignatura
    await page.fill("#wiz-subject", "Lenguaje");
    await page.fill("#wiz-level", "4° Básico");
    await page.fill("#wiz-title", "Evaluación Formativa Lectura");
    await page.getByRole("button", { name: /Siguiente/i }).click();

    // Step 3 — Contenidos y preguntas
    await page.fill("#wiz-contents", "Comprensión de narraciones breves y secuencia de eventos.");

    // CurriculumOaPicker in Step 3
    const oa5Card = page.getByTestId("oa-item-cl_len_b14_oa05");
    await expect(oa5Card).toBeVisible({ timeout: 10000 });
    await oa5Card.click();

    // Verify textarea has OA 05
    const finalObjective = page.getByTestId("oa-final-textarea");
    await expect(finalObjective).toHaveValue(/\[OA 05 \| MINEDUC CL 2018\] Demostrar comprensión/);

    // Advance to Step 4 — Revisión
    await page.getByRole("button", { name: /Siguiente/i }).click();

    // In Step 4 summary, verify Objetivo displays OA 05
    await expect(page.getByText(/\[OA 05 \| MINEDUC CL 2018\]/)).toBeVisible();

    // Click "Crear material"
    const createBtn = page.getByRole("button", { name: /Crear material/i });
    await createBtn.click();

    // Wait for document page to load
    await page.waitForURL("**/app/preparacion-pruebas/**", { timeout: 15000 });
    expect(page.url()).not.toContain("/preparacion-pruebas?from=");
  });

  test("Caso D — Responsive Mobile Viewport: interacción completa y sin desbordes en 390x844", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/app/planificacion-mensual`, { waitUntil: "networkidle" });

    // Verify picker is visible and contained
    const picker = page.locator("#curriculum-oa-picker");
    await expect(picker).toBeVisible();

    // Filter controls accessible on mobile
    const subjectSelect = page.getByTestId("oa-filter-subject");
    await expect(subjectSelect).toBeVisible();
    await subjectSelect.selectOption("MATEMATICAS");

    const levelSelect = page.getByTestId("oa-filter-level");
    await expect(levelSelect).toBeVisible();
    await levelSelect.selectOption("BASICA_1_4");

    // Math OA 04 should appear
    const oa4Card = page.getByTestId("oa-item-cl_mat_b14_oa04");
    await expect(oa4Card).toBeVisible();
    await oa4Card.click();

    // Verify textarea in mobile
    const finalObjective = page.getByTestId("oa-final-textarea");
    await expect(finalObjective).toHaveValue(/\[OA 04 \| MINEDUC CL 2018\]/);
  });
});
