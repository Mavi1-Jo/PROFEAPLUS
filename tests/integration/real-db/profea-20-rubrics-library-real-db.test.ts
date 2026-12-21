/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-20: biblioteca de rúbricas (acciones rubrics.ts + rubrics-persistence.ts) contra Postgres local real.
 * Crear, listar, editar/guardar, archivar, eliminar borrador y aislamiento entre docentes.
 * Security Sanitized: Local Supabase credentials fetched dynamically via CLI; zero literal secrets, zero env-local reads.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import { createRubric, getRubrics, getRubric, updateRubric, archiveRubric, deleteRubric, getRubricDeleteEligibility } from "@/app/actions/rubrics";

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

describe("PROFEA-20 — biblioteca de rúbricas (Postgres real)", () => {
  let adminClient: ReturnType<typeof createSupabaseJsClient>;
  let teacherAId: string;
  let teacherBId: string;
  let clientTeacherA: any;
  let clientTeacherB: any;
  const criteria = [
    { name: "Ortografía", description: "Uso de tildes", maxPoints: 5 },
    { name: "Argumentos", description: "Calidad", maxPoints: 10 },
  ];

  async function cleanup(id: string | undefined) {
    if (!id) return;
    await (adminClient as any).from("teacher_rubrics").delete().eq("user_id", id);
  }

  beforeAll(async () => {
    const creds = getLocalSupabaseCredentials();
    process.env.NEXT_PUBLIC_SUPABASE_URL = creds.apiUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = creds.serviceRoleKey;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = creds.anonKey;
    adminClient = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const ts = Date.now();
    const pw = "TestPassword123!";
    const emailA = `p20_a_${ts}@test.local`;
    const emailB = `p20_b_${ts}@test.local`;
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

  it("crea una rúbrica con puntaje total calculado y la entrega al editor con nombre y criterios", async () => {
    currentSupabaseClient = clientTeacherA;
    const res = await createRubric("Ensayo Histórico", criteria);
    expect(res.success).toBe(true);
    const id = res.id!;
    const row = await (adminClient as any).from("teacher_rubrics").select("*").eq("id", id).single();
    expect(row.data.user_id).toBe(teacherAId);
    expect(row.data.status).toBe("draft");
    expect(Number(row.data.total_score)).toBe(15);

    const got = await getRubric(id);
    expect(got.success).toBe(true);
    if (got.success) {
      expect(got.rubric.name).toBe("Ensayo Histórico");
      expect(got.rubric.criteria_json).toEqual(criteria);
    }
    const list = await getRubrics();
    expect(list.map((r) => r.id)).toContain(id);
  });

  it("edita y guarda: los cambios persisten; datos inválidos no modifican la rúbrica", async () => {
    currentSupabaseClient = clientTeacherA;
    const id = (await createRubric("Original", criteria)).id!;
    const newCriteria = [{ name: "Solo uno", description: "d", maxPoints: 7 }];
    expect((await updateRubric(id, "Editada", newCriteria)).success).toBe(true);
    const row = await (adminClient as any).from("teacher_rubrics").select("title, criteria, total_score").eq("id", id).single();
    expect(row.data.title).toBe("Editada");
    expect(row.data.criteria).toEqual(newCriteria);
    expect(Number(row.data.total_score)).toBe(7);

    await expect(updateRubric(id, "   ", newCriteria)).rejects.toThrow();
    await expect(updateRubric(id, "Sin criterios", [])).rejects.toThrow();
    const same = await (adminClient as any).from("teacher_rubrics").select("title").eq("id", id).single();
    expect(same.data.title).toBe("Editada");
  });

  it("borrador se elimina; no se archiva directo; una activa se archiva y queda inmutable", async () => {
    currentSupabaseClient = clientTeacherA;
    const archivedId = (await createRubric("Para archivar", criteria)).id!;
    const draftId = (await createRubric("Borrador", criteria)).id!;

    expect((await getRubricDeleteEligibility(draftId))).toEqual({ success: true, canDelete: true });
    await deleteRubric(draftId);
    const gone = await (adminClient as any).from("teacher_rubrics").select("id").eq("id", draftId);
    expect(gone.data).toHaveLength(0);

    // Regla de BD: un borrador no puede archivarse directamente (draft -> archived inválido).
    await expect(archiveRubric(archivedId)).rejects.toThrow();
    const stillDraft = await (adminClient as any).from("teacher_rubrics").select("status").eq("id", archivedId).single();
    expect(stillDraft.data.status).toBe("draft");

    // La UI actual no ofrece activar rúbricas; se activa por service role para ejercitar el archivado.
    const act = await (adminClient as any).from("teacher_rubrics").update({ status: "active" }).eq("id", archivedId);
    expect(act.error).toBeNull();
    await archiveRubric(archivedId);
    const row = await (adminClient as any).from("teacher_rubrics").select("status").eq("id", archivedId).single();
    expect(row.data.status).toBe("archived");
    await expect(updateRubric(archivedId, "Tras archivar", criteria)).rejects.toThrow();
    expect(await getRubricDeleteEligibility(archivedId)).toEqual({ success: true, canDelete: false });
    await expect(deleteRubric(archivedId)).rejects.toThrow();
    const still = await (adminClient as any).from("teacher_rubrics").select("title").eq("id", archivedId).single();
    expect(still.data.title).toBe("Para archivar");
  });

  it("aísla rúbricas entre docentes (lectura, listado, edición, archivo, borrado)", async () => {
    currentSupabaseClient = clientTeacherA;
    const id = (await createRubric("Privada de A", criteria)).id!;

    currentSupabaseClient = clientTeacherB;
    const got = await getRubric(id);
    expect(got.success).toBe(false);
    expect((await getRubrics()).map((r) => r.id)).not.toContain(id);
    await expect(updateRubric(id, "Hackeada", criteria)).rejects.toThrow();
    await expect(archiveRubric(id)).rejects.toThrow();
    await expect(deleteRubric(id)).rejects.toThrow();

    const intact = await (adminClient as any).from("teacher_rubrics").select("title, status").eq("id", id).single();
    expect(intact.data.title).toBe("Privada de A");
    expect(intact.data.status).toBe("draft");
  });
});
