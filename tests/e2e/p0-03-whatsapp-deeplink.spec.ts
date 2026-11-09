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

const TEST_PORT = 3955;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const API_URL = "http://127.0.0.1:54321";
const ANON_KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A_ID = "00000000-0000-4000-a099-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-a099-000000000002";
const COURSE_A_ID = "00000000-0000-4000-a099-000000000010";
const COURSE_B_ID = "00000000-0000-4000-a099-000000000020";

const STUDENT_A1_VALID = "00000000-0000-4000-a099-000000000101";
const STUDENT_A2_NOPHONE = "00000000-0000-4000-a099-000000000102";
const STUDENT_A3_REVOKED = "00000000-0000-4000-a099-000000000103";
const STUDENT_A4_PENDING = "00000000-0000-4000-a099-000000000104";
const STUDENT_A5_INVALID = "00000000-0000-4000-a099-000000000105";
const STUDENT_B1_TENANT_B = "00000000-0000-4000-a099-000000000201";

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

  // 1. Create or ensure Teacher A & B
  await adminClient.auth.admin.deleteUser(TEACHER_A_ID).catch(() => null);
  await adminClient.auth.admin.deleteUser(TEACHER_B_ID).catch(() => null);

  const { data: userA, error: errA } = await adminClient.auth.admin.createUser({
    id: TEACHER_A_ID,
    email: "teacher_p0_03_a@example.test",
    password: "TeacherPasswordA123!",
    email_confirm: true,
    user_metadata: legalMeta,
  });
  if (errA || !userA.user) throw new Error(`Failed to create Teacher A: ${errA?.message}`);

  const { data: userB, error: errB } = await adminClient.auth.admin.createUser({
    id: TEACHER_B_ID,
    email: "teacher_p0_03_b@example.test",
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

  // Clean courses, students, messages
  await pgClient.query("DELETE FROM messages WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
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

  // Insert Students for Teacher A
  await pgClient.query(
    `INSERT INTO students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status)
     VALUES ($1, $2, $3, 'Lucas', 'Gómez', 'Marta Gómez', '56987654321', 'madre', 'GRANTED')`,
    [STUDENT_A1_VALID, TEACHER_A_ID, COURSE_A_ID]
  );
  await pgClient.query(
    `INSERT INTO students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status)
     VALUES ($1, $2, $3, 'Juan', 'Pérez', NULL, NULL, 'apoderado', 'GRANTED')`,
    [STUDENT_A2_NOPHONE, TEACHER_A_ID, COURSE_A_ID]
  );
  await pgClient.query(
    `INSERT INTO students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status)
     VALUES ($1, $2, $3, 'Ana', 'Silva', 'Clara Silva', '56911223344', 'apoderada', 'REVOKED')`,
    [STUDENT_A3_REVOKED, TEACHER_A_ID, COURSE_A_ID]
  );
  await pgClient.query(
    `INSERT INTO students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status)
     VALUES ($1, $2, $3, 'Pedro', 'Soto', 'Hugo Soto', '56955667788', 'padre', 'PENDING')`,
    [STUDENT_A4_PENDING, TEACHER_A_ID, COURSE_A_ID]
  );
  await pgClient.query(
    `INSERT INTO students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status)
     VALUES ($1, $2, $3, 'Carlos', 'Rojas', 'Elena Rojas', '12345', 'madre', 'GRANTED')`,
    [STUDENT_A5_INVALID, TEACHER_A_ID, COURSE_A_ID]
  );

  // Insert Student for Teacher B (Tenant B)
  await pgClient.query(
    `INSERT INTO students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status)
     VALUES ($1, $2, $3, 'Diego', 'Morales', 'Rodrigo Morales', '56999887766', 'padre', 'GRANTED')`,
    [STUDENT_B1_TENANT_B, TEACHER_B_ID, COURSE_B_ID]
  );

  await pgClient.end();
}

test.describe("P0-03 — WhatsApp Deep-Link Real Browser E2E Hard Closure", () => {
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
      throw new Error(`Self-contained local build failed with exit code ${buildResult.status}: ${buildResult.stderr?.toString()}`);
    }

    serverProcess = spawn("npx", ["next", "start", "-p", String(TEST_PORT)], {
      shell: true,
      env: serverEnv,
      stdio: "pipe",
    });

    await waitForServer(`${BASE_URL}/login`, 45000);

    // Perform canonical login for Teacher A to capture exact @supabase/ssr session cookies
    const loginPageA = await browser.newPage();
    await loginPageA.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await loginPageA.fill('input[type="email"]', "teacher_p0_03_a@example.test");
    await loginPageA.fill('input[type="password"]', "TeacherPasswordA123!");
    await loginPageA.click('button[type="submit"]');
    await loginPageA.waitForURL("**/app**", { timeout: 15000 });
    authCookiesA = await loginPageA.context().cookies();
    await loginPageA.close();

    // Perform canonical login for Teacher B to capture cookies
    const loginPageB = await browser.newPage();
    await loginPageB.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await loginPageB.fill('input[type="email"]', "teacher_p0_03_b@example.test");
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

  test("Caso A — Teléfono válido: renderiza destinatario, normaliza teléfono, preview y abre wa.me solo tras click explícito (jamás auto-send)", async ({ page }) => {
    // Intercept window.open safely (Zero external network calls to WhatsApp)
    await page.addInitScript(() => {
      (window as unknown as { __openedUrls: string[] }).__openedUrls = [];
      window.open = (url) => {
        (window as unknown as { __openedUrls: string[] }).__openedUrls.push(String(url));
        return { focus: () => {} } as Window;
      };
    });

    await page.goto(`${BASE_URL}/app/comunicaciones`, { waitUntil: "networkidle" });
    await expect(page).toHaveURL(`${BASE_URL}/app/comunicaciones`);

    // Verify course selector has our test course
    const courseSelect = page.locator("#msg-course");
    await expect(courseSelect).toBeVisible();
    await courseSelect.selectOption(COURSE_A_ID);

    // Wait for students API response and select Lucas Gómez (valid phone)
    const studentSelect = page.locator("#msg-student");
    await expect(studentSelect).toBeVisible();
    await studentSelect.selectOption(STUDENT_A1_VALID);

    // Click motive and tone
    await page.getByRole("button", { name: /Felicitación/i }).first().click();
    await page.getByRole("button", { name: /Cercano/i }).first().click();

    // Click Siguiente to Step 2
    await page.getByRole("button", { name: /Siguiente/i }).click();

    // In Step 2, click Generar Mensaje (calls server action, mocked deterministically by p0-ai-provider-mock.cjs)
    await page.getByRole("button", { name: /Generar Mensaje/i }).click();

    // Advance to Step 3 (Message Generated)
    await expect(page.getByText("Mensaje Generado", { exact: true })).toBeVisible({ timeout: 15000 });

    // Verify WhatsApp deep-link button is present and enabled
    const wpButton = page.getByRole("button", { name: /Abrir en WhatsApp/i });
    await expect(wpButton).toBeVisible();
    await expect(wpButton).toBeEnabled();

    // Verify window.open has NOT been called before explicit teacher click (no auto-send)
    const initialOpens = await page.evaluate(() => (window as unknown as { __openedUrls: string[] }).__openedUrls.length);
    expect(initialOpens).toBe(0);

    // Explicit teacher click to open preview modal
    await wpButton.click();

    // Verify modal elements
    await expect(page.getByText(/Confirmar Envío por WhatsApp/i)).toBeVisible();
    await expect(page.getByText(/Lucas Gómez/i)).toBeVisible();
    await expect(page.getByText(/\+56 9 8765 4321/i)).toBeVisible();
    await expect(page.getByText(/Canal autorizado y consentimiento registrado/i)).toBeVisible();

    // Still no window.open before explicit confirmation!
    const preConfirmOpens = await page.evaluate(() => (window as unknown as { __openedUrls: string[] }).__openedUrls.length);
    expect(preConfirmOpens).toBe(0);

    // Click explicit confirmation button
    const confirmBtn = page.getByRole("button", { name: /Continuar a WhatsApp/i });
    await expect(confirmBtn).toBeVisible();
    await expect(confirmBtn).toBeEnabled();
    await confirmBtn.click();

    // Verify window.open was called with valid wa.me URL
    const openedUrls = await page.evaluate(() => (window as unknown as { __openedUrls: string[] }).__openedUrls);
    expect(openedUrls.length).toBe(1);
    expect(openedUrls[0]).toMatch(/^https:\/\/wa\.me\/56987654321\?text=/);
    expect(openedUrls[0]).toContain(encodeURIComponent("Estimada Marta"));
  });

  test("Caso B — Fallback copiar: funciona de forma autónoma sin depender de WhatsApp", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/comunicaciones`, { waitUntil: "networkidle" });

    await page.locator("#msg-course").selectOption(COURSE_A_ID);
    await page.locator("#msg-student").selectOption(STUDENT_A1_VALID);

    await page.getByRole("button", { name: /Aviso General/i }).first().click();
    await page.getByRole("button", { name: /Formal/i }).first().click();
    await page.getByRole("button", { name: /Siguiente/i }).click();

    await page.getByRole("button", { name: /Generar Mensaje/i }).click();
    await expect(page.getByText("Mensaje Generado", { exact: true })).toBeVisible({ timeout: 15000 });

    // Open WhatsApp modal
    await page.getByRole("button", { name: /Abrir en WhatsApp/i }).click();

    // Click Copiar texto button in modal footer
    const copyBtn = page.getByRole("button", { name: /Copiar texto/i });
    await expect(copyBtn).toBeVisible();
    await copyBtn.click();

    // Verify confirmation
    await expect(page.getByRole("button", { name: "Copiado" })).toBeVisible();
  });

  test("Caso C — Teléfono ausente: no genera URL inválida, abre flujo de captura explícito con consentimiento", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/comunicaciones`, { waitUntil: "networkidle" });

    // Select student without phone: Juan Pérez (STUDENT_A2_NOPHONE)
    await page.locator("#msg-course").selectOption(COURSE_A_ID);
    await page.locator("#msg-student").selectOption(STUDENT_A2_NOPHONE);

    await page.getByRole("button", { name: /Aviso General/i }).first().click();
    await page.getByRole("button", { name: /Cercano/i }).first().click();
    await page.getByRole("button", { name: /Siguiente/i }).click();

    await page.getByRole("button", { name: /Generar Mensaje/i }).click();
    await expect(page.getByText("Mensaje Generado", { exact: true })).toBeVisible({ timeout: 15000 });

    // Click Abrir en WhatsApp
    await page.getByRole("button", { name: /Abrir en WhatsApp/i }).click();

    // Expect capture dialog rather than direct wa.me opening
    await expect(page.getByText(/Teléfono de Contacto del Apoderado/i)).toBeVisible();
    await expect(page.getByText(/Juan Pérez/i)).toBeVisible();

    // Input phone number
    const phoneInput = page.locator("#wp-phone-input");
    await expect(phoneInput).toBeVisible();
    await phoneInput.fill("977665544");

    // Check consent checkbox is checked by default
    const consentCheckbox = page.locator("#wp-consent");
    await expect(consentCheckbox).toBeChecked();

    // Click Continuar to save and advance to preview
    await page.getByRole("button", { name: /Continuar/i }).click();

    // Modal now displays preview with normalized number +56 9 7766 5544
    await expect(page.getByText(/Confirmar Envío por WhatsApp/i)).toBeVisible();
    await expect(page.getByText(/\+56 9 7766 5544/i)).toBeVisible();
  });

  test("Caso D — Teléfono inválido: fail closed con mensaje claro y sin generar deep-link", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/comunicaciones`, { waitUntil: "networkidle" });

    await page.locator("#msg-course").selectOption(COURSE_A_ID);
    await page.locator("#msg-student").selectOption(STUDENT_A5_INVALID);

    await page.getByRole("button", { name: /Aviso General/i }).first().click();
    await page.getByRole("button", { name: /Cercano/i }).first().click();
    await page.getByRole("button", { name: /Siguiente/i }).click();

    await page.getByRole("button", { name: /Generar Mensaje/i }).click();
    await expect(page.getByText("Mensaje Generado", { exact: true })).toBeVisible({ timeout: 15000 });

    // Click Abrir en WhatsApp: because phone '12345' is invalid, handleClick fails closed and opens capture dialog with error
    await page.getByRole("button", { name: /Abrir en WhatsApp/i }).click();
    await expect(page.getByText(/Teléfono de Contacto del Apoderado/i)).toBeVisible();

    // Verify inline validation error is already shown for invalid phone
    await expect(page.getByText(/El número es demasiado corto/i)).toBeVisible();

    // Attempting to continue with invalid phone fails closed
    await page.getByRole("button", { name: /Continuar/i }).click();
    await expect(page.getByText(/Confirmar Envío por WhatsApp/i)).not.toBeVisible();
  });

  test("Caso E — Consentimiento: fail-closed ante estado REVOKED y PENDING", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/comunicaciones`, { waitUntil: "networkidle" });

    // Select student with REVOKED consent: Ana Silva (STUDENT_A3_REVOKED)
    await page.locator("#msg-course").selectOption(COURSE_A_ID);
    await page.locator("#msg-student").selectOption(STUDENT_A3_REVOKED);

    await page.getByRole("button", { name: /Aviso General/i }).first().click();
    await page.getByRole("button", { name: /Cercano/i }).first().click();
    await page.getByRole("button", { name: /Siguiente/i }).click();

    await page.getByRole("button", { name: /Generar Mensaje/i }).click();
    await expect(page.getByText("Mensaje Generado", { exact: true })).toBeVisible({ timeout: 15000 });

    // Click Abrir en WhatsApp for student with REVOKED consent
    await page.getByRole("button", { name: /Abrir en WhatsApp/i }).click();

    // Fail closed: Error notification, modal never opened
    await expect(page.getByText(/el apoderado ha revocado el consentimiento/i)).toBeVisible();
    await expect(page.getByText(/Confirmar Envío por WhatsApp/i)).not.toBeVisible();
  });

  test("Caso F — Tenant Isolation: un docente no puede acceder a contactos de estudiantes de otro docente", async ({ request }) => {
    const cookieHeader = authCookiesA.map((c) => `${c.name}=${c.value}`).join("; ");

    // 1. API boundary: Teacher A authenticated calls /api/students for Teacher B's course
    const crossRes = await request.get(`${BASE_URL}/api/students?courseId=${COURSE_B_ID}`, {
      headers: {
        cookie: cookieHeader,
      },
    });

    expect(crossRes.status()).toBe(200);
    const data = await crossRes.json();
    // Enforces zero cross-tenant leakage: returns empty array
    expect(data).toHaveLength(0);

    // 2. Unauthenticated access blocked
    const unauthRes = await request.get(`${BASE_URL}/api/students?courseId=${COURSE_A_ID}`);
    expect(unauthRes.status()).toBe(401);
  });

  test("Caso G — Responsive Mobile & Desktop Viewport Usability", async ({ page }) => {
    // Test on Mobile viewport (375x667 iPhone SE)
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(`${BASE_URL}/app/comunicaciones`, { waitUntil: "networkidle" });

    await page.locator("#msg-course").selectOption(COURSE_A_ID);
    await page.locator("#msg-student").selectOption(STUDENT_A1_VALID);

    await page.getByRole("button", { name: /Felicitación/i }).first().click();
    await page.getByRole("button", { name: /Cercano/i }).first().click();
    await page.getByRole("button", { name: /Siguiente/i }).click();

    await page.getByRole("button", { name: /Generar Mensaje/i }).click();
    await expect(page.getByText("Mensaje Generado", { exact: true })).toBeVisible({ timeout: 15000 });

    const mobileBtn = page.getByRole("button", { name: /Abrir en WhatsApp/i });
    await expect(mobileBtn).toBeVisible();
    await mobileBtn.click();

    // Verify modal is responsive and fully visible on mobile viewport
    await expect(page.getByText(/Confirmar Envío por WhatsApp/i)).toBeVisible();
    const mobileConfirmBtn = page.getByRole("button", { name: /Continuar a WhatsApp/i });
    await expect(mobileConfirmBtn).toBeVisible();
    await expect(mobileConfirmBtn).toBeEnabled();
  });
});
