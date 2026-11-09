/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFE A+ — STAGE 05/12: MONTHLY PLANNING REAL POSTGRESQL BEHAVIORAL HARNESS
 * Targets: M06 (Atomic Map Replacement & Race Condition Prevention), M07 (State Machine Real DB Lifecycle & Tenant Isolation)
 * Security Sanitized: Local Supabase credentials fetched dynamically via CLI; zero literal secrets, zero env-local reads.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import {
  createMonthlyPlan,
  analyzeMonthlyPlanDocument,
  updateMonthlyPlanWeek,
  approveMonthlyPlanWeek,
  setMonthlyPlanWeekStatus,
  generateMonthlyPlanWeekMaterials,
  archiveMonthlyPlan,
  updateMonthlyPlan,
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

describe("STAGE 05 — Monthly Planning Real PostgreSQL Behavioral Harness", () => {
  let adminClient: ReturnType<typeof createSupabaseJsClient>;
  let teacherAId: string;
  let teacherBId: string;
  let clientTeacherA: any;
  let clientTeacherA2: any;
  let clientTeacherB: any;

  beforeAll(async () => {
    const creds = getLocalSupabaseCredentials();
    process.env.NEXT_PUBLIC_SUPABASE_URL = creds.apiUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = creds.serviceRoleKey;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = creds.anonKey;
    adminClient = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const ts = Date.now();
    const emailA = `teacher_a_${ts}@test.local`;
    const emailB = `teacher_b_${ts}@test.local`;
    const pw = "TestPassword123!";

    const resA = await adminClient.auth.admin.createUser({ email: emailA, password: pw, email_confirm: true });
    teacherAId = resA.data.user!.id;
    const resB = await adminClient.auth.admin.createUser({ email: emailB, password: pw, email_confirm: true });
    teacherBId = resB.data.user!.id;

    const anonA = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });
    const { data: sA } = await anonA.auth.signInWithPassword({ email: emailA, password: pw });
    const anonB = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });
    const { data: sB } = await anonB.auth.signInWithPassword({ email: emailB, password: pw });

    clientTeacherA = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${sA.session?.access_token}` } } });
    clientTeacherA2 = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${sA.session?.access_token}` } } });
    clientTeacherB = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${sB.session?.access_token}` } } });

    clientTeacherA.auth.getUser = async () => ({ data: { user: { id: teacherAId } }, error: null });
    clientTeacherA2.auth.getUser = async () => ({ data: { user: { id: teacherAId } }, error: null });
    clientTeacherB.auth.getUser = async () => ({ data: { user: { id: teacherBId } }, error: null });
  });

  afterAll(async () => {
    if (adminClient && teacherAId) {
      await (adminClient as any).from("monthly_plan_weeks").delete().eq("user_id", teacherAId);
      await (adminClient as any).from("monthly_plan_documents").delete().eq("user_id", teacherAId);
      await (adminClient as any).from("monthly_plans").delete().eq("user_id", teacherAId);
      await adminClient.auth.admin.deleteUser(teacherAId);
    }
    if (adminClient && teacherBId) {
      await (adminClient as any).from("monthly_plan_weeks").delete().eq("user_id", teacherBId);
      await (adminClient as any).from("monthly_plan_documents").delete().eq("user_id", teacherBId);
      await (adminClient as any).from("monthly_plans").delete().eq("user_id", teacherBId);
      await adminClient.auth.admin.deleteUser(teacherBId);
    }
  });

  beforeEach(async () => {
    if (adminClient && teacherAId) {
      await (adminClient as any).from("monthly_plan_weeks").delete().eq("user_id", teacherAId);
      await (adminClient as any).from("monthly_plan_documents").delete().eq("user_id", teacherAId);
      await (adminClient as any).from("monthly_plans").delete().eq("user_id", teacherAId);
    }
  });

  it("M06 Real DB: preserves map when insert fails", async () => {
    currentSupabaseClient = clientTeacherA;
    const createRes = await createMonthlyPlan({ subject: "Historia", level: "7mo Básico", month_year: "2026-08", weeks_count: 4 });
    expect(createRes.ok).toBe(true);
    if (!createRes.ok || !createRes.data) return;
    const pId = createRes.data.id;
    await (adminClient as any).from("monthly_plan_weeks").insert([
      { plan_id: pId, user_id: teacherAId, week_number: 1, week_label: "Base W1", status: "proposed" },
      { plan_id: pId, user_id: teacherAId, week_number: 2, week_label: "Base W2", status: "proposed" },
    ]);
    const rpcRes = await clientTeacherA.rpc("replace_monthly_plan_weeks_atomic", { p_plan_id: pId, p_weeks: [{ week_number: "INVALID" }] });
    expect(rpcRes.error).not.toBeNull();
    const fresh = await (adminClient as any).from("monthly_plan_weeks").select("*").eq("plan_id", pId);
    expect(fresh.data?.length).toBe(2);
  });

  it("M06 Real DB: prevents race conditions via FOR UPDATE lock", async () => {
    // 1. Target plan creation owned by synthetic teacherA
    const { data: planData, error: planErr } = await (adminClient as any)
      .from("monthly_plans")
      .insert({
        user_id: teacherAId,
        subject: "Ciencias Concurrencia",
        level: "8vo Básico",
        month_year: "2026-09",
        weeks_count: 4,
        status: "draft",
      })
      .select()
      .single();
    expect(planErr).toBeNull();
    expect(planData).toBeDefined();
    const pId = planData.id;

    // 2. Define two complete distinguishable 4-week payloads
    const payloadA = [
      { week_number: 1, week_label: "A1: Introducción a Ciencias", status: "proposed", proposed_objectives: "Obj A1", proposed_content: "Cont A1", proposed_activities: "Act A1" },
      { week_number: 2, week_label: "A2: Métodos Experimentales", status: "proposed", proposed_objectives: "Obj A2", proposed_content: "Cont A2", proposed_activities: "Act A2" },
      { week_number: 3, week_label: "A3: Análisis de Datos", status: "proposed", proposed_objectives: "Obj A3", proposed_content: "Cont A3", proposed_activities: "Act A3" },
      { week_number: 4, week_label: "A4: Conclusiones y Cierre", status: "proposed", proposed_objectives: "Obj A4", proposed_content: "Cont A4", proposed_activities: "Act A4" },
    ];

    const payloadB = [
      { week_number: 1, week_label: "B1: Fundamentos de Física", status: "proposed", proposed_objectives: "Obj B1", proposed_content: "Cont B1", proposed_activities: "Act B1" },
      { week_number: 2, week_label: "B2: Mecánica Clásica", status: "proposed", proposed_objectives: "Obj B2", proposed_content: "Cont B2", proposed_activities: "Act B2" },
      { week_number: 3, week_label: "B3: Termodinámica Básica", status: "proposed", proposed_objectives: "Obj B3", proposed_content: "Cont B3", proposed_activities: "Act B3" },
      { week_number: 4, week_label: "B4: Evaluación de Proyecto", status: "proposed", proposed_objectives: "Obj B4", proposed_content: "Cont B4", proposed_activities: "Act B4" },
    ];

    expect(clientTeacherA).not.toBe(clientTeacherA2);

    // 3. Parallel execution with two distinct client instances calling real RPC
    const [rA, rB] = await Promise.all([
      clientTeacherA.rpc("replace_monthly_plan_weeks_atomic", { p_plan_id: pId, p_weeks: payloadA }),
      clientTeacherA2.rpc("replace_monthly_plan_weeks_atomic", { p_plan_id: pId, p_weeks: payloadB }),
    ]);

    expect(rA.error).toBeNull();
    expect(rB.error).toBeNull();

    // 4. Fresh persistence read from database
    const freshWeeksRes = await (adminClient as any)
      .from("monthly_plan_weeks")
      .select("week_number, week_label, status, proposed_objectives, proposed_content, proposed_activities")
      .eq("plan_id", pId)
      .order("week_number", { ascending: true });

    expect(freshWeeksRes.error).toBeNull();
    const freshWeeks = freshWeeksRes.data || [];
    expect(freshWeeks.length).toBe(4);

    // 5. Semantic normalization
    const normalizedFinal = freshWeeks.map((w: any) => ({
      week_number: Number(w.week_number),
      week_label: String(w.week_label),
      status: String(w.status),
    }));

    const normalizedA = payloadA.map((w) => ({
      week_number: w.week_number,
      week_label: w.week_label,
      status: w.status,
    }));

    const normalizedB = payloadB.map((w) => ({
      week_number: w.week_number,
      week_label: w.week_label,
      status: w.status,
    }));

    const isCompleteA = JSON.stringify(normalizedFinal) === JSON.stringify(normalizedA);
    const isCompleteB = JSON.stringify(normalizedFinal) === JSON.stringify(normalizedB);

    // 6. Assert complete A OR complete B (and not both)
    expect(isCompleteA || isCompleteB).toBe(true);
    expect(isCompleteA && isCompleteB).toBe(false);

    // 7. Assert never mixed
    const allA = freshWeeks.every((w: any) => w.week_label.startsWith("A"));
    const allB = freshWeeks.every((w: any) => w.week_label.startsWith("B"));
    expect(allA || allB).toBe(true);
    expect(allA && allB).toBe(false);

    // 8. Assert never partial & no duplicates
    const weekNumbers = freshWeeks.map((w: any) => Number(w.week_number));
    expect(weekNumbers).toEqual([1, 2, 3, 4]);
    const uniqueNumbers = Array.from(new Set(weekNumbers));
    expect(uniqueNumbers.length).toBe(4);

    // 9. Assert not empty
    expect(freshWeeks.length).toBeGreaterThan(0);

    // 10. Assert plan status oracle
    const freshPlanRes = await (adminClient as any)
      .from("monthly_plans")
      .select("status")
      .eq("id", pId)
      .single();
    expect(freshPlanRes.error).toBeNull();
    expect(freshPlanRes.data?.status).toBe("map_proposed");
  });

  it("M07 Real DB: executes lifecycle draft -> map_proposed -> in_progress -> completed -> archived", async () => {
    currentSupabaseClient = clientTeacherA;
    const cRes = await createMonthlyPlan({ subject: "Matemáticas", level: "1ro Medio", month_year: "2026-10", weeks_count: 4 });
    expect(cRes.ok).toBe(true);
    if (!cRes.ok || !cRes.data) return;
    const pId = cRes.data.id;
    await (adminClient as any).from("monthly_plan_documents").insert([{ plan_id: pId, user_id: teacherAId, document_name: "Temario", document_type: "temario", content_text: "Text" }]);
    await analyzeMonthlyPlanDocument(pId);
    const wQ = await (adminClient as any).from("monthly_plan_weeks").select("*").eq("plan_id", pId);
    const w1 = (wQ.data as any[])[0].id;
    await updateMonthlyPlanWeek(w1, { week_label: "W1 Updated" });
    await approveMonthlyPlanWeek(w1);
    await updateMonthlyPlan(pId, { status: "in_progress" });
    await generateMonthlyPlanWeekMaterials(w1, { materialTypes: ["week_plan", "guide"] });
    await setMonthlyPlanWeekStatus(w1, "completed");
    await updateMonthlyPlan(pId, { status: "completed" });
    await archiveMonthlyPlan(pId);
    const fresh = await (adminClient as any).from("monthly_plans").select("status").eq("id", pId).single();
    expect(fresh.data?.status).toBe("archived");
  });

  it("M07 Real DB: denies cross-tenant access for Teacher B", async () => {
    currentSupabaseClient = clientTeacherA;
    const cRes = await createMonthlyPlan({ subject: "Lenguaje", level: "6to Básico", month_year: "2026-11", weeks_count: 4 });
    expect(cRes.ok).toBe(true);
    if (!cRes.ok || !cRes.data) return;
    const pId = cRes.data.id;
    currentSupabaseClient = clientTeacherB;
    const rpcRes = await clientTeacherB.rpc("replace_monthly_plan_weeks_atomic", { p_plan_id: pId, p_weeks: [{ week_number: 1, week_label: "Hack" }] });
    expect(rpcRes.error).not.toBeNull();
    const pQ = await (adminClient as any).from("monthly_plans").select("user_id").eq("id", pId).single();
    expect(pQ.data?.user_id).toBe(teacherAId);
  });
});
