/**
 * PROFEA-44 / PROFEA-69 / PROFEA-60 / PROFEA-61: Alertas y Mensajes a apoderados recorridos
 * como un docente, con capturas.
 *
 * Mismo esquema que pantallas-clave.spec.ts: SOLO Supabase LOCAL, cuenta y datos ficticios,
 * IA simulada en 127.0.0.1 (sin gasto ni secretos).
 *
 *   supabase start && supabase db reset --local --no-seed
 *   npx playwright test tests/e2e/pantallas-alertas-mensajes.spec.ts --trace off
 */
import { test, expect, type Browser, type Cookie, type Page } from "@playwright/test";
import { spawn, spawnSync, type ChildProcess } from "child_process";
import { createServer, type Server } from "http";
import { createClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import { seedCanonicalLegal } from "./helpers/seed-legal";

const PORT = 3967;
const AI_PORT = 3968;
const BASE = `http://127.0.0.1:${PORT}`;
const API_URL = "http://127.0.0.1:54321";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const SHOTS = process.env.SHOTS_DIR || "test-results/pantallas";

const TEACHER = "00000000-0000-4000-a966-000000000001";
const COURSE = "00000000-0000-4000-a966-000000000101";
const LUCAS = "00000000-0000-4000-a966-000000000301";
const CAMILA = "00000000-0000-4000-a966-000000000302";
const EVAL_1 = "00000000-0000-4000-a966-000000000401";
const EVAL_2 = "00000000-0000-4000-a966-000000000402";
const EMAIL = "docente_alertas_e2e@profea.local";
// PROFEA-955: docente del plan Gratis con el cupo diario de IA ya consumido.
const FREE_TEACHER = "00000000-0000-4000-a966-000000000002";
const FREE_EMAIL = "docente_gratis_e2e@profea.local";
const PASSWORD = "Password123!";
const GUARDIAN_PHONE = "56987654321";
const CRON_SECRET_E2E = "cron-ficticio-solo-para-pruebas";
const MF04_OVERDUE_TASK = "00000000-0000-4000-a966-000000000901";

let app: ChildProcess | null = null;
let ai: Server | null = null;
let cookies: Cookie[] = [];
let freeCookies: Cookie[] = [];

function localKeys() {
  const out = spawnSync("npx", ["supabase", "status", "--output", "json"], { encoding: "utf8" }).stdout;
  const json = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
  return { anon: json.ANON_KEY as string, service: json.SERVICE_ROLE_KEY as string };
}

async function query(sql: string, params: unknown[] = []) {
  const pg = new PgClient({ connectionString: DB_URL });
  await pg.connect();
  try {
    return (await pg.query(sql, params)).rows;
  } finally {
    await pg.end();
  }
}

/** Gateway de IA simulado: siempre devuelve un mensaje a apoderados fijo. */
function startAiStub(): Promise<Server> {
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      const payload = JSON.parse(body) as { model: string };
      const content = {
        subject: "Apoyo para Lucas en Matemática",
        body:
          "Estimada familia de Lucas:\n\nJunto con saludar, les escribo porque hemos notado que Lucas ha faltado a las últimas evaluaciones y sus notas han bajado. Quisiera coordinar un apoyo para que pueda ponerse al día.\n\nUn cordial saludo,\nProfesora",
        call_to_action: "Por favor, confirmar recepción y un horario para conversar.",
      };
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          model: payload.model,
          choices: [{ message: { role: "assistant", content: JSON.stringify(content) } }],
          usage: { prompt_tokens: 300, completion_tokens: 150, total_tokens: 450 },
        })
      );
    });
  });
  return new Promise((resolve) => server.listen(AI_PORT, "127.0.0.1", () => resolve(server)));
}

async function teacherPage(browser: Browser, sessionCookies: Cookie[] = cookies) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addCookies(sessionCookies);
  // WhatsApp no se contacta de verdad: se responde una página simulada y se anota la URL abierta.
  const opened: string[] = [];
  await context.route("**/wa.me/**", (route) => {
    opened.push(route.request().url());
    return route.fulfill({ status: 200, contentType: "text/html", body: "<h1>WhatsApp (simulado)</h1>" });
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.url().startsWith(BASE) && r.status() >= 500) errors.push(`${r.status()} ${new URL(r.url()).pathname}`);
  });
  return { page, context, opened, errors, close: () => context.close() };
}

/** Abre una pantalla y espera a que la red se aquiete, pero sin fallar si no ocurre: cada prueba comprueba su contenido.
 *  Si hay solicitudes sin terminar, las registra para poder diagnosticarlas. */
const seguimiento = new WeakMap<Page, Set<string>>();
async function abrir(page: Page, url: string) {
  let pendientes = seguimiento.get(page);
  if (!pendientes) {
    const set = new Set<string>();
    pendientes = set;
    seguimiento.set(page, set);
    page.on("request", (r) => set.add(r.url()));
    page.on("requestfinished", (r) => set.delete(r.url()));
    page.on("requestfailed", (r) => set.delete(r.url()));
  }
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {
    console.log(`[diagnóstico] sin red en reposo en ${url.replace(BASE, "")}; pendientes:`, [...pendientes!].map((u) => u.replace(BASE, "")).join(", "));
  });
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

test.describe.configure({ mode: "serial" });
if (process.env.PLAYWRIGHT_CHROMIUM_PATH) test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } });

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000);
  const keys = localKeys();
  const admin = createClient(API_URL, keys.service, { auth: { persistSession: false } });

  const previa = await query("SELECT 1 FROM auth.users WHERE id = $1", [TEACHER]);
  if (previa.length > 0) throw new Error("Quedan datos de una corrida anterior: ejecuta `supabase db reset --local --no-seed`.");
  const created = await admin.auth.admin.createUser({ id: TEACHER, email: EMAIL, password: PASSWORD, email_confirm: true });
  if (created.error) throw created.error;
  await seedCanonicalLegal(DB_URL, [TEACHER]);
  await query(
    "INSERT INTO public.user_entitlements (user_id, plan_key, status, is_admin_override) VALUES ($1, 'profea_plus', 'active', false) ON CONFLICT (user_id) DO NOTHING",
    [TEACHER]
  );
  await query("INSERT INTO public.courses (id, user_id, name, level) VALUES ($1, $2, 'Matemática 4° Básico (ficticio)', '4° Básico')", [COURSE, TEACHER]);
  await query(
    `INSERT INTO public.students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status)
     VALUES ($1, $2, $3, 'Lucas', 'Ficticio', 'Marta Ficticia', $4, 'madre', 'GRANTED'),
            ($5, $2, $3, 'Camila', 'Inventada', 'Juan Inventado', '56912345678', 'padre', 'GRANTED')`,
    [LUCAS, TEACHER, COURSE, GUARDIAN_PHONE, CAMILA]
  );
  await query(
    "INSERT INTO public.evaluations (id, user_id, course_id, title, status) VALUES ($1, $3, $4, 'Evaluación 1 (ficticia)', 'closed'), ($2, $3, $4, 'Evaluación 2 (ficticia)', 'closed')",
    [EVAL_1, EVAL_2, TEACHER, COURSE]
  );
  // Lucas: ausente en ambas evaluaciones y con notas insuficientes -> dos factores adversos.
  // Camila: presente y con promedio suficiente -> un solo factor como máximo, no debe generar alerta.
  const es = [
    ["00000000-0000-4000-a966-000000000501", EVAL_1, LUCAS, "absent", "missing", 3.2],
    ["00000000-0000-4000-a966-000000000502", EVAL_2, LUCAS, "absent", "missing", 3.0],
    ["00000000-0000-4000-a966-000000000503", EVAL_1, CAMILA, "present", "submitted", 3.5],
    ["00000000-0000-4000-a966-000000000504", EVAL_2, CAMILA, "present", "submitted", 6.0],
  ] as const;
  for (const [id, evalId, studentId, attendance, submission, grade] of es) {
    await query(
      "INSERT INTO public.evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status) VALUES ($1, $2, $3, $4, $5, $6, $7)",
      [id, TEACHER, evalId, COURSE, studentId, attendance, submission]
    );
    await query(
      "INSERT INTO public.gradebook_entries (user_id, course_id, evaluation_id, evaluation_student_id, student_id, grade_numeric, status) VALUES ($1, $2, $3, $4, $5, $6, 'published')",
      [TEACHER, COURSE, evalId, id, studentId, grade]
    );
  }

  // Docente del plan Gratis (sin fila en user_entitlements): hoy ya gastó el cupo de IA
  // estándar (5) y básica (20), así que la siguiente generación debe avisar el límite.
  const freeCreated = await admin.auth.admin.createUser({ id: FREE_TEACHER, email: FREE_EMAIL, password: PASSWORD, email_confirm: true });
  if (freeCreated.error) throw freeCreated.error;
  await seedCanonicalLegal(DB_URL, [FREE_TEACHER]);
  const usage: Array<[string, number]> = [["standard", 5], ["basic", 20]];
  for (const [tier, count] of usage) {
    for (let i = 0; i < count; i++) {
      await query(
        `INSERT INTO public.ai_usage_events (user_id, idempotency_key, operation, task_class, model_tier, requested_tier, applied_tier, task_weight, was_degraded, was_blocked, status, metadata)
         VALUES ($1, $2, 'seed_usage', 'standard_generation', $3, $3, $3, 1, false, false, 'consumed', '{}'::jsonb)`,
        [FREE_TEACHER, `seed-${tier}-${i}-gratis-e2e`, tier]
      );
    }
  }

  ai = await startAiStub();

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: API_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: keys.anon,
    SUPABASE_SERVICE_ROLE_KEY: keys.service,
    DATABASE_URL: DB_URL,
    VERCEL_AI_GATEWAY_BASE_URL: `http://127.0.0.1:${AI_PORT}/v1/chat/completions`,
    AI_GATEWAY_API_KEY: "clave-simulada-sin-valor",
    GEMINI_API_KEY: "",
    NEXT_TELEMETRY_DISABLED: "1",
    // Valor ficticio solo para esta prueba: permite llamar a la tarea programada de automatizaciones (MF04).
    CRON_SECRET: CRON_SECRET_E2E,
    NODE_ENV: "production",
  };
  const build = spawnSync("npm", ["run", "build"], { env, stdio: "pipe", maxBuffer: 64 * 1024 * 1024 });
  if (build.status !== 0) throw new Error(`build: ${build.stderr?.toString().slice(-2000)}`);
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "127.0.0.1"], { env, stdio: "inherit" });
  await expect.poll(async () => fetch(`${BASE}/login`).then((r) => r.status).catch(() => 0), { timeout: 60_000 }).toBe(200);

  const page = await browser.newPage();
  await abrir(page, `${BASE}/login`);
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL("**/app**");
  cookies = await page.context().cookies();
  await page.close();

  const freePage = await browser.newPage();
  await freePage.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await freePage.fill('input[type="email"]', FREE_EMAIL);
  await freePage.fill('input[type="password"]', PASSWORD);
  await freePage.click('button[type="submit"]');
  await freePage.waitForURL("**/app**");
  freeCookies = await freePage.context().cookies();
  await freePage.close();
});

test.afterAll(async () => {
  app?.kill("SIGKILL");
  ai?.close();
});

test("alertas: detectar con dos factores, explicar y crear el pendiente", async ({ browser }) => {
  const { page, errors, close } = await teacherPage(browser);
  await abrir(page, `${BASE}/app/alertas`);
  await expect(page.getByRole("heading", { name: /Alertas y Acompañamiento/ })).toBeVisible();
  await shot(page, "a1-alertas-vacio");

  await page.getByTestId("btn-run-early-warning").click();
  await expect(page.getByText(/Evaluación completada: 2 estudiantes analizados/)).toBeVisible({ timeout: 30_000 });

  // Solo Lucas (notas, asistencia y entregas pendientes) genera alerta; Camila no.
  const rows = await query("SELECT id, student_id, alert_type, status FROM public.alerts WHERE user_id = $1", [TEACHER]);
  expect(rows).toHaveLength(1);
  expect(rows[0].student_id).toBe(LUCAS);
  expect(rows[0].alert_type).toBe("multi_factor_risk");

  const card = page.getByTestId(`alert-card-${rows[0].id}`);
  await expect(card).toBeVisible();
  await expect(card).toContainText("Lucas");
  const factors = page.getByTestId(`alert-factors-${rows[0].id}`);
  await expect(factors).toContainText(/Factores observables detectados \(3\)/);
  await expect(factors).toContainText("Rendimiento académico");
  await expect(factors).toContainText("2 inasistencia(s) registrada(s)");
  await expect(factors).toContainText("Entregas y tareas");
  await expect(page.getByText("Camila")).toHaveCount(0);
  await shot(page, "a2-alerta-lucas-con-factores");

  await page.getByRole("button", { name: /Generar pendientes desde alertas/ }).click();
  await expect.poll(async () => (await query("SELECT 1 FROM public.teacher_tasks WHERE user_id = $1", [TEACHER])).length, { timeout: 30_000 }).toBeGreaterThan(0);
  await abrir(page, `${BASE}/app/pendientes`);
  await expect(page.getByText(/Lucas/).first()).toBeVisible();
  await shot(page, "a3-pendiente-creado-desde-alerta");

  expect(errors).toEqual([]);
  await close();
});

test("alertas: preparar comunicación, redactar, guardar y abrir WhatsApp con consentimiento", async ({ browser }) => {
  const { page, opened, errors, close } = await teacherPage(browser);
  await abrir(page, `${BASE}/app/alertas`);
  await page.getByRole("link", { name: /Preparar comunicación/ }).click();
  await page.waitForURL(/\/app\/comunicaciones\?/);
  await expect(page.getByRole("heading", { name: /Mensajes a apoderados/ })).toBeVisible();

  // Llega con curso y alumno elegidos desde la alerta.
  await expect(page.locator("#msg-course")).toHaveValue(COURSE);
  await expect(page.locator("#msg-student")).toHaveValue(LUCAS);
  await shot(page, "m1-comunicacion-desde-alerta-paso-1");
  await page.getByRole("button", { name: "Siguiente" }).click();

  await expect(page.getByText(/Alumno:.*Lucas/)).toBeVisible();
  await page.getByPlaceholder(/Ej:/).fill("Ha faltado a las dos últimas evaluaciones y sus notas bajaron.");
  await shot(page, "m2-comunicacion-paso-2");
  await page.getByRole("button", { name: "Generar Mensaje" }).click();

  // La IA entrega un borrador que el docente puede editar antes de usarlo.
  await expect(page.getByText("Mensaje Generado", { exact: true }).first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("textarea").first()).toHaveValue(/Estimada familia de Lucas/);
  await shot(page, "m3-mensaje-borrador-editable");

  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Mensaje guardado en tu historial.")).toBeVisible();
  const saved = await query("SELECT student_id, draft_status FROM public.messages WHERE user_id = $1", [TEACHER]);
  expect(saved).toHaveLength(1);
  expect(saved[0].student_id).toBe(LUCAS);

  // WhatsApp: diálogo de confirmación con destinatario, teléfono y consentimiento; el docente envía.
  await page.getByRole("button", { name: /Abrir en WhatsApp/ }).click();
  await expect(page.getByText("Confirmar Envío por WhatsApp")).toBeVisible();
  await expect(page.getByText("Canal autorizado y consentimiento registrado")).toBeVisible();
  await expect(page.getByText(/Marta Ficticia/)).toBeVisible();
  await shot(page, "m4-whatsapp-confirmacion");
  const popup = page.context().waitForEvent("page");
  await page.getByRole("button", { name: /Continuar a WhatsApp/ }).click();
  await popup;
  await expect.poll(() => opened.length).toBeGreaterThan(0);
  expect(opened[0]).toMatch(new RegExp(`^https://wa\\.me/${GUARDIAN_PHONE}\\?text=`));
  expect(decodeURIComponent(opened[0])).toContain("Estimada familia de Lucas");
  await page.bringToFront();
  // El docente debe ver una confirmación de éxito, no un aviso de ventana bloqueada.
  const aviso = page.getByText(/WhatsApp abierto\. Recuerda presionar Enviar|bloqueó la ventana emergente/);
  await expect(aviso.first()).toBeVisible();
  await expect(page.getByText("WhatsApp abierto. Recuerda presionar Enviar en la app.")).toBeVisible();
  await shot(page, "m5-whatsapp-abierto");

  await abrir(page, `${BASE}/app/comunicaciones`);
  await expect(page.getByText("Historial de Mensajes")).toBeVisible();
  await shot(page, "m6-historial-de-mensajes");

  expect(errors).toEqual([]);
  await close();
});

test("pendiente de contacto: redactar la comunicación al apoderado como borrador para revisar", async ({ browser }) => {
  const { page, errors, close } = await teacherPage(browser);
  await abrir(page, `${BASE}/app/pendientes`);
  await expect(page.getByText("Coordinar acompañamiento pedagógico")).toBeVisible();
  await shot(page, "t1-pendiente-antes-de-redactar");
  await page.getByRole("button", { name: /Redactar comunicación/ }).first().click();
  await expect(page.getByText("Comunicación generada como borrador. Revísala en Comunicaciones.")).toBeVisible({ timeout: 60_000 });

  // El mensaje queda como borrador ligado a la tarea; nada se envía solo.
  const m = await query("SELECT student_id, draft_status, source_type FROM public.messages WHERE user_id = $1 AND source_type = 'task'", [TEACHER]);
  expect(m).toHaveLength(1);
  expect(m[0].draft_status).toBe("draft");
  expect(m[0].student_id).toBe(LUCAS);

  await abrir(page, `${BASE}/app/comunicaciones`);
  await expect(page.getByText("Origen: Pendiente")).toBeVisible();
  await expect(page.getByText("Borrador", { exact: true }).first()).toBeVisible();
  await shot(page, "t2-comunicacion-desde-pendiente-borrador");

  // Repetir el clic no duplica el borrador: avisa que ya existe.
  await abrir(page, `${BASE}/app/pendientes`);
  await page.getByRole("button", { name: /Redactar comunicación/ }).first().click();
  await expect(page.getByText("Ya existe un borrador para esta tarea. Revísalo en Comunicaciones.")).toBeVisible({ timeout: 30_000 });
  const again = await query("SELECT count(*)::int AS n FROM public.messages WHERE user_id = $1 AND source_type = 'task'", [TEACHER]);
  expect(again[0].n).toBe(1);
  await shot(page, "t3-repetir-clic-ya-existe-borrador");

  expect(errors).toEqual([]);
  await close();
});

test("seguimiento de entregas (MF04): se ve, se simula, se activa y se pausa (piloto conectado)", async ({ browser }) => {
  const { page, errors, close } = await teacherPage(browser);
  await abrir(page, `${BASE}/app/automatizaciones`);
  const card = page.getByTestId("template-card-MF04");
  await expect(card).toBeVisible();
  // 30-12 (Owner): MF04 es el piloto conectado: ya no dice "aún no se ejecuta sola" y se puede activar.
  await expect(card.getByText("Aún no se ejecuta sola")).toHaveCount(0);
  await expect(card.getByTestId("badge-active-status")).toHaveCount(0);
  await page.getByTestId("btn-configure-MF04").click();

  const modal = page.getByTestId("config-modal-root");
  await expect(modal).toBeVisible();
  await expect(modal.getByText("Seguimiento de entregas")).toBeVisible();
  await expect(modal.getByText(/Cómo funciona este flujo/)).toBeVisible();
  await expect(page.getByTestId("blocked-notice")).toHaveCount(0);
  await expect(page.getByTestId("btn-activate-automation")).toBeEnabled();
  await expect(page.getByTestId("btn-save-paused")).toBeVisible();
  const medida = await modal.evaluate((el) => ({ ancho: el.getBoundingClientRect().width, corta: el.scrollWidth > el.clientWidth + 1 }));
  expect(medida.ancho).toBeGreaterThan(600);
  expect(medida.corta).toBe(false);
  await shot(page, "f1-seguimiento-entregas-activable");

  await page.getByTestId("modal-tab-preview").click();
  await expect(page.getByText("Simulación en Modo Seguro Verificada")).toBeVisible();
  await expect(page.getByText(/sin enviar mensajes reales/)).toBeVisible();
  await expect(page.getByText(/Paso 1:/)).toBeVisible();
  await expect(page.getByText(/Garantías de Seguridad PROFE A\+/)).toBeVisible();
  await shot(page, "f2-seguimiento-entregas-simulacion-segura");

  // Activar: queda una definición ENABLED del docente.
  await page.getByTestId("modal-tab-config").click();
  await page.getByTestId("btn-activate-automation").click();
  await expect(page.getByText(/activada con éxito/)).toBeVisible({ timeout: 20_000 });
  const activas = await query("SELECT count(*)::int AS n FROM public.automation_definitions WHERE teacher_id = $1 AND status = 'ENABLED'", [TEACHER]);
  expect(activas[0].n).toBe(1);

  // Primer ciclo real (como lo haría la tarea programada): una entrega vencida hace 3 días, con curso y alumno.
  await query(
    `INSERT INTO public.teacher_tasks (id, user_id, course_id, student_id, task_type, status, title, due_date, dedupe_key)
     VALUES ($1, $2, $3, $4, 'manual', 'open', 'Entregar guía de fracciones (prueba MF04)', CURRENT_DATE - 3, 'e2e-mf04-vencida')`,
    [MF04_OVERDUE_TASK, TEACHER, COURSE, LUCAS]
  );
  const ciclo = await fetch(`${BASE}/api/cron/automatizaciones`, { headers: { authorization: `Bearer ${CRON_SECRET_E2E}` } });
  expect(ciclo.status).toBe(200);
  await expect
    .poll(async () => (await query("SELECT 1 FROM public.messages WHERE user_id = $1 AND teacher_task_id = $2", [TEACHER, MF04_OVERDUE_TASK])).length, { timeout: 30_000 })
    .toBe(1);
  // Solo un borrador para revisar: nada se envía ni se aprueba solo.
  const borrador = await query("SELECT draft_status, approved_at, source_type, student_id FROM public.messages WHERE user_id = $1 AND teacher_task_id = $2", [TEACHER, MF04_OVERDUE_TASK]);
  expect(borrador[0].draft_status).toBe("draft");
  expect(borrador[0].approved_at).toBeNull();
  expect(borrador[0].student_id).toBe(LUCAS);
  // El pendiente de seguimiento queda con el curso y el alumno de la entrega vencida.
  const seguimiento = await query("SELECT course_id, student_id FROM public.teacher_tasks WHERE user_id = $1 AND title = 'Seguimiento de entrega pendiente'", [TEACHER]);
  expect(seguimiento.length).toBeGreaterThanOrEqual(1);
  expect(seguimiento.filter((t) => t.course_id === COURSE && t.student_id === LUCAS).length).toBe(seguimiento.length);

  // Lo que ve la docente: el pendiente con su alumno y el borrador en Comunicaciones.
  await abrir(page, `${BASE}/app/pendientes`);
  await expect(page.getByText("Seguimiento de entrega pendiente")).toBeVisible();
  await expect(page.locator("div").filter({ hasText: "Seguimiento de entrega pendiente" }).filter({ hasText: /Lucas/ }).last()).toBeVisible();
  await shot(page, "f4-seguimiento-entregas-pendiente-con-alumno");
  await abrir(page, `${BASE}/app/comunicaciones`);
  await expect(page.getByText("Origen: Pendiente").first()).toBeVisible();
  await expect(page.getByText("Borrador", { exact: true }).first()).toBeVisible();
  await shot(page, "f5-seguimiento-entregas-borrador-en-comunicaciones");
  // Dejar todo como estaba para las pruebas siguientes.
  await query("DELETE FROM public.messages WHERE user_id = $1 AND teacher_task_id = $2", [TEACHER, MF04_OVERDUE_TASK]);
  await query("DELETE FROM public.teacher_tasks WHERE user_id = $1 AND id = $2 OR (user_id = $1 AND title = 'Seguimiento de entrega pendiente')", [TEACHER, MF04_OVERDUE_TASK]);
  await abrir(page, `${BASE}/app/automatizaciones`);

  // Pausar desde "Mis Flujos" y dejar todo como estaba para las pruebas siguientes.
  await page.getByTestId("tab-active").click();
  const pausar = page.locator('[data-testid^="btn-pause-"]');
  await expect(pausar).toHaveCount(1);
  await shot(page, "f3-seguimiento-entregas-activa");
  await pausar.click();
  await expect(page.locator('[data-testid^="btn-resume-"]')).toHaveCount(1, { timeout: 20_000 });
  const tras = await query("SELECT count(*)::int AS n FROM public.automation_definitions WHERE teacher_id = $1 AND status = 'ENABLED'", [TEACHER]);
  expect(tras[0].n).toBe(0);

  expect(errors).toEqual([]);
  await close();
});

for (const [id, nombre, paso] of [
  ["MF01", "Preparación de prueba", /Paso 1:/],
  ["MF02", "Semana lista", /Paso 1:/],
  ["MF08", "Informe de fin de unidad", /Paso 1:/],
] as const) {
  test(`flujo ${id} (${nombre}): se puede ver la secuencia en modo seguro y no se puede activar todavía`, async ({ browser }) => {
    const { page, errors, close } = await teacherPage(browser);
    await abrir(page, `${BASE}/app/automatizaciones`);
    const card = page.getByTestId(`template-card-${id}`);
    await expect(card).toBeVisible();
    await expect(card.getByText(/Próximamente/).first()).toBeVisible();
    await page.getByTestId(`btn-configure-${id}`).click();

    const modal = page.getByTestId("config-modal-root");
    await expect(modal).toBeVisible();
    // Aviso claro de que aún no se activa, sin botón de activación.
    await expect(page.getByTestId("blocked-notice")).toBeVisible();
    await expect(page.getByTestId("blocked-notice")).toContainText(/Aún no se ejecuta sola|Flujo disponible próximamente/);
    await expect(page.getByTestId("btn-activate-automation")).toBeDisabled();
    await expect(page.getByTestId("btn-save-paused")).toHaveCount(0);
    const medida = await modal.evaluate((el) => ({ ancho: el.getBoundingClientRect().width, corta: el.scrollWidth > el.clientWidth + 1 }));
    expect(medida.ancho).toBeGreaterThan(600);
    expect(medida.corta).toBe(false);
    await shot(page, `g-${id}-1-como-funciona`);

    await page.getByTestId("modal-tab-preview").click();
    await expect(page.getByText("Simulación en Modo Seguro Verificada")).toBeVisible();
    await expect(page.getByText(paso).first()).toBeVisible();
    await expect(page.getByText(/Garantías de Seguridad PROFE A\+/)).toBeVisible();
    await shot(page, `g-${id}-2-simulacion-segura`);

    expect(errors).toEqual([]);
    await close();
  });
}

test("continuidad pedagógica por inasistencia (MF06): se ve y se simula, y avisa que aún no se ejecuta sola", async ({ browser }) => {
  const { page, errors, close } = await teacherPage(browser);
  await abrir(page, `${BASE}/app/automatizaciones`);
  const card = page.getByTestId("template-card-MF06");
  await expect(card).toBeVisible();
  await expect(card).toContainText("Continuidad pedagógica");
  await expect(card).toContainText("Aún no se ejecuta sola: puedes ver cómo funciona y simularla");
  await page.getByTestId("btn-configure-MF06").click();

  const modal = page.getByTestId("config-modal-root");
  await expect(modal).toBeVisible();
  await expect(page.getByTestId("blocked-notice")).toContainText("Aún no se ejecuta sola");
  await expect(page.getByTestId("btn-activate-automation")).toBeDisabled();
  await expect(page.getByTestId("btn-save-paused")).toHaveCount(0);
  const medida = await modal.evaluate((el) => ({ ancho: el.getBoundingClientRect().width, corta: el.scrollWidth > el.clientWidth + 1 }));
  expect(medida.ancho).toBeGreaterThan(600);
  expect(medida.corta).toBe(false);
  await shot(page, "g-MF06-1-como-funciona");

  await page.getByTestId("modal-tab-preview").click();
  await expect(page.getByText("Simulación en Modo Seguro Verificada")).toBeVisible();
  await expect(page.getByText(/sin enviar mensajes reales/)).toBeVisible();
  await expect(page.getByText(/Paso 1:/).first()).toBeVisible();
  await shot(page, "g-MF06-2-simulacion-segura");

  // Nada queda activo ni se envía nada.
  const activas = await query("SELECT count(*)::int AS n FROM public.automation_definitions WHERE teacher_id = $1 AND status = 'ENABLED'", [TEACHER]);
  expect(activas[0].n).toBe(0);

  expect(errors).toEqual([]);
  await close();
});

test("apoyo a estudiantes: evidencia de Lucas, detectar apoyo sugerido y marcarlo revisado", async ({ browser }) => {
  const { page, errors, close } = await teacherPage(browser);
  await abrir(page, `${BASE}/app/reforzamiento`);
  await expect(page.getByRole("heading", { name: /Apoyo a estudiantes/ })).toBeVisible();

  // La evidencia reúne lo que ya se vio en Alertas y Pendientes, más las notas bajas.
  await expect(page.getByText("Evidencia disponible")).toBeVisible();
  await expect(page.getByText(/Alertas abiertas \(1\)/)).toBeVisible();
  await expect(page.getByText(/3 notas bajas/)).toBeVisible();
  await shot(page, "r1-apoyo-evidencia");

  await page.getByRole("button", { name: /Detectar apoyos sugeridos/ }).click();
  await expect(page.getByText(/Se detectaron \d+ sugerencia\(s\) nueva\(s\)/)).toBeVisible({ timeout: 30_000 });
  const sugerencias = await query("SELECT id, title, status FROM public.reinforcement_suggestions WHERE user_id = $1", [TEACHER]);
  expect(sugerencias.length).toBeGreaterThan(0);
  expect(sugerencias[0].status).toBe("draft");
  await expect(page.getByText(/Mis sugerencias/)).toBeVisible();
  await expect(page.getByText(sugerencias[0].title).first()).toBeVisible();
  await shot(page, "r2-apoyo-sugerencia-borrador");

  // El docente revisa antes de usarla: el estado cambia a revisado.
  await page.getByRole("button", { name: /Marcar revisado/ }).first().click();
  await expect(page.getByText(/Estado actualizado a "Revisado"/)).toBeVisible();
  await expect.poll(async () => (await query("SELECT status FROM public.reinforcement_suggestions WHERE id = $1", [sugerencias[0].id]))[0].status).toBe("reviewed");
  await shot(page, "r3-apoyo-sugerencia-revisada");

  // Cierre del acompañamiento: con el apoyo ya revisado, el docente completa el pendiente.
  await abrir(page, `${BASE}/app/pendientes`);
  await page.getByRole("button", { name: /Completar/ }).first().click();
  await expect(page.getByText(/Tarea marcada como/)).toBeVisible();
  await expect.poll(async () => (await query("SELECT status FROM public.teacher_tasks WHERE user_id = $1", [TEACHER]))[0].status).toBe("done");
  await shot(page, "r4-pendiente-completado");

  expect(errors).toEqual([]);
  await close();
});

test("plan Gratis sin cupo de IA: el profesor ve un aviso claro, sin error técnico", async ({ browser }) => {
  const { page, errors, close } = await teacherPage(browser, freeCookies);
  await abrir(page, `${BASE}/app/recursos`);
  await page.getByRole("button", { name: /Generar recurso con IA/ }).first().click();
  await page.fill("#res-subject", "Lenguaje y Comunicación");
  await shot(page, "l1-recurso-formulario-plan-gratis");
  await page.getByRole("button", { name: /^Generar recurso$/ }).click();

  // Aviso amable del límite (antes se veía "Minified React error #441").
  await expect(page.getByText(/Alcanzaste el límite temporal de IA avanzada/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Puedes seguir trabajando con funciones simples/)).toBeVisible();
  await shot(page, "l2-recurso-limite-plan-gratis");

  const generados = await query("SELECT 1 FROM public.teaching_resources WHERE user_id = $1", [FREE_TEACHER]);
  expect(generados).toHaveLength(0);
  expect(errors.filter((e) => !e.startsWith("Minified React error"))).toEqual([]);
  expect(errors.filter((e) => e.startsWith("Minified React error"))).toEqual([]);
  await close();
});
