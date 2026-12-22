/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-21: alta manual, filtros, edición, archivo, borrado y aislamiento entre docentes. Contra Postgres local real, con datos ficticios.
 */

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import { LEGAL_TERMS_VERSION, LEGAL_PRIVACY_VERSION, LEGAL_TEACHER_RESPONSIBILITY_VERSION } from "@/lib/legal/legal-versions";
import { createQuestionBankItem, getQuestionBankItems, updateQuestionBankItem, archiveQuestionBankItem, deleteQuestionBankItem } from "@/app/actions/question-bank";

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

describe("PROFEA-21 — banco de preguntas (Postgres real, sin IA)", () => {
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

  it("crea, filtra, edita, archiva y elimina una pregunta propia", async () => {
    currentSupabaseClient = clientTeacherA;
    expect(await createQuestionBankItem(form({ course_id: courseA, question_text: "¿Qué es una célula?", subject: "Ciencias", tags: "celula, unidad1" }))).toEqual({ success: true });
    const [item] = await getQuestionBankItems({ courseId: courseA, tag: "unidad1", search: "célula" });
    expect(item.source_type).toBe("manual");
    await updateQuestionBankItem(item.id, form({ course_id: courseA, question_text: "¿Qué es un tejido?", subject: "Ciencias" }));
    expect((await getQuestionBankItems({ search: "tejido" }))).toHaveLength(1);
    await archiveQuestionBankItem(item.id);
    expect(await getQuestionBankItems()).toHaveLength(0);
    expect(await getQuestionBankItems({ status: "archived" })).toHaveLength(1);
    await deleteQuestionBankItem(item.id);
    expect(await getQuestionBankItems({ status: "archived" })).toHaveLength(0);
  });

  it("otro docente no ve ni altera la pregunta, ni la asocia a un curso ajeno", async () => {
    currentSupabaseClient = clientTeacherA;
    await createQuestionBankItem(form({ question_text: "Pregunta de A" }));
    const [item] = await getQuestionBankItems({ search: "Pregunta de A" });
    currentSupabaseClient = clientTeacherB;
    expect(await getQuestionBankItems()).toEqual([]);
    await updateQuestionBankItem(item.id, form({ question_text: "Intrusa" }));
    await archiveQuestionBankItem(item.id);
    await deleteQuestionBankItem(item.id);
    expect((await createQuestionBankItem(form({ course_id: courseA, question_text: "Sobre curso ajeno" }))).error).toBeDefined();
    currentSupabaseClient = clientTeacherA;
    expect((await getQuestionBankItems()).map((q) => q.question_text)).toEqual(["Pregunta de A"]);
  });
});
