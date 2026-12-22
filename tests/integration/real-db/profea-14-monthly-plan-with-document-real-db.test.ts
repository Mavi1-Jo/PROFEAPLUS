/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-14 (REQ-003): createMonthlyPlanWithDocument con PostgreSQL local real y RLS.
 * Alcance: solo la creación del plan mensual con su documento base (las transiciones y la aprobación
 * semanal pertenecen a PROFEA-939). Solo Supabase local; datos sintéticos; sin IA ni red externa.
 */
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import { createMonthlyPlanWithDocument } from "@/app/actions/monthly-planning";

function getLocalSupabaseCredentials() {
  let apiUrl = "http://127.0.0.1:54321";
  let serviceRoleKey = "";
  let anonKey = "";
  try {
    const cmd = process.platform === "win32" ? "cmd.exe" : "npx";
    const args =
      process.platform === "win32"
        ? ["/c", "npx", "supabase", "status", "--output", "json"]
        : ["supabase", "status", "--output", "json"];
    const raw = execFileSync(cmd, args, { encoding: "utf8", shell: false });
    const jsonStart = raw.indexOf("{");
    const jsonEnd = raw.lastIndexOf("}");
    if (jsonStart !== -1 && jsonEnd !== -1) {
      const parsed = JSON.parse(raw.substring(jsonStart, jsonEnd + 1));
      apiUrl = parsed.API_URL || apiUrl;
      serviceRoleKey = parsed.SERVICE_ROLE_KEY || parsed.SECRET_KEY || "";
      anonKey = parsed.ANON_KEY || parsed.PUBLISHABLE_KEY || "";
    }
  } catch {
    // fallback below
  }
  const urlObj = new URL(apiUrl);
  if (urlObj.hostname !== "127.0.0.1" && urlObj.hostname !== "localhost") {
    throw new Error(`REMOTE_SUPABASE_FORBIDDEN: Target URL ${apiUrl} is not local.`);
  }
  if (!serviceRoleKey || !anonKey) {
    throw new Error("LOCAL_SUPABASE_CREDENTIALS_MISSING: Unable to resolve local Supabase keys via CLI.");
  }
  return { apiUrl, serviceRoleKey, anonKey };
}

let currentSupabaseClient: any;

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => currentSupabaseClient,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/ai-orchestration", () => ({ runAiOperation: vi.fn() }));
vi.mock("@/lib/ai-orchestration/run-ai-operation", () => ({ runAiOperation: vi.fn() }));
vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: vi.fn(async (params: { execute: () => Promise<unknown> }) => ({
    ok: true,
    result: await params.execute(),
    creditModeUsed: "standard",
  })),
}));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn(async () => undefined),
  isLegalAcceptanceRequiredError: vi.fn(() => false),
}));

describe("PROFEA-14 — creación de planificación mensual con documento (base real, RLS)", () => {
  let adminClient: ReturnType<typeof createSupabaseJsClient>;
  let teacherAId: string;
  let teacherBId: string;
  let clientA: any;
  let clientB: any;
  let courseA: string;

  beforeAll(async () => {
    const creds = getLocalSupabaseCredentials();
    adminClient = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const ts = Date.now();
    const pw = "TestPassword123!";
    const emailA = `plan14_a_${ts}@test.local`;
    const emailB = `plan14_b_${ts}@test.local`;
    const resA = await adminClient.auth.admin.createUser({ email: emailA, password: pw, email_confirm: true });
    const resB = await adminClient.auth.admin.createUser({ email: emailB, password: pw, email_confirm: true });
    teacherAId = resA.data.user!.id;
    teacherBId = resB.data.user!.id;
    const anonA = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });
    const { data: sA } = await anonA.auth.signInWithPassword({ email: emailA, password: pw });
    const anonB = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });
    const { data: sB } = await anonB.auth.signInWithPassword({ email: emailB, password: pw });
    clientA = createSupabaseJsClient(creds.apiUrl, creds.anonKey, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${sA.session?.access_token}` } },
    });
    clientB = createSupabaseJsClient(creds.apiUrl, creds.anonKey, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${sB.session?.access_token}` } },
    });
    clientA.auth.getUser = async () => ({ data: { user: { id: teacherAId } }, error: null });
    clientB.auth.getUser = async () => ({ data: { user: { id: teacherBId } }, error: null });
    const { data: course, error } = await (adminClient as any)
      .from("courses")
      .insert({ user_id: teacherAId, name: "Curso Plan 14" })
      .select("id")
      .single();
    if (error) throw new Error(`COURSE_FIXTURE_FAILED: ${error.message}`);
    courseA = course.id;
  });

  afterAll(async () => {
    for (const id of [teacherAId, teacherBId]) {
      if (adminClient && id) {
        await (adminClient as any).from("monthly_plan_documents").delete().eq("user_id", id);
        await (adminClient as any).from("monthly_plan_weeks").delete().eq("user_id", id);
        await (adminClient as any).from("monthly_plans").delete().eq("user_id", id);
        await (adminClient as any).from("courses").delete().eq("user_id", id);
        await adminClient.auth.admin.deleteUser(id);
      }
    }
  });

  const basePlan = { subject: "Historia", level: "7mo Básico", month_year: "2026-08", weeks_count: 4 } as const;

  it("crea el plan en borrador con su documento base, propiedad del docente", async () => {
    currentSupabaseClient = clientA;
    const res = await createMonthlyPlanWithDocument(
      { ...basePlan, course_id: courseA, general_objective: "Comprender la Antigüedad" },
      { document_name: "Programa de estudio", document_type: "programa", content_text: "Unidad 1: Antigüedad clásica" }
    );
    expect(res.ok).toBe(true);
    if (!res.ok || !res.data) return;
    const { data: plan } = await (adminClient as any).from("monthly_plans").select("*").eq("id", res.data.id).single();
    expect(plan).toMatchObject({ user_id: teacherAId, subject: "Historia", status: "draft", weeks_count: 4, course_id: courseA });
    const { data: docs } = await (adminClient as any).from("monthly_plan_documents").select("*").eq("plan_id", res.data.id);
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ user_id: teacherAId, document_name: "Programa de estudio" });
    // El otro docente no ve el plan
    const { data: seenByB } = await clientB.from("monthly_plans").select("id").eq("id", res.data.id);
    expect(seenByB ?? []).toHaveLength(0);
  });

  it("crea el plan sin documento cuando no se entrega ninguno (otro docente)", async () => {
    currentSupabaseClient = clientB;
    const res = await createMonthlyPlanWithDocument({ ...basePlan, month_year: "2026-09" }, null);
    expect(res.ok).toBe(true);
    if (!res.ok || !res.data) return;
    const { data: plan } = await (adminClient as any).from("monthly_plans").select("user_id, status").eq("id", res.data.id).single();
    expect(plan).toMatchObject({ user_id: teacherBId, status: "draft" });
    const { data: docs } = await (adminClient as any).from("monthly_plan_documents").select("id").eq("plan_id", res.data.id);
    expect(docs ?? []).toHaveLength(0);
  });

  it("el plan Gratis permite una planificación por mes: la segunda falla sin dejar filas", async () => {
    currentSupabaseClient = clientA;
    const before = await (adminClient as any).from("monthly_plans").select("id", { count: "exact", head: true }).eq("user_id", teacherAId);
    const res = await createMonthlyPlanWithDocument({ ...basePlan, month_year: "2026-11" }, null);
    expect(res).toEqual({
      ok: false,
      error: "Ya creaste tu planificación de este mes. El plan Gratis permite 1 planificación mensual al mes; con Profe A+ amplías este límite.",
    });
    const after = await (adminClient as any).from("monthly_plans").select("id", { count: "exact", head: true }).eq("user_id", teacherAId);
    expect(after.count).toBe(before.count);
  });

  it("rechaza entradas inválidas sin crear nada", async () => {
    currentSupabaseClient = clientA;
    const before = await (adminClient as any).from("monthly_plans").select("id", { count: "exact", head: true }).eq("user_id", teacherAId);
    expect((await createMonthlyPlanWithDocument({ ...basePlan, subject: "  " }, null)).ok).toBe(false);
    expect((await createMonthlyPlanWithDocument({ ...basePlan, month_year: "agosto" }, null)).ok).toBe(false);
    expect((await createMonthlyPlanWithDocument({ ...basePlan, weeks_count: 9 }, null)).ok).toBe(false);
    const after = await (adminClient as any).from("monthly_plans").select("id", { count: "exact", head: true }).eq("user_id", teacherAId);
    expect(after.count).toBe(before.count);
  });

  it("no permite crear un plan sobre el curso de otro docente", async () => {
    currentSupabaseClient = clientB;
    const res = await createMonthlyPlanWithDocument({ ...basePlan, month_year: "2026-10", course_id: courseA }, null);
    expect(res).toEqual({ ok: false, error: "Curso no encontrado o no autorizado." });
  });

  it("sin sesión no crea nada", async () => {
    currentSupabaseClient = { auth: { getUser: async () => ({ data: { user: null } }) } };
    expect(await createMonthlyPlanWithDocument(basePlan as any, null)).toEqual({ ok: false, error: "No autenticado" });
  });
});
