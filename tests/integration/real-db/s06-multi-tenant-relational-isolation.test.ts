import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { generateTeachingResource } from "@/app/actions/resources";
import { generateQuestionBankItems } from "@/app/actions/question-bank";

// Local Supabase configuration
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

// Synthetic UUIDs for Teacher A and Teacher B
const TEACHER_A_ID = "00000000-0000-4000-e060-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-b000-000000000002";

// Admin service-role client for setup/cleanup ONLY
const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

describe("S06 — Multi-Tenant Relational Isolation Suite", () => {
  let teacherAClient: SupabaseClient;
  let teacherBClient: SupabaseClient;

  let courseA: string;
  let courseA2: string;
  let courseB: string;

  let studentA: string;
  let studentB: string;

  let evalA: string;
  let evalB: string;

  let rubricA: string;
  let rubricB: string;

  beforeAll(async () => {
    // 1. Ensure test auth users exist in auth.users
    await adminClient.auth.admin.createUser({ id: TEACHER_A_ID, email: "teacher_a_s06_e060@example.com", password: "Password123!", email_confirm: true }).catch(() => null);
    await adminClient.auth.admin.createUser({ id: TEACHER_B_ID, email: "teacher_b_s06@example.com", password: "Password123!", email_confirm: true }).catch(() => null);

    // 2. Initialize authenticated clients for Teacher A and Teacher B
    teacherAClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    teacherBClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });

    await teacherAClient.auth.signInWithPassword({ email: "teacher_a_s06_e060@example.com", password: "Password123!" });
    await teacherBClient.auth.signInWithPassword({ email: "teacher_b_s06@example.com", password: "Password123!" });

    // 3. Clean synthetic test fixtures
    await adminClient.from("grading_records").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("pedagogical_reports").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("teacher_rubrics").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("private_grading_attachments").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("institutional_documents").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("test_prep_exports").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("test_prep_questions").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("test_prep_documents").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("monthly_plans").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("reinforcement_suggestions").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("messages").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("teacher_tasks").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("alerts").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("system_events").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("gradebook_entries").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("assessment_submissions").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("evaluation_students").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("quality_checks").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("student_memories").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("question_bank_items").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("teaching_resources").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("evaluations").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("students").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("courses").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);

    // Explicitly model Teacher A as active Profe A+ paid teacher for multi-course fixture
    await adminClient.from("user_entitlements").upsert({
      user_id: TEACHER_A_ID,
      plan_key: "profea_plus",
      status: "active"
    }, { onConflict: "user_id" });

    // 4. Insert Courses via authenticated clients
    const { data: cA, error: errCA } = await teacherAClient.from("courses").insert({ name: "Matemáticas 8A", user_id: TEACHER_A_ID }).select().single();
    const { data: cA2, error: errCA2 } = await teacherAClient.from("courses").insert({ name: "Física 8A", user_id: TEACHER_A_ID }).select().single();
    const { data: cB, error: errCB } = await teacherBClient.from("courses").insert({ name: "Historia 8B", user_id: TEACHER_B_ID }).select().single();

    if (errCA || errCA2 || errCB) {
      throw new Error(`Failed to create test courses: ${JSON.stringify({ errCA, errCA2, errCB })}`);
    }

    courseA = cA.id;
    courseA2 = cA2.id;
    courseB = cB.id;

    // 5. Insert Students
    const { data: sA } = await teacherAClient.from("students").insert({ course_id: courseA, first_name: "Juan", last_name: "Pérez", user_id: TEACHER_A_ID }).select().single();
    const { data: sB } = await teacherBClient.from("students").insert({ course_id: courseB, first_name: "María", last_name: "Gómez", user_id: TEACHER_B_ID }).select().single();
    studentA = sA!.id;
    studentB = sB!.id;

    // 6. Insert Evaluations
    const { data: eA } = await teacherAClient.from("evaluations").insert({ course_id: courseA, title: "Prueba 1 A", user_id: TEACHER_A_ID }).select().single();
    const { data: eB } = await teacherBClient.from("evaluations").insert({ course_id: courseB, title: "Prueba 1 B", user_id: TEACHER_B_ID }).select().single();
    evalA = eA!.id;
    evalB = eB!.id;

    // 7. Insert Rubrics
    const { data: rA } = await teacherAClient.from("teacher_rubrics").insert({ course_id: courseA, title: "Rúbrica A", user_id: TEACHER_A_ID, criteria: [] }).select().single();
    const { data: rB } = await teacherBClient.from("teacher_rubrics").insert({ course_id: courseB, title: "Rúbrica B", user_id: TEACHER_B_ID, criteria: [] }).select().single();
    rubricA = rA?.id ?? "00000000-0000-0000-0000-000000000001";
    rubricB = rB?.id ?? "00000000-0000-0000-0000-000000000002";
  });

  afterAll(async () => {
    // Cleanup synthetic fixtures
    await adminClient.from("grading_records").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("pedagogical_reports").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("teacher_rubrics").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("private_grading_attachments").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("institutional_documents").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("test_prep_exports").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("test_prep_questions").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("test_prep_documents").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("monthly_plans").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("reinforcement_suggestions").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("messages").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("teacher_tasks").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("alerts").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("system_events").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("gradebook_entries").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("assessment_submissions").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("evaluation_students").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("quality_checks").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("student_memories").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("question_bank_items").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("teaching_resources").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("evaluations").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("students").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("courses").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
  });

  // -------------------------------------------------------------
  // A. PRESERVED ORIGINAL 16 CASES: teaching_resources
  // -------------------------------------------------------------
  test("teaching_resources: legitimate same-tenant insert PASS", async () => {
    const { data, error } = await teacherAClient.from("teaching_resources").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      student_id: studentA,
      title: "Guía de Ejercicios",
      resource_type: "guide"
    }).select();

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  test("teaching_resources: foreign course binding DENIED", async () => {
    const { data, error } = await teacherAClient.from("teaching_resources").insert({
      user_id: TEACHER_A_ID,
      course_id: courseB,
      title: "Cross Tenant Attack Course",
      resource_type: "guide"
    }).select();

    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("teaching_resources: foreign student binding DENIED", async () => {
    const { data, error } = await teacherAClient.from("teaching_resources").insert({
      user_id: TEACHER_A_ID,
      student_id: studentB,
      title: "Cross Tenant Attack Student",
      resource_type: "guide"
    }).select();

    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("teaching_resources: student/course mismatch DENIED", async () => {
    const { data, error } = await teacherAClient.from("teaching_resources").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA2,
      student_id: studentA,
      title: "Student Course Mismatch Attack",
      resource_type: "guide"
    }).select();

    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  // -------------------------------------------------------------
  // B. PRESERVED ORIGINAL 16 CASES: question_bank_items
  // -------------------------------------------------------------
  test("question_bank_items: legitimate same-tenant insert PASS", async () => {
    const { data, error } = await teacherAClient.from("question_bank_items").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      source_evaluation_id: evalA,
      question_text: "¿Cuánto es 2+2?",
      question_type: "multiple_choice"
    }).select();

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  test("question_bank_items: foreign course binding DENIED", async () => {
    const { data, error } = await teacherAClient.from("question_bank_items").insert({
      user_id: TEACHER_A_ID,
      course_id: courseB,
      question_text: "Attack Question",
      question_type: "multiple_choice"
    }).select();

    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("question_bank_items: foreign source_evaluation binding DENIED", async () => {
    const { data, error } = await teacherAClient.from("question_bank_items").insert({
      user_id: TEACHER_A_ID,
      source_evaluation_id: evalB,
      question_text: "Attack Question Eval B",
      question_type: "multiple_choice"
    }).select();

    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  // -------------------------------------------------------------
  // C. PRESERVED ORIGINAL 16 CASES: student_memories
  // -------------------------------------------------------------
  test("student_memories: legitimate same-tenant insert PASS", async () => {
    const { data, error } = await teacherAClient.from("student_memories").insert({
      user_id: TEACHER_A_ID,
      student_id: studentA,
      content_json: { memory: "Destaca en cálculo" }
    }).select();

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  test("student_memories: foreign student binding DENIED", async () => {
    const { data, error } = await teacherAClient.from("student_memories").insert({
      user_id: TEACHER_A_ID,
      student_id: studentB,
      content_json: { memory: "Attack memory" }
    }).select();

    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  // -------------------------------------------------------------
  // D. PRESERVED ORIGINAL 16 CASES: quality_checks
  // -------------------------------------------------------------
  test("quality_checks: legitimate same-tenant insert PASS", async () => {
    const { data, error } = await teacherAClient.from("quality_checks").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      student_id: studentA,
      title: "Revisión de ortografía",
      original_text: "Texto original",
      improved_text: "Texto mejorado"
    }).select();

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  test("quality_checks: foreign course binding DENIED", async () => {
    const { data, error } = await teacherAClient.from("quality_checks").insert({
      user_id: TEACHER_A_ID,
      course_id: courseB,
      title: "Attack quality check",
      original_text: "Texto",
      improved_text: "Texto"
    }).select();

    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  // -------------------------------------------------------------
  // E. PRESERVED ORIGINAL 16 CASES: test_prep_documents & children
  // -------------------------------------------------------------
  test("test_prep_documents: legitimate same-tenant insert PASS", async () => {
    const { data, error } = await teacherAClient.from("test_prep_documents").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      title: "Guía Preparatoria 1",
      subject: "Matemáticas"
    }).select();

    expect(error).toBeNull();
    expect(data).toHaveLength(1);

    const docId = data![0].id;

    const { data: qData, error: qErr } = await teacherAClient.from("test_prep_questions").insert({
      document_id: docId,
      user_id: TEACHER_A_ID,
      question_number: 1,
      question_text: "Pregunta 1",
      question_type: "alternatives",
      correct_answer: "A",
      explanation: "Explicación de la respuesta A"
    }).select();

    expect(qErr).toBeNull();
    expect(qData).toHaveLength(1);
  });

  test("test_prep_documents: foreign course binding DENIED", async () => {
    const { data, error } = await teacherAClient.from("test_prep_documents").insert({
      user_id: TEACHER_A_ID,
      course_id: courseB,
      title: "Attack Test Prep Doc",
      subject: "Historia"
    }).select();

    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  // -------------------------------------------------------------
  // F. PRESERVED ORIGINAL 16 CASES: cross-tenant SELECT / UPDATE / DELETE
  // -------------------------------------------------------------
  test("cross-tenant SELECT: Teacher A SELECT Teacher B course DENIED", async () => {
    const { data } = await teacherAClient.from("courses").select().eq("id", courseB);
    expect(data).toHaveLength(0);
  });

  test("cross-tenant UPDATE: Teacher A UPDATE Teacher B course DENIED", async () => {
    const { data } = await teacherAClient.from("courses").update({ name: "Hacked" }).eq("id", courseB).select();
    expect(data).toHaveLength(0);
  });

  test("cross-tenant DELETE: Teacher A DELETE Teacher B course DENIED", async () => {
    const { data } = await teacherAClient.from("courses").delete().eq("id", courseB).select();
    expect(data).toHaveLength(0);
  });

  // -------------------------------------------------------------
  // G. EXPANDED TABLE-DRIVEN RELATION ATTACKS & DOMAIN COHERENCE
  // -------------------------------------------------------------
  const relationalAttackMatrix = [
    { table: "students", payload: () => ({ course_id: courseB, first_name: "Attacker", last_name: "Student", user_id: TEACHER_A_ID }), description: "students: foreign course binding DENIED" },
    { table: "evaluations", payload: () => ({ course_id: courseB, title: "Foreign Eval", user_id: TEACHER_A_ID }), description: "evaluations: foreign course binding DENIED" },
    { table: "evaluation_students", payload: () => ({ evaluation_id: evalB, student_id: studentA, course_id: courseA, user_id: TEACHER_A_ID }), description: "evaluation_students: foreign evaluation binding DENIED" },
    { table: "evaluation_students", payload: () => ({ evaluation_id: evalA, student_id: studentB, course_id: courseA, user_id: TEACHER_A_ID }), description: "evaluation_students: foreign student binding DENIED" },
    { table: "evaluation_students", payload: () => ({ evaluation_id: evalA, student_id: studentA, course_id: courseA2, user_id: TEACHER_A_ID }), description: "evaluation_students: student/course mismatch DENIED" },
    { table: "assessment_submissions", payload: () => ({ evaluation_id: evalB, student_id: studentA, course_id: courseA, user_id: TEACHER_A_ID }), description: "assessment_submissions: foreign evaluation binding DENIED" },
    { table: "assessment_submissions", payload: () => ({ evaluation_id: evalA, student_id: studentB, course_id: courseA, user_id: TEACHER_A_ID }), description: "assessment_submissions: foreign student binding DENIED" },
    { table: "assessment_submissions", payload: () => ({ evaluation_id: evalA, student_id: studentA, course_id: courseA2, user_id: TEACHER_A_ID }), description: "assessment_submissions: student/course mismatch DENIED" },
    { table: "gradebook_entries", payload: () => ({ course_id: courseB, student_id: studentA, evaluation_id: evalA, user_id: TEACHER_A_ID }), description: "gradebook_entries: foreign course binding DENIED" },
    { table: "gradebook_entries", payload: () => ({ course_id: courseA, student_id: studentB, evaluation_id: evalA, user_id: TEACHER_A_ID }), description: "gradebook_entries: foreign student binding DENIED" },
    { table: "gradebook_entries", payload: () => ({ course_id: courseA, student_id: studentA, evaluation_id: evalB, user_id: TEACHER_A_ID }), description: "gradebook_entries: foreign evaluation binding DENIED" },
    { table: "gradebook_entries", payload: () => ({ course_id: courseA2, student_id: studentA, evaluation_id: evalA, user_id: TEACHER_A_ID }), description: "gradebook_entries: student/course mismatch DENIED" },
    { table: "reinforcement_suggestions", payload: () => ({ course_id: courseB, student_id: studentA, user_id: TEACHER_A_ID, topic: "Alg" }), description: "reinforcement_suggestions: foreign course binding DENIED" },
    { table: "reinforcement_suggestions", payload: () => ({ course_id: courseA, student_id: studentB, user_id: TEACHER_A_ID, topic: "Alg" }), description: "reinforcement_suggestions: foreign student binding DENIED" },
    { table: "reinforcement_suggestions", payload: () => ({ course_id: courseA2, student_id: studentA, user_id: TEACHER_A_ID, topic: "Alg" }), description: "reinforcement_suggestions: student/course mismatch DENIED" },
    { table: "messages", payload: () => ({ course_id: courseB, student_id: studentA, user_id: TEACHER_A_ID, content: "Attack msg" }), description: "messages: foreign course binding DENIED" },
    { table: "messages", payload: () => ({ course_id: courseA, student_id: studentB, user_id: TEACHER_A_ID, content: "Attack msg" }), description: "messages: foreign student binding DENIED" },
    { table: "monthly_plans", payload: () => ({ course_id: courseB, title: "Plan B", user_id: TEACHER_A_ID, month: 8, year: 2026 }), description: "monthly_plans: foreign course binding DENIED" },
    { table: "institutional_documents", payload: () => ({ course_id: courseB, student_id: studentA, user_id: TEACHER_A_ID, title: "Doc B", doc_type: "report" }), description: "institutional_documents: foreign course binding DENIED" },
    { table: "institutional_documents", payload: () => ({ course_id: courseA, student_id: studentB, user_id: TEACHER_A_ID, title: "Doc B", doc_type: "report" }), description: "institutional_documents: foreign student binding DENIED" },
    { table: "teacher_rubrics", payload: () => ({ course_id: courseB, title: "Rubric B", user_id: TEACHER_A_ID, criteria: [] }), description: "teacher_rubrics: foreign course binding DENIED" },
    { table: "pedagogical_reports", payload: () => ({ course_id: courseB, student_id: studentA, user_id: TEACHER_A_ID, title: "Rep B" }), description: "pedagogical_reports: foreign course binding DENIED" },
    { table: "pedagogical_reports", payload: () => ({ course_id: courseA, student_id: studentB, user_id: TEACHER_A_ID, title: "Rep B" }), description: "pedagogical_reports: foreign student binding DENIED" },
    { table: "grading_records", payload: () => ({ course_id: courseB, student_id: studentA, evaluation_id: evalA, user_id: TEACHER_A_ID }), description: "grading_records: foreign course binding DENIED" },
    { table: "grading_records", payload: () => ({ course_id: courseA, student_id: studentB, evaluation_id: evalA, user_id: TEACHER_A_ID }), description: "grading_records: foreign student binding DENIED" },
    { table: "grading_records", payload: () => ({ course_id: courseA, student_id: studentA, evaluation_id: evalB, user_id: TEACHER_A_ID }), description: "grading_records: foreign evaluation binding DENIED" },
    { table: "grading_records", payload: () => ({ course_id: courseA, student_id: studentA, evaluation_id: evalA, rubric_id: rubricB, user_id: TEACHER_A_ID }), description: "grading_records: foreign rubric binding DENIED" },
    { table: "alerts", payload: () => ({ course_id: courseB, student_id: studentA, user_id: TEACHER_A_ID, alert_type: "low_grade" }), description: "alerts: foreign course binding DENIED" },
    { table: "teacher_tasks", payload: () => ({ course_id: courseB, student_id: studentA, user_id: TEACHER_A_ID, task_type: "review" }), description: "teacher_tasks: foreign course binding DENIED" },
    { table: "system_events", payload: () => ({ course_id: courseB, student_id: studentA, user_id: TEACHER_A_ID, event_type: "eval_created" }), description: "system_events: foreign course binding DENIED" }
  ];

  for (const item of relationalAttackMatrix) {
    test(`RELATIONAL ATTACK: ${item.description}`, async () => {
      const payload = item.payload();
      const { data, error } = await teacherAClient.from(item.table).insert(payload).select();
      expect(error).not.toBeNull();
      expect(data).toBeNull();
    });
  }

  // -------------------------------------------------------------
  // H. SERVER ACTION DEFENSE-IN-DEPTH NEGATIVE TESTS
  // -------------------------------------------------------------
  test("SERVER ACTION: generateTeachingResource with foreign/blocked content safely rejected with safe message", async () => {
    let thrownError: Error | null = null;
    try {
      const result = await generateTeachingResource({
        subject: "Matemáticas",
        level: "8vo Básico",
        learningObjective: "OA 01",
        resourceType: "guide",
        context: "RUT 12.345.678-9 y teléfono +56912345678" // PII / unsafe content
      });
      // PROFEA-955: los errores esperados se devuelven como { error } (no se lanzan)
      if ("error" in result && result.error) thrownError = new Error(result.error);
    } catch (e) {
      thrownError = e as Error;
    }

    expect(thrownError).not.toBeNull();
    // Verify no raw DB or infrastructure error is leaked
    expect(thrownError?.message).not.toContain("Postgres");
    expect(thrownError?.message).not.toContain("pg_");
    expect(thrownError?.message).not.toContain("RLS");
    expect(thrownError?.message).not.toContain("SQLSTATE");
  });

  test("SERVER ACTION: generateQuestionBankItems with blocked/unsafe content safely rejected", async () => {
    let thrownError: Error | null = null;
    try {
      const result = await generateQuestionBankItems({
        subject: "Historia",
        level: "1ro Medio",
        learningObjective: "OA 03",
        skill: "Análisis",
        difficulty: "medium",
        questionType: "multiple_choice",
        count: 2,
        context: "Datos de contacto: correo@profesor.cl con clave secreta"
      });
      // PROFEA-955: los errores esperados se devuelven como { error } (no se lanzan)
      if ("error" in result && result.error) thrownError = new Error(result.error);
    } catch (e) {
      thrownError = e as Error;
    }

    expect(thrownError).not.toBeNull();
    expect(thrownError?.message).not.toContain("Postgres");
    expect(thrownError?.message).not.toContain("SQLSTATE");
  });
});
