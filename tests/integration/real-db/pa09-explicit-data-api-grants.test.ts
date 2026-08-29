import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { Client } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A_ID = "00000000-0000-4000-a009-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-a009-000000000002";

describe("PA09 — Explicit Data API Object Grants and Portability Verification", () => {
  let pgClient: Client;
  let adminClient: SupabaseClient;
  let teacherAClient: SupabaseClient;
  let teacherBClient: SupabaseClient;

  async function cleanupPa09Fixtures() {
    const targetUserIds = [TEACHER_A_ID, TEACHER_B_ID];

    // 1. Child application rows created by PA09
    await adminClient.from("monthly_plans").delete().in("user_id", targetUserIds);
    await adminClient.from("courses").delete().in("user_id", targetUserIds);

    // 2. Entitlements created by PA09
    await adminClient.from("user_entitlements").delete().in("user_id", targetUserIds);

    // 3. Dedicated auth users created exclusively for PA09
    for (const uid of targetUserIds) {
      await adminClient.auth.admin.deleteUser(uid).catch(() => null);
    }
  }

  beforeAll(async () => {
    pgClient = new Client({ connectionString: DATABASE_URL });
    await pgClient.connect();

    adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

    // Deterministic pre-clean to recover from previous interrupted runs or contaminated state
    await cleanupPa09Fixtures();

    await adminClient.auth.admin.createUser({ id: TEACHER_A_ID, email: "teacher_a_pa09@example.com", password: "Password123!", email_confirm: true }).catch(() => null);
    await adminClient.auth.admin.createUser({ id: TEACHER_B_ID, email: "teacher_b_pa09@example.com", password: "Password123!", email_confirm: true }).catch(() => null);

    teacherAClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    teacherBClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });

    await teacherAClient.auth.signInWithPassword({ email: "teacher_a_pa09@example.com", password: "Password123!" });
    await teacherBClient.auth.signInWithPassword({ email: "teacher_b_pa09@example.com", password: "Password123!" });

    // Explicitly model Teacher A as active Profe A+ paid teacher for cumulative course testing
    await adminClient.from("user_entitlements").upsert({
      user_id: TEACHER_A_ID,
      plan_key: "profea_plus",
      status: "active"
    }, { onConflict: "user_id" });
  });

  afterAll(async () => {
    try {
      if (adminClient) {
        await cleanupPa09Fixtures();
      }
    } finally {
      if (pgClient) {
        await pgClient.end().catch(() => null);
      }
    }
  });

  test("1. Catalog Enumeration: all project public tables exist and have RLS enabled", async () => {
    const res = await pgClient.query(`
      SELECT c.relname as table_name, c.relrowsecurity as rls_enabled
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
      ORDER BY c.relname;
    `);

    expect(res.rows.length).toBeGreaterThanOrEqual(45);
    for (const row of res.rows) {
      expect(row.rls_enabled).toBe(true);
    }
  });

  test("2. Anonymous Role: has zero direct DML table privileges", async () => {
    const res = await pgClient.query(`
      SELECT table_name, privilege_type
      FROM information_schema.table_privileges
      WHERE table_schema = 'public' AND grantee = 'anon'
        AND privilege_type IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE');
    `);

    expect(res.rows).toEqual([]);
  });

  test("3. Authenticated Role: courses and monthly_plans table privileges are granted", async () => {
    const res = await pgClient.query(`
      SELECT table_name, string_agg(privilege_type, ', ' ORDER BY privilege_type) as privs
      FROM information_schema.table_privileges
      WHERE table_schema = 'public' AND grantee = 'authenticated'
        AND table_name IN ('courses', 'monthly_plans', 'students', 'evaluations')
      GROUP BY table_name;
    `);

    expect(res.rows.length).toBe(4);
    for (const row of res.rows) {
      expect(row.privs).toContain("SELECT");
      expect(row.privs).toContain("INSERT");
      expect(row.privs).toContain("UPDATE");
      expect(row.privs).toContain("DELETE");
    }
  });

  test("4. Service Role: has required server-side DML privileges on application tables", async () => {
    const res = await pgClient.query(`
      SELECT table_name, string_agg(privilege_type, ', ' ORDER BY privilege_type) as privs
      FROM information_schema.table_privileges
      WHERE table_schema = 'public' AND grantee = 'service_role'
        AND table_name IN ('courses', 'monthly_plans', 'student_memories', 'user_entitlements')
      GROUP BY table_name;
    `);

    expect(res.rows.length).toBe(4);
    for (const row of res.rows) {
      expect(row.privs).toContain("SELECT");
      expect(row.privs).toContain("INSERT");
    }
  });

  test("5. Authenticated DML Execution: Teacher A can insert and select own course", async () => {
    const courseName = "Matemáticas Test Grants " + Date.now();
    const insertRes = await teacherAClient
      .from("courses")
      .insert({ name: courseName, user_id: TEACHER_A_ID } as never)
      .select()
      .single();

    expect(insertRes.error).toBeNull();
    const data = insertRes.data as { id: string; name: string } | null;
    expect(data).toBeDefined();
    expect(data?.name).toBe(courseName);

    const selectRes = await teacherAClient
      .from("courses")
      .select("id, name")
      .eq("id", data!.id)
      .single();

    expect(selectRes.error).toBeNull();
    const selectedData = selectRes.data as { id: string; name: string } | null;
    expect(selectedData?.id).toBe(data!.id);
  });

  test("6. RLS Enforcement: Teacher B cannot read Teacher A course", async () => {
    const courseName = "Matemáticas Secret A " + Date.now();
    const insertRes = await teacherAClient
      .from("courses")
      .insert({ name: courseName, user_id: TEACHER_A_ID } as never)
      .select()
      .single();

    const createdCourse = insertRes.data as { id: string; name: string } | null;
    expect(createdCourse).toBeDefined();

    const crossRead = await teacherBClient
      .from("courses")
      .select("id, name")
      .eq("id", createdCourse!.id);

    expect(crossRead.data).toEqual([]);
  });

  test("7. Monthly Plans DML: Teacher A can insert and read monthly plan", async () => {
    const insertPlan = await teacherAClient
      .from("monthly_plans")
      .insert({
        user_id: TEACHER_A_ID,
        subject: "Ciencias Naturales",
        level: "6to Básico",
        month_year: "2026-08",
        status: "draft"
      } as never)
      .select()
      .single();

    expect(insertPlan.error).toBeNull();
    const planData = insertPlan.data as { subject: string } | null;
    expect(planData?.subject).toBe("Ciencias Naturales");
  });

  test("8. Public RPC Function: RPC functions exist and remain defined in public schema", async () => {
    const res = await pgClient.query(`
      SELECT routine_name, routine_type
      FROM information_schema.routines
      WHERE routine_schema = 'public'
        AND routine_name = 'profea_resolve_test_prep_share_link';
    `);

    expect(res.rows.length).toBe(1);
    expect(res.rows[0].routine_name).toBe("profea_resolve_test_prep_share_link");
  });
});
