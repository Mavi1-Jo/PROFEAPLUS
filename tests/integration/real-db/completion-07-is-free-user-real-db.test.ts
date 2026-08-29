import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { Client } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const FREE_TEACHER_ID = "00000000-0000-4000-f000-000000000001";
const TARGET_TEACHER_ID = "00000000-0000-4000-t000-000000000002";
const SYNTHETIC_TEST_UUID_1 = "00000000-0000-4000-a000-000000000001";
const SYNTHETIC_TEST_UUID_2 = "00000000-0000-4000-b000-000000000002";

describe("PA04 / Completion 07 — Real-DB is_free_user Hardening & Cap Enforcement Verification", () => {
  let pgClient: Client;
  let adminClient: SupabaseClient;
  let anonClient: SupabaseClient;
  let freeTeacherClient: SupabaseClient;

  beforeAll(async () => {
    pgClient = new Client({ connectionString: DATABASE_URL });
    await pgClient.connect();

    adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });

    // Ensure test free teacher exists in auth
    await adminClient.auth.admin.createUser({
      id: FREE_TEACHER_ID,
      email: "free_teacher_pa04@example.com",
      password: "Password123!",
      email_confirm: true
    }).catch(() => null);

    freeTeacherClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    await freeTeacherClient.auth.signInWithPassword({
      email: "free_teacher_pa04@example.com",
      password: "Password123!"
    });
  });

  afterAll(async () => {
    if (pgClient) {
      await pgClient.end().catch(() => null);
    }
  });

  test("1. Catalog Verification: public.is_free_user(uuid) exists in schema", async () => {
    const res = await pgClient.query(`
      SELECT p.proname, p.prosecdef, p.provolatile, p.proconfig
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = 'is_free_user';
    `);

    expect(res.rows.length).toBe(1);
    expect(res.rows[0].proname).toBe("is_free_user");
  });

  test("2. Security Definer Verification: prosecdef is strictly true", async () => {
    const res = await pgClient.query(`
      SELECT p.prosecdef
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = 'is_free_user';
    `);

    expect(res.rows[0].prosecdef).toBe(true);
  });

  test("3. Search Path Hardening: proconfig contains explicit safe search_path", async () => {
    const res = await pgClient.query(`
      SELECT p.proconfig
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = 'is_free_user';
    `);

    const proconfig = res.rows[0].proconfig as string[] | null;
    expect(proconfig).not.toBeNull();
    expect(Array.isArray(proconfig)).toBe(true);

    const normalizedConfigs = (proconfig || []).map(c => c.replace(/\s+/g, ""));
    const hasSafeSearchPath = normalizedConfigs.some(c =>
      c === "search_path=public,pg_temp" || c === "search_path=public,pg_temp"
    );
    expect(hasSafeSearchPath).toBe(true);
  });

  test("4. Effective Function Definition: no synthetic test UUID bypass in live pg_proc body", async () => {
    const res = await pgClient.query(`
      SELECT pg_get_functiondef(p.oid) as function_def
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = 'is_free_user';
    `);

    expect(res.rows.length).toBe(1);
    const functionDef = res.rows[0].function_def as string;
    expect(functionDef).toBeDefined();

    // Must not contain any synthetic test UUID branches
    expect(functionDef).not.toContain(SYNTHETIC_TEST_UUID_1);
    expect(functionDef).not.toContain(SYNTHETIC_TEST_UUID_2);
    expect(functionDef).not.toMatch(/synthetic\s+test/i);
  });

  test("5. Privilege Revocation: PUBLIC lacks EXECUTE on is_free_user", async () => {
    const res = await pgClient.query(`
      SELECT has_function_privilege('public', 'public.is_free_user(uuid)', 'EXECUTE') as has_priv;
    `);

    expect(res.rows[0].has_priv).toBe(false);
  });

  test("6. Privilege Revocation: anon role lacks EXECUTE on is_free_user", async () => {
    const res = await pgClient.query(`
      SELECT has_function_privilege('anon', 'public.is_free_user(uuid)', 'EXECUTE') as has_priv;
    `);

    expect(res.rows[0].has_priv).toBe(false);
  });

  test("7. Privilege Revocation: authenticated role lacks EXECUTE on is_free_user", async () => {
    const res = await pgClient.query(`
      SELECT has_function_privilege('authenticated', 'public.is_free_user(uuid)', 'EXECUTE') as has_priv;
    `);

    expect(res.rows[0].has_priv).toBe(false);
  });

  test("8. Privileged Execution: service_role / postgres retain EXECUTE for internal cap triggers", async () => {
    const res = await pgClient.query(`
      SELECT
        has_function_privilege('service_role', 'public.is_free_user(uuid)', 'EXECUTE') as service_priv,
        has_function_privilege('postgres', 'public.is_free_user(uuid)', 'EXECUTE') as postgres_priv;
    `);

    expect(res.rows[0].service_priv).toBe(true);
    expect(res.rows[0].postgres_priv).toBe(true);
  });

  test("9. RPC Execution Denial: authenticated client cannot directly invoke is_free_user", async () => {
    const rpcRes = await freeTeacherClient.rpc("is_free_user" as never, { p_user_id: TARGET_TEACHER_ID } as never);
    expect(rpcRes.error).toBeDefined();
    expect(rpcRes.error?.code).toMatch(/42501|PGRST/);
  });

  test("10. RPC Execution Denial: anon client cannot directly invoke is_free_user", async () => {
    const rpcRes = await anonClient.rpc("is_free_user" as never, { p_user_id: TARGET_TEACHER_ID } as never);
    expect(rpcRes.error).toBeDefined();
    expect(rpcRes.error?.code).toMatch(/42501|PGRST/);
  });

  test("11. Functional Semantics: synthetic UUID without paid entitlement is resolved as free user", async () => {
    // Direct internal query by privileged connection
    const res1 = await pgClient.query(`SELECT public.is_free_user($1::uuid) as is_free`, [SYNTHETIC_TEST_UUID_1]);
    expect(res1.rows[0].is_free).toBe(true);

    const res2 = await pgClient.query(`SELECT public.is_free_user($1::uuid) as is_free`, [SYNTHETIC_TEST_UUID_2]);
    expect(res2.rows[0].is_free).toBe(true);
  });

  test("12. Internal C07 Enforcement Path: enforce_c07_atomic_resource_caps trigger operates cleanly", async () => {
    // Clean any pre-existing courses for FREE_TEACHER_ID
    await adminClient.from("courses").delete().eq("user_id", FREE_TEACHER_ID);

    // 1st course creation: permitted (under cap of 1 for free users)
    const firstCourse = await freeTeacherClient
      .from("courses")
      .insert({ name: "Curso Libre Permitido " + Date.now(), user_id: FREE_TEACHER_ID } as never)
      .select()
      .single();

    expect(firstCourse.error).toBeNull();
    expect(firstCourse.data).toBeDefined();

    // 2nd course creation: rejected by enforce_c07_atomic_resource_caps trigger
    const secondCourse = await freeTeacherClient
      .from("courses")
      .insert({ name: "Curso Libre Excedido " + Date.now(), user_id: FREE_TEACHER_ID } as never)
      .select()
      .single();

    expect(secondCourse.error).toBeDefined();
    expect(secondCourse.error?.message).toContain("LIMIT_EXCEEDED: courses");
  });
});
