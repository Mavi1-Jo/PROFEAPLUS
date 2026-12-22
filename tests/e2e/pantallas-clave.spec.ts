/**
 * PROFEA-965: pantallas clave recorridas como un docente, con capturas.
 *
 * Corre SOLO contra Supabase LOCAL, con una cuenta y datos ficticios que se borran y
 * vuelven a sembrar en cada corrida. La IA es un Gateway simulado en 127.0.0.1: no
 * gasta creditos ni prueba la calidad de las respuestas.
 *
 *   supabase start && supabase db reset --local --no-seed
 *   npx playwright test tests/e2e/pantallas-clave.spec.ts --trace off
 */
import { test, expect, type Browser, type Cookie, type Page } from "@playwright/test";
import { spawn, spawnSync, type ChildProcess } from "child_process";
import { createServer, type Server } from "http";
import { createClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import { seedCanonicalLegal } from "./helpers/seed-legal";

const PORT = 3965;
const AI_PORT = 3966;
const BASE = `http://127.0.0.1:${PORT}`;
const API_URL = "http://127.0.0.1:54321";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const SHOTS = process.env.SHOTS_DIR || "test-results/pantallas";

const TEACHER = "00000000-0000-4000-a965-000000000001";
const COURSE = "00000000-0000-4000-a965-000000000101";
const RUBRIC = "00000000-0000-4000-a965-000000000201";
const EMAIL = "docente_pantallas_e2e@profea.local";
const PASSWORD = "Password123!";

const TITLE = "Prueba 1: comprensión lectora (ficticia)";
const OBJECTIVE = "Identificar la idea principal de un texto breve y justificarla con una cita.";
const ANSWER = "La idea principal es que cuidar el agua es tarea de todos, porque el texto dice que cada gota cuenta.";

type AiCall = { model: string; kind: "correccion" | "revision" };
const aiCalls: AiCall[] = [];

let app: ChildProcess | null = null;
let ai: Server | null = null;
let cookies: Cookie[] = [];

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

/** Gateway de IA simulado: respuestas fijas para que cada corrida parta igual. */
function startAiStub(): Promise<Server> {
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      const payload = JSON.parse(body) as { model: string; messages: Array<{ content: unknown }> };
      const isReview = JSON.stringify(payload.messages).includes("Profesor Jefe Revisor");
      aiCalls.push({ model: payload.model, kind: isReview ? "revision" : "correccion" });
      const content = isReview
        ? { status: "BIEN", feedback: "Coherente con la rúbrica." }
        : {
            suggested_grade: "5.5",
            justification: "Respuesta simulada: identifica la idea principal y la apoya con una cita.",
            strengths: ["Identifica la idea principal", "Usa una cita del texto"],
            improvements: ["Explicar la relación entre la cita y la idea", "Revisar la puntuación"],
            feedback_for_student: "Buen trabajo: encontraste la idea principal. Ahora explica por qué tu cita la demuestra.",
          };
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          model: payload.model,
          choices: [{ message: { role: "assistant", content: JSON.stringify(content) } }],
          usage: { prompt_tokens: 600, completion_tokens: 200, total_tokens: 800 },
        })
      );
    });
  });
  return new Promise((resolve) => server.listen(AI_PORT, "127.0.0.1", () => resolve(server)));
}

/** Pagina con la sesion del docente; anota errores de navegador y del servidor. */
async function teacherPage(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addCookies(cookies);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.url().startsWith(BASE) && r.status() >= 500) errors.push(`${r.status()} ${new URL(r.url()).pathname}`);
  });
  return { page, errors, close: () => context.close() };
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

test.describe.configure({ mode: "serial" });
// Para usar un Chromium ya instalado en vez del que descarga Playwright.
if (process.env.PLAYWRIGHT_CHROMIUM_PATH) test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } });

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000);
  const keys = localKeys();
  const admin = createClient(API_URL, keys.service, { auth: { persistSession: false } });

  // Mismo punto de partida en cada corrida: exige una base recien reiniciada,
  // porque una nota aprobada no se puede borrar.
  const previa = await query("SELECT 1 FROM auth.users WHERE id = $1", [TEACHER]);
  if (previa.length > 0) throw new Error("Quedan datos de una corrida anterior: ejecuta `supabase db reset --local --no-seed`.");
  const created = await admin.auth.admin.createUser({ id: TEACHER, email: EMAIL, password: PASSWORD, email_confirm: true });
  if (created.error) throw created.error;
  await seedCanonicalLegal(DB_URL, [TEACHER]);
  await query(
    "INSERT INTO public.user_entitlements (user_id, plan_key, status, is_admin_override) VALUES ($1, 'profea_plus', 'active', false) ON CONFLICT (user_id) DO NOTHING",
    [TEACHER]
  );
  await query("INSERT INTO public.courses (id, user_id, name, level) VALUES ($1, $2, 'Lenguaje 6° Básico (ficticio)', '6° Básico')", [COURSE, TEACHER]);
  await query(
    "INSERT INTO public.students (user_id, course_id, first_name, last_name) VALUES ($1, $2, 'Ana', 'Ficticia'), ($1, $2, 'Bruno', 'Inventado')",
    [TEACHER, COURSE]
  );
  const criteria = [
    { name: "Idea principal", description: "Identifica la idea central del texto", maxPoints: 4 },
    { name: "Uso de citas", description: "Apoya su respuesta con el texto", maxPoints: 3 },
  ];
  await query(
    "INSERT INTO public.teacher_rubrics (id, user_id, title, criteria, total_score, status) VALUES ($1, $2, 'Comprensión lectora (ficticia)', $3, 7, 'draft')",
    [RUBRIC, TEACHER, JSON.stringify(criteria)]
  );
  // La base exige que una rúbrica nazca como borrador.
  await query("UPDATE public.teacher_rubrics SET status = 'active' WHERE id = $1", [RUBRIC]);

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
    NODE_ENV: "production",
  };
  const build = spawnSync("npm", ["run", "build"], { env, stdio: "pipe", maxBuffer: 64 * 1024 * 1024 });
  if (build.status !== 0) throw new Error(`build: ${build.stderr?.toString().slice(-2000)}`);
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "127.0.0.1"], { env, stdio: "inherit" });
  await expect.poll(async () => fetch(`${BASE}/login`).then((r) => r.status).catch(() => 0), { timeout: 60_000 }).toBe(200);

  const page = await browser.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL("**/app**");
  cookies = await page.context().cookies();
  await page.close();
});

test.afterAll(async () => {
  app?.kill("SIGKILL");
  ai?.close();
});

test("crear una evaluación con el objetivo escrito por el docente", async ({ browser }) => {
  const { page, errors, close } = await teacherPage(browser);
  await page.goto(`${BASE}/app/evaluaciones`, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Crear evaluaciones" })).toBeVisible();

  await page.locator("#ev-course").click();
  await page.getByRole("option", { name: /Lenguaje 6° Básico/ }).click();
  await page.fill("#ev-title", TITLE);
  await page.fill("#ev-subject", "Lenguaje y Comunicación");
  await page.getByTestId("oa-final-textarea").fill(OBJECTIVE);
  await shot(page, "1-crear-evaluacion-formulario");
  await page.getByRole("button", { name: "Crear evaluación con la nómina del curso" }).click();

  await expect(page.getByText("Evaluación creada con 2 estudiantes en la nómina del curso")).toBeVisible();
  await page.getByRole("link", { name: new RegExp("Prueba 1: comprensión lectora") }).click();
  await expect(page.getByText(OBJECTIVE)).toBeVisible();
  await expect(page.getByText("Ficticia, Ana").or(page.getByText("Ana Ficticia")).first()).toBeVisible();
  await shot(page, "2-crear-evaluacion-detalle");

  const rows = await query("SELECT objective_text FROM public.evaluations WHERE user_id = $1", [TEACHER]);
  expect(rows).toHaveLength(1);
  expect(rows[0].objective_text).toBe(OBJECTIVE);
  expect(errors).toEqual([]);
  await close();
});

test("corregir con IA, aprobar el borrador y registrar la nota", async ({ browser }) => {
  const { page, errors, close } = await teacherPage(browser);
  await page.goto(`${BASE}/app/evaluar`, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Corregir" })).toBeVisible();

  await page.fill("#title", TITLE);
  await page.selectOption("#course", COURSE);
  await page.selectOption("#student", { label: "Ana Ficticia" });
  await page.selectOption("#rubric", RUBRIC);
  await page.selectOption("#eval", { label: `${TITLE} (Lenguaje 6° Básico (ficticio))` });
  await shot(page, "3-corregir-configuracion");
  await page.getByRole("button", { name: "Siguiente" }).click();

  await page.fill("#input-text", ANSWER);
  await shot(page, "4-corregir-respuesta");
  await page.getByRole("button", { name: "Evaluar con IA" }).click();

  await expect(page.getByText("Revisión del Profesor (Borrador)")).toBeVisible({ timeout: 60_000 });
  await shot(page, "5-corregir-borrador");
  await page.getByRole("button", { name: "Aprobar Borrador" }).click();

  await expect(page.getByText("Resultado de la Evaluación")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("#final-grade")).toHaveValue(/^5[.,]5$/);
  await shot(page, "6-corregir-resultado");
  await page.getByRole("button", { name: "Aprobar y registrar en el libro de notas" }).click();
  await expect(page.getByRole("button", { name: "Registrado en el libro de notas ✓" })).toBeVisible();
  await shot(page, "7-corregir-nota-registrada");

  const grades = await query(
    "SELECT g.grade_numeric FROM public.gradebook_entries g JOIN public.students s ON s.id = g.student_id WHERE g.user_id = $1 AND s.first_name = 'Ana'",
    [TEACHER]
  );
  expect(grades).toHaveLength(1);
  expect(Number(grades[0].grade_numeric)).toBe(5.5);

  // Cada llamada a la IA queda registrada con su costo (PROFEA-963).
  expect(aiCalls.map((c) => c.kind)).toEqual(["correccion", "revision", "correccion"]);
  const metrics = await query("SELECT estimated_cost_usd FROM public.ai_gateway_metrics WHERE user_id = $1 AND success", [TEACHER]);
  expect(metrics).toHaveLength(aiCalls.length);
  for (const row of metrics) expect(Number(row.estimated_cost_usd)).toBeGreaterThan(0);

  // Lo que ve el profesor despues: la nota en el libro de notas de la evaluacion.
  const [{ id }] = await query("SELECT id FROM public.evaluations WHERE user_id = $1", [TEACHER]);
  await page.goto(`${BASE}/app/evaluaciones/${id}`, { waitUntil: "networkidle" });
  const fila = page.getByRole("row").filter({ hasText: "Ficticia" }).last();
  await expect.poll(() => fila.locator("input").evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))).toContain("5.5");
  await shot(page, "8-evaluacion-con-nota");

  expect(errors).toEqual([]);
  await close();
});
