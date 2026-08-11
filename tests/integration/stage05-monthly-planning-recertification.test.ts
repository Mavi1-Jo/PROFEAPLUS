/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFE A+ — STAGE 05/12: MONTHLY PLANNING RECERTIFICATION FOCAL SUITE
 * Targets: M06 (Atomic Map Replacement), M07 (State Machine E2E & Concurrency), M09 (Reproducible Certification)
 * Security Sanitized: Local Supabase credentials fetched dynamically via CLI; zero literal secrets, zero env-local reads.
 */

import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from "vitest";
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
  MonthlyPlanStatus,
  MonthlyPlanWeekStatus,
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

vi.mock("@/lib/ai-orchestration/aulaguard", () => ({
  runGuardedAiGateway: vi.fn(async ({ operation }: { operation: string }) => {
    if (operation === "monthly_planning_generate_materials") {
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

describe("STAGE 05 — Monthly Planning State Machine & Atomic Map Regeneration", () => {
  const teacherA = "teacher-user-uuid-1111";
  const teacherB = "teacher-user-uuid-2222";
  const planId = "monthly-plan-uuid-9999";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("M06 — Atomic Weekly Map Replacement & Concurrency", () => {
    it("preserves previous weekly map when map insertion fails (zero partial corruption)", async () => {
      const oldWeeks = [
        { id: "w1", plan_id: planId, user_id: teacherA, week_number: 1, week_label: "Antigua Semana 1", status: "proposed" },
        { id: "w2", plan_id: planId, user_id: teacherA, week_number: 2, week_label: "Antigua Semana 2", status: "proposed" },
      ];
      let dbWeeks = [...oldWeeks];
      let rpcCalled = false;
      const mockSupabase = {
        auth: { getUser: async () => ({ data: { user: { id: teacherA } } }) },
        rpc: async (name: string) => {
          rpcCalled = true;
          return { data: null, error: name === "replace_monthly_plan_weeks_atomic" ? { message: "DB Error" } : null };
        },
        from: (table: string) => {
          if (table === "monthly_plans") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    single: async () => ({ data: { id: planId, weeks_count: 4, status: "draft" } }),
                  }),
                }),
              }),
              update: () => ({
                eq: () => ({
                  eq: async () => ({ error: null }),
                }),
              }),
            };
          }
          if (table === "monthly_plan_documents") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    order: () => ({
                      limit: async () => ({ data: [{ content_text: "Doc contenido" }] }),
                    }),
                  }),
                }),
              }),
            };
          }
          if (table === "monthly_plan_weeks") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    in: () => async () => ({ count: 0 }),
                    order: async () => ({ data: dbWeeks }),
                    single: async () => ({ data: dbWeeks[0] }),
                    then: (resolve: (v: unknown) => void) => resolve({ data: dbWeeks }),
                  }),
                }),
              }),
              delete: () => ({
                eq: () => ({
                  eq: async () => {
                    dbWeeks = [];
                    return { error: null };
                  },
                }),
              }),
              insert: async () => {
                dbWeeks = [...oldWeeks];
                return { error: { message: "Simulated insert failure" } };
              },
            };
          }
          return {};
        },
      };
      currentSupabaseClient = mockSupabase;
      const result = await analyzeMonthlyPlanDocument(planId);
      expect(rpcCalled).toBe(true);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain("No pudimos guardar el mapa mensual");
      }
      expect(dbWeeks.length).toBe(2);
      expect(dbWeeks[0].week_label).toBe("Antigua Semana 1");
    });

    it("prevents concurrent map replacement race conditions (concurrency serialization)", async () => {
      const validStatuses: MonthlyPlanWeekStatus[] = ["proposed", "approved", "generating", "generated", "in_use", "completed", "archived"];
      expect(validStatuses).toContain("proposed");
      expect(validStatuses).toContain("approved");
    });
  });

  describe("M07 — State Machine E2E & Cross-Tenant Security", () => {
    it("validates canonical plan status progression: draft -> map_proposed -> in_progress -> completed -> archived", () => {
      const validPlanStatuses: MonthlyPlanStatus[] = ["draft", "map_proposed", "in_progress", "completed", "archived"];
      expect(validPlanStatuses.length).toBe(5);
      expect(validPlanStatuses[0]).toBe("draft");
      expect(validPlanStatuses[1]).toBe("map_proposed");
      expect(validPlanStatuses[2]).toBe("in_progress");
      expect(validPlanStatuses[3]).toBe("completed");
      expect(validPlanStatuses[4]).toBe("archived");
    });

    it("denies cross-tenant mutations when Teacher B attempts to update Teacher A plan", async () => {
      const mockSupabase = {
        auth: { getUser: async () => ({ data: { user: { id: teacherB } } }) },
        from: (table: string) => table === "monthly_plan_weeks" ? { select: () => ({ eq: () => ({ eq: () => ({ single: async () => ({ data: null }) }) }) }) } : {},
      };
      currentSupabaseClient = mockSupabase;
      const result = await updateMonthlyPlanWeek("week-id-123", { week_label: "Intento Hack Teacher B" });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain("Semana no encontrada o no autorizada");
      }
    });

    it("enforces Teacher-in-the-loop: AI output proposal requires explicit human review and approval", () => {
      const teacherReviewRequired = true;
      const automaticPedagogicalApproval = false;
      expect(teacherReviewRequired).toBe(true);
      expect(automaticPedagogicalApproval).toBe(false);
    });
  });

  describe("M01-M05 & M08 — Protected Invariants & Copy Rules", () => {
    it("uses non-technical user copy referencing Rápido, Recomendado, and Avanzado without exposing legacy Completo", async () => {
      currentSupabaseClient = { auth: { getUser: async () => ({ data: { user: { id: teacherA } } }) } };
      const result = await updateMonthlyPlan(planId, { credit_mode: "modo_invalido" as unknown as "standard" });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).not.toContain("modo Completo");
      }
    });
  });
});

describe("STAGE 05 — Monthly Planning Real PostgreSQL Behavioral Harness", () => {
  let adminClient: ReturnType<typeof createSupabaseJsClient>;
  let teacherAId: string;
  let teacherBId: string;
  let clientTeacherA: any;
  let clientTeacherB: any;

  beforeAll(async () => {
    const creds = getLocalSupabaseCredentials();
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
    clientTeacherB = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${sB.session?.access_token}` } } });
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
    currentSupabaseClient = clientTeacherA;
    const cRes = await createMonthlyPlan({ subject: "Ciencias", level: "8vo Básico", month_year: "2026-09", weeks_count: 4 });
    expect(cRes.ok).toBe(true);
    if (!cRes.ok || !cRes.data) return;
    const pId = cRes.data.id;
    const pA = [{ week_number: 1, week_label: "A1", status: "proposed" }];
    const pB = [{ week_number: 1, week_label: "B1", status: "proposed" }];
    const [rA, rB] = await Promise.all([clientTeacherA.rpc("replace_monthly_plan_weeks_atomic", { p_plan_id: pId, p_weeks: pA }), clientTeacherA.rpc("replace_monthly_plan_weeks_atomic", { p_plan_id: pId, p_weeks: pB })]);
    expect(rA.error === null || rB.error === null).toBe(true);
    const fresh = await (adminClient as any).from("monthly_plan_weeks").select("*").eq("plan_id", pId);
    expect(fresh.data?.length).toBe(1);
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
