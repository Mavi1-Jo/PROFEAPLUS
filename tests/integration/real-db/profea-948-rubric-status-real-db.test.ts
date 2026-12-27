/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-948: activar y archivar rúbricas (acciones reales) contra Postgres local.
 * Solo host local; las credenciales se leen de la CLI de Supabase.
 */
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import { createRubric, getRubrics, changeRubricStatus } from "@/app/actions/rubrics";

let currentClient: any;
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => currentClient }));

function localCredentials() {
  const raw = execFileSync("npx", ["supabase", "status", "--output", "json"], { encoding: "utf8" });
  const parsed = JSON.parse(raw.substring(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  const url = new URL(parsed.API_URL);
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") throw new Error("REMOTE_SUPABASE_FORBIDDEN");
  return { apiUrl: parsed.API_URL, serviceKey: parsed.SERVICE_ROLE_KEY || parsed.SECRET_KEY, anonKey: parsed.ANON_KEY || parsed.PUBLISHABLE_KEY };
}

describe("PROFEA-948 — activar y archivar rúbricas (Postgres real)", () => {
  let admin: any;
  const teachers: { id: string; client: any }[] = [];
  const criteria = [{ name: "Ortografía", description: "Tildes", maxPoints: 5 }];
  const statusOf = async (id: string) => (await admin.from("teacher_rubrics").select("status, archived_at").eq("id", id).single()).data;

  beforeAll(async () => {
    const { apiUrl, serviceKey, anonKey } = localCredentials();
    const auth = { auth: { persistSession: false } };
    admin = createSupabaseJsClient(apiUrl, serviceKey, auth);
    for (const name of ["a", "b"]) {
      const email = `p948_${name}_${Date.now()}@test.local`;
      const password = "TestPassword123!";
      const id = (await admin.auth.admin.createUser({ email, password, email_confirm: true })).data.user!.id;
      const { data } = await createSupabaseJsClient(apiUrl, anonKey, auth).auth.signInWithPassword({ email, password });
      const client: any = createSupabaseJsClient(apiUrl, anonKey, { ...auth, global: { headers: { Authorization: `Bearer ${data.session!.access_token}` } } });
      client.auth.getUser = async () => ({ data: { user: { id } }, error: null });
      teachers.push({ id, client });
    }
  });

  afterAll(async () => {
    for (const { id } of teachers) {
      await admin.from("teacher_rubrics").delete().eq("user_id", id);
      await admin.auth.admin.deleteUser(id);
    }
  });

  it("borrador → activa → archivada, con mensajes claros para los cambios no permitidos", async () => {
    currentClient = teachers[0].client;
    const id = (await createRubric("Ensayo", criteria)).id!;
    expect(await changeRubricStatus(id, "archived")).toEqual({ success: false, error: "Solo se pueden archivar rúbricas activas." });

    expect(await changeRubricStatus(id, "active")).toEqual({ success: true });
    expect((await statusOf(id)).status).toBe("active");
    expect(await changeRubricStatus(id, "active")).toEqual({ success: false, error: "Solo se pueden activar borradores." });

    expect(await changeRubricStatus(id, "archived")).toEqual({ success: true });
    const row = await statusOf(id);
    expect(row.status).toBe("archived");
    expect(row.archived_at).not.toBeNull();
    expect((await getRubrics()).find((r) => r.id === id)?.status).toBe("archived");
  });

  it("otro docente no puede cambiar el estado", async () => {
    currentClient = teachers[0].client;
    const id = (await createRubric("Privada", criteria)).id!;
    currentClient = teachers[1].client;
    expect((await changeRubricStatus(id, "active")).success).toBe(false);
    expect((await statusOf(id)).status).toBe("draft");
  });
});
