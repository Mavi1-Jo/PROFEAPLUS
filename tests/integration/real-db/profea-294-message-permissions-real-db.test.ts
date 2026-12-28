/**
 * PROFEA-294 — permisos sobre comunicaciones, comprobados en el servidor y en la base:
 * nadie crea mensajes sobre cursos o alumnos ajenos, y sin sesión no se hace nada.
 * Ver/editar/aprobar/abrir/eliminar entre docentes: profea-28-guardian-messages-real-db.
 */
import { execFileSync } from "node:child_process";
import { createClient as createSupabaseJsClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  deleteMessage,
  getMessages,
  recordWhatsAppDeepLinkOpened,
  saveMessage,
  updateMessageDraftStatus,
} from "@/app/actions/messages";
import { GET as getStudents } from "@/app/api/students/route";
import { NextRequest } from "next/server";

let currentSupabaseClient: SupabaseClient;

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => currentSupabaseClient }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn(async () => undefined),
  isLegalAcceptanceRequiredError: vi.fn(() => false),
}));

function localCredentials() {
  const raw = execFileSync("npx", ["supabase", "status", "--output", "json"], { encoding: "utf8" });
  const parsed = JSON.parse(raw.substring(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  const apiUrl: string = parsed.API_URL;
  if (!["127.0.0.1", "localhost"].includes(new URL(apiUrl).hostname)) throw new Error("REMOTE_SUPABASE_FORBIDDEN");
  return { apiUrl, serviceRoleKey: parsed.SERVICE_ROLE_KEY || parsed.SECRET_KEY, anonKey: parsed.ANON_KEY || parsed.PUBLISHABLE_KEY };
}

describe("PROFEA-294: permisos sobre mensajes (Postgres real)", () => {
  let admin: SupabaseClient;
  let ownerId: string;
  let otherId: string;
  let owner: SupabaseClient;
  let other: SupabaseClient;
  let anonymous: SupabaseClient;
  let courseId: string;
  let studentId: string;
  let messageId: string;

  const message = (course: string | null, student: string | null) => ({
    courseId: course,
    studentId: student,
    messageType: "aviso",
    tone: "neutral",
    inputContext: null,
    outputText: "Texto de prueba",
  });

  beforeAll(async () => {
    const creds = localCredentials();
    admin = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const password = "TestPassword123!";
    const signedIn = async (email: string) => {
      const id = (await admin.auth.admin.createUser({ email, password, email_confirm: true })).data.user!.id;
      const session = await createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } })
        .auth.signInWithPassword({ email, password });
      const client = createSupabaseJsClient(creds.apiUrl, creds.anonKey, {
        auth: { persistSession: false },
        global: { headers: { Authorization: `Bearer ${session.data.session!.access_token}` } },
      });
      client.auth.getUser = (async () => ({ data: { user: { id } }, error: null })) as unknown as typeof client.auth.getUser;
      return { id, client };
    };
    const ts = Date.now();
    ({ id: ownerId, client: owner } = await signedIn(`p294_a_${ts}@test.local`));
    ({ id: otherId, client: other } = await signedIn(`p294_b_${ts}@test.local`));
    anonymous = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });

    const course = await admin.from("courses").insert({ user_id: ownerId, name: "Curso 294", level: "1" }).select("id").single();
    expect(course.error).toBeNull();
    courseId = course.data!.id;
    const student = await admin.from("students").insert({ user_id: ownerId, course_id: courseId, first_name: "Est", last_name: "Uno" }).select("id").single();
    expect(student.error).toBeNull();
    studentId = student.data!.id;

    currentSupabaseClient = owner;
    messageId = (await saveMessage(message(courseId, studentId))).messageId!;
  });

  afterAll(async () => {
    if (!admin) return;
    await admin.from("messages").delete().in("user_id", [ownerId, otherId]);
    await admin.from("students").delete().eq("user_id", ownerId);
    await admin.from("courses").delete().eq("user_id", ownerId);
    await admin.auth.admin.deleteUser(ownerId);
    await admin.auth.admin.deleteUser(otherId);
  });

  it("otro docente no puede crear mensajes sobre un curso o alumno ajeno", async () => {
    currentSupabaseClient = other;
    await expect(saveMessage(message(courseId, null))).rejects.toThrow();
    await expect(saveMessage(message(null, studentId))).rejects.toThrow();
    const rows = await admin.from("messages").select("id").eq("user_id", otherId);
    expect(rows.data).toHaveLength(0);
  });

  it("sin sesión, ninguna acción crea, cambia ni borra", async () => {
    currentSupabaseClient = anonymous;
    await expect(saveMessage(message(null, null))).rejects.toThrow();
    await expect(updateMessageDraftStatus(messageId, "approved", "Cambiado")).rejects.toThrow();
    await expect(deleteMessage(messageId)).rejects.toThrow();
    expect((await recordWhatsAppDeepLinkOpened(messageId)).success).toBe(false);
    expect(await getMessages().catch(() => [])).toHaveLength(0);

    const intact = await admin.from("messages").select("draft_status, edited_text, whatsapp_opened_at").eq("id", messageId).single();
    expect(intact.data).toEqual({ draft_status: "draft", edited_text: null, whatsapp_opened_at: null });
  });

  it("PROFEA-295: otro docente no ve el mensaje ni conociendo su identificador o el enlace del curso", async () => {
    const byId = await other.from("messages").select("id").eq("id", messageId);
    expect(byId.data ?? []).toHaveLength(0);

    const studentsOfCourse = () => getStudents(new NextRequest(`http://localhost/api/students?courseId=${courseId}`));
    currentSupabaseClient = owner;
    expect(await (await studentsOfCourse()).json()).toHaveLength(1);
    currentSupabaseClient = other;
    expect(await (await studentsOfCourse()).json()).toHaveLength(0);
    currentSupabaseClient = anonymous;
    expect((await studentsOfCourse()).status).toBe(401);
  });

  it("sin sesión, la base tampoco entrega ni acepta mensajes", async () => {
    const read = await anonymous.from("messages").select("id").eq("id", messageId);
    expect(read.data ?? []).toHaveLength(0);
    const write = await anonymous.from("messages").update({ edited_text: "Cambiado" }).eq("id", messageId).select("id");
    expect(write.data ?? []).toHaveLength(0);
  });
});
