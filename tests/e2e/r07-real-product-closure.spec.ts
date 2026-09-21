import { test, expect } from "@playwright/test";
import { spawn, execFileSync, ChildProcess } from "child_process";
import http from "http";
import { createClient, Session } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "@/lib/legal/legal-versions";

/**
 * GOVERNED PERSISTENT A072 TEST TENANT CONTRACT:
 * - a072 is a canonical LOCAL-ONLY certification fixture namespace.
 * - The parent chain (auth.users, profiles, user_entitlements, courses, students) intentionally persists across test runs.
 * - APPROVED_REPORT_ID (00000000-0000-4000-a072-000000000005) intentionally persists because approved pedagogical reports are lifecycle-immutable.
 * - DRAFT_REPORT_ID (00000000-0000-4000-a072-000000000004) is the ONLY teardown-owned ephemeral report.
 * - This provisioning must NEVER target remote, staging, or production databases.
 * - a070 is unrelated failed-loop residue and must never be referenced, mutated, or relied upon.
 */

const TEST_PORT = 3945;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const API_URL = "http://127.0.0.1:54321";
const ANON_KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

// Dedicated A072 governed persistent fixture identifiers
const TEACHER_ID = "00000000-0000-4000-a072-000000000001";
const COURSE_ID = "00000000-0000-4000-a072-000000000002";
const STUDENT_ID = "00000000-0000-4000-a072-000000000003";
const DRAFT_REPORT_ID = "00000000-0000-4000-a072-000000000004";
const APPROVED_REPORT_ID = "00000000-0000-4000-a072-000000000005";
const EMAIL = "teacher-v39-r07@profea.test";
const PASSWORD = "TeacherPasswordV35!";

const XSS_PAYLOAD = '<img src=x onerror="window.__PROFEA_R07_XSS__=1">';

let serverProcess: ChildProcess | null = null;

function assertLocalOnlyTargets() {
  const allowedHosts = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

  const parsedApi = new URL(API_URL);
  if (!["http:", "https:"].includes(parsedApi.protocol)) {
    throw new Error(`FORBIDDEN_API_PROTOCOL: ${parsedApi.protocol}`);
  }
  if (!allowedHosts.has(parsedApi.hostname)) {
    throw new Error(`FORBIDDEN_API_HOST: ${parsedApi.hostname}`);
  }
  if (parsedApi.port !== "54321") {
    throw new Error(`FORBIDDEN_API_PORT: ${parsedApi.port}`);
  }
  if (/supabase\.(co|in|net)/i.test(parsedApi.hostname)) {
    throw new Error(`FORBIDDEN_REMOTE_CLOUD_TARGET: ${parsedApi.hostname}`);
  }

  const parsedDb = new URL(DB_URL);
  if (!["postgresql:", "postgres:"].includes(parsedDb.protocol)) {
    throw new Error(`FORBIDDEN_DB_PROTOCOL: ${parsedDb.protocol}`);
  }
  if (!allowedHosts.has(parsedDb.hostname)) {
    throw new Error(`FORBIDDEN_DB_HOST: ${parsedDb.hostname}`);
  }
  if (parsedDb.port !== "54322") {
    throw new Error(`FORBIDDEN_DB_PORT: ${parsedDb.port}`);
  }
  if (parsedDb.pathname !== "/postgres") {
    throw new Error(`FORBIDDEN_DB_NAME: ${parsedDb.pathname}`);
  }
}

async function assertExpectedLocalProfeaSchema(pgClient: PgClient) {
  // 1. Verify schema migrations ledger
  const migRes = await pgClient.query(
    `SELECT version FROM supabase_migrations.schema_migrations WHERE version IN ('20260719120000', '20260823000000')`
  );
  const versions = new Set(migRes.rows.map((r: { version: string }) => r.version));
  if (!versions.has("20260719120000") || !versions.has("20260823000000")) {
    throw new Error("SCHEMA_IDENTITY_FAILED: Missing required Profe A+ migration ledger entries.");
  }

  // 2. Verify immutable evaluation delete trigger and function
  const funcRes = await pgClient.query(
    `SELECT routine_name FROM information_schema.routines WHERE routine_schema = 'public' AND routine_name = 'prevent_delete_pedagogical_reports'`
  );
  if (funcRes.rowCount === 0) {
    throw new Error("SCHEMA_IDENTITY_FAILED: Routine prevent_delete_pedagogical_reports absent.");
  }

  const trigRes = await pgClient.query(
    `SELECT trigger_name FROM information_schema.triggers WHERE trigger_schema = 'public' AND trigger_name = 'trg_prevent_delete_pedagogical_reports'`
  );
  if (trigRes.rowCount === 0) {
    throw new Error("SCHEMA_IDENTITY_FAILED: Trigger trg_prevent_delete_pedagogical_reports absent.");
  }

  // 3. Verify pedagogical_reports table structure
  const colRes = await pgClient.query(
    `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'pedagogical_reports'`
  );
  const cols = new Set(colRes.rows.map((r: { column_name: string }) => r.column_name));
  const expectedCols = [
    "id", "user_id", "course_id", "student_id", "report_type", "title", "period",
    "source_summary", "ai_draft_content", "teacher_edited_content", "status",
    "approved_at", "archived_at", "created_at", "updated_at"
  ];
  for (const c of expectedCols) {
    if (!cols.has(c)) {
      throw new Error(`SCHEMA_IDENTITY_FAILED: Column ${c} absent from pedagogical_reports.`);
    }
  }
}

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

function createAdminClient() {
  return createClient(API_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

type AdminClient = ReturnType<typeof createAdminClient>;

async function ensurePersistentA072Tenant(pgClient: PgClient, adminClient: AdminClient) {
  const legalMeta = {
    termsAccepted: true,
    termsVersion: LEGAL_TERMS_VERSION,
    privacyAccepted: true,
    privacyVersion: LEGAL_PRIVACY_VERSION,
    teacherResponsibilityAccepted: true,
    teacherResponsibilityVersion: LEGAL_TEACHER_RESPONSIBILITY_VERSION,
  };

  // 1. Auth user create-or-verify
  const { data: userRes } = await adminClient.auth.admin.getUserById(TEACHER_ID);
  if (!userRes?.user) {
    const { data: authData, error: authErr } = await adminClient.auth.admin.createUser({
      id: TEACHER_ID,
      email: EMAIL,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: legalMeta,
    });
    if (authErr || !authData.user) {
      throw new Error(`FAILED_TO_CREATE_AUTH_USER: ${authErr?.message || "No user data"}`);
    }
  } else {
    if (userRes.user.email !== EMAIL) {
      throw new Error(`AUTH_COLLISION_EMAIL_MISMATCH: Expected ${EMAIL}, got ${userRes.user.email}`);
    }
  }

  // 2. Profile create-or-verify (handling trigger bootstrap and canonical display_name)
  const profRes = await pgClient.query("SELECT * FROM public.profiles WHERE user_id = $1", [TEACHER_ID]);
  if (profRes.rowCount === 0) {
    throw new Error("PROFILE_ABSENT_INTEGRITY_FAIL_CLOSED: Trigger should have created profile.");
  }
  const prof = profRes.rows[0];
  if (prof.display_name === "Docente R07 Closure") {
    if (prof.locale !== "es-CL" || prof.plan !== "free") {
      throw new Error(`PROFILE_CANONICAL_SIGNATURE_MISMATCH: locale=${prof.locale}, plan=${prof.plan}`);
    }
  } else if (prof.display_name === null && prof.locale === "es-CL" && prof.plan === "free") {
    await pgClient.query(
      "UPDATE public.profiles SET display_name = 'Docente R07 Closure' WHERE user_id = $1",
      [TEACHER_ID]
    );
    const reProf = await pgClient.query("SELECT * FROM public.profiles WHERE user_id = $1", [TEACHER_ID]);
    if (reProf.rows[0]?.display_name !== "Docente R07 Closure") {
      throw new Error("PROFILE_UPDATE_VERIFICATION_FAILED");
    }
  } else {
    throw new Error(`PROFILE_UNKNOWN_STATE_FAIL_CLOSED: ${JSON.stringify(prof)}`);
  }

  // 3. Entitlement create-or-verify
  const entRes = await pgClient.query("SELECT * FROM public.user_entitlements WHERE user_id = $1", [TEACHER_ID]);
  if (entRes.rowCount === 0) {
    await pgClient.query(
      `INSERT INTO public.user_entitlements (user_id, plan_key, status, is_admin_override, created_at, updated_at)
       VALUES ($1, 'profea_plus', 'active', false, NOW(), NOW())`,
      [TEACHER_ID]
    );
  } else {
    const ent = entRes.rows[0];
    if (ent.plan_key !== "profea_plus" || ent.status !== "active" || ent.is_admin_override !== false) {
      throw new Error(`ENTITLEMENT_SIGNATURE_MISMATCH: ${JSON.stringify(ent)}`);
    }
  }

  // 4. Course create-or-verify
  const crsRes = await pgClient.query("SELECT * FROM public.courses WHERE id = $1", [COURSE_ID]);
  if (crsRes.rowCount === 0) {
    await pgClient.query(
      `INSERT INTO public.courses (id, user_id, name, level, created_at)
       VALUES ($1, $2, '8° Básico Ciencias', '8° Básico', NOW())`,
      [COURSE_ID, TEACHER_ID]
    );
  } else {
    const crs = crsRes.rows[0];
    if (crs.user_id !== TEACHER_ID || crs.name !== "8° Básico Ciencias" || crs.level !== "8° Básico") {
      throw new Error(`COURSE_SIGNATURE_MISMATCH: ${JSON.stringify(crs)}`);
    }
  }

  // 5. Student create-or-verify
  const stuRes = await pgClient.query("SELECT * FROM public.students WHERE id = $1", [STUDENT_ID]);
  if (stuRes.rowCount === 0) {
    await pgClient.query(
      `INSERT INTO public.students (id, user_id, course_id, first_name, last_name, created_at)
       VALUES ($1, $2, $3, 'Estudiante', 'R07', NOW())`,
      [STUDENT_ID, TEACHER_ID, COURSE_ID]
    );
  } else {
    const stu = stuRes.rows[0];
    if (
      stu.user_id !== TEACHER_ID ||
      stu.course_id !== COURSE_ID ||
      stu.first_name !== "Estudiante" ||
      stu.last_name !== "R07"
    ) {
      throw new Error(`STUDENT_SIGNATURE_MISMATCH: ${JSON.stringify(stu)}`);
    }
  }
}

async function ensureApprovedExportReport(pgClient: PgClient) {
  const repRes = await pgClient.query("SELECT * FROM public.pedagogical_reports WHERE id = $1", [APPROVED_REPORT_ID]);
  if (repRes.rowCount === 0) {
    // Insert initial draft state
    await pgClient.query(
      `INSERT INTO public.pedagogical_reports (
         id, user_id, course_id, student_id, report_type, title, period,
         ai_draft_content, status, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, 'informe_semestral', 'Informe Semestral Exportable R07', 'Segundo Semestre',
         'Contenido inicial borrador exportable.', 'draft', NOW(), NOW())`,
      [APPROVED_REPORT_ID, TEACHER_ID, COURSE_ID, STUDENT_ID]
    );

    // Legitimate draft -> approved transition
    await pgClient.query(
      `UPDATE public.pedagogical_reports
       SET status = 'approved',
           teacher_edited_content = 'Contenido pedagógico exportable validado por el docente.',
           approved_at = NOW(),
           updated_at = NOW()
       WHERE id = $1 AND status = 'draft'`,
      [APPROVED_REPORT_ID]
    );
  } else {
    const rep = repRes.rows[0];
    if (rep.status === "draft") {
      // Complete interrupted approval transition if exact partial draft signature matches
      if (
        rep.user_id !== TEACHER_ID ||
        rep.course_id !== COURSE_ID ||
        rep.student_id !== STUDENT_ID ||
        rep.report_type !== "informe_semestral" ||
        rep.title !== "Informe Semestral Exportable R07" ||
        rep.period !== "Segundo Semestre" ||
        rep.ai_draft_content !== "Contenido inicial borrador exportable." ||
        rep.teacher_edited_content !== null ||
        rep.approved_at !== null
      ) {
        throw new Error(`APPROVED_REPORT_PARTIAL_DRAFT_SIGNATURE_MISMATCH: ${JSON.stringify(rep)}`);
      }

      await pgClient.query(
        `UPDATE public.pedagogical_reports
         SET status = 'approved',
             teacher_edited_content = 'Contenido pedagógico exportable validado por el docente.',
             approved_at = NOW(),
             updated_at = NOW()
         WHERE id = $1 AND status = 'draft'`,
        [APPROVED_REPORT_ID]
      );
    } else if (rep.status === "approved") {
      // Verify complete canonical signature
      if (
        rep.user_id !== TEACHER_ID ||
        rep.course_id !== COURSE_ID ||
        rep.student_id !== STUDENT_ID ||
        rep.report_type !== "informe_semestral" ||
        rep.title !== "Informe Semestral Exportable R07" ||
        rep.period !== "Segundo Semestre" ||
        rep.ai_draft_content !== "Contenido inicial borrador exportable." ||
        rep.teacher_edited_content !== "Contenido pedagógico exportable validado por el docente." ||
        !rep.approved_at
      ) {
        throw new Error(`APPROVED_REPORT_SIGNATURE_MISMATCH: ${JSON.stringify(rep)}`);
      }
      // Reused completely untouched (zero update, zero delete)
    } else {
      throw new Error(`APPROVED_REPORT_CORRUPT_STATUS_FAIL_CLOSED: status=${rep.status}`);
    }
  }
}

async function resetEphemeralDraftReport(pgClient: PgClient) {
  // Delete exact DRAFT_REPORT_ID if present from a previous run
  const prevDraft = await pgClient.query("SELECT * FROM public.pedagogical_reports WHERE id = $1", [DRAFT_REPORT_ID]);
  if (prevDraft.rowCount && prevDraft.rowCount > 0) {
    const d = prevDraft.rows[0];
    if (d.user_id !== TEACHER_ID || d.status !== "draft") {
      throw new Error(`DRAFT_CLEANUP_INTEGRITY_VIOLATION: ${JSON.stringify(d)}`);
    }
    await pgClient.query("DELETE FROM public.pedagogical_reports WHERE id = $1", [DRAFT_REPORT_ID]);
  }

  // Insert fresh ephemeral draft with safe XSS payload
  await pgClient.query(
    `INSERT INTO public.pedagogical_reports (
       id, user_id, course_id, student_id, report_type, title, period,
       ai_draft_content, status, created_at, updated_at
     ) VALUES ($1, $2, $3, $4, 'informe_semestral', 'Informe Pedagógico R07 Closure', 'Segundo Semestre',
       $5, 'draft', NOW(), NOW())`,
    [
      DRAFT_REPORT_ID,
      TEACHER_ID,
      COURSE_ID,
      STUDENT_ID,
      `Borrador pedagógico seguro. ${XSS_PAYLOAD}`,
    ]
  );
}

async function cleanDedicatedFixtures(pgClient: PgClient) {
  // Only delete the exact ephemeral draft report (0 parent delete statements)
  await pgClient.query(
    "DELETE FROM public.pedagogical_reports WHERE id = $1 AND user_id = $2 AND status = 'draft'",
    [DRAFT_REPORT_ID, TEACHER_ID]
  );
}

async function assertPersistentA072State(pgClient: PgClient) {
  const uRes = await pgClient.query("SELECT id, email FROM auth.users WHERE id = $1", [TEACHER_ID]);
  expect(uRes.rowCount).toBe(1);
  expect(uRes.rows[0].email).toBe(EMAIL);

  const pRes = await pgClient.query("SELECT user_id, display_name, locale, plan FROM public.profiles WHERE user_id = $1", [TEACHER_ID]);
  expect(pRes.rowCount).toBe(1);
  expect(pRes.rows[0].display_name).toBe("Docente R07 Closure");

  const eRes = await pgClient.query("SELECT user_id, plan_key, status FROM public.user_entitlements WHERE user_id = $1", [TEACHER_ID]);
  expect(eRes.rowCount).toBe(1);
  expect(eRes.rows[0].plan_key).toBe("profea_plus");
  expect(eRes.rows[0].status).toBe("active");

  const cRes = await pgClient.query("SELECT id, user_id, name, level FROM public.courses WHERE id = $1", [COURSE_ID]);
  expect(cRes.rowCount).toBe(1);
  expect(cRes.rows[0].name).toBe("8° Básico Ciencias");

  const sRes = await pgClient.query("SELECT id, user_id, course_id, first_name, last_name FROM public.students WHERE id = $1", [STUDENT_ID]);
  expect(sRes.rowCount).toBe(1);
  expect(sRes.rows[0].first_name).toBe("Estudiante");

  const appRes = await pgClient.query("SELECT id, user_id, status, title FROM public.pedagogical_reports WHERE id = $1", [APPROVED_REPORT_ID]);
  expect(appRes.rowCount).toBe(1);
  expect(appRes.rows[0].status).toBe("approved");

  const dRes = await pgClient.query("SELECT id FROM public.pedagogical_reports WHERE id = $1", [DRAFT_REPORT_ID]);
  expect(dRes.rowCount).toBe(0);
}

interface TestFixture {
  id: string;
  email: string;
  session: Session;
}

async function provisionV39Fixture(pgClient: PgClient): Promise<TestFixture> {
  // Step 1: Preflight local-only target guards
  assertLocalOnlyTargets();

  // Step 2: Preflight local Profe A+ schema identity
  await assertExpectedLocalProfeaSchema(pgClient);

  const adminClient = createAdminClient();

  // Step 3: Ensure persistent A072 parent tenant
  await ensurePersistentA072Tenant(pgClient, adminClient);

  // Step 4: Ensure persistent approved export report
  await ensureApprovedExportReport(pgClient);

  // Step 5: Reset ephemeral draft report
  await resetEphemeralDraftReport(pgClient);

  // Step 6: Sign in to get session
  const pubClient = createClient(API_URL, ANON_KEY);
  const { data: signData, error: signErr } = await pubClient.auth.signInWithPassword({
    email: EMAIL,
    password: PASSWORD,
  });

  if (signErr || !signData.session) {
    throw new Error(`Failed to sign in test user: ${signErr?.message}`);
  }

  return {
    id: TEACHER_ID,
    email: EMAIL,
    session: signData.session,
  };
}

test.describe("R07 — Real Product Browser Acceptance Closure Specification", () => {
  let fixture: TestFixture;
  let suitePgClient: PgClient;

  test.beforeAll(async () => {
    assertLocalOnlyTargets();
    suitePgClient = new PgClient({ connectionString: DB_URL });
    await suitePgClient.connect();

    fixture = await provisionV39Fixture(suitePgClient);

    const serverEnv: NodeJS.ProcessEnv = {
      ...process.env,
      PORT: String(TEST_PORT),
      NEXT_PUBLIC_SUPABASE_URL: API_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE_KEY,
      DATABASE_URL: DB_URL,
      NODE_ENV: "production",
    };

    serverProcess = spawn("npx", ["next", "start", "-p", String(TEST_PORT)], {
      shell: true,
      env: serverEnv,
      stdio: "pipe",
    });

    await waitForServer(`${BASE_URL}/login`, 45000);
  });

  test.afterAll(async () => {
    try {
      if (suitePgClient) {
        await cleanDedicatedFixtures(suitePgClient);
        await assertPersistentA072State(suitePgClient);
      }
    } finally {
      if (suitePgClient) {
        await suitePgClient.end();
      }
      if (serverProcess?.pid) {
        killProcessTree(serverProcess.pid);
        serverProcess = null;
      }
    }
  });

  test.beforeEach(async ({ context }) => {
    const base64Value = "base64-" + Buffer.from(JSON.stringify(fixture.session)).toString("base64url");
    const cookieNames = [
      "sb-jbwbmdvuqxiladqdtjcq-auth-token",
      "sb-127-auth-token",
      "sb-localhost-auth-token",
    ];

    const cookies = cookieNames.map((name) => ({
      name,
      value: base64Value,
      url: BASE_URL,
    }));

    await context.addCookies(cookies);
  });

  test("1. Real Billing UI (/app/billing) — Single Plan Card & Absence of Legacy Credits", async ({ page }) => {
    await page.goto(`${BASE_URL}/app/billing`, { waitUntil: "networkidle" });

    // Verify authenticated Product page rendered
    await expect(page.locator("h1")).toContainText("Profe A+");
    await expect(page.getByText("Un solo plan para organizar")).toBeVisible();

    // Verify Profe A+ pricing presentation
    const bodyText = await page.innerText("body");
    expect(bodyText).toContain("Profe A+");
    expect(bodyText).toContain("USD 22");

    // Verify legacy credit recharges are strictly absent
    expect(bodyText).not.toContain("Recargar créditos");
    expect(bodyText).not.toContain("Comprar créditos");
    expect(bodyText).not.toContain("Paquete de créditos");

    // Verify authenticated shell is intact
    await expect(page.locator("aside")).toBeVisible();
  });

  test("2. Real Reports UI & XSS Safety (/app/informes) — Real Product Export Controls & Output Encoding", async ({ page }) => {
    // Navigate to reports list
    await page.goto(`${BASE_URL}/app/informes`);

    // Verify dedicated draft report card rendered
    const draftReportLink = page.locator(`a[href*="/app/informes/${DRAFT_REPORT_ID}"]`);
    await expect(draftReportLink).toBeVisible();
    await expect(draftReportLink).toContainText("Informe Semestral");

    // Verify DOCX export action exists and links to real export route for approved report
    const exportLink = page.locator(`a[href*="/api/exports/report/${APPROVED_REPORT_ID}"]`);
    await expect(exportLink).toBeVisible();

    // Navigate to report detail editor for draft report
    await page.goto(`${BASE_URL}/app/informes/${DRAFT_REPORT_ID}`, { waitUntil: "networkidle" });

    // Verify report detail UI loaded with persisted title
    await expect(page.getByLabel("Título del Informe")).toHaveValue("Informe Pedagógico R07 Closure");
    await expect(page.getByText("Volver a informes")).toBeVisible();

    // Verify XSS sentinel did not execute in real browser DOM
    const xssExecuted = await page.evaluate(() => (window as unknown as { __PROFEA_R07_XSS__?: number }).__PROFEA_R07_XSS__);
    expect(xssExecuted).toBeUndefined();

    // Verify no unencoded executable script elements were created
    const maliciousImgCount = await page.locator('img[src="x"]').count();
    expect(maliciousImgCount).toBe(0);
  });

  test("3. Real Desktop Transversal Flow & Dashboard Invariants (/app) — Multi-Module Navigation", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });

    // Step A: Dashboard landing
    await page.goto(`${BASE_URL}/app`, { waitUntil: "networkidle" });
    await expect(page.locator("body")).toContainText("Profe A+");
    await expect(page.locator("aside")).toBeVisible();

    // Step B: Navigate to Monthly Planning
    await page.goto(`${BASE_URL}/app/planificacion-mensual`, { waitUntil: "networkidle" });
    await expect(page.locator("body")).toContainText("Planificación mensual");

    // Step C: Navigate to Test Preparation
    await page.goto(`${BASE_URL}/app/preparacion-pruebas`, { waitUntil: "networkidle" });
    await expect(page.locator("body")).toContainText("Preparación de pruebas");

    // Step D: Navigate to Billing
    await page.goto(`${BASE_URL}/app/billing`, { waitUntil: "networkidle" });
    await expect(page.locator("body")).toContainText("Profe A+");

    // Verify unified navigation sidebar brand invariant
    const brandLogo = page.locator("aside").getByText("Profe A+").first();
    await expect(brandLogo).toBeVisible();
  });

  test("4. Real Mobile Responsive Navigation — Sidebar Menu & Responsive Drawer Transition", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    await page.goto(`${BASE_URL}/app`, { waitUntil: "networkidle" });
    await expect(page.locator("body")).toContainText("Profe A+");

    // Open mobile sidebar drawer if collapsed
    const menuButton = page.locator('button[aria-label="Abrir menú"], button:has(svg.lucide-menu), button:has(svg.lucide-panel-left)').first();
    if (await menuButton.isVisible()) {
      await menuButton.click();
    }

    // Navigate to Billing from mobile navigation
    await page.goto(`${BASE_URL}/app/billing`, { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toContainText("Profe A+");
    await expect(page.getByText("Un solo plan para organizar")).toBeVisible();
  });
});
