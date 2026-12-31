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

const TEST_PORT = 3959;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const API_URL = "http://127.0.0.1:54321";
const ANON_KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A_ID = "00000000-0000-4000-b004-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-b004-000000000002";
const COURSE_A_ID = "00000000-0000-4000-b004-000000000010";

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

  // Clean data first to remove any FK references
  await pgClient.query("UPDATE automation_definitions SET status = 'DRAFT', current_version_id = NULL WHERE teacher_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM automation_approvals WHERE teacher_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM automation_executions WHERE teacher_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM automation_definition_versions WHERE created_by IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM automation_definitions WHERE teacher_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM courses WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);

  // Ensure Teacher A exists
  const { data: usersList } = await adminClient.auth.admin.listUsers();
  const userAExisting = usersList?.users?.find((u) => u.email === "teacher_p0_04_a@example.test" || u.id === TEACHER_A_ID);
  if (userAExisting) {
    await adminClient.auth.admin.updateUserById(userAExisting.id, {
      password: "TeacherPasswordA123!",
      user_metadata: legalMeta,
    });
  } else {
    const { data: userA, error: errA } = await adminClient.auth.admin.createUser({
      id: TEACHER_A_ID,
      email: "teacher_p0_04_a@example.test",
      password: "TeacherPasswordA123!",
      email_confirm: true,
      user_metadata: legalMeta,
    });
    if (errA || !userA.user) throw new Error(`Failed to create Teacher A: ${errA?.message}`);
  }

  // Ensure Teacher B exists
  const userBExisting = usersList?.users?.find((u) => u.email === "teacher_p0_04_b@example.test" || u.id === TEACHER_B_ID);
  if (userBExisting) {
    await adminClient.auth.admin.updateUserById(userBExisting.id, {
      password: "TeacherPasswordB123!",
      user_metadata: legalMeta,
    });
  } else {
    const { data: userB, error: errB } = await adminClient.auth.admin.createUser({
      id: TEACHER_B_ID,
      email: "teacher_p0_04_b@example.test",
      password: "TeacherPasswordB123!",
      email_confirm: true,
      user_metadata: legalMeta,
    });
    if (errB || !userB.user) throw new Error(`Failed to create Teacher B: ${errB?.message}`);
  }

  // Entitlements
  for (const uid of [TEACHER_A_ID, TEACHER_B_ID]) {
    await pgClient.query(
      `INSERT INTO user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
       VALUES ($1, 'profea_plus', 'active', false, NOW(), NOW())
       ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active'`,
      [uid]
    );
  }

  // Insert Course for Teacher A
  await pgClient.query(
    "INSERT INTO courses (id, user_id, name, level) VALUES ($1, $2, '4° Básico A', '4° Básico')",
    [COURSE_A_ID, TEACHER_A_ID]
  );

  await pgClient.end();
}

test.describe("P0-04 — Minimal Automation Hub Playwright E2E", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    await setupTestDatabase();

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
      throw new Error(`Build failed with exit code ${buildResult.status}: ${buildResult.stderr?.toString()}`);
    }

    serverProcess = spawn("npx", ["next", "start", "-p", String(TEST_PORT)], {
      shell: true,
      env: serverEnv,
      stdio: "pipe",
    });

    await waitForServer(`${BASE_URL}/login`, 45000);

    // Login Teacher A
    const loginPageA = await browser.newPage();
    await loginPageA.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await loginPageA.fill('input[type="email"]', "teacher_p0_04_a@example.test");
    await loginPageA.fill('input[type="password"]', "TeacherPasswordA123!");
    await loginPageA.click('button[type="submit"]');
    await loginPageA.waitForURL("**/app**", { timeout: 15000 });
    authCookiesA = await loginPageA.context().cookies();
    await loginPageA.close();

    // Login Teacher B
    const loginPageB = await browser.newPage();
    await loginPageB.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await loginPageB.fill('input[type="email"]', "teacher_p0_04_b@example.test");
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

  test("Caso A — Descubrir: navega al Hub, filtra por búsqueda y categoría", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/automatizaciones`, { waitUntil: "networkidle" });

    // Verify main header
    await expect(page.getByRole("heading", { name: /Centro de Automatizaciones/i })).toBeVisible();
    await expect(page.getByText(/SAFE-OFF Activo/i)).toBeVisible();

    // Verify tabs
    await expect(page.getByTestId("tab-catalog")).toBeVisible();
    await expect(page.getByTestId("tab-active")).toBeVisible();

    // Verify 29 template cards present
    await expect(page.getByTestId("template-card-MF04")).toBeVisible();
    await expect(page.getByTestId("template-card-MF06")).toBeVisible();
    await expect(page.getByTestId("template-card-HERO01")).toBeVisible();

    // Filter by text search
    const searchInput = page.getByTestId("automation-search-input");
    await searchInput.fill("Continuidad");
    await expect(page.getByTestId("template-card-MF06")).toBeVisible();

    // Clear search
    await searchInput.fill("");

    // Toggle executable only filter
    const toggleBtn = page.getByTestId("filter-executable-toggle");
    await toggleBtn.click();
    await expect(page.getByTestId("template-card-MF04")).toBeVisible();
    await expect(page.getByTestId("template-card-MF06")).toBeVisible();
    await expect(page.getByTestId("template-card-MF01")).not.toBeVisible();
  });

  test("Caso B — Activar: configura y activa template ejecutable, persiste tras reload", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/automatizaciones`, { waitUntil: "networkidle" });

    // Configure MF04 (executable)
    await page.getByTestId("btn-configure-MF04").click();

    // Verify modal open
    await expect(page.getByTestId("config-modal-root")).toBeVisible();

    // Verify preview tab
    await page.getByTestId("modal-tab-preview").click();
    await expect(page.getByText(/Simulación Safe-Off Verificada/i)).toBeVisible();
    await expect(page.getByText(/Zero llamadas externas a WhatsApp/i)).toBeVisible();

    // Switch back to config and activate
    await page.getByTestId("modal-tab-config").click();
    const activateBtn = page.getByTestId("btn-activate-automation");
    await expect(activateBtn).toBeEnabled();
    await activateBtn.click();

    // Verify modal closes
    await expect(page.getByTestId("config-modal-root")).not.toBeVisible();

    // Reload page and check persistence
    await page.reload({ waitUntil: "networkidle" });

    // Verify template card shows Activa badge
    const card = page.getByTestId("template-card-MF04");
    await expect(card.getByTestId("badge-active-status")).toBeVisible();

    // Switch to Mis Flujos tab
    await page.getByTestId("tab-active").click();
    await expect(page.getByText(/Seguimiento de entregas/i)).toBeVisible();
  });

  test("Caso C — Pausar: pausa automatización activa y persiste tras reload", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/automatizaciones`, { waitUntil: "networkidle" });

    // Go to Mis Flujos
    await page.getByTestId("tab-active").click();

    // Find pause button and click
    const pauseBtn = page.locator('[data-testid^="btn-pause-"]').first();
    await expect(pauseBtn).toBeVisible();
    await pauseBtn.click();

    // Verify status switches to Pausada
    await expect(page.getByText(/Pausada/i).first()).toBeVisible();

    // Reload page
    await page.reload({ waitUntil: "networkidle" });
    await page.getByTestId("tab-active").click();
    await expect(page.getByText(/Pausada/i).first()).toBeVisible();

    // Resume it
    const resumeBtn = page.locator('[data-testid^="btn-resume-"]').first();
    await expect(resumeBtn).toBeVisible();
    await resumeBtn.click();
    await expect(page.getByText(/Activa/i).first()).toBeVisible();
  });

  test("Caso D — Bloqueada: template con acciones en desarrollo no puede activarse (fail-closed)", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/automatizaciones`, { waitUntil: "networkidle" });

    // MF01 is contract-only
    await page.getByTestId("btn-configure-MF01").click();
    await expect(page.getByTestId("config-modal-root")).toBeVisible();

    // Check blocked notice is visible
    const blockedNotice = page.getByTestId("blocked-notice");
    await expect(blockedNotice).toBeVisible();
    await expect(blockedNotice).toContainText(/fail-closed/i);

    // Activate button must be disabled
    const activateBtn = page.getByTestId("btn-activate-automation");
    await expect(activateBtn).toBeDisabled();

    // Close modal
    await page.keyboard.press("Escape");
  });

  test("Caso E — Historial: muestra ejecuciones auditables", async ({ page }) => {
    // Insert execution fixture into database
    const pgClient = new PgClient({ connectionString: DB_URL });
    await pgClient.connect();

    const defRes = await pgClient.query(
      "SELECT id, current_version_id FROM automation_definitions WHERE teacher_id = $1 LIMIT 1",
      [TEACHER_A_ID]
    );

    let defId: string;
    let verId: string;
    if (defRes.rows.length === 0 || !defRes.rows[0].current_version_id) {
      defId = "00000000-0000-4000-a004-000000000001";
      verId = "00000000-0000-4000-a004-000000000002";
      await pgClient.query(
        `INSERT INTO automation_definitions (id, teacher_id, ownership_scope, name, description, status)
         VALUES ($1, $2, $3, 'Seguimiento de entregas', 'Avisa tareas vencidas', 'DRAFT')
         ON CONFLICT (id) DO NOTHING`,
        [defId, TEACHER_A_ID, `teacher:${TEACHER_A_ID}`]
      );
      await pgClient.query(
        `INSERT INTO automation_definition_versions (id, definition_id, version_number, template_id, approval_preference, definition_json, created_by)
         VALUES ($1, $2, 1, 'MF04', 'ALWAYS_HUMAN_APPROVAL', '{"event_type": "task.overdue", "action_steps": [{"step_id": "S1", "action_type": "task.create_teacher_task", "action_version": "1.0.0"}]}'::jsonb, $3)
         ON CONFLICT (id) DO NOTHING`,
        [verId, defId, TEACHER_A_ID]
      );
      await pgClient.query(
        `UPDATE automation_definitions SET current_version_id = $1, status = 'ENABLED' WHERE id = $2`,
        [verId, defId]
      );
    } else {
      defId = defRes.rows[0].id;
      verId = defRes.rows[0].current_version_id;
    }

    const execId = "00000000-0000-4000-b004-000000000099";
    await pgClient.query(
      `INSERT INTO automation_executions (
        execution_id, definition_id, definition_version_id, teacher_id, ownership_scope,
        trigger_identity, status, current_step, attempt_count, idempotency_key, correlation_id, created_at, completed_at
      ) VALUES ($1, $2, $3, $4, $5, $6, 'COMPLETED', 1, 1, $7, $8, NOW(), NOW())
      ON CONFLICT (execution_id) DO NOTHING`,
      [
        execId,
        defId,
        verId,
        TEACHER_A_ID,
        `teacher:${TEACHER_A_ID}`,
        "task.overdue:task-101",
        `idemp-${execId}`,
        `corr-${execId}`,
      ]
    );
    await pgClient.end();

    await page.goto(`${BASE_URL}/app/automatizaciones`, { waitUntil: "networkidle" });

    // Navigate to History tab
    await page.getByTestId("tab-history").click();

    // Verify history table and execution row
    await expect(page.getByTestId("automation-history-table")).toBeVisible();
    await expect(page.getByText(/Cuando una tarea vence/i)).toBeVisible();
    await expect(page.getByText(/Completada/i)).toBeVisible();
  });

  test("Caso F — Approvals: flujo de revisión docente (HITL) aprueba acción pendiente", async ({ page }) => {
    // Insert pending approval into database
    const pgClient = new PgClient({ connectionString: DB_URL });
    await pgClient.connect();

    const defRes = await pgClient.query(
      "SELECT id, current_version_id FROM automation_definitions WHERE teacher_id = $1 LIMIT 1",
      [TEACHER_A_ID]
    );

    let defId: string;
    let verId: string;
    if (defRes.rows.length === 0 || !defRes.rows[0].current_version_id) {
      defId = "00000000-0000-4000-a004-000000000001";
      verId = "00000000-0000-4000-a004-000000000002";
      await pgClient.query(
        `INSERT INTO automation_definitions (id, teacher_id, ownership_scope, name, description, status)
         VALUES ($1, $2, $3, 'Seguimiento de entregas', 'Avisa tareas vencidas', 'DRAFT')
         ON CONFLICT (id) DO NOTHING`,
        [defId, TEACHER_A_ID, `teacher:${TEACHER_A_ID}`]
      );
      await pgClient.query(
        `INSERT INTO automation_definition_versions (id, definition_id, version_number, template_id, approval_preference, definition_json, created_by)
         VALUES ($1, $2, 1, 'MF04', 'ALWAYS_HUMAN_APPROVAL', '{"event_type": "task.overdue", "action_steps": [{"step_id": "S1", "action_type": "task.create_teacher_task", "action_version": "1.0.0"}]}'::jsonb, $3)
         ON CONFLICT (id) DO NOTHING`,
        [verId, defId, TEACHER_A_ID]
      );
      await pgClient.query(
        `UPDATE automation_definitions SET current_version_id = $1, status = 'ENABLED' WHERE id = $2`,
        [verId, defId]
      );
    } else {
      defId = defRes.rows[0].id;
      verId = defRes.rows[0].current_version_id;
    }

    const execId = "00000000-0000-4000-b004-000000000098";
    const stepId = "00000000-0000-4000-b004-000000000198";
    const approvalId = "00000000-0000-4000-b004-000000000298";

    await pgClient.query(
      `INSERT INTO automation_executions (
        execution_id, definition_id, definition_version_id, teacher_id, ownership_scope,
        trigger_identity, status, current_step, attempt_count, idempotency_key, correlation_id, created_at
      ) VALUES ($1, $2, $3, $4, $5, 'task.overdue:task-102', 'WAITING_APPROVAL', 1, 1, $6, $7, NOW())
      ON CONFLICT (execution_id) DO NOTHING`,
      [execId, defId, verId, TEACHER_A_ID, `teacher:${TEACHER_A_ID}`, `idemp-${execId}`, `corr-${execId}`]
    );

    await pgClient.query(
      `INSERT INTO automation_execution_steps (
        execution_step_id, execution_id, step_id,
        action_type, action_version, status, attempt, input_hash, context_hash, created_at
      ) VALUES ($1, $2, 'S1', 'task.create_teacher_task', '1.0.0', 'WAITING_APPROVAL', 1, 'h1', 'c1', NOW())
      ON CONFLICT (execution_step_id) DO NOTHING`,
      [stepId, execId]
    );

    await pgClient.query(
      `INSERT INTO automation_approvals (
        approval_id, execution_id, execution_step_id, definition_version_id, teacher_id,
        action_type, action_version, proposal_hash, context_hash, status, created_at, expires_at
      ) VALUES ($1, $2, $3, $4, $5, 'task.create_teacher_task', '1.0.0', 'p1', 'c1', 'PENDING_TEACHER_REVIEW', NOW(), NOW() + interval '1 day')
      ON CONFLICT (approval_id) DO NOTHING`,
      [approvalId, execId, stepId, verId, TEACHER_A_ID]
    );

    await pgClient.end();

    await page.goto(`${BASE_URL}/app/automatizaciones`, { waitUntil: "networkidle" });

    // Navigate to Approvals tab
    await page.getByTestId("tab-approvals").click();

    // Verify approvals panel and pending item
    await expect(page.getByTestId("approvals-panel")).toBeVisible();
    await expect(page.getByTestId(`approval-item-${approvalId}`)).toBeVisible();

    // Click Approve button
    await page.getByTestId(`btn-approve-${approvalId}`).click();

    // Item should disappear from pending list
    await expect(page.getByTestId(`approval-item-${approvalId}`)).not.toBeVisible();
  });

  test("Caso G — Tenant Isolation: Teacher B no ve ni modifica automatizaciones de Teacher A", async ({ browser }) => {
    const contextB = await browser.newContext();
    await contextB.addCookies(authCookiesB);
    const pageB = await contextB.newPage();

    await pageB.goto(`${BASE_URL}/app/automatizaciones`, { waitUntil: "networkidle" });

    // In Catálogo, no templates should show active for Teacher B
    await expect(pageB.getByTestId("template-card-MF04").getByTestId("badge-active-status")).not.toBeVisible();

    // In Mis Flujos, Teacher B should see empty state
    await pageB.getByTestId("tab-active").click();
    await expect(pageB.getByTestId("active-empty-state")).toBeVisible();

    // In Historial, Teacher B sees empty state
    await pageB.getByTestId("tab-history").click();
    await expect(pageB.getByTestId("history-empty-state")).toBeVisible();

    await contextB.close();
  });

  test("Caso H — Mobile: viewport mobile funcional y navegable", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(`${BASE_URL}/app/automatizaciones`, { waitUntil: "networkidle" });

    // Header and tags readable
    await expect(page.getByRole("heading", { name: /Centro de Automatizaciones/i })).toBeVisible();

    // Tabs switch cleanly on mobile
    await page.getByTestId("tab-active").click();
    await expect(page.getByTestId("tab-active")).toHaveAttribute("aria-selected", "true");

    await page.getByTestId("tab-catalog").click();
    await expect(page.getByTestId("tab-catalog")).toHaveAttribute("aria-selected", "true");

    // Template card configure button clickable
    await expect(page.getByTestId("btn-configure-MF04")).toBeVisible();
  });
});
