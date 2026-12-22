/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-28: redacción de mensajes a apoderados (messages.ts) contra Postgres local real, SAFE_OFF (IA simulada).
 * La IA solo redacta un borrador; nada se guarda ni se envía sin acción del docente. El canal (envío/entrega) es PROFEA-706.
 * Security Sanitized: Local Supabase credentials fetched dynamically via CLI; zero literal secrets, zero env-local reads.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import {
  generateMessage,
  saveMessage,
  getMessages,
  updateMessageDraftStatus,
  deleteMessage,
  recordWhatsAppDeepLinkOpened,
} from "@/app/actions/messages";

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

const aiCalls = vi.hoisted(() => ({ count: 0, lastPrompt: "" }));

vi.mock("@/lib/ai-orchestration", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    runAiOperation: vi.fn(async (input: { prompt?: string }) => {
      aiCalls.count++;
      aiCalls.lastPrompt = String(input?.prompt ?? "");
      return {
        text: JSON.stringify({ subject: "Aviso de reunión", body: "Estimado apoderado, le invitamos a reunión.", call_to_action: "Confirmar asistencia" }),
        metrics: { latencyMs: 100 },
      };
    }),
  };
});

vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: vi.fn(async (params: { execute: (ctx: unknown) => Promise<unknown> }) => {
    const res = await params.execute({});
    return { ok: true, result: res, creditModeUsed: "standard" };
  }),
}));

vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn(async () => undefined),
  isLegalAcceptanceRequiredError: vi.fn(() => false),
}));

describe("PROFEA-28 — mensajes a apoderados (Postgres real, IA simulada)", () => {
  let adminClient: ReturnType<typeof createSupabaseJsClient>;
  let teacherAId: string;
  let teacherBId: string;
  let clientTeacherA: any;
  let clientTeacherB: any;
  let courseId: string;
  const studentIds: string[] = [];
  let evaluationId: string;
  const esIds: string[] = [];

  async function cleanupRows() {
    await (adminClient as any).from("messages").delete().in("user_id", [teacherAId, teacherBId]);
  }

  beforeAll(async () => {
    const creds = getLocalSupabaseCredentials();
    process.env.NEXT_PUBLIC_SUPABASE_URL = creds.apiUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = creds.serviceRoleKey;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = creds.anonKey;
    adminClient = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const ts = Date.now();
    const pw = "TestPassword123!";
    const emailA = `p28_a_${ts}@test.local`;
    const emailB = `p28_b_${ts}@test.local`;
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

    const course = await (adminClient as any).from("courses").insert({ user_id: teacherAId, name: "Curso Secreto Alfa", level: "1" }).select("id").single();
    expect(course.error).toBeNull();
    courseId = course.data.id;
    for (const n of ["Uno", "Dos"]) {
      const st = await (adminClient as any).from("students").insert({ user_id: teacherAId, course_id: courseId, first_name: "Est", last_name: n }).select("id").single();
      expect(st.error).toBeNull();
      studentIds.push(st.data.id);
    }
    const ev = await (adminClient as any).from("evaluations").insert({ user_id: teacherAId, course_id: courseId, title: "Eval A", max_score: 10 }).select("id").single();
    expect(ev.error).toBeNull();
    evaluationId = ev.data.id;
    for (const sid of studentIds) {
      const es = await (adminClient as any).from("evaluation_students").insert({ user_id: teacherAId, evaluation_id: evaluationId, student_id: sid, course_id: courseId }).select("id").single();
      expect(es.error).toBeNull();
      esIds.push(es.data.id);
    }
  });

  afterAll(async () => {
    if (adminClient && teacherAId) {
      await cleanupRows();
      await (adminClient as any).from("evaluation_students").delete().eq("user_id", teacherAId);
      await (adminClient as any).from("evaluations").delete().eq("user_id", teacherAId);
      await (adminClient as any).from("students").delete().eq("user_id", teacherAId);
      await (adminClient as any).from("courses").delete().eq("user_id", teacherAId);
      await adminClient.auth.admin.deleteUser(teacherAId);
    }
    if (adminClient && teacherBId) await adminClient.auth.admin.deleteUser(teacherBId);
  });

  beforeEach(async () => {
    await cleanupRows();
  });

  const draft = () => ({
    courseId,
    studentId: studentIds[0],
    messageType: "reunion",
    tone: "formal",
    inputContext: "Reunión de curso el viernes",
    outputText: "Estimado apoderado, le invitamos a reunión.",
  });

  it("generar solo redacta un borrador: no guarda nada ni envía", async () => {
    currentSupabaseClient = clientTeacherA;
    aiCalls.count = 0;
    const out = await generateMessage({ courseId, studentId: studentIds[0], messageType: "reunion", tone: "formal", context: "Reunión el viernes" });
    expect(out.subject).toBe("Aviso de reunión");
    expect(aiCalls.count).toBe(1);
    const rows = await (adminClient as any).from("messages").select("id").eq("user_id", teacherAId);
    expect(rows.data).toHaveLength(0);
    await expect(generateMessage({ courseId, studentId: null, messageType: "", tone: "", context: null })).rejects.toThrow();
    expect(aiCalls.count).toBe(1);
  });

  it("el docente guarda el borrador, lo edita, lo aprueba y recién ahí queda aprobado", async () => {
    currentSupabaseClient = clientTeacherA;
    const saved = await saveMessage(draft());
    expect(saved.success).toBe(true);
    const id = saved.messageId!;
    let row = await (adminClient as any).from("messages").select("user_id, draft_status, approved_at, output_text, whatsapp_opened_at").eq("id", id).single();
    expect(row.data.user_id).toBe(teacherAId);
    expect(row.data.draft_status).toBe("draft");
    expect(row.data.approved_at).toBeNull();
    expect(row.data.whatsapp_opened_at).toBeNull();

    await updateMessageDraftStatus(id, "draft", "Texto corregido por el docente");
    row = await (adminClient as any).from("messages").select("draft_status, edited_text").eq("id", id).single();
    expect(row.data.draft_status).toBe("edited");
    expect(row.data.edited_text).toBe("Texto corregido por el docente");

    await updateMessageDraftStatus(id, "approved");
    row = await (adminClient as any).from("messages").select("draft_status, approved_at").eq("id", id).single();
    expect(row.data.draft_status).toBe("approved");
    expect(row.data.approved_at).not.toBeNull();

    await expect(updateMessageDraftStatus(id, "inventado")).rejects.toThrow("Estado de borrador inválido");
    const list = await getMessages();
    expect(list.map((m: any) => m.id)).toContain(id);
  });

  it("abrir WhatsApp registra la apertura y aprueba; eliminar borra el mensaje", async () => {
    currentSupabaseClient = clientTeacherA;
    const id = (await saveMessage(draft())).messageId!;
    expect((await recordWhatsAppDeepLinkOpened(id, "+56 9 **** 1234")).success).toBe(true);
    const row = await (adminClient as any).from("messages").select("draft_status, delivery_channel, whatsapp_opened_at").eq("id", id).single();
    expect(row.data.draft_status).toBe("approved");
    expect(row.data.delivery_channel).toBe("whatsapp_deeplink");
    expect(row.data.whatsapp_opened_at).not.toBeNull();
    await deleteMessage(id);
    const gone = await (adminClient as any).from("messages").select("id").eq("id", id);
    expect(gone.data).toHaveLength(0);
  });

  it("aísla mensajes entre docentes", async () => {
    currentSupabaseClient = clientTeacherA;
    const id = (await saveMessage(draft())).messageId!;

    currentSupabaseClient = clientTeacherB;
    expect((await getMessages()).map((m: any) => m.id)).not.toContain(id);
    await updateMessageDraftStatus(id, "approved", "Hackeado").catch(() => undefined);
    await recordWhatsAppDeepLinkOpened(id);
    await deleteMessage(id).catch(() => undefined);
    const intact = await (adminClient as any).from("messages").select("draft_status, edited_text, whatsapp_opened_at").eq("id", id).single();
    expect(intact.data.draft_status).toBe("draft");
    expect(intact.data.edited_text).toBeNull();
    expect(intact.data.whatsapp_opened_at).toBeNull();
  });

  it("generar con curso/alumno de otro docente no filtra sus datos al prompt de IA", async () => {
    currentSupabaseClient = clientTeacherA;
    await generateMessage({ courseId, studentId: studentIds[0], messageType: "aviso", tone: "neutral", context: null });
    // control: con su propio alumno el contexto seguro incluye un alias anonimizado (nunca el nombre real)
    expect(aiCalls.lastPrompt).toContain("- Estudiante: Estudiante");
    expect(aiCalls.lastPrompt).not.toContain("Curso Secreto Alfa");
    expect(aiCalls.lastPrompt).not.toContain("Uno");

    currentSupabaseClient = clientTeacherB;
    aiCalls.lastPrompt = "";
    const before = aiCalls.count;
    await generateMessage({ courseId, studentId: studentIds[0], messageType: "aviso", tone: "neutral", context: null });
    expect(aiCalls.count).toBe(before + 1);
    // B no puede leer el alumno ni el curso de A: no hay alias de estudiante ni etiqueta de curso
    expect(aiCalls.lastPrompt).not.toContain("- Estudiante:");
    expect(aiCalls.lastPrompt).not.toContain("- Curso:");
    expect(aiCalls.lastPrompt).not.toContain("Curso Secreto Alfa");
    expect(aiCalls.lastPrompt).not.toContain(studentIds[0]);
    expect(aiCalls.lastPrompt).not.toContain(courseId);
    const stored = await (adminClient as any).from("messages").select("id").eq("user_id", teacherBId);
    expect(stored.data).toHaveLength(0);
  });
});
