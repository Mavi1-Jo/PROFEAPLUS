/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-12 (REQ-001): gestión de cursos de extremo a extremo con PostgreSQL local real.
 * Ejercita las acciones reales de src/app/actions/courses.ts con clientes autenticados (RLS activo).
 * Solo Supabase local; datos sintéticos; sin red externa.
 */
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import { createCourse, getCourses, updateCourse, getCourseDeletionImpact, deleteCourse } from "@/app/actions/courses";

function getLocalSupabaseCredentials() {
  let apiUrl = "http://127.0.0.1:54321";
  let serviceRoleKey = "";
  let anonKey = "";
  try {
    const cmd = process.platform === "win32" ? "cmd.exe" : "npx";
    const args =
      process.platform === "win32"
        ? ["/c", "npx", "supabase", "status", "--output", "json"]
        : ["supabase", "status", "--output", "json"];
    const raw = execFileSync(cmd, args, { encoding: "utf8", shell: false });
    const jsonStart = raw.indexOf("{");
    const jsonEnd = raw.lastIndexOf("}");
    if (jsonStart !== -1 && jsonEnd !== -1) {
      const parsed = JSON.parse(raw.substring(jsonStart, jsonEnd + 1));
      apiUrl = parsed.API_URL || apiUrl;
      serviceRoleKey = parsed.SERVICE_ROLE_KEY || parsed.SECRET_KEY || "";
      anonKey = parsed.ANON_KEY || parsed.PUBLISHABLE_KEY || "";
    }
  } catch {
    // fallback below
  }
  const urlObj = new URL(apiUrl);
  if (urlObj.hostname !== "127.0.0.1" && urlObj.hostname !== "localhost") {
    throw new Error(`REMOTE_SUPABASE_FORBIDDEN: Target URL ${apiUrl} is not local.`);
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
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// El límite de plan tiene su propia certificación (completion-07); aquí se aísla la gestión de cursos.
vi.mock("@/lib/entitlement-service", () => ({
  assertResourceWithinLimit: vi.fn(async () => undefined),
}));

function form(values: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

describe("PROFEA-12 — gestión de cursos con base real y RLS", () => {
  let adminClient: ReturnType<typeof createSupabaseJsClient>;
  let teacherAId: string;
  let teacherBId: string;
  let clientA: any;
  let clientB: any;

  beforeAll(async () => {
    const creds = getLocalSupabaseCredentials();
    adminClient = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const ts = Date.now();
    const pw = "TestPassword123!";
    const emailA = `courses_a_${ts}@test.local`;
    const emailB = `courses_b_${ts}@test.local`;
    const resA = await adminClient.auth.admin.createUser({ email: emailA, password: pw, email_confirm: true });
    const resB = await adminClient.auth.admin.createUser({ email: emailB, password: pw, email_confirm: true });
    teacherAId = resA.data.user!.id;
    teacherBId = resB.data.user!.id;

    const anonA = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });
    const { data: sA } = await anonA.auth.signInWithPassword({ email: emailA, password: pw });
    const anonB = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });
    const { data: sB } = await anonB.auth.signInWithPassword({ email: emailB, password: pw });

    clientA = createSupabaseJsClient(creds.apiUrl, creds.anonKey, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${sA.session?.access_token}` } },
    });
    clientB = createSupabaseJsClient(creds.apiUrl, creds.anonKey, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${sB.session?.access_token}` } },
    });
    clientA.auth.getUser = async () => ({ data: { user: { id: teacherAId } }, error: null });
    clientB.auth.getUser = async () => ({ data: { user: { id: teacherBId } }, error: null });
  });

  afterAll(async () => {
    for (const id of [teacherAId, teacherBId]) {
      if (adminClient && id) {
        await (adminClient as any).from("students").delete().eq("user_id", id);
        await (adminClient as any).from("courses").delete().eq("user_id", id);
        await adminClient.auth.admin.deleteUser(id);
      }
    }
  });

  it("crea, lista, edita y elimina un curso propio; otro docente no lo ve ni lo modifica", async () => {
    // Crear como A
    currentSupabaseClient = clientA;
    const created = await createCourse(form({ name: "7mo Básico A", level: "7mo Básico", school_name: "Colegio Sintético" }));
    expect(created).toEqual({ success: true });

    const rowsA = await getCourses();
    expect(rowsA).toHaveLength(1);
    const courseId = (rowsA as any[])[0].id as string;
    expect((rowsA as any[])[0]).toMatchObject({ user_id: teacherAId, name: "7mo Básico A", level: "7mo Básico" });

    // Aislamiento: B no ve el curso de A
    currentSupabaseClient = clientB;
    expect(await getCourses()).toHaveLength(0);

    // B no puede editar ni eliminar el curso de A (no hay efecto)
    await updateCourse(courseId, form({ name: "Hackeado" }));
    await deleteCourse(courseId);
    const { data: stillThere } = await (adminClient as any).from("courses").select("name, user_id").eq("id", courseId).single();
    expect(stillThere).toMatchObject({ name: "7mo Básico A", user_id: teacherAId });

    // A edita
    currentSupabaseClient = clientA;
    expect(await updateCourse(courseId, form({ name: "7mo Básico B", level: "7mo Básico", school_name: "" }))).toEqual({ success: true });
    const { data: edited } = await (adminClient as any).from("courses").select("name, school_name").eq("id", courseId).single();
    expect(edited).toMatchObject({ name: "7mo Básico B", school_name: null });

    // Validación: el nombre es obligatorio
    expect(await updateCourse(courseId, form({ name: "   " }))).toEqual({ error: "El nombre del curso es obligatorio." });

    // Con estudiantes asociados no se puede eliminar
    const { error: studentErr } = await (adminClient as any)
      .from("students")
      .insert({ user_id: teacherAId, course_id: courseId, first_name: "Ana", last_name: "Sintética" });
    expect(studentErr).toBeNull();
    const impact = await getCourseDeletionImpact(courseId);
    expect(impact).toMatchObject({ students: 1, canDelete: false });
    expect(await deleteCourse(courseId)).toMatchObject({ error: expect.stringContaining("1 alumno") });
    const { data: kept } = await (adminClient as any).from("courses").select("id").eq("id", courseId);
    expect(kept).toHaveLength(1);

    // Sin dependientes se elimina
    await (adminClient as any).from("students").delete().eq("course_id", courseId);
    expect(await deleteCourse(courseId)).toEqual({ success: true });
    const { data: gone } = await (adminClient as any).from("courses").select("id").eq("id", courseId);
    expect(gone).toHaveLength(0);
  });
});
