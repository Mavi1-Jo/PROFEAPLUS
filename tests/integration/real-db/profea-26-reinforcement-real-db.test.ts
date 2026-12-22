/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-26: sugerencias manuales, modo seguro sin proveedor y aislamiento. Contra Postgres local real, sin IA real y con datos ficticios.
 */

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import { LEGAL_TERMS_VERSION, LEGAL_PRIVACY_VERSION, LEGAL_TEACHER_RESPONSIBILITY_VERSION } from "@/lib/legal/legal-versions";
import { createManualReinforcementSuggestion, generateReinforcementSuggestion, getReinforcementSuggestions, updateReinforcementSuggestionStatus, updateReinforcementTeacherNotes, deleteReinforcementSuggestion } from "@/app/actions/reinforcement";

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

describe('PROFEA-26 — reforzamiento (Postgres real)', () => {
  let adminClient: any;
  let teacherAId: string;
  let teacherBId: string;
  let clientTeacherA: any;
  let clientTeacherB: any;
  let courseA: string;
  let courseB: string;

  beforeAll(async () => {
    const creds = getLocalSupabaseCredentials();
    process.env.NEXT_PUBLIC_SUPABASE_URL = creds.apiUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = creds.serviceRoleKey;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = creds.anonKey;
    adminClient = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const ts = Date.now();
    const pw = "TestPassword123!";
    const emailA = `p17_a_${ts}@test.local`;
    const emailB = `p17_b_${ts}@test.local`;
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

  beforeAll(async () => {
    for (const id of [teacherAId, teacherBId]) {
      const { error } = await adminClient.from("canonical_legal_acceptances").insert(
        ([["terms", LEGAL_TERMS_VERSION], ["privacy", LEGAL_PRIVACY_VERSION], ["teacherResponsibility", LEGAL_TEACHER_RESPONSIBILITY_VERSION]] as const)
          .map(([document_type, document_version]) => ({ user_id: id, document_type, document_version, acceptance_source: "signup" })),
      );
      if (error) throw new Error(error.message);
    }
    courseA = (await adminClient.from("courses").insert({ user_id: teacherAId, name: "Curso A ficticio", level: "6° Básico" }).select("id").single()).data.id;
    courseB = (await adminClient.from("courses").insert({ user_id: teacherBId, name: "Curso B ficticio", level: "6° Básico" }).select("id").single()).data.id;
  });

  afterAll(async () => {
    if (teacherAId) await adminClient.auth.admin.deleteUser(teacherAId);
    if (teacherBId) await adminClient.auth.admin.deleteUser(teacherBId);
  });

  const form = (values: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(values)) fd.set(k, v);
    return fd;
  };
  const rows = async (userId: string) => (await adminClient.from("reinforcement_suggestions").select("*").eq("user_id", userId)).data;

  it("crea en borrador, revisa, anota y elimina", async () => {
    currentSupabaseClient = clientTeacherA;
    expect(await createManualReinforcementSuggestion(form({ course_id: courseA, title: "Refuerzo", summary: "Practicar fracciones", suggested_actions: "Guía\nJuego" }))).toEqual({ success: true });
    const [s] = await getReinforcementSuggestions({ courseId: courseA });
    expect(s).toMatchObject({ status: "draft", source_type: "manual" });
    await updateReinforcementSuggestionStatus(s.id, "reviewed");
    await updateReinforcementTeacherNotes(s.id, "Nota docente");
    expect((await rows(teacherAId))[0]).toMatchObject({ status: "reviewed", teacher_notes: "Nota docente" });
    await deleteReinforcementSuggestion(s.id);
    expect(await rows(teacherAId)).toHaveLength(0);
  });

  it("sin proveedor de IA falla y no guarda nada", async () => {
    currentSupabaseClient = clientTeacherA;
    await expect(generateReinforcementSuggestion({ courseId: courseA, idempotencyKey: crypto.randomUUID() })).rejects.toThrow(/respuesta inválida o incompleta/);
    expect(await rows(teacherAId)).toHaveLength(0);
  });

  it("otro docente no ve ni altera, ni crea sobre un curso ajeno", async () => {
    currentSupabaseClient = clientTeacherA;
    await createManualReinforcementSuggestion(form({ title: "De A", summary: "Resumen de A" }));
    const [s] = await rows(teacherAId);
    currentSupabaseClient = clientTeacherB;
    expect(await getReinforcementSuggestions()).toEqual([]);
    await updateReinforcementSuggestionStatus(s.id, "archived");
    await deleteReinforcementSuggestion(s.id);
    expect((await rows(teacherAId))[0].status).toBe("draft");
    expect((await createManualReinforcementSuggestion(form({ course_id: courseA, title: "Ajeno", summary: "Ajeno" }))).error).toBeDefined();
    expect(await rows(teacherBId)).toHaveLength(0);
  });
});
