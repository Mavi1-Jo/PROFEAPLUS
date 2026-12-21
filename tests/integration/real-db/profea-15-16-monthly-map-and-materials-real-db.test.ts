/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-15 / PROFEA-16: mapa mensual propuesto por IA (analyzeMonthlyPlanDocument) y materiales por semana
 * (generateMonthlyPlanWeekMaterials) contra Postgres local real, con IA simulada (SAFE_OFF: sin proveedor externo).
 * Nombres vigentes: proposeMonthlyPlanMap -> analyzeMonthlyPlanDocument; generateWeekMaterials -> generateMonthlyPlanWeekMaterials.
 * Security Sanitized: Local Supabase credentials fetched dynamically via CLI; zero literal secrets, zero env-local reads.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import {
  createMonthlyPlan,
  analyzeMonthlyPlanDocument,
  approveMonthlyPlanWeek,
  generateMonthlyPlanWeekMaterials,
} from "@/app/actions/monthly-planning";

function getLocalSupabaseCredentials() {
  let apiUrl = "http://127.0.0.1:54321";
  let serviceRoleKey = "";
  let anonKey = "";

  try {
    const cmd = process.platform === "win32" ? "cmd.exe" : "npx";
    const args = process.platform === "win32" ? ["/c", "npx", "supabase", "status", "--output", "json"] : ["supabase", "status", "--output", "json"];
    const raw = execFileSync(cmd, args, { encoding: "utf8", shell: false });
    const jsonStart = raw.indexOf("{");
    const jsonEnd = raw.lastIndexOf("}");
    if (jsonStart !== -1 && jsonEnd !== -1) {
      const parsed = JSON.parse(raw.substring(jsonStart, jsonEnd + 1));
      apiUrl = parsed.API_URL || apiUrl;
      serviceRoleKey = parsed.SERVICE_ROLE_KEY || parsed.SECRET_KEY || "";
      anonKey = parsed.ANON_KEY || parsed.PUBLISHABLE_KEY || "";
    }
  } catch (e) {
    // Fallback if worker context fails
  }

  // Fail-closed security guard: strictly prohibit remote hosts (*.supabase.co)
  const urlObj = new URL(apiUrl);
  if (urlObj.hostname !== "127.0.0.1" && urlObj.hostname !== "localhost") {
    throw new Error(`REMOTE_SUPABASE_FORBIDDEN: Target URL ${apiUrl} is not local. Certification requires LOCAL_ONLY.`);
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

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/ai-orchestration", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    runAiOperation: vi.fn(async (input: { operationKey: string }) => {
      if (input.operationKey === "monthly_planning.generate_materials") {
        return {
          text: JSON.stringify({
            materials: [
              { material_type: "week_plan", title: "Plan Semanal 1", content_text: "Contenido del plan" },
              { material_type: "guide", title: "Guía Docente 1", content_text: "Guía docente" },
            ],
          }),
          metrics: { latencyMs: 150 },
        };
      }
      return {
        text: JSON.stringify({
          weeks: [
            { week_number: 1, week_label: "Semana 1: Introducción", proposed_objectives: "O1", proposed_content: "C1", proposed_activities: "A1" },
            { week_number: 2, week_label: "Semana 2: Profundización", proposed_objectives: "O2", proposed_content: "C2", proposed_activities: "A2" },
            { week_number: 3, week_label: "Semana 3: Aplicación", proposed_objectives: "O3", proposed_content: "C3", proposed_activities: "A3" },
            { week_number: 4, week_label: "Semana 4: Evaluación", proposed_objectives: "O4", proposed_content: "C4", proposed_activities: "A4" },
          ],
        }),
        metrics: { latencyMs: 120 },
      };
    }),
  };
});

vi.mock("@/lib/ai-orchestration/run-ai-operation", () => ({
  runAiOperation: vi.fn(async (input: { operationKey: string }) => {
    if (input.operationKey === "monthly_planning.generate_materials") {
      return {
        text: JSON.stringify({
          materials: [
            { material_type: "week_plan", title: "Plan Semanal 1", content_text: "Contenido del plan" },
            { material_type: "guide", title: "Guía Docente 1", content_text: "Guía docente" },
          ],
        }),
        metrics: { latencyMs: 150 },
      };
    }
    return {
      text: JSON.stringify({
        weeks: [
          { week_number: 1, week_label: "Semana 1: Introducción", proposed_objectives: "O1", proposed_content: "C1", proposed_activities: "A1" },
          { week_number: 2, week_label: "Semana 2: Profundización", proposed_objectives: "O2", proposed_content: "C2", proposed_activities: "A2" },
          { week_number: 3, week_label: "Semana 3: Aplicación", proposed_objectives: "O3", proposed_content: "C3", proposed_activities: "A3" },
          { week_number: 4, week_label: "Semana 4: Evaluación", proposed_objectives: "O4", proposed_content: "C4", proposed_activities: "A4" },
        ],
      }),
      metrics: { latencyMs: 120 },
    };
  }),
}));

vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: vi.fn(async (params: { execute: () => Promise<unknown> }) => {
    const res = await params.execute();
    return { ok: true, result: res, creditModeUsed: "standard" };
  }),
}));

vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn(async () => undefined),
  isLegalAcceptanceRequiredError: vi.fn(() => false),
}));

describe("PROFEA-15/16 — mapa mensual y materiales (Postgres real, IA simulada)", () => {
  let adminClient: ReturnType<typeof createSupabaseJsClient>;
  let teacherAId: string;
  let teacherBId: string;
  let clientTeacherA: any;
  let clientTeacherB: any;

  async function cleanup(id: string | undefined) {
    if (!id) return;
    await (adminClient as any).from("monthly_plan_materials").delete().eq("user_id", id);
    await (adminClient as any).from("monthly_plan_weeks").delete().eq("user_id", id);
    await (adminClient as any).from("monthly_plan_documents").delete().eq("user_id", id);
    await (adminClient as any).from("monthly_plans").delete().eq("user_id", id);
  }

  beforeAll(async () => {
    const creds = getLocalSupabaseCredentials();
    process.env.NEXT_PUBLIC_SUPABASE_URL = creds.apiUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = creds.serviceRoleKey;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = creds.anonKey;
    adminClient = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const ts = Date.now();
    const pw = "TestPassword123!";
    const emailA = `p1516_a_${ts}@test.local`;
    const emailB = `p1516_b_${ts}@test.local`;
    teacherAId = (await adminClient.auth.admin.createUser({ email: emailA, password: pw, email_confirm: true })).data.user!.id;
    teacherBId = (await adminClient.auth.admin.createUser({ email: emailB, password: pw, email_confirm: true })).data.user!.id;
    const anonA = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });
    const { data: sA } = await anonA.auth.signInWithPassword({ email: emailA, password: pw });
    const anonB = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });
    const { data: sB } = await anonB.auth.signInWithPassword({ email: emailB, password: pw });
    const mk = (token?: string) =>
      createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    clientTeacherA = mk(sA.session?.access_token);
    clientTeacherB = mk(sB.session?.access_token);
    clientTeacherA.auth.getUser = async () => ({ data: { user: { id: teacherAId } }, error: null });
    clientTeacherB.auth.getUser = async () => ({ data: { user: { id: teacherBId } }, error: null });
  });

  afterAll(async () => {
    await cleanup(teacherAId);
    await cleanup(teacherBId);
    if (teacherAId) await adminClient.auth.admin.deleteUser(teacherAId);
    if (teacherBId) await adminClient.auth.admin.deleteUser(teacherBId);
  });

  beforeEach(async () => {
    await cleanup(teacherAId);
    await cleanup(teacherBId);
  });

  async function newPlanWithDoc(client: any, userId: string, month: string) {
    currentSupabaseClient = client;
    const c = await createMonthlyPlan({ subject: "Matemáticas", level: "1ro Medio", month_year: month, weeks_count: 4 });
    expect(c.ok).toBe(true);
    if (!c.ok || !c.data) throw new Error("plan not created");
    await (adminClient as any)
      .from("monthly_plan_documents")
      .insert([{ plan_id: c.data.id, user_id: userId, document_name: "Temario", document_type: "temario", content_text: "Unidad de funciones lineales y su aplicación en problemas cotidianos." }]);
    return c.data.id as string;
  }

  it("PROFEA-15: analyzeMonthlyPlanDocument persiste 4 semanas propuestas (borrador) y deja el plan en map_proposed", async () => {
    const planId = await newPlanWithDoc(clientTeacherA, teacherAId, "2026-10");
    currentSupabaseClient = clientTeacherA;
    const res = await analyzeMonthlyPlanDocument(planId);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data?.weeksCreated).toBe(4);

    const weeks = await (adminClient as any)
      .from("monthly_plan_weeks")
      .select("week_number, week_label, status, user_id, proposed_objectives, proposed_content, proposed_activities")
      .eq("plan_id", planId)
      .order("week_number", { ascending: true });
    expect(weeks.error).toBeNull();
    expect(weeks.data.map((w: any) => w.week_number)).toEqual([1, 2, 3, 4]);
    expect(weeks.data.every((w: any) => w.status === "proposed" && w.user_id === teacherAId)).toBe(true);
    expect(weeks.data[0].week_label).toBe("Semana 1: Introducción");
    expect(weeks.data[3].proposed_objectives).toBe("O4");

    const plan = await (adminClient as any).from("monthly_plans").select("status").eq("id", planId).single();
    expect(plan.data.status).toBe("map_proposed");
  });

  it("PROFEA-15: no permite analizar el plan de otro docente ni tocar sus semanas", async () => {
    const planId = await newPlanWithDoc(clientTeacherA, teacherAId, "2026-10");
    currentSupabaseClient = clientTeacherB;
    const res = await analyzeMonthlyPlanDocument(planId);
    expect(res.ok).toBe(false);
    const weeks = await (adminClient as any).from("monthly_plan_weeks").select("id").eq("plan_id", planId);
    expect(weeks.data).toHaveLength(0);
  });

  it("PROFEA-15: re-analizar sin semanas aprobadas reemplaza el mapa sin duplicar; con semanas aprobadas se bloquea y se conserva", async () => {
    const planId = await newPlanWithDoc(clientTeacherA, teacherAId, "2026-10");
    currentSupabaseClient = clientTeacherA;
    expect((await analyzeMonthlyPlanDocument(planId)).ok).toBe(true);
    expect((await analyzeMonthlyPlanDocument(planId)).ok).toBe(true);
    const again = await (adminClient as any).from("monthly_plan_weeks").select("id, week_number").eq("plan_id", planId);
    expect(again.data).toHaveLength(4);

    const first = again.data.find((w: any) => w.week_number === 1);
    expect((await approveMonthlyPlanWeek(first.id)).ok).toBe(true);
    const blocked = await analyzeMonthlyPlanDocument(planId);
    expect(blocked.ok).toBe(false);
    const kept = await (adminClient as any).from("monthly_plan_weeks").select("id, status, week_number").eq("plan_id", planId);
    expect(kept.data).toHaveLength(4);
    expect(kept.data.find((w: any) => w.week_number === 1).status).toBe("approved");
  });

  it("PROFEA-16: generateMonthlyPlanWeekMaterials exige semana aprobada (no genera sobre 'proposed') y no crea materiales", async () => {
    const planId = await newPlanWithDoc(clientTeacherA, teacherAId, "2026-10");
    currentSupabaseClient = clientTeacherA;
    await analyzeMonthlyPlanDocument(planId);
    const w = await (adminClient as any).from("monthly_plan_weeks").select("id").eq("plan_id", planId).eq("week_number", 1).single();
    const res = await generateMonthlyPlanWeekMaterials(w.data.id, { materialTypes: ["week_plan"] });
    expect(res.ok).toBe(false);
    const mats = await (adminClient as any).from("monthly_plan_materials").select("id").eq("week_id", w.data.id);
    expect(mats.data ?? []).toHaveLength(0);
  });

  it("PROFEA-16: con semana aprobada persiste materiales en borrador, marca la semana 'generated' y aísla por docente", async () => {
    const planId = await newPlanWithDoc(clientTeacherA, teacherAId, "2026-10");
    currentSupabaseClient = clientTeacherA;
    await analyzeMonthlyPlanDocument(planId);
    const w = await (adminClient as any).from("monthly_plan_weeks").select("id").eq("plan_id", planId).eq("week_number", 1).single();
    expect((await approveMonthlyPlanWeek(w.data.id)).ok).toBe(true);

    const gen = await generateMonthlyPlanWeekMaterials(w.data.id, { materialTypes: ["week_plan", "guide"] });
    expect(gen.ok).toBe(true);
    if (gen.ok) expect(gen.data?.materialIds).toHaveLength(2);

    const mats = await (adminClient as any)
      .from("monthly_plan_materials")
      .select("material_type, title, content_text, status, user_id")
      .eq("week_id", w.data.id);
    expect(mats.error).toBeNull();
    expect(mats.data.map((m: any) => m.material_type).sort()).toEqual(["guide", "week_plan"]);
    expect(mats.data.every((m: any) => m.status === "draft" && m.user_id === teacherAId)).toBe(true);
    expect(mats.data.find((m: any) => m.material_type === "week_plan").content_text).toBe("Contenido del plan");

    const week = await (adminClient as any).from("monthly_plan_weeks").select("status").eq("id", w.data.id).single();
    expect(week.data.status).toBe("generated");

    // Docente B (autenticado) no puede ver ni generar sobre la semana de A
    const seenByB = await clientTeacherB.from("monthly_plan_materials").select("id").eq("week_id", w.data.id);
    expect(seenByB.data ?? []).toHaveLength(0);
    currentSupabaseClient = clientTeacherB;
    const denied = await generateMonthlyPlanWeekMaterials(w.data.id, { materialTypes: ["week_plan"] });
    expect(denied.ok).toBe(false);
  });
});
