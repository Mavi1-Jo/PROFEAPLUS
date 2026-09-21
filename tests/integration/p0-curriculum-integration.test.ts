import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  formatObjectiveWithProvenance,
  parseObjectiveProvenance,
  CANONICAL_BASELINE_OAS,
} from "@/lib/curriculum/curriculum-engine-service";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4NzU2MDB9.ZXlKaGJHY2lPaUpJVXpJMU5pSXNJblI1Y0NJNklrcFhWQ0o5";

describe("P0-01 — Curriculum Engine Integration & Tenant Isolation", () => {
  let adminClient: SupabaseClient;
  let teacherAClient: SupabaseClient;
  let teacherBClient: SupabaseClient;

  const TEACHER_A_ID = "00000000-0000-0000-0000-0000000000c1";
  const TEACHER_B_ID = "00000000-0000-0000-0000-0000000000c2";

  let courseAId: string;
  let planAId: string;
  let testPrepAId: string;

  beforeAll(async () => {
    adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    // Recreate test users
    await adminClient.auth.admin.deleteUser(TEACHER_A_ID).catch(() => null);
    await adminClient.auth.admin.deleteUser(TEACHER_B_ID).catch(() => null);

    const { error: errA } = await adminClient.auth.admin.createUser({
      id: TEACHER_A_ID,
      email: "teacher_curr_a@example.com",
      password: "Password123!",
      email_confirm: true,
    });
    if (errA) console.error("Error creating user A:", errA);

    const { error: errB } = await adminClient.auth.admin.createUser({
      id: TEACHER_B_ID,
      email: "teacher_curr_b@example.com",
      password: "Password123!",
      email_confirm: true,
    });
    if (errB) console.error("Error creating user B:", errB);

    // Give entitlements to both
    await adminClient.from("user_entitlements").upsert([
      { user_id: TEACHER_A_ID, plan_key: "profea_plus", status: "active" },
      { user_id: TEACHER_B_ID, plan_key: "profea_plus", status: "active" },
    ]);

    // Create clients
    teacherAClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });
    teacherBClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });

    await teacherAClient.auth.signInWithPassword({
      email: "teacher_curr_a@example.com",
      password: "Password123!",
    });
    await teacherBClient.auth.signInWithPassword({
      email: "teacher_curr_b@example.com",
      password: "Password123!",
    });

    // Create course for Teacher A
    const { data: courseData } = await adminClient
      .from("courses")
      .insert({
        user_id: TEACHER_A_ID,
        name: "4° Básico Lenguaje",
        level: "4° Básico",
      })
      .select("id")
      .single();
    courseAId = courseData!.id;
  });

  afterAll(async () => {
    if (adminClient) {
      if (planAId) await adminClient.from("monthly_plans").delete().eq("id", planAId);
      if (testPrepAId) await adminClient.from("test_prep_documents").delete().eq("id", testPrepAId);
      if (courseAId) await adminClient.from("courses").delete().eq("id", courseAId);
      await adminClient.auth.admin.deleteUser(TEACHER_A_ID).catch(() => null);
      await adminClient.auth.admin.deleteUser(TEACHER_B_ID).catch(() => null);
    }
  });

  it("persists catalog learning objective in monthly_plans with provenance", async () => {
    const oa = CANONICAL_BASELINE_OAS[0]; // OA 01 Lenguaje
    const formattedObjective = formatObjectiveWithProvenance(oa);

    const { data: plan, error } = await teacherAClient
      .from("monthly_plans")
      .insert({
        user_id: TEACHER_A_ID,
        course_id: courseAId,
        subject: "Lenguaje",
        level: "4° Básico",
        month_year: "2026-10",
        weeks_count: 4,
        general_objective: formattedObjective,
      })
      .select("id, general_objective, subject, level")
      .single();

    expect(error).toBeNull();
    expect(plan).toBeDefined();
    expect(plan!.general_objective).toBe(formattedObjective);
    planAId = plan!.id;

    // Verify provenance parser on loaded data
    const provenance = parseObjectiveProvenance(plan!.general_objective);
    expect(provenance.isCatalog).toBe(true);
    expect(provenance.code).toBe("OA 01");
    expect(provenance.country).toBe("CL");
    expect(provenance.version).toBe("2018");
  });

  it("persists manual fallback objective when no catalog OA is used", async () => {
    const manualObjective = "Objetivo personalizado: Desarrollar lectura silenciosa diaria de 15 minutos.";

    const { data: manualPlan, error } = await teacherAClient
      .from("monthly_plans")
      .insert({
        user_id: TEACHER_A_ID,
        course_id: courseAId,
        subject: "Lenguaje",
        level: "4° Básico",
        month_year: "2026-11",
        weeks_count: 4,
        general_objective: manualObjective,
      })
      .select("id, general_objective")
      .single();

    expect(error).toBeNull();
    expect(manualPlan!.general_objective).toBe(manualObjective);

    const provenance = parseObjectiveProvenance(manualPlan!.general_objective);
    expect(provenance.isCatalog).toBe(false);

    // Clean up
    await adminClient.from("monthly_plans").delete().eq("id", manualPlan!.id);
  });

  it("persists curriculum objective in test_prep_documents", async () => {
    const oa = CANONICAL_BASELINE_OAS[1]; // OA 05 Lenguaje
    const formattedObjective = formatObjectiveWithProvenance(oa);

    const { data: testDoc, error } = await teacherAClient
      .from("test_prep_documents")
      .insert({
        user_id: TEACHER_A_ID,
        course_id: courseAId,
        title: "Evaluación Diagnóstica Lectura",
        subject: "Lenguaje",
        level: "4° Básico",
        contents_text: "Narraciones breves y secuencias de acciones.",
        objective_text: formattedObjective,
        source_type: "manual",
      })
      .select("id, objective_text, title")
      .single();

    expect(error).toBeNull();
    expect(testDoc!.objective_text).toBe(formattedObjective);
    testPrepAId = testDoc!.id;

    const provenance = parseObjectiveProvenance(testDoc!.objective_text);
    expect(provenance.isCatalog).toBe(true);
    expect(provenance.code).toBe("OA 05");
  });

  it("enforces tenant isolation: Teacher B cannot read or modify Teacher A plans or test preps", async () => {
    // 1. Teacher B reading Teacher A's monthly plan
    const { data: plansReadByB } = await teacherBClient
      .from("monthly_plans")
      .select("id, general_objective")
      .eq("id", planAId);

    expect(plansReadByB).toEqual([]); // Protected by RLS

    // 2. Teacher B updating Teacher A's monthly plan
    const { data: updateRes } = await teacherBClient
      .from("monthly_plans")
      .update({ general_objective: "Hacked Objective" })
      .eq("id", planAId)
      .select();

    expect(updateRes).toEqual([]);

    // Verify plan A general_objective is unchanged
    const { data: planACheck } = await adminClient
      .from("monthly_plans")
      .select("general_objective")
      .eq("id", planAId)
      .single();

    expect(planACheck!.general_objective).toContain("[OA 01 | MINEDUC CL 2018]");

    // 3. Teacher B reading Teacher A's test prep document
    const { data: testPrepReadByB } = await teacherBClient
      .from("test_prep_documents")
      .select("id, objective_text")
      .eq("id", testPrepAId);

    expect(testPrepReadByB).toEqual([]); // Protected by RLS
  });
});
