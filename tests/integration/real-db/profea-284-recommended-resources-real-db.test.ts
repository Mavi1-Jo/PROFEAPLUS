/**
 * PROFEA-284 — una sugerencia de reforzamiento solo recomienda recursos generales, del mismo
 * curso o del mismo estudiante: nunca los de otro curso ni los de otro alumno.
 */
import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseJsClient, type SupabaseClient } from "@supabase/supabase-js";

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => session.client }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => {},
  isLegalAcceptanceRequiredError: () => false,
}));
vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: async ({ execute }: { execute: (ctx: object) => Promise<unknown> }) => ({
    result: await execute({}),
  }),
}));
vi.mock("@/lib/ai-orchestration", () => ({
  runAiOperation: async () => ({
    text: JSON.stringify({
      title: "Apoyo ficticio",
      summary: "Resumen ficticio",
      ai_narrative: "Narrativa ficticia",
      suggested_actions: [{ action: "Repasar", description: "Repasar en clase" }],
    }),
  }),
}));

import { generateReinforcementSuggestion } from "@/app/actions/reinforcement";

function localCredentials() {
  const args = process.platform === "win32" ? ["/c", "npx", "supabase", "status", "--output", "json"] : ["supabase", "status", "--output", "json"];
  const out = execFileSync(process.platform === "win32" ? "cmd" : "npx", args, { encoding: "utf8" });
  const data = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
  return { apiUrl: data.API_URL as string, serviceRoleKey: data.SERVICE_ROLE_KEY as string, anonKey: data.ANON_KEY as string };
}

describe("PROFEA-284 — recursos recomendados dentro del curso y del alumno (Postgres real)", () => {
  let admin: SupabaseClient;
  let teacherId: string;
  let courseA: string;
  let courseB: string;
  let student1: string;
  let student2: string;
  const resources: Record<string, string> = {};

  const insert = async (table: string, row: Record<string, unknown>) => {
    const { data, error } = await admin.from(table).insert(row).select("id").single();
    if (error) throw new Error(error.message);
    return data.id as string;
  };

  beforeAll(async () => {
    const creds = localCredentials();
    admin = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const email = `profea284_${Date.now()}@test.local`;
    const password = "TestPassword123!";
    teacherId = (await admin.auth.admin.createUser({ email, password, email_confirm: true })).data.user!.id;
    const anon = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });
    const { data } = await anon.auth.signInWithPassword({ email, password });
    const client = createSupabaseJsClient(creds.apiUrl, creds.anonKey, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${data.session!.access_token}` } },
    });
    client.auth.getUser = (async () => ({ data: { user: { id: teacherId } }, error: null })) as never;
    session.client = client;

    // El plan Gratis admite un solo curso; este caso necesita dos.
    const { error: planError } = await admin
      .from("user_entitlements")
      .upsert({ user_id: teacherId, plan_key: "profea_plus", status: "active" }, { onConflict: "user_id" });
    if (planError) throw new Error(planError.message);

    courseA = await insert("courses", { user_id: teacherId, name: "Curso A ficticio", level: "6° Básico" });
    courseB = await insert("courses", { user_id: teacherId, name: "Curso B ficticio", level: "6° Básico" });
    student1 = await insert("students", { user_id: teacherId, course_id: courseA, first_name: "Uno" });
    student2 = await insert("students", { user_id: teacherId, course_id: courseA, first_name: "Dos" });

    const resource = async (key: string, extra: Record<string, unknown>) => {
      resources[key] = await insert("teaching_resources", { user_id: teacherId, title: key, resource_type: "guide", ...extra });
    };
    await resource("general", {});
    await resource("cursoA", { course_id: courseA });
    await resource("cursoB", { course_id: courseB });
    await resource("alumno1", { course_id: courseA, student_id: student1 });
    await resource("alumno2", { course_id: courseA, student_id: student2 });
  });

  afterAll(async () => {
    if (teacherId) await admin.auth.admin.deleteUser(teacherId);
  });

  async function recommended(input: { courseId: string; studentId?: string }) {
    await generateReinforcementSuggestion(input);
    const { data } = await admin
      .from("reinforcement_suggestions")
      .select("recommended_resource_ids")
      .eq("user_id", teacherId)
      .order("created_at", { ascending: false })
      .limit(1)
      .single();
    const ids = data!.recommended_resource_ids as string[];
    return Object.keys(resources).filter((key) => ids.includes(resources[key])).sort();
  }

  it("para un alumno no recomienda recursos de otro curso ni de otro alumno", async () => {
    expect(await recommended({ courseId: courseA, studentId: student1 })).toEqual(["alumno1", "cursoA", "general"]);
  });

  it("para el curso completo no recomienda recursos de un alumno en particular", async () => {
    expect(await recommended({ courseId: courseA })).toEqual(["cursoA", "general"]);
  });
});
