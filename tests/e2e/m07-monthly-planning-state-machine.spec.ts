import { test, expect } from "@playwright/test";
import { spawn, execFileSync, ChildProcess } from "child_process";
import path from "path";
import http from "http";
import fs from "fs";
import crypto from "crypto";
import { createClient, Session } from "@supabase/supabase-js";
import { Client } from "pg";
import os from "node:os";
import { getSupabaseConfig, SupabaseConfig } from "./helpers/c06-r3-local-fixture";
import { seedCanonicalLegal } from "./helpers/seed-legal";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "@/lib/legal/legal-versions";

const ROOT_DIR = process.cwd();
const TEMP_DIR = process.env.TEMP || os.tmpdir();
const EVENT_LOG_PATH = path.join(TEMP_DIR, "m07-provider-mock-events.jsonl");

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
        setTimeout(check, 1000);
      }
    }

    check();
  });
}

function waitPortFree(port: number, timeoutMs = 10000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    function check() {
      const srv = http.createServer();
      srv.listen(port, "127.0.0.1", () => {
        srv.close(() => resolve(true));
      });
      srv.on("error", () => {
        if (Date.now() < deadline) {
          setTimeout(check, 500);
        } else {
          resolve(false);
        }
      });
    }
    check();
  });
}

interface M07UserFixture {
  userId: string;
  email: string;
  password: string;
  courseId: string;
  session: Session;
}

async function provisionM07Fixture(config: SupabaseConfig): Promise<M07UserFixture> {
  const adminClient = createClient(config.apiUrl, config.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const pgClient = new Client({ connectionString: config.dbUrl });
  await pgClient.connect();

  try {
    const password = "TeacherPassM072026";
    const email = `teacher.m07.${Date.now()}@example.test`.toLowerCase();

    const legalMeta = {
      termsAccepted: true,
      termsVersion: LEGAL_TERMS_VERSION,
      privacyAccepted: true,
      privacyVersion: LEGAL_PRIVACY_VERSION,
      teacherResponsibilityAccepted: true,
      teacherResponsibilityVersion: LEGAL_TEACHER_RESPONSIBILITY_VERSION,
    };

    const { data: authUser, error: errAuth } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: legalMeta,
    });
    if (errAuth || !authUser.user) {
      throw new Error(`Provisioning failed creating M07 User: ${errAuth?.message || "No user returned"}`);
    }

    const userId = authUser.user.id;

    // La aceptación legal canónica es la autoridad: sin estas filas /app redirige a /reaceptar-terminos.
    await seedCanonicalLegal(config.dbUrl, [userId]);

    // Single course to respect C07 free tier limits
    const courseRes = await pgClient.query(
      `INSERT INTO courses (id, user_id, name, level, created_at)
       VALUES ($1, $2, $3, $4, NOW()) RETURNING id`,
      [crypto.randomUUID(), userId, "7° Básico Matemática", "7° Básico"]
    );
    const courseId = courseRes.rows[0].id as string;

    // Entitlement for profea_plus with canonical is_admin_override = false
    await pgClient.query(
      `INSERT INTO user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
       VALUES ($1, 'profea_plus', 'active', false, NOW(), NOW())
       ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active', is_admin_override = false`,
      [userId]
    );

    const pubClient = createClient(config.apiUrl, config.anonKey);
    const { data: signData, error: signErr } = await pubClient.auth.signInWithPassword({
      email,
      password,
    });
    if (signErr || !signData.session) {
      throw new Error(`Failed to sign in synthetic user: ${signErr?.message}`);
    }

    return {
      userId,
      email,
      password,
      courseId,
      session: signData.session,
    };
  } finally {
    await pgClient.end();
  }
}

test.describe("M07 — Monthly Planning Real Product State Machine E2E", () => {
  let serverProcess: ChildProcess | undefined;
  let supabaseConfig: SupabaseConfig;
  let userFixture: M07UserFixture;

  test.beforeAll(async () => {
    // 1. Obtain local Supabase runtime configuration programmatically from existing helper
    supabaseConfig = getSupabaseConfig();

    // 2. Provision synthetic user with legal acceptance, course and profea_plus entitlement (is_admin_override: false)
    userFixture = await provisionM07Fixture(supabaseConfig);

    // 3. Inject Google AI Provider mock via NODE_OPTIONS
    const aiMockPath = path
      .join(ROOT_DIR, "tests", "e2e", "helpers", "m07-ai-provider-mock.cjs")
      .replace(/\\/g, "/");
    const nodeOptions = `--require ${aiMockPath}`;

    const serverEnv: NodeJS.ProcessEnv = {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: supabaseConfig.apiUrl,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: supabaseConfig.anonKey,
      SUPABASE_SERVICE_ROLE_KEY: supabaseConfig.serviceRoleKey,
      DATABASE_URL: supabaseConfig.dbUrl,
      NODE_ENV: "production",
      PORT: "3000",
      HOSTNAME: "127.0.0.1",
      NODE_OPTIONS: nodeOptions,
      M07_TEST_AI_MOCK: "true",
      // La IA exige el Gateway; el simulador intercepta esta dirección local ficticia.
      VERCEL_AI_GATEWAY_BASE_URL: "http://m07-gateway.invalid/v1/chat/completions",
      AI_GATEWAY_API_KEY: "clave-simulada-sin-valor",
    };

    // 4. Build Next app with local environment variables for production execution
    execFileSync("node", ["node_modules/next/dist/bin/next", "build"], {
      cwd: ROOT_DIR,
      env: serverEnv,
      stdio: "ignore",
    });

    // 5. Spawn Next production server for clean runtime with no dev CSS parser glitches
    serverProcess = spawn(
      "node",
      ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3000"],
      {
        cwd: ROOT_DIR,
        env: serverEnv,
        stdio: ["ignore", "pipe", "pipe"],
      }
    );

    serverProcess.stdout?.on("data", (d) => {
      const s = d.toString();
      if (s.includes("error") || s.includes("Error") || s.includes("M07") || s.includes("monthly_planning") || s.includes("profea-usage")) {
        console.log("[SERVER OUT]:", s.trim());
      }
    });

    serverProcess.stderr?.on("data", (d) => {
      console.log("[SERVER ERR]:", d.toString().trim());
    });

    // 6. Wait for server readiness
    await waitForServer("http://127.0.0.1:3000", 60000);
  });

  test.afterAll(async () => {
    // 1. Terminate server process tree cleanly
    if (serverProcess?.pid) {
      killProcessTree(serverProcess.pid);
      await waitPortFree(3000, 10000);
    }

    // 2. Clean up synthetic test data from database (fail-closed)
    if (supabaseConfig && userFixture?.userId) {
      const pgClient = new Client({ connectionString: supabaseConfig.dbUrl });
      await pgClient.connect();
      try {
        await pgClient.query(
          "DELETE FROM monthly_plan_materials WHERE plan_id IN (SELECT id FROM monthly_plans WHERE user_id = $1)",
          [userFixture.userId]
        );
        await pgClient.query("DELETE FROM monthly_plan_weeks WHERE user_id = $1", [userFixture.userId]);
        await pgClient.query("DELETE FROM monthly_plan_documents WHERE user_id = $1", [userFixture.userId]);
        await pgClient.query("DELETE FROM monthly_plans WHERE user_id = $1", [userFixture.userId]);
        await pgClient.query("DELETE FROM user_entitlements WHERE user_id = $1", [userFixture.userId]);
        await pgClient.query("DELETE FROM courses WHERE user_id = $1", [userFixture.userId]);
        await pgClient.query("DELETE FROM auth.users WHERE id = $1", [userFixture.userId]);
      } finally {
        await pgClient.end();
      }
    }
  });

  test("Complete Monthly Planning Journey: Create → Analyze → Edit → Approve → Generate → Adjust → Archive → Fresh Reload", async ({
    page,
    context,
  }) => {
    test.setTimeout(120000);

    page.on("console", (msg) => console.log(`[PAGE LOG]: [${msg.type()}] ${msg.text()}`));
    page.on("pageerror", (err) => console.log(`[PAGE ERROR]: ${err.message}`));
    page.on("dialog", (d) => console.log(`[PAGE DIALOG]: ${d.message()}`));

    // Add readable auth cookie to browser context with base64 encoding expected by @supabase/ssr
    const parsedUrl = new URL(supabaseConfig.apiUrl);
    const cookieName = `sb-${parsedUrl.hostname.split('.')[0]}-auth-token`;
    const base64Value = "base64-" + Buffer.from(JSON.stringify(userFixture.session)).toString("base64");

    await context.addCookies([
      {
        name: cookieName,
        value: base64Value,
        domain: "127.0.0.1",
        path: "/",
        httpOnly: false,
        sameSite: "Lax",
      },
    ]);

    // ── STEP 1: Navigate to authenticated home /app ─────────────────────────────
    await page.goto("http://127.0.0.1:3000/app");
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveURL((url) => url.pathname.startsWith("/app"));

    // ── STEP 2: Navigate to Monthly Planning Wizard ─────────────────────────────
    await page.goto("http://127.0.0.1:3000/app/planificacion-mensual");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);

    const planSubject = "Matemática Números Enteros";
    await page.fill("#wiz-subject", planSubject);
    await page.fill("#wiz-month", "2026-09");

    const siguienteBtn = page.locator('button:has-text("Siguiente")');
    await expect(siguienteBtn).toBeVisible({ timeout: 10000 });
    await siguienteBtn.click();

    // If step 2 appears, fill base document and submit
    const createBtn = page.locator('button:has-text("Crear planificación")');
    if (await createBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      const docnameInput = page.locator("#wiz-docname");
      if (await docnameInput.isVisible().catch(() => false)) {
        await docnameInput.fill("Temario Curricular Oficial");
        await page.fill(
          "#wiz-doctext",
          "Objetivo general de la unidad: Números enteros positivos y negativos en la vida diaria."
        );
      }
      await createBtn.click();
    }

    // Browser automatically navigates to detail route /app/planificacion-mensual/[id]
    await page.waitForURL((url) => url.pathname.startsWith("/app/planificacion-mensual/"), {
      timeout: 25000,
    });
    const currentUrl = page.url();
    const planIdMatch = currentUrl.match(/\/app\/planificacion-mensual\/([a-f0-9-]+)/i);
    expect(planIdMatch).not.toBeNull();
    const planId = planIdMatch![1];

    const headerTitle = await page.textContent("h1");
    expect(headerTitle).toContain("Matemática Números Enteros");

    // ── STEP 3: Real Analyze / Propose Weekly Map ────────────────────────────────
    const proposeBtn = page.locator('button:has-text("Proponer mapa de semanas")').first();
    await expect(proposeBtn).toBeVisible({ timeout: 15000 });
    await proposeBtn.click();

    // If confirmation dialog appears, confirm
    const confirmDialogBtn = page.locator('[data-slot="dialog-content"] button:has-text("Generar"), [data-slot="dialog-content"] button:has-text("Confirmar y proponer"), div[role="dialog"] button:has-text("Generar")').first();
    if (await confirmDialogBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await confirmDialogBtn.click({ force: true });
    }

    // Wait for proposed weeks to appear
    const week1Card = page.locator("text=Semana 1").first();
    await expect(week1Card).toBeVisible({ timeout: 35000 });
    await expect(page.locator("text=Semana 1: Introducción a Números Enteros")).toBeVisible();

    // ── STEP 4: Real Review / Edit Week via UI ──────────────────────────────────
    // Click edit button (adjacent to "Ver detalle de clases")
    const editToggleBtn = page.locator('button:has-text("Ver detalle de clases") + button').first();
    await expect(editToggleBtn).toBeVisible({ timeout: 10000 });
    await editToggleBtn.click();

    const editedLabel = "Semana 1: Unidad de Números Enteros y Aplicaciones Reales";
    const weekLabelInput = page.locator('input[placeholder*="Ej: Introducción a fracciones"]').first();
    await expect(weekLabelInput).toBeVisible({ timeout: 5000 });
    await weekLabelInput.fill(editedLabel);

    const saveChangesBtn = page.locator('button:has-text("Guardar cambios")').first();
    await saveChangesBtn.click();
    await expect(page.locator(`text=${editedLabel}`)).toBeVisible({ timeout: 10000 });

    // ── STEP 5: Real Approve Week via UI ─────────────────────────────────────────
    const approveBtn = page.locator('button:has-text("Aprobar semana")').first();
    await expect(approveBtn).toBeVisible({ timeout: 10000 });
    await approveBtn.click();

    // Wait for approval badge
    await expect(page.locator('span:has-text("Aprobada")').first()).toBeVisible({ timeout: 15000 });

    // ── STEP 6: Real Generate Material via UI ────────────────────────────────────
    const generateBtn = page.locator('button:has-text("Generar paquete semanal")').first();
    await expect(generateBtn).toBeVisible({ timeout: 15000 });
    await generateBtn.click();

    const dialogGenBtn = page.locator('[data-slot="dialog-content"] button:has-text("Generar"), div[role="dialog"] button:has-text("Generar")').first();
    if (await dialogGenBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await dialogGenBtn.click();
    }

    const materialPlanCard = page.locator("text=Plan de Clase Semanal - Semana 1").first();
    await expect(materialPlanCard).toBeVisible({ timeout: 45000 });

    // ── STEP 7: Real Adjust Material via UI ──────────────────────────────────────
    const adjustBtn = page.locator('button:has-text("Ajustar con IA")').first();
    await expect(adjustBtn).toBeVisible({ timeout: 15000 });
    await adjustBtn.click();

    const adjustTextarea = page.locator('textarea[placeholder*="Ej: Simplifica el lenguaje"]').first();
    await expect(adjustTextarea).toBeVisible({ timeout: 5000 });
    await adjustTextarea.fill("Simplificar vocabulario y agregar ejemplos inclusivos para estudiantes.");

    const generateAdjustBtn = page.locator('button:has-text("Generar versión ajustada")').first();
    await generateAdjustBtn.click();

    const dialogAdjBtn = page.locator('[data-slot="dialog-content"] button:has-text("Generar"), div[role="dialog"] button:has-text("Generar")').first();
    if (await dialogAdjBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await dialogAdjBtn.click();
    }

    const adjustedCard = page.locator("text=Plan de Clase Semanal - Semana 1 (Versión Ajustada)").first();
    await expect(adjustedCard).toBeVisible({ timeout: 45000 });

    // ── STEP 8: Real Archive Material via UI ────────────────────────────────────
    const archiveBtn = page.locator('button:has-text("Archivar")').first();
    await expect(archiveBtn).toBeVisible({ timeout: 10000 });
    await archiveBtn.click();

    // Assert archived badge appears
    await expect(page.locator('span:has-text("Archivado")').first()).toBeVisible({ timeout: 15000 });

    // ── STEP 9: Final Fresh Context Verification (Guarantees Full Persistence) ──
    const freshPage = await context.newPage();
    await freshPage.goto(`http://127.0.0.1:3000/app/planificacion-mensual/${planId}`);
    await freshPage.waitForLoadState("networkidle");

    await expect(freshPage.locator("h1")).toContainText("Matemática Números Enteros");
    await expect(freshPage.locator(`text=${editedLabel}`)).toBeVisible({ timeout: 10000 });
    // Week status badge is "Generada" after generating materials
    await expect(freshPage.locator('span:has-text("Generada")').first()).toBeVisible({ timeout: 10000 });
    await expect(freshPage.locator("text=Plan de Clase Semanal - Semana 1 (Versión Ajustada)").first()).toBeVisible({ timeout: 10000 });
    await expect(freshPage.locator('span:has-text("Archivado")').first()).toBeVisible({ timeout: 10000 });
    await freshPage.close();

    // ── STEP 10: Verify Provider Mock Intercept Evidence ────────────────────────
    expect(fs.existsSync(EVENT_LOG_PATH)).toBe(true);
    const eventLogContent = fs.readFileSync(EVENT_LOG_PATH, "utf8");
    expect(eventLogContent).toContain("monthly_planning.analyze_document");
    expect(eventLogContent).toContain("monthly_planning.generate_materials");
    expect(eventLogContent).toContain("monthly_planning.adjust_material");
  });
});
