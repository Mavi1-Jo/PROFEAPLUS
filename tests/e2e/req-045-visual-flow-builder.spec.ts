import { test, expect, type Cookie } from "@playwright/test";
import { spawn, spawnSync, execFileSync, ChildProcess } from "child_process";
import http from "http";
import { createClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "@/lib/legal/legal-versions";
import { seedCanonicalLegal } from "./helpers/seed-legal";

const TEST_PORT = 3945;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const API_URL = "http://127.0.0.1:54321";
const ANON_KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_ID = "00000000-0000-4000-c045-000000000001";
const TEACHER_EMAIL = "teacher_flow_e2e@example.test";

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

function waitForServer(url: string, timeoutMs = 60000): Promise<void> {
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

async function setupDatabase() {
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

  // Clean previous test data
  await pgClient.query(
    "UPDATE automation_definitions SET status = 'DRAFT', current_version_id = NULL WHERE teacher_id = $1",
    [TEACHER_ID]
  );
  await pgClient.query("DELETE FROM automation_definition_versions WHERE created_by = $1", [
    TEACHER_ID,
  ]);
  await pgClient.query("DELETE FROM automation_definitions WHERE teacher_id = $1", [
    TEACHER_ID,
  ]);

  // Ensure test teacher user exists
  const { data: usersList } = await adminClient.auth.admin.listUsers();
  const existing = usersList?.users?.find(
    (u) => u.email === TEACHER_EMAIL || u.id === TEACHER_ID
  );
  if (existing) {
    await adminClient.auth.admin.updateUserById(existing.id, {
      password: "TeacherPassword123!",
      user_metadata: legalMeta,
    });
  } else {
    await adminClient.auth.admin.createUser({
      id: TEACHER_ID,
      email: TEACHER_EMAIL,
      password: "TeacherPassword123!",
      email_confirm: true,
      user_metadata: legalMeta,
    });
  }

  // La aceptación legal canónica es la autoridad: sin ella /app redirige a /reaceptar-terminos.
  await seedCanonicalLegal(DB_URL, [TEACHER_ID]);

  // Ensure pro entitlement
  await pgClient.query(
    `INSERT INTO user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
     VALUES ($1, 'profea_plus', 'active', false, NOW(), NOW())
     ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active'`,
    [TEACHER_ID]
  );

  await pgClient.end();
}

test.describe("REQ-045 — Visual Flow Builder Playwright E2E Certification", () => {
  test.describe.configure({ mode: "serial", timeout: 120000 });

  test.beforeAll(async ({ browser }) => {
    await setupDatabase();

    const serverEnv: NodeJS.ProcessEnv = {
      ...process.env,
      PORT: String(TEST_PORT),
      HOSTNAME: "127.0.0.1",
      NEXT_PUBLIC_SUPABASE_URL: API_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE_KEY,
      DATABASE_URL: DB_URL,
      NODE_ENV: "production",
    };

    const buildResult = spawnSync("npm", ["run", "build"], {
      shell: true,
      env: serverEnv,
      stdio: "pipe",
    });
    if (buildResult.status !== 0) {
      throw new Error(
        `Build failed with exit code ${buildResult.status}: ${buildResult.stderr?.toString()}`
      );
    }

    serverProcess = spawn("npx", ["next", "start", "-p", String(TEST_PORT)], {
      shell: true,
      env: serverEnv,
      stdio: "pipe",
    });

    serverProcess.stdout?.on("data", (d) => process.stdout.write(`[SERVER STDOUT] ${d}`));
    serverProcess.stderr?.on("data", (d) => process.stderr.write(`[SERVER STDERR] ${d}`));

    await waitForServer(`${BASE_URL}/login`, 60000);

    // Login teacher to capture cookies
    const loginPage = await browser.newPage();
    await loginPage.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await loginPage.fill('input[type="email"]', TEACHER_EMAIL);
    await loginPage.fill('input[type="password"]', "TeacherPassword123!");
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

  test.beforeEach(async ({ context, page }) => {
    await context.addCookies(authCookies);
    page.on("console", (msg) => console.log(`[BROWSER CONSOLE] ${msg.type()}: ${msg.text()}`));
    page.on("pageerror", (err) => console.error(`[BROWSER ERROR] ${err.message}`));
  });

  test("E2E Primary Flow — Create custom flow, save draft, reload, edit; activation blocked until the engine is connected", async ({
    page,
  }) => {
    // 1. Enter Automation Hub
    await page.goto(`${BASE_URL}/app/automatizaciones`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /Centro de Automatizaciones/i })).toBeVisible();

    // 2. Open Flow Builder
    const createBtn = page.locator('[data-testid="btn-create-custom-flow"]');
    await expect(createBtn).toBeVisible();
    await createBtn.click();

    // Modal opens
    const modal = page.locator('[data-testid="flow-builder-modal"]');
    await expect(modal).toBeVisible();

    // 3. Name the flow
    const nameInput = page.locator('[data-testid="flow-name-input"]:visible');
    await expect(nameInput).toBeVisible();
    await nameInput.fill("Flujo E2E Acompañamiento Evaluaciones");

    // 4. Add Step (Action) from Palette
    const addStepBtn = page.locator('[data-testid="btn-add-step"]:visible');
    await expect(addStepBtn).toBeVisible();
    await addStepBtn.click();

    // Palette dialog opens
    const paletteAction = page.locator(
      '[data-testid="palette-action-task.create_teacher_task"]'
    );
    await expect(paletteAction).toBeVisible();
    await paletteAction.click();

    // 5. Verify Action Node appears in Canvas
    const canvas = page.locator('[data-testid="flow-builder-canvas"]');
    await expect(canvas).toBeVisible();
    const actionNode = canvas.locator('[data-node-type="action"]');
    await expect(actionNode).toBeVisible();

    // 6. Click node to open Inspector
    await actionNode.click();
    const inspector = page.locator('[data-testid="flow-node-inspector"]:visible');
    await expect(inspector).toBeVisible();
    await expect(inspector.getByText(/¿Qué debe preparar Profe A\+\?/i)).toBeVisible();

    // 7. Save Draft
    const saveDraftBtn = page.locator('[data-testid="btn-save-draft"]:visible');
    await expect(saveDraftBtn).toBeVisible();
    await saveDraftBtn.click();

    // Verify draft saved successfully
    await expect(page.getByText(/Borrador de automatización guardado/i)).toBeVisible();

    // Close builder
    const closeBtn = page.locator('[data-testid="btn-close-builder"]:visible');
    await closeBtn.click();
    await expect(modal).not.toBeVisible();

    // 8. Reload page to verify persistence
    await page.goto(`${BASE_URL}/app/automatizaciones`, { waitUntil: "networkidle" });

    // Switch to "Mis Flujos" tab
    const myFlowsTab = page.locator('[data-testid="tab-active"]');
    await myFlowsTab.click();

    // Verify custom flow is listed
    await expect(page.getByText("Flujo E2E Acompañamiento Evaluaciones")).toBeVisible();
    await expect(page.getByText("Flujo personalizado", { exact: true })).toBeVisible();

    // 9. Reopen in Flow Builder for editing
    const editBtn = page.locator('[data-testid^="btn-edit-flow-"]').first();
    await expect(editBtn).toBeVisible();
    await editBtn.click();

    // Verify modal reloaded with exact nodes
    await expect(page.locator('[data-testid="flow-builder-modal"]')).toBeVisible();
    await expect(page.getByText("Cargando Flow Builder...")).not.toBeVisible({ timeout: 15000 });
    await expect(page.locator('[data-testid="flow-name-input"]:visible')).toHaveValue(
      "Flujo E2E Acompañamiento Evaluaciones"
    );
    await expect(page.locator('[data-node-type="action"]')).toBeVisible();

    // 10. PROFEA-36/39 (Owner, 28-12): el motor aún no está conectado, así que el flujo NO se puede activar
    // y el builder lo explica. Esta sección volverá a activar y pausar cuando el evento esté conectado.
    const toggleActiveBtn = page.locator('[data-testid="btn-toggle-active"]:visible');
    await expect(toggleActiveBtn).toBeVisible();
    await expect(toggleActiveBtn).toBeDisabled();
    const badge = page.locator('[data-testid="validation-badge"]:visible');
    await expect(badge).toHaveAttribute("data-badge-state", "draft-only");
    await expect(badge).toContainText("aún no se ejecuta sola");

    // El borrador sigue guardado: se cierra el editor y el flujo queda en "Mis Flujos", sin estar activo.
    await page.locator('[data-testid="btn-close-builder"]:visible').click();
    await expect(page.locator('[data-testid="flow-builder-modal"]')).not.toBeVisible();
    await expect(page.getByText("Flujo E2E Acompañamiento Evaluaciones")).toBeVisible();
    await expect(page.locator('[data-testid^="btn-pause-"]')).toHaveCount(0);
  });

  test("E2E Negative Flow — Incomplete flow blocks activation (ACTIVATION_BLOCKED)", async ({
    page,
  }) => {
    await page.goto(`${BASE_URL}/app/automatizaciones`, { waitUntil: "networkidle" });

    // Open Builder
    await page.locator('[data-testid="btn-create-custom-flow"]').click();
    await expect(page.locator('[data-testid="flow-builder-modal"]')).toBeVisible();

    // Set name
    await page.locator('[data-testid="flow-name-input"]:visible').fill("Flujo Incompleto Bloqueado");

    // The initial graph has no action steps (only trigger)
    // Verify toggle active button is disabled because flow has no actions
    const toggleActiveBtn = page.locator('[data-testid="btn-toggle-active"]:visible');
    await expect(toggleActiveBtn).toBeDisabled();

    // Also verify diagnostic warning / issue in validation panel
    await expect(page.locator('[data-testid="validation-badge"]:visible')).toBeVisible();

    // Close builder
    await page.locator('[data-testid="btn-close-builder"]:visible').click();
  });
});
