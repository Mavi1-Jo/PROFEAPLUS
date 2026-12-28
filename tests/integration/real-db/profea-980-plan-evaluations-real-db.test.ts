/**
 * PROFEA-980: el mapa mensual recibe las evaluaciones del curso elegido y solo esas.
 * Postgres local, IA simulada.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import { createMonthlyPlan, analyzeMonthlyPlanDocument } from "@/app/actions/monthly-planning";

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
const prompts: string[] = [];

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => currentSupabaseClient }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/ai-orchestration/run-ai-operation", () => ({
  runAiOperation: vi.fn(async (input: { prompt: string }) => {
    prompts.push(input.prompt);
    return {
      text: JSON.stringify({
        weeks: [1, 2, 3, 4].map((n) => ({ week_number: n, week_label: `Semana ${n}`, proposed_objectives: "O", proposed_content: "C", proposed_activities: "A" })),
      }),
      metrics: { latencyMs: 1 },
    };
  }),
}));
vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: vi.fn(async (params: { execute: () => Promise<unknown> }) => ({ ok: true, result: await params.execute(), creditModeUsed: "standard" })),
}));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn(async () => undefined),
  isLegalAcceptanceRequiredError: vi.fn(() => false),
}));

describe("PROFEA-980 — evaluaciones del curso en el mapa mensual (base real)", () => {
  let admin: any;
  let teacherId: string;
  const courses: string[] = [];

  beforeAll(async () => {
    const creds = getLocalSupabaseCredentials();
    admin = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const email = `p980_${Date.now()}@test.local`;
    const password = "TestPassword123!";
    teacherId = (await admin.auth.admin.createUser({ email, password, email_confirm: true })).data.user!.id;
    const anon = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });
    const { data } = await anon.auth.signInWithPassword({ email, password });
    currentSupabaseClient = createSupabaseJsClient(creds.apiUrl, creds.anonKey, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${data.session?.access_token}` } },
    });
    currentSupabaseClient.auth.getUser = async () => ({ data: { user: { id: teacherId } }, error: null });
    // El plan Gratis permite un solo curso: se usa un docente ficticio con Profe A+.
    const entitlement = await admin.from("user_entitlements").upsert({ user_id: teacherId, plan_key: "profea_plus", status: "active" }, { onConflict: "user_id" });
    if (entitlement.error) throw entitlement.error;
    for (const name of ["4° A (ficticio)", "4° B (ficticio)", "4° C (ficticio)"]) {
      const { data: course, error } = await currentSupabaseClient.from("courses").insert({ user_id: teacherId, name, level: "4° Básico" }).select("id").single();
      if (error) throw error;
      courses.push(course.id);
    }
    for (const [course_id, title] of [[courses[0], "Prueba del curso A"], [courses[1], "Prueba del curso B"]]) {
      const { error } = await currentSupabaseClient
        .from("evaluations")
        .insert({ user_id: teacherId, course_id, title, subject: "Matemática", scheduled_date: "2027-03-15", status: "scheduled" });
      if (error) throw error;
    }
  });

  afterAll(async () => {
    if (teacherId) await admin.auth.admin.deleteUser(teacherId);
  });

  async function promptFor(course_id: string) {
    const plan = await createMonthlyPlan({ subject: "Matemática", level: "4° Básico", month_year: "2027-03", weeks_count: 4, course_id });
    if (!plan.ok || !plan.data) throw new Error("plan no creado");
    const result = await analyzeMonthlyPlanDocument(plan.data.id);
    expect(result.ok).toBe(true);
    return prompts.at(-1)!;
  }

  it("cada plan usa solo las evaluaciones de su curso y sin ellas no agrega ninguna", async () => {
    const a = await promptFor(courses[0]);
    expect(a).toContain("15-03-2027: Prueba del curso A");
    expect(a).not.toContain("Prueba del curso B");
    expect(await promptFor(courses[2])).not.toContain("Evaluaciones ya registradas");
  });
});
