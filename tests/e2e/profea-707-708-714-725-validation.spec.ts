/**
 * PROFEA-725 / 707 / 708 / 714: validación en navegador contra Supabase LOCAL, con datos ficticios y capturas.
 * Requiere `npx supabase start` con las migraciones aplicadas. Sin IA ni envíos externos.
 */
import { test, expect, type Cookie, type Browser } from "@playwright/test";
import { spawn, spawnSync, ChildProcess } from "child_process";
import { createClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import { seedCanonicalLegal } from "./helpers/seed-legal";

const PORT = 3971;
const BASE = `http://127.0.0.1:${PORT}`;
const API_URL = "http://127.0.0.1:54321";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const SHOTS = process.env.SHOTS_DIR || "test-results/validacion";
const TEACHER = "00000000-0000-4000-a707-000000000001";
const COURSE = "00000000-0000-4000-a707-000000000101";
const EMAIL = "docente_validacion_e2e@profea.local";

function localKeys() {
  const out = spawnSync("npx", ["supabase", "status", "--output", "json"], { encoding: "utf8" }).stdout;
  const json = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
  return { anon: json.ANON_KEY as string, service: json.SERVICE_ROLE_KEY as string };
}

let server: ChildProcess | null = null;
let cookies: Cookie[] = [];

async function query(sql: string) {
  const pg = new PgClient({ connectionString: DB_URL });
  await pg.connect();
  try {
    return (await pg.query(sql)).rows;
  } finally {
    await pg.end();
  }
}

async function teacherPage(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addCookies(cookies);
  const page = await context.newPage();
  page.on("dialog", (d) => d.accept());
  page.on("close", () => void context.close());
  return page;
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000);
  const keys = localKeys();
  const admin = createClient(API_URL, keys.service, { auth: { persistSession: false } });
  await admin.auth.admin.deleteUser(TEACHER).catch(() => null);
  const created = await admin.auth.admin.createUser({ id: TEACHER, email: EMAIL, password: "Password123!", email_confirm: true });
  if (created.error) throw created.error;
  await seedCanonicalLegal(DB_URL, [TEACHER]);
  await query(`INSERT INTO public.user_entitlements (user_id, plan_key, status, is_admin_override) VALUES ('${TEACHER}', 'profea_plus', 'active', false) ON CONFLICT (user_id) DO NOTHING`);
  await query(`INSERT INTO public.courses (id, user_id, name, level) VALUES ('${COURSE}', '${TEACHER}', 'Lenguaje 6° Básico (ficticio)', '6° Básico')`);
  await query(`INSERT INTO public.students (user_id, course_id, first_name, last_name) VALUES ('${TEACHER}', '${COURSE}', 'Ana', 'Ficticia'), ('${TEACHER}', '${COURSE}', 'Bruno', 'Inventado')`);

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: API_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: keys.anon,
    SUPABASE_SERVICE_ROLE_KEY: keys.service,
    DATABASE_URL: DB_URL,
    NODE_ENV: "production",
  };
  const build = spawnSync("npm", ["run", "build"], { env, stdio: "pipe" });
  if (build.status !== 0) throw new Error(`build: ${build.stderr?.toString().slice(-2000)}`);
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "127.0.0.1"], { env, stdio: "ignore" });
  await expect.poll(async () => fetch(`${BASE}/login`).then((r) => r.status).catch(() => 0), { timeout: 60_000 }).toBe(200);

  const page = await browser.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', "Password123!");
  await page.click('button[type="submit"]');
  await page.waitForURL("**/app**");
  cookies = await page.context().cookies();
  await page.close();
});

test.afterAll(async () => {
  server?.kill("SIGKILL");
  await query(`DELETE FROM auth.users WHERE id = '${TEACHER}'`);
});

test("725: sin sesión '/' entra a la demo; con sesión entra al panel", async ({ browser }) => {
  const guest = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await guest.goto(`${BASE}/`, { waitUntil: "networkidle" });
  expect(new URL(guest.url()).pathname).toBe("/app/demo-piloto");
  await expect(guest.getByRole("heading", { name: "Demo Profe A+" })).toBeVisible();
  await guest.screenshot({ path: `${SHOTS}/725-sin-sesion.png` });
  await guest.goto(`${BASE}/app/cursos/${COURSE}`, { waitUntil: "networkidle" });
  await expect(guest.getByText("Lenguaje 6° Básico (ficticio)")).toHaveCount(0);
  await guest.close();

  const page = await teacherPage(browser);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  expect(new URL(page.url()).pathname).toBe("/app");
  await page.screenshot({ path: `${SHOTS}/725-con-sesion.png` });
});

test("707: convocar, registrar respuestas, aprobar minuta y acuerdos", async ({ browser }) => {
  const page = await teacherPage(browser);
  await page.goto(`${BASE}/app/reuniones`, { waitUntil: "networkidle" });
  await page.selectOption("#mt-course", COURSE);
  await page.fill("#mt-title", "Reunión de apoderados (ficticia)");
  await page.fill("#mt-when", "2027-03-10T18:30");
  await page.getByRole("button", { name: "Convocar", exact: true }).click();
  await expect(page.getByRole("link", { name: "Respuestas y minuta" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/707-convocada.png`, fullPage: true });

  await page.getByRole("link", { name: "Respuestas y minuta" }).click();
  await page.getByLabel("Respuesta de Ficticia, Ana").selectOption("asistira");
  await expect.poll(async () => (await query(`SELECT response FROM public.parent_meeting_responses WHERE user_id = '${TEACHER}'`))[0]?.response).toBe("asistira");
  await page.fill("#mm-summary", "Resumen ficticio de la reunión.");
  await page.getByRole("button", { name: "Agregar acuerdo" }).click();
  await page.getByLabel("Acuerdo 1").fill("Enviar calendario de evaluaciones.");
  await page.getByRole("button", { name: "Aprobar minuta" }).click();
  await expect(page.getByText("Minuta aprobada por el docente (no editable).")).toBeVisible();
  await expect(page.locator("#mm-summary")).toBeDisabled();
  await page.screenshot({ path: `${SHOTS}/707-minuta-aprobada.png`, fullPage: true });
  const [meeting] = await query(`SELECT status FROM public.parent_meetings WHERE user_id = '${TEACHER}'`);
  expect(meeting.status).toBe("realizada");
});

test("708: registrar observación y derivar solo con aprobación docente", async ({ browser }) => {
  const page = await teacherPage(browser);
  await page.goto(`${BASE}/app/convivencia`, { waitUntil: "networkidle" });
  await page.selectOption("#wb-student", { label: "Inventado, Bruno" });
  await page.fill("#wb-desc", "Interrumpió dos veces la actividad grupal (dato ficticio).");
  await page.getByRole("button", { name: "Guardar registro" }).click();
  await expect(page.getByText("— Registrada")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/708-registrada.png`, fullPage: true });

  await page.locator("textarea").nth(1).fill("Solicito apoyo para conversar con el estudiante (ficticio).");
  await page.getByRole("button", { name: "Guardar borrador" }).click();
  await page.getByRole("button", { name: "Aprobar derivación" }).click();
  await expect(page.getByText("— Derivada (aprobada por docente)")).toBeVisible();
  await expect(page.getByText("Derivación aprobada · Orientador/a")).toBeVisible();
  await expect(page.getByText("Solicito apoyo para conversar con el estudiante (ficticio).")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/708-derivada.png`, fullPage: true });
  const [row] = await query(`SELECT status, referral_to, referral_approved_at FROM public.wellbeing_observations WHERE user_id = '${TEACHER}'`);
  expect(row.status).toBe("derivada");
  expect(row.referral_to).toBe("orientador");
  expect(row.referral_approved_at).not.toBeNull();
});

test("714: el selector de OA alimenta la evaluación y persiste los códigos", async ({ browser }) => {
  const page = await teacherPage(browser);
  await page.goto(`${BASE}/app/evaluaciones`, { waitUntil: "networkidle" });
  await page.locator("#ev-course").click();
  await page.getByRole("option", { name: /Lenguaje 6° Básico/ }).click();
  await page.fill("#ev-title", "Prueba con OA (ficticia)");
  await page.fill("#ev-subject", "Ciencias Naturales");
  await expect(page.locator("#ev-course")).toContainText("Lenguaje 6° Básico (ficticio)");
  const first = page.locator('[data-testid^="oa-item-"]').first();
  await first.click();
  await page.screenshot({ path: `${SHOTS}/714-selector-oa.png`, fullPage: true });
  await page.getByRole("button", { name: /Crear evaluaci/i }).click();
  await expect.poll(async () => (await query(`SELECT oa_codes FROM public.evaluations WHERE user_id = '${TEACHER}'`))[0]?.oa_codes?.length ?? 0).toBeGreaterThan(0);
  const [row] = await query(`SELECT oa_codes FROM public.evaluations WHERE user_id = '${TEACHER}'`);
  expect(row.oa_codes[0]).toMatch(/^OA \d{2}$/);
});
