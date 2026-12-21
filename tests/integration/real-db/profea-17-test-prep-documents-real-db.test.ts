/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-17: acciones de documentos de preparación de pruebas (test-prep) contra Postgres local real.
 * Sin IA (fuente manual, SAFE_OFF): create/get/update/archive/delete, validación y aislamiento entre docentes.
 * Security Sanitized: Local Supabase credentials fetched dynamically via CLI; zero literal secrets, zero env-local reads.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import {
  createTestPrepDocument,
  getTestPrepDocument,
  updateTestPrepDocument,
  archiveTestPrepDocument,
  deleteTestPrepDocument,
} from "@/app/actions/test-prep";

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

describe("PROFEA-17 — documentos de preparación de pruebas (Postgres real, sin IA)", () => {
  let adminClient: ReturnType<typeof createSupabaseJsClient>;
  let teacherAId: string;
  let teacherBId: string;
  let clientTeacherA: any;
  let clientTeacherB: any;

  async function cleanup(id: string | undefined) {
    if (!id) return;
    await (adminClient as any).from("test_prep_documents").delete().eq("user_id", id);
  }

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

  it("crea un documento manual en borrador propio y lo lee de vuelta", async () => {
    currentSupabaseClient = clientTeacherA;
    const res = await createTestPrepDocument({ title: "Prueba Unidad 1", subject: "Matemáticas", level: "1ro Medio", contents_text: "Funciones lineales" });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const row = await (adminClient as any).from("test_prep_documents").select("*").eq("id", res.data.id).single();
    expect(row.error).toBeNull();
    expect(row.data.user_id).toBe(teacherAId);
    expect(row.data.title).toBe("Prueba Unidad 1");
    expect(row.data.status).not.toBe("published");
    const got = await getTestPrepDocument(res.data.id);
    expect(got.ok).toBe(true);
  });

  it("rechaza entradas inválidas sin crear filas", async () => {
    currentSupabaseClient = clientTeacherA;
    const res = await createTestPrepDocument({ title: "", subject: "Matemáticas" } as any);
    expect(res.ok).toBe(false);
    const rows = await (adminClient as any).from("test_prep_documents").select("id").eq("user_id", teacherAId);
    expect(rows.data).toHaveLength(0);
  });

  it("actualiza, archiva (y bloquea edición posterior) y elimina un documento propio", async () => {
    currentSupabaseClient = clientTeacherA;
    const created = await createTestPrepDocument({ title: "Original", subject: "Lenguaje" });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const id = created.data.id;

    expect((await updateTestPrepDocument(id, { title: "Editado" })).ok).toBe(true);
    const after = await (adminClient as any).from("test_prep_documents").select("title").eq("id", id).single();
    expect(after.data.title).toBe("Editado");

    expect((await archiveTestPrepDocument(id)).ok).toBe(true);
    const arch = await (adminClient as any).from("test_prep_documents").select("status").eq("id", id).single();
    expect(arch.data.status).toBe("archived");
    const blocked = await updateTestPrepDocument(id, { title: "Tras archivar" });
    expect(blocked.ok).toBe(false);

    expect((await deleteTestPrepDocument(id)).ok).toBe(true);
    const gone = await (adminClient as any).from("test_prep_documents").select("id").eq("id", id);
    expect(gone.data).toHaveLength(0);
  });

  it("aísla documentos entre docentes: B no los lee, edita, archiva ni elimina", async () => {
    currentSupabaseClient = clientTeacherA;
    const created = await createTestPrepDocument({ title: "Privado de A", subject: "Historia" });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const id = created.data.id;

    currentSupabaseClient = clientTeacherB;
    expect((await getTestPrepDocument(id)).ok).toBe(false);
    expect((await updateTestPrepDocument(id, { title: "Hackeado" })).ok).toBe(false);
    expect((await archiveTestPrepDocument(id)).ok).toBe(false);
    expect((await deleteTestPrepDocument(id)).ok).toBe(false);
    const direct = await clientTeacherB.from("test_prep_documents").select("id").eq("id", id);
    expect(direct.data ?? []).toHaveLength(0);

    const intact = await (adminClient as any).from("test_prep_documents").select("title, status").eq("id", id).single();
    expect(intact.data.title).toBe("Privado de A");
    expect(intact.data.status).not.toBe("archived");
  });
});
