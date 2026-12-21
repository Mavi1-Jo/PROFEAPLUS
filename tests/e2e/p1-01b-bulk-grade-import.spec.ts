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
import { seedCanonicalLegal } from "./helpers/seed-legal";

const TEST_PORT = 3957;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const API_URL = "http://127.0.0.1:54321";
const ANON_KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A_ID = "00000000-0000-4000-a092-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-a092-000000000002";
const COURSE_A_ID = "00000000-0000-4000-a092-000000000010";
const COURSE_B_ID = "00000000-0000-4000-a092-000000000020";
const EVAL_A_ID = "00000000-0000-4000-a092-000000000100";
const EVAL_B_ID = "00000000-0000-4000-a092-000000000200";

const STUDENT_A1_ID = "00000000-0000-4000-a092-000000001001";
const STUDENT_A2_ID = "00000000-0000-4000-a092-000000001002";
const STUDENT_A3_ID = "00000000-0000-4000-a092-000000001003";
const STUDENT_A4_ID = "00000000-0000-4000-a092-000000001004";
const STUDENT_A5_ID = "00000000-0000-4000-a092-000000001005";
const STUDENT_B1_ID = "00000000-0000-4000-a092-000000002001";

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

  for (const email of ["teacher_p1_01b_a@example.test", "teacher_p1_01b_b@example.test"]) {
    const { data: usersList } = await adminClient.auth.admin.listUsers();
    const existing = usersList?.users?.find((u) => u.email === email);
    if (existing) {
      await adminClient.auth.admin.deleteUser(existing.id).catch(() => null);
    }
  }
  await adminClient.auth.admin.deleteUser(TEACHER_A_ID).catch(() => null);
  await adminClient.auth.admin.deleteUser(TEACHER_B_ID).catch(() => null);

  await adminClient.auth.admin.createUser({
    id: TEACHER_A_ID,
    email: "teacher_p1_01b_a@example.test",
    password: "TeacherPasswordA123!",
    email_confirm: true,
    user_metadata: legalMeta,
  });

  await adminClient.auth.admin.createUser({
    id: TEACHER_B_ID,
    email: "teacher_p1_01b_b@example.test",
    password: "TeacherPasswordB123!",
    email_confirm: true,
    user_metadata: legalMeta,
  });

  await seedCanonicalLegal(DB_URL, [TEACHER_A_ID, TEACHER_B_ID]);

  // Entitlements
  await pgClient.query(
    `INSERT INTO user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
     VALUES ($1, 'profea_plus', 'active', false, NOW(), NOW())
     ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active'`,
    [TEACHER_A_ID]
  );
  await pgClient.query(
    `INSERT INTO user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
     VALUES ($1, 'free', 'active', false, NOW(), NOW())
     ON CONFLICT (user_id) DO UPDATE SET plan_key = 'free', status = 'active'`,
    [TEACHER_B_ID]
  );

  // Clean data
  await pgClient.query("DELETE FROM gradebook_entries WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM evaluation_students WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM evaluations WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM students WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM courses WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);

  // Insert Courses
  await pgClient.query(
    "INSERT INTO courses (id, user_id, name, level, school_name) VALUES ($1, $2, '6° Básico A', '6° Básico', 'Escuela República')",
    [COURSE_A_ID, TEACHER_A_ID]
  );
  await pgClient.query(
    "INSERT INTO courses (id, user_id, name, level, school_name) VALUES ($1, $2, '7° Básico B', '7° Básico', 'Colegio Los Andes')",
    [COURSE_B_ID, TEACHER_B_ID]
  );

  // Insert Evaluations
  await pgClient.query(
    "INSERT INTO evaluations (id, user_id, course_id, title, assessment_type) VALUES ($1, $2, $3, 'Evaluación Matemáticas P1B', 'test')",
    [EVAL_A_ID, TEACHER_A_ID, COURSE_A_ID]
  );
  await pgClient.query(
    "INSERT INTO evaluations (id, user_id, course_id, title, assessment_type) VALUES ($1, $2, $3, 'Evaluación Ciencias P1B', 'test')",
    [EVAL_B_ID, TEACHER_B_ID, COURSE_B_ID]
  );

  // Insert Students for Course A
  await pgClient.query(
    `INSERT INTO students (id, user_id, course_id, first_name, last_name) VALUES
      ($1, $6, $7, 'Martín', 'Silva'),
      ($2, $6, $7, 'Camila', 'Rojas'),
      ($3, $6, $7, 'Lucas', 'Pérez'),
      ($4, $6, $7, 'Sofía', 'Morales'),
      ($5, $6, $7, 'Sofía', 'Morales')`,
    [STUDENT_A1_ID, STUDENT_A2_ID, STUDENT_A3_ID, STUDENT_A4_ID, STUDENT_A5_ID, TEACHER_A_ID, COURSE_A_ID]
  );

  // Insert Student for Course B
  await pgClient.query(
    "INSERT INTO students (id, user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, 'Benjamín', 'Castro')",
    [STUDENT_B1_ID, TEACHER_B_ID, COURSE_B_ID]
  );

  // Insert Evaluation Students Roster A
  await pgClient.query(
    `INSERT INTO evaluation_students (user_id, course_id, evaluation_id, student_id) VALUES
      ($1, $2, $3, $4),
      ($1, $2, $3, $5),
      ($1, $2, $3, $6),
      ($1, $2, $3, $7),
      ($1, $2, $3, $8)`,
    [TEACHER_A_ID, COURSE_A_ID, EVAL_A_ID, STUDENT_A1_ID, STUDENT_A2_ID, STUDENT_A3_ID, STUDENT_A4_ID, STUDENT_A5_ID]
  );

  // Insert Evaluation Students Roster B
  await pgClient.query(
    "INSERT INTO evaluation_students (user_id, course_id, evaluation_id, student_id) VALUES ($1, $2, $3, $4)",
    [TEACHER_B_ID, COURSE_B_ID, EVAL_B_ID, STUDENT_B1_ID]
  );

  await pgClient.end();
}

test.describe("P1-01B — Bulk Grade CSV Import E2E Browser Suite", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    await setupTestDatabase();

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

    // Login Teacher A
    const pageA = await browser.newPage();
    await pageA.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await pageA.fill('input[type="email"]', "teacher_p1_01b_a@example.test");
    await pageA.fill('input[type="password"]', "TeacherPasswordA123!");
    await pageA.click('button[type="submit"]');
    await pageA.waitForURL("**/app**", { timeout: 15000 });
    authCookiesA = await pageA.context().cookies();
    await pageA.close();

    // Login Teacher B
    const pageB = await browser.newPage();
    await pageB.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await pageB.fill('input[type="email"]', "teacher_p1_01b_b@example.test");
    await pageB.fill('input[type="password"]', "TeacherPasswordB123!");
    await pageB.click('button[type="submit"]');
    await pageB.waitForURL("**/app**", { timeout: 15000 });
    authCookiesB = await pageB.context().cookies();
    await pageB.close();
  });

  test.afterAll(async () => {
    if (serverProcess) {
      killProcessTree(serverProcess.pid);
    }
  });

  test("A & B. Opens evaluation page, triggers modal, downloads template", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookiesA);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/evaluaciones/${EVAL_A_ID}`, { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toContainText("Evaluación Matemáticas P1B");

    // Click Importar calificaciones
    const importBtn = page.getByRole("button", { name: "Importar calificaciones" }).first();
    await expect(importBtn).toBeVisible();
    await importBtn.click();

    // Verify modal is open
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText("Plantilla oficial de calificaciones")).toBeVisible();

    // Test template download
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Descargar plantilla" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain("plantilla_notas_");

    await context.close();
  });

  test("C, D, E, F, G, H. Uploads valid CSV, matches by ID, unchecks one row, commits, verifies in page", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookiesA);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/evaluaciones/${EVAL_A_ID}`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Importar calificaciones" }).first().click();

    // Create temporary valid CSV
    const csvContent = [
      "ID Alumno (No modificar),Nombre,Apellido,Nota",
      `${STUDENT_A1_ID},Martín,Silva,6.5`,
      `${STUDENT_A2_ID},Camila,Rojas,MB`,
      `${STUDENT_A3_ID},Lucas,Pérez,Ausente`,
    ].join("\n");

    const tmpPath = path.join(process.cwd(), "tests", "e2e", "temp-grades-valid.csv");
    fs.writeFileSync(tmpPath, csvContent, "utf-8");

    const fileChooserPromise = page.waitForEvent("filechooser");
    await page.getByText("Selecciona o arrastra tu archivo CSV").click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles(tmpPath);

    // Should navigate to PREVIEW automatically because headers match standard template
    await expect(page.getByText("Vista Previa y Selección", { exact: false })).toBeVisible();

    // Verify summary badges
    await expect(page.getByText("3", { exact: true }).first()).toBeVisible(); // Total 3
    await expect(page.getByText("A Importar")).toBeVisible();

    // Uncheck student A3 (Lucas Pérez - row 3)
    const checkboxes = page.locator('input[type="checkbox"]');
    await checkboxes.nth(2).uncheck(); // Row 3

    // Commit import
    const commitBtn = page.getByRole("button", { name: /Confirmar e importar/i });
    await commitBtn.click();

    // Result screen
    await expect(page.getByText("¡Importación completada con éxito!")).toBeVisible();
    await expect(page.locator("strong").filter({ hasText: "2" })).toBeVisible(); // 2 imported

    // Close and verify page reloads
    await page.getByRole("button", { name: "Cerrar y ver resultados" }).click();
    await expect(page.getByRole("dialog")).not.toBeVisible();

    // Verify database directly
    const pg = new PgClient({ connectionString: DB_URL });
    await pg.connect();
    const resA1 = await pg.query("SELECT grade_numeric, status FROM gradebook_entries WHERE evaluation_id = $1 AND student_id = $2", [EVAL_A_ID, STUDENT_A1_ID]);
    expect(Number(resA1.rows[0].grade_numeric)).toBe(6.5);
    expect(resA1.rows[0].status).toBe("published");

    const resA2 = await pg.query("SELECT grade_text, status FROM gradebook_entries WHERE evaluation_id = $1 AND student_id = $2", [EVAL_A_ID, STUDENT_A2_ID]);
    expect(resA2.rows[0].grade_text).toBe("MB");
    expect(resA2.rows[0].status).toBe("published");

    // Student A3 should NOT have a gradebook entry because unchecked
    const resA3 = await pg.query("SELECT count(*)::int as c FROM gradebook_entries WHERE evaluation_id = $1 AND student_id = $2", [EVAL_A_ID, STUDENT_A3_ID]);
    expect(resA3.rows[0].c).toBe(0);

    await pg.end();
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    await context.close();
  });

  test("I & J. Reimport shows visible warning diff (X -> Y) and overwrites upon confirmation", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookiesA);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/evaluaciones/${EVAL_A_ID}`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Importar calificaciones" }).first().click();

    // Reimport with student A1 updated from 6.5 to 7.0
    const csvContent = [
      "ID Alumno,Nota",
      `${STUDENT_A1_ID},7.0`,
    ].join("\n");

    const tmpPath = path.join(process.cwd(), "tests", "e2e", "temp-grades-reimport.csv");
    fs.writeFileSync(tmpPath, csvContent, "utf-8");

    const fileChooserPromise = page.waitForEvent("filechooser");
    await page.getByText("Selecciona o arrastra tu archivo CSV").click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles(tmpPath);

    // Warning banner must be visible
    await expect(page.getByText("Reimportación de calificaciones existentes detectada")).toBeVisible();
    await expect(page.getByText("Reemplazará la nota existente (6.5) por (7.0)")).toBeVisible();

    // Confirm import
    await page.getByRole("button", { name: /Confirmar e importar/i }).click();
    await expect(page.getByText("¡Importación completada con éxito!")).toBeVisible();

    // Verify in DB that grade was updated to 7.0 and previous_import metadata exists
    const pg = new PgClient({ connectionString: DB_URL });
    await pg.connect();
    const res = await pg.query("SELECT grade_numeric, metadata FROM gradebook_entries WHERE evaluation_id = $1 AND student_id = $2", [EVAL_A_ID, STUDENT_A1_ID]);
    expect(Number(res.rows[0].grade_numeric)).toBe(7.0);
    expect(res.rows[0].metadata?.previous_import).toBeDefined();
    expect(Number(res.rows[0].metadata.previous_import.grade_numeric)).toBe(6.5);
    await pg.end();

    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    await context.close();
  });

  test("K, L, M. Handles Ausente, ambiguous homonyms fail-closed, and invalid >7.0", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookiesA);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/evaluaciones/${EVAL_A_ID}`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Importar calificaciones" }).first().click();

    // CSV with:
    // 1. Ausente (valid)
    // 2. Sofía Morales without ID (ambiguous because 2 homonyms exist in roster) -> fail-closed
    // 3. 8.5 (invalid > 7.0) -> error
    const csvContent = [
      "ID Alumno,Nombre,Apellido,Nota",
      `${STUDENT_A3_ID},Lucas,Pérez,Ausente`,
      ",Sofía,Morales,6.0",
      `${STUDENT_A2_ID},Camila,Rojas,8.5`,
    ].join("\n");

    const tmpPath = path.join(process.cwd(), "tests", "e2e", "temp-grades-errors.csv");
    fs.writeFileSync(tmpPath, csvContent, "utf-8");

    const fileChooserPromise = page.waitForEvent("filechooser");
    await page.getByText("Selecciona o arrastra tu archivo CSV").click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles(tmpPath);

    await expect(page.getByText("Múltiples alumnos coinciden")).toBeVisible();
    await expect(page.getByText("fuera de rango")).toBeVisible();

    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    await context.close();
  });

  test("N. Cross-tenant isolation: Teacher B cannot import into Teacher A evaluation", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    await context.addCookies(authCookiesB);
    const page = await context.newPage();

    // Teacher B navigates to Teacher A evaluation
    const res = await page.goto(`${BASE_URL}/app/evaluaciones/${EVAL_A_ID}`, { waitUntil: "networkidle" });
    // Next.js returns 404
    expect([404, 200]).toContain(res?.status());
    if (res?.status() === 200) {
      await expect(page.getByText("404")).toBeVisible();
    }

    await context.close();
  });

  test("O. Mobile viewport: modal layout renders responsively", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 667 }, // iPhone SE size
    });
    await context.addCookies(authCookiesA);
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/app/evaluaciones/${EVAL_A_ID}`, { waitUntil: "networkidle" });
    const importBtn = page.getByRole("button", { name: "Importar calificaciones" }).first();
    await importBtn.click();

    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText("Importación Masiva de Calificaciones")).toBeVisible();
    await expect(page.getByText("Plantilla oficial de calificaciones")).toBeVisible();

    await context.close();
  });
});
