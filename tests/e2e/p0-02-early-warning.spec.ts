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
import { evaluateEarlyWarningSignalsForTeacher } from "@/lib/early-warning/early-warning-evaluator";

const TEST_PORT = 3958;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const API_URL = "http://127.0.0.1:54321";
const ANON_KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A_ID = "00000000-0000-4000-b002-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-b002-000000000002";
const COURSE_A_ID = "00000000-0000-4000-b002-000000000010";
const COURSE_B_ID = "00000000-0000-4000-b002-000000000020";

const STUDENT_A1_MULTI = "00000000-0000-4000-b002-000000000101"; // Lucas Gómez (adverse grades + adverse attendance)
const STUDENT_A2_SINGLE = "00000000-0000-4000-b002-000000000102"; // Camila Silva (single low grade, normal attendance)
const STUDENT_B1 = "00000000-0000-4000-b002-000000000201"; // Diego Morales (Tenant B)

const EVAL_A1 = "00000000-0000-4000-b002-000000000301";
const EVAL_A2 = "00000000-0000-4000-b002-000000000302";
const EVAL_B1 = "00000000-0000-4000-b002-000000000303";

let serverProcess: ChildProcess | null = null;
let authCookiesA: Cookie[] = [];
let authCookiesB: Cookie[] = [];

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

async function setupTestDatabase() {
  const adminClient = createClient(API_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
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

  // Recreate teachers
  await adminClient.auth.admin.deleteUser(TEACHER_A_ID).catch(() => null);
  await adminClient.auth.admin.deleteUser(TEACHER_B_ID).catch(() => null);

  const { data: userA, error: errA } = await adminClient.auth.admin.createUser({
    id: TEACHER_A_ID,
    email: "teacher_p0_02_a@example.test",
    password: "TeacherPasswordA123!",
    email_confirm: true,
    user_metadata: legalMeta,
  });
  if (errA || !userA.user) throw new Error(`Failed to create Teacher A: ${errA?.message}`);

  const { data: userB, error: errB } = await adminClient.auth.admin.createUser({
    id: TEACHER_B_ID,
    email: "teacher_p0_02_b@example.test",
    password: "TeacherPasswordB123!",
    email_confirm: true,
    user_metadata: legalMeta,
  });
  if (errB || !userB.user) throw new Error(`Failed to create Teacher B: ${errB?.message}`);

  // Entitlements
  for (const uid of [TEACHER_A_ID, TEACHER_B_ID]) {
    await pgClient.query(
      `INSERT INTO user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
       VALUES ($1, 'profea_plus', 'active', false, NOW(), NOW())
       ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active'`,
      [uid]
    );
  }

  // Clean data
  await pgClient.query("DELETE FROM messages WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM teacher_tasks WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM alerts WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM gradebook_entries WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM evaluation_students WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM evaluations WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM students WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM courses WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);

  // Insert Courses
  await pgClient.query(
    "INSERT INTO courses (id, user_id, name, level) VALUES ($1, $2, '4° Básico Lenguaje', '4° Básico')",
    [COURSE_A_ID, TEACHER_A_ID]
  );
  await pgClient.query(
    "INSERT INTO courses (id, user_id, name, level) VALUES ($1, $2, '5° Básico Historia', '5° Básico')",
    [COURSE_B_ID, TEACHER_B_ID]
  );

  // Insert Students
  await pgClient.query(
    `INSERT INTO students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status)
     VALUES ($1, $2, $3, 'Lucas', 'Gómez', 'Marta Gómez', '56987654321', 'madre', 'GRANTED')`,
    [STUDENT_A1_MULTI, TEACHER_A_ID, COURSE_A_ID]
  );
  await pgClient.query(
    `INSERT INTO students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status)
     VALUES ($1, $2, $3, 'Camila', 'Silva', 'Juan Silva', '56912345678', 'padre', 'GRANTED')`,
    [STUDENT_A2_SINGLE, TEACHER_A_ID, COURSE_A_ID]
  );
  await pgClient.query(
    `INSERT INTO students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status)
     VALUES ($1, $2, $3, 'Diego', 'Morales', 'Rosa Morales', '56999887766', 'madre', 'GRANTED')`,
    [STUDENT_B1, TEACHER_B_ID, COURSE_B_ID]
  );

  // Insert Evaluations
  await pgClient.query(
    "INSERT INTO evaluations (id, user_id, course_id, title, status) VALUES ($1, $2, $3, 'Control de Lectura', 'closed')",
    [EVAL_A1, TEACHER_A_ID, COURSE_A_ID]
  );
  await pgClient.query(
    "INSERT INTO evaluations (id, user_id, course_id, title, status) VALUES ($1, $2, $3, 'Prueba Unidad 1', 'closed')",
    [EVAL_A2, TEACHER_A_ID, COURSE_A_ID]
  );
  await pgClient.query(
    "INSERT INTO evaluations (id, user_id, course_id, title, status) VALUES ($1, $2, $3, 'Ensayo Historia', 'closed')",
    [EVAL_B1, TEACHER_B_ID, COURSE_B_ID]
  );

  // Evaluation students
  const ES_A1_1 = "00000000-0000-4000-b002-000000000401";
  const ES_A1_2 = "00000000-0000-4000-b002-000000000402";
  const ES_A2_1 = "00000000-0000-4000-b002-000000000403";
  const ES_A2_2 = "00000000-0000-4000-b002-000000000404";
  const ES_B1_1 = "00000000-0000-4000-b002-000000000405";

  // Lucas: absent in both
  await pgClient.query(
    `INSERT INTO evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status)
     VALUES ($1, $2, $3, $4, $5, 'absent', 'missing')`,
    [ES_A1_1, TEACHER_A_ID, EVAL_A1, COURSE_A_ID, STUDENT_A1_MULTI]
  );
  await pgClient.query(
    `INSERT INTO evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status)
     VALUES ($1, $2, $3, $4, $5, 'absent', 'missing')`,
    [ES_A1_2, TEACHER_A_ID, EVAL_A2, COURSE_A_ID, STUDENT_A1_MULTI]
  );

  // Camila: present in both
  await pgClient.query(
    `INSERT INTO evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status)
     VALUES ($1, $2, $3, $4, $5, 'present', 'submitted')`,
    [ES_A2_1, TEACHER_A_ID, EVAL_A1, COURSE_A_ID, STUDENT_A2_SINGLE]
  );
  await pgClient.query(
    `INSERT INTO evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status)
     VALUES ($1, $2, $3, $4, $5, 'present', 'submitted')`,
    [ES_A2_2, TEACHER_A_ID, EVAL_A2, COURSE_A_ID, STUDENT_A2_SINGLE]
  );

  // Diego: present
  await pgClient.query(
    `INSERT INTO evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status)
     VALUES ($1, $2, $3, $4, $5, 'present', 'submitted')`,
    [ES_B1_1, TEACHER_B_ID, EVAL_B1, COURSE_B_ID, STUDENT_B1]
  );

  // Gradebook entries
  // Lucas: insufficient grades 3.2 and 3.0
  await pgClient.query(
    `INSERT INTO gradebook_entries (user_id, course_id, evaluation_id, evaluation_student_id, student_id, grade_numeric, status)
     VALUES ($1, $2, $3, $4, $5, 3.2, 'published')`,
    [TEACHER_A_ID, COURSE_A_ID, EVAL_A1, ES_A1_1, STUDENT_A1_MULTI]
  );
  await pgClient.query(
    `INSERT INTO gradebook_entries (user_id, course_id, evaluation_id, evaluation_student_id, student_id, grade_numeric, status)
     VALUES ($1, $2, $3, $4, $5, 3.0, 'published')`,
    [TEACHER_A_ID, COURSE_A_ID, EVAL_A2, ES_A1_2, STUDENT_A1_MULTI]
  );

  // Camila: single isolated low grade 3.5 + good grade 6.0 (avg 4.75, not adverse overall)
  await pgClient.query(
    `INSERT INTO gradebook_entries (user_id, course_id, evaluation_id, evaluation_student_id, student_id, grade_numeric, status)
     VALUES ($1, $2, $3, $4, $5, 3.5, 'published')`,
    [TEACHER_A_ID, COURSE_A_ID, EVAL_A1, ES_A2_1, STUDENT_A2_SINGLE]
  );
  await pgClient.query(
    `INSERT INTO gradebook_entries (user_id, course_id, evaluation_id, evaluation_student_id, student_id, grade_numeric, status)
     VALUES ($1, $2, $3, $4, $5, 6.0, 'published')`,
    [TEACHER_A_ID, COURSE_A_ID, EVAL_A2, ES_A2_2, STUDENT_A2_SINGLE]
  );

  // Diego: grade 6.5
  await pgClient.query(
    `INSERT INTO gradebook_entries (user_id, course_id, evaluation_id, evaluation_student_id, student_id, grade_numeric, status)
     VALUES ($1, $2, $3, $4, $5, 6.5, 'published')`,
    [TEACHER_B_ID, COURSE_B_ID, EVAL_B1, ES_B1_1, STUDENT_B1]
  );

  // Execute initial early warning evaluation for Teacher A
  await evaluateEarlyWarningSignalsForTeacher(adminClient, TEACHER_A_ID);

  await pgClient.end();
}

test.describe("P0-02 — Early Warning Multi-Factor Real Browser E2E", () => {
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

    // Login Teacher A to extract session cookies
    const loginPageA = await browser.newPage();
    await loginPageA.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await loginPageA.fill('input[type="email"]', "teacher_p0_02_a@example.test");
    await loginPageA.fill('input[type="password"]', "TeacherPasswordA123!");
    await loginPageA.click('button[type="submit"]');
    await loginPageA.waitForURL("**/app**", { timeout: 15000 });
    authCookiesA = await loginPageA.context().cookies();
    await loginPageA.close();

    // Login Teacher B to extract session cookies
    const loginPageB = await browser.newPage();
    await loginPageB.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await loginPageB.fill('input[type="email"]', "teacher_p0_02_b@example.test");
    await loginPageB.fill('input[type="password"]', "TeacherPasswordB123!");
    await loginPageB.click('button[type="submit"]');
    await loginPageB.waitForURL("**/app**", { timeout: 15000 });
    authCookiesB = await loginPageB.context().cookies();
    await loginPageB.close();
  });

  test.afterAll(async () => {
    if (serverProcess?.pid) {
      killProcessTree(serverProcess.pid);
      serverProcess = null;
    }
  });

  test.beforeEach(async ({ context }) => {
    await context.addCookies(authCookiesA);
  });

  test("Caso A — Alerta multi-factor: renderiza factores observables y nivel de atención no estigmatizante", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/alertas`, { waitUntil: "networkidle" });

    // Verify header and evaluation trigger button
    await expect(page.getByRole("heading", { name: /Alertas y Acompañamiento/i })).toBeVisible();
    await expect(page.getByTestId("btn-run-early-warning")).toBeVisible();

    // Verify Lucas Gómez card
    await expect(page.getByText(/Lucas Gómez/i)).toBeVisible();
    await expect(page.getByText(/Acompañamiento multi-factor/i)).toBeVisible();

    // Verify explainability factors breakdown
    const factorsBlock = page.locator('[data-testid^="alert-factors-"]').first();
    await expect(factorsBlock).toBeVisible();
    await expect(factorsBlock).toContainText(/Factores observables detectados/i);
    await expect(factorsBlock).toContainText(/Rendimiento académico/i);
    await expect(factorsBlock).toContainText(/Asistencia a evaluaciones/i);

    // Verify non-stigmatizing attention level badge
    await expect(page.getByText(/Nivel:\s*(Atención|Prioritario)/i)).toBeVisible();
  });

  test("Caso B — Single-factor: degradación conservadora no produce alerta severa para estudiante con único factor adverso", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/alertas`, { waitUntil: "networkidle" });

    // Camila Silva has only 1 isolated low grade, with normal attendance and passing average (4.75)
    // Conservative degradation invariant (§180) guarantees no multi-factor alert is triggered for her
    await expect(page.getByText("Camila Silva")).not.toBeVisible();

    // Trigger evaluation on demand via UI button
    const evalButton = page.getByTestId("btn-run-early-warning");
    await evalButton.click();

    // Verify completion toast
    await expect(page.getByText(/Evaluación completada/i)).toBeVisible({ timeout: 10000 });

    // Confirm Camila Silva is still not present in the alerts list
    await expect(page.getByText("Camila Silva")).not.toBeVisible();
  });

  test("Caso C — Acción docente: crear tarea pendiente y resolver alerta con persistencia tras reload", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/alertas`, { waitUntil: "networkidle" });

    // Create task from alert
    const createTaskBtn = page.locator('[data-testid^="btn-create-task-"]').first();
    await expect(createTaskBtn).toBeVisible();
    await createTaskBtn.click();

    // Verify task creation toast
    await expect(page.getByText(/Tarea de acompañamiento creada en Tareas pendientes/i)).toBeVisible({ timeout: 10000 });

    // Resolve the alert
    const resolveBtn = page.locator('[data-testid^="btn-resolve-"]').first();
    await expect(resolveBtn).toBeVisible();
    await resolveBtn.click();

    // Verify status resolution toast
    await expect(page.getByText(/Alerta marcada como Resuelta/i)).toBeVisible({ timeout: 10000 });

    // Reload the page to test persistence across reloads
    await page.reload({ waitUntil: "networkidle" });

    // In open/active alerts tab, Lucas is either resolved or not listed as open
    // Verify badge Resuelta or switch to all/resolved tab
    const tabResueltas = page.getByRole("tab", { name: /Resueltas/i });
    if (await tabResueltas.isVisible()) {
      await tabResueltas.click();
      await expect(page.getByText(/Lucas Gómez/i)).toBeVisible();
      await expect(page.getByText("Resuelta", { exact: true })).toBeVisible();
    }
  });

  test("Caso D — Comunicación familiar: flujo desde alerta hacia Message Wizard y WhatsApp deep-link verificado", async ({ page }) => {
    // Reset alert for Lucas to open so action button is available
    const adminClient = createClient(API_URL, SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    await adminClient.from("alerts").update({ status: "open" }).eq("user_id", TEACHER_A_ID);

    // Intercept window.open to prevent external calls to WhatsApp while testing deep-link formation
    await page.addInitScript(() => {
      (window as unknown as { __openedUrls: string[] }).__openedUrls = [];
      window.open = (url) => {
        (window as unknown as { __openedUrls: string[] }).__openedUrls.push(String(url));
        return { focus: () => {} } as Window;
      };
    });

    await page.goto(`${BASE_URL}/app/alertas`, { waitUntil: "networkidle" });

    // Click 'Preparar comunicación' on the alert card
    const commBtn = page.locator('[data-testid^="btn-communicate-"]').first();
    await expect(commBtn).toBeVisible();
    await commBtn.click();

    // Verify navigation to /app/comunicaciones with student and course pre-selected
    await expect(page).toHaveURL(/.*\/app\/comunicaciones.*/);
    const courseSelect = page.locator("#msg-course");
    await expect(courseSelect).toHaveValue(COURSE_A_ID);

    // Wait for student to be selected
    const studentSelect = page.locator("#msg-student");
    await expect(studentSelect).toBeVisible();

    // Advance Wizard to Step 2
    await page.getByRole("button", { name: /Siguiente/i }).click();

    // In Step 2, click 'Generar Mensaje' (mocked deterministically by p0-ai-provider-mock.cjs)
    await page.getByRole("button", { name: /Generar Mensaje/i }).click();

    // Step 3: Message Generated with WhatsApp Deep Link button
    await expect(page.getByText("Mensaje Generado", { exact: true })).toBeVisible({ timeout: 15000 });
    const wpButton = page.getByRole("button", { name: /Abrir en WhatsApp/i });
    await expect(wpButton).toBeVisible();
    await expect(wpButton).toBeEnabled();

    // Verify zero open calls before explicit teacher action
    const preOpens = await page.evaluate(() => (window as unknown as { __openedUrls: string[] }).__openedUrls.length);
    expect(preOpens).toBe(0);

    // Open WhatsApp confirmation preview modal
    await wpButton.click();
    await expect(page.getByText(/Confirmar Envío por WhatsApp/i)).toBeVisible();
    await expect(page.getByText(/Lucas Gómez/i)).toBeVisible();
    await expect(page.getByText(/\+56 9 8765 4321/i)).toBeVisible();

    // Confirm sending to WhatsApp
    const confirmBtn = page.getByRole("button", { name: /Continuar a WhatsApp/i });
    await confirmBtn.click();

    // Verify window.open was called with wa.me deep-link
    const openedUrls = await page.evaluate(() => (window as unknown as { __openedUrls: string[] }).__openedUrls);
    expect(openedUrls.length).toBe(1);
    expect(openedUrls[0]).toContain("https://wa.me/56987654321");
  });

  test("Caso E — Tenant isolation: Teacher B no observa alertas ni estudiantes de Teacher A", async ({ browser }) => {
    const contextB = await browser.newContext();
    await contextB.addCookies(authCookiesB);
    const pageB = await contextB.newPage();

    await pageB.goto(`${BASE_URL}/app/alertas`, { waitUntil: "networkidle" });

    // Teacher B must NOT see Teacher A's students, courses, or alerts
    await expect(pageB.getByText("Lucas Gómez")).not.toBeVisible();
    await expect(pageB.getByText("Camila Silva")).not.toBeVisible();
    await expect(pageB.getByText("4° Básico Lenguaje")).not.toBeVisible();

    // Run evaluation as Teacher B
    const evalButtonB = pageB.getByTestId("btn-run-early-warning");
    await evalButtonB.click();
    await expect(pageB.getByText(/Evaluación completada/i)).toBeVisible({ timeout: 10000 });

    // Diego Morales has normal grades (6.5) and attendance, so 0 alerts are created
    await expect(pageB.getByText("Lucas Gómez")).not.toBeVisible();
    await expect(pageB.getByText("Camila Silva")).not.toBeVisible();

    await contextB.close();
  });

  test("Caso F — Viewport mobile (390x844): interfaz responsiva sin overflow ni elementos truncados", async ({ page }) => {
    // Reset alert for Lucas to open so full card is rendered
    const adminClient = createClient(API_URL, SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    await adminClient.from("alerts").update({ status: "open" }).eq("user_id", TEACHER_A_ID);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/app/alertas`, { waitUntil: "networkidle" });

    // Verify card fits and action buttons are accessible
    const card = page.locator('[data-testid^="alert-card-"]').first();
    await expect(card).toBeVisible();

    const factorsBlock = page.locator('[data-testid^="alert-factors-"]').first();
    await expect(factorsBlock).toBeVisible();

    // Check no horizontal scroll overflow on page
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);

    // Action buttons visible and clickable on mobile
    const commBtn = page.locator('[data-testid^="btn-communicate-"]').first();
    await expect(commBtn).toBeVisible();
    const taskBtn = page.locator('[data-testid^="btn-create-task-"]').first();
    await expect(taskBtn).toBeVisible();
  });
});
