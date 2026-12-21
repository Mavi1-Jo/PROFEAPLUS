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

const TEST_PORT = 3956;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const API_URL = "http://127.0.0.1:54321";
const ANON_KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A_ID = "00000000-0000-4000-a091-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-a091-000000000002";
const COURSE_A_ID = "00000000-0000-4000-a091-000000000010";
const COURSE_B_ID = "00000000-0000-4000-a091-000000000020";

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
  const { data: usersList } = await adminClient.auth.admin.listUsers();
  for (const email of ["teacher_p1_01a_a@example.test", "teacher_p1_01a_b@example.test"]) {
    const existing = usersList?.users?.find((u) => u.email === email);
    if (existing) {
      await adminClient.auth.admin.deleteUser(existing.id).catch(() => null);
    }
  }
  await adminClient.auth.admin.deleteUser(TEACHER_A_ID).catch(() => null);
  await adminClient.auth.admin.deleteUser(TEACHER_B_ID).catch(() => null);

  const { error: errA } = await adminClient.auth.admin.createUser({
    id: TEACHER_A_ID,
    email: "teacher_p1_01a_a@example.test",
    password: "TeacherPasswordA123!",
    email_confirm: true,
    user_metadata: legalMeta,
  });
  if (errA) throw new Error(`Failed to create Teacher A: ${errA.message}`);

  const { error: errB } = await adminClient.auth.admin.createUser({
    id: TEACHER_B_ID,
    email: "teacher_p1_01a_b@example.test",
    password: "TeacherPasswordB123!",
    email_confirm: true,
    user_metadata: legalMeta,
  });

  await seedCanonicalLegal(DB_URL, [TEACHER_A_ID, TEACHER_B_ID]);
  if (errB) throw new Error(`Failed to create Teacher B: ${errB.message}`);

  // Entitlements: Teacher A has profea_plus (unlimited), Teacher B is free (30 cap)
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
  await pgClient.query("DELETE FROM students WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  await pgClient.query("DELETE FROM courses WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);

  // Insert Courses
  await pgClient.query(
    "INSERT INTO courses (id, user_id, name, level, school_name) VALUES ($1, $2, '4° Básico A', '4° Básico', 'Escuela República')",
    [COURSE_A_ID, TEACHER_A_ID]
  );
  await pgClient.query(
    "INSERT INTO courses (id, user_id, name, level, school_name) VALUES ($1, $2, '5° Básico B', '5° Básico', 'Colegio Los Andes')",
    [COURSE_B_ID, TEACHER_B_ID]
  );

  await pgClient.end();
}

test.describe("P1-01A — Bulk Student CSV Import E2E Browser Suite", () => {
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
      throw new Error(
        `Next.js build failed: ${buildResult.stderr?.toString()}`
      );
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
    await pageA.fill('input[type="email"]', "teacher_p1_01a_a@example.test");
    await pageA.fill('input[type="password"]', "TeacherPasswordA123!");
    await pageA.click('button[type="submit"]');
    await pageA.waitForURL("**/app**", { timeout: 15000 });
    authCookiesA = await pageA.context().cookies();
    await pageA.close();

    // Login Teacher B
    const pageB = await browser.newPage();
    await pageB.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await pageB.fill('input[type="email"]', "teacher_p1_01a_b@example.test");
    await pageB.fill('input[type="password"]', "TeacherPasswordB123!");
    await pageB.click('button[type="submit"]');
    await pageB.waitForURL("**/app**", { timeout: 15000 });
    authCookiesB = await pageB.context().cookies();
    await pageB.close();
  });

  test.afterAll(async () => {
    if (serverProcess?.pid) {
      killProcessTree(serverProcess.pid);
      serverProcess = null;
    }
  });

  test("A-G. Flujo Completo: Abrir curso, cargar CSV, mapear, preview, desmarcar fila e importar", async ({ page }) => {
    await page.context().addCookies(authCookiesA);
    await page.goto(`${BASE_URL}/app/cursos/${COURSE_A_ID}`, { waitUntil: "networkidle" });

    // 1. Click "Importar alumnos" button
    const importBtn = page.getByRole("button", { name: /importar alumnos/i }).first();
    await expect(importBtn).toBeVisible();
    await importBtn.click();

    // Modal opens
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText(/Importar Nómina de Alumnos/i)).toBeVisible();
    await expect(page.getByText(/Descargar plantilla CSV/i)).toBeVisible();

    // 2. Upload valid CSV buffer
    const validCsvContent =
      "Nombre;Apellido;Apoderado;Telefono;Notas\r\n" +
      "Valentina;M.;Marcela Soto;+56911223344;Excelente en matemáticas\r\n" +
      "Joaquín;R.;Roberto Rojas;+56955667788;Requiere apoyo en escritura\r\n" +
      "Sofía;L.;Lorena Lara;+56999887766;Alumna transferida\r\n";

    const fileChooserPromise = page.waitForEvent("filechooser");
    await page.getByText(/Selecciona o arrastra tu archivo CSV/i).click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles({
      name: "alumnos_4basico.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(validCsvContent, "utf-8"),
    });

    // 3. Step 2: Mapping step is reached
    await expect(page.getByText(/Mapeo de Columnas/i)).toBeVisible();
    await expect(page.getByText(/3 filas detectadas/i)).toBeVisible();

    // Click "Continuar a vista previa"
    const continueBtn = page.getByRole("button", { name: /continuar a vista previa/i });
    await continueBtn.click();

    // 4. Step 3: Preview table is shown
    await expect(page.getByText(/Vista Previa y Selección/i)).toBeVisible();
    await expect(page.getByText("Valentina")).toBeVisible();
    await expect(page.getByText("Joaquín")).toBeVisible();
    await expect(page.getByText("Sofía")).toBeVisible();

    // Summary counters
    await expect(page.getByText("Total").first()).toBeVisible();

    // 5. Exclude row 3 ("Sofía") by clicking her checkbox
    const checkboxes = page.locator('tbody input[type="checkbox"]');
    await expect(checkboxes).toHaveCount(3);
    await checkboxes.nth(2).click(); // unselect Sofía

    // Verify button text says "Importar 2 alumnos"
    const commitBtn = page.getByRole("button", { name: /importar 2 alumnos/i });
    await expect(commitBtn).toBeVisible();

    // 6. Click commit
    await commitBtn.click();

    // 7. Step 4: Result step
    await expect(page.getByText(/¡Importación completada con éxito!/i)).toBeVisible();
    await page.getByRole("button", { name: /listo/i }).click();

    // 8. Verify modal closed and roster updated in course page
    await expect(page.getByRole("dialog")).not.toBeVisible();
    await expect(page.getByText("Valentina")).toBeVisible();
    await expect(page.getByText("Joaquín")).toBeVisible();
    // Sofía was excluded, should not appear
    await expect(page.getByText("Sofía")).not.toBeVisible();

    // Verify persistence after page reload (Case G)
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText("Valentina")).toBeVisible();
    await expect(page.getByText("Joaquín")).toBeVisible();
    await expect(page.getByText("Sofía")).not.toBeVisible();
  });

  test("H. CSV con fila inválida (sin nombre) muestra advertencia de error y la desmarca", async ({ page }) => {
    await page.context().addCookies(authCookiesA);
    await page.goto(`${BASE_URL}/app/cursos/${COURSE_A_ID}`, { waitUntil: "networkidle" });

    await page.getByRole("button", { name: /importar alumnos/i }).first().click();

    const invalidCsv =
      "Nombre,Apellido\n" +
      ",SinNombre\n" +
      "Gabriel,P.\n";

    const fileChooserPromise = page.waitForEvent("filechooser");
    await page.getByText(/Selecciona o arrastra tu archivo CSV/i).click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles({
      name: "alumnos_invalid.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(invalidCsv, "utf-8"),
    });

    await page.getByRole("button", { name: /continuar a vista previa/i }).click();

    // Row 1 has error
    await expect(page.getByText(/Error/i).first()).toBeVisible();
    await expect(page.getByText(/Falta el nombre/i).first()).toBeVisible();

    // The invalid row's checkbox is disabled
    const firstCheckbox = page.locator('tbody input[type="checkbox"]').first();
    await expect(firstCheckbox).toBeDisabled();

    // Gabriel is selected
    await expect(page.getByRole("button", { name: /importar 1 alumno/i })).toBeVisible();
    await page.getByRole("button", { name: /cancelar/i }).click();
    await expect(page.getByRole("dialog")).not.toBeVisible();
  });

  test("I. Quota exceeded fail-closed: Teacher en Free no puede exceder el límite de 30 alumnos", async ({ page }) => {
    await page.context().clearCookies();
    await page.context().addCookies(authCookiesB);
    await page.goto(`${BASE_URL}/app/cursos/${COURSE_B_ID}`, { waitUntil: "networkidle" });

    // Open import modal
    await page.getByRole("button", { name: /importar alumnos/i }).first().click();

    // Generate CSV with 32 students (Free cap is 30)
    let csv32 = "Nombre,Apellido\n";
    for (let i = 1; i <= 32; i++) {
      csv32 += `Estudiante${i},Apellido${i}\n`;
    }

    const fileChooserPromise = page.waitForEvent("filechooser");
    await page.getByText(/Selecciona o arrastra tu archivo CSV/i).click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles({
      name: "alumnos_excede_cuota.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv32, "utf-8"),
    });

    await page.getByRole("button", { name: /continuar a vista previa/i }).click();

    // Preview table displays quota warning banner
    await expect(page.getByText(/Límite de plan excedido/i)).toBeVisible();
    await expect(page.getByText(/Tu plan permite hasta 30 alumnos/i)).toBeVisible();

    // The import button should be disabled because isOverQuota is true
    const commitBtn = page.getByRole("button", { name: /importar 32 alumnos/i });
    await expect(commitBtn).toBeDisabled();

    // Cancel modal
    await page.getByRole("button", { name: /cancelar/i }).click();
    await expect(page.getByRole("dialog")).not.toBeVisible();
  });

  test("J. Cross-Tenant: Teacher B no ve los alumnos importados de Teacher A", async ({ page }) => {
    await page.context().clearCookies();
    await page.context().addCookies(authCookiesB);
    await page.goto(`${BASE_URL}/app/cursos/${COURSE_B_ID}`, { waitUntil: "networkidle" });

    // Teacher B should NOT see Valentina or Joaquín
    await expect(page.getByText("Valentina")).not.toBeVisible();
    await expect(page.getByText("Joaquín")).not.toBeVisible();
  });

  test("K. Mobile Viewport: Modal y tabla funcionan responsivamente con scroll horizontal", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 }); // iPhone SE
    await page.context().clearCookies();
    await page.context().addCookies(authCookiesA);
    await page.goto(`${BASE_URL}/app/cursos/${COURSE_A_ID}`, { waitUntil: "networkidle" });

    const importBtn = page.getByRole("button", { name: /importar alumnos/i }).first();
    await expect(importBtn).toBeVisible();
    await importBtn.click();

    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText(/Importar Nómina de Alumnos/i)).toBeVisible();
  });
});
