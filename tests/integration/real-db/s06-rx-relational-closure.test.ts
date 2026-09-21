import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

// Local Supabase configuration
const SUPABASE_URL = process.env.NEXT_PUBLIC_supabase_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

// Synthetic UUIDs for Teacher A and Teacher B
const TEACHER_A_ID = "00000000-0000-4000-a000-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-b000-000000000002";

// Admin service-role client for setup/cleanup ONLY
const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

describe("S06-RX — Relational Isolation Closure & RLS Repair Suite", () => {
  let teacherAClient: SupabaseClient;
  let teacherBClient: SupabaseClient;

  let courseA: string;
  let courseB: string;

  let studentA: string;
  let studentB: string;

  let evalA: string;
  let evalB: string;

  let evalStudentA: string;
  let evalStudentB: string;

  let subA: string;
  let subB: string;

  let entryA: string;
  let entryB: string;

  let eventA: string;
  let eventB: string;

  let alertA: string;
  let alertB: string;

  let taskB: string;

  beforeAll(async () => {
    // 1. Ensure test auth users exist in auth.users
    await adminClient.auth.admin.createUser({ id: TEACHER_A_ID, email: "teacher_a_s06@example.com", password: "Password123!", email_confirm: true }).catch(() => null);
    await adminClient.auth.admin.createUser({ id: TEACHER_B_ID, email: "teacher_b_s06@example.com", password: "Password123!", email_confirm: true }).catch(() => null);

    // 2. Initialize authenticated clients for Teacher A and Teacher B
    teacherAClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    teacherBClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });

    await teacherAClient.auth.signInWithPassword({ email: "teacher_a_s06@example.com", password: "Password123!" });
    await teacherBClient.auth.signInWithPassword({ email: "teacher_b_s06@example.com", password: "Password123!" });

    // 3. Clean synthetic test fixtures
    await adminClient.from("institutional_documents").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("reinforcement_suggestions").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("messages").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("teacher_tasks").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("alerts").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("system_events").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("gradebook_entries").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("assessment_submissions").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("evaluation_students").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("evaluations").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("students").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("courses").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);

    // 4. Create base courses
    const { data: cA } = await teacherAClient.from("courses").insert({ name: "Matemáticas RX A", user_id: TEACHER_A_ID }).select().single();
    const { data: cB } = await teacherBClient.from("courses").insert({ name: "Historia RX B", user_id: TEACHER_B_ID }).select().single();
    courseA = cA!.id;
    courseB = cB!.id;

    // 5. Create base students
    const { data: sA } = await teacherAClient.from("students").insert({ course_id: courseA, first_name: "Juan", last_name: "A", user_id: TEACHER_A_ID }).select().single();
    const { data: sB } = await teacherBClient.from("students").insert({ course_id: courseB, first_name: "María", last_name: "B", user_id: TEACHER_B_ID }).select().single();
    studentA = sA!.id;
    studentB = sB!.id;

    // 6. Create evaluations
    const { data: eA } = await teacherAClient.from("evaluations").insert({ course_id: courseA, title: "Eval RX A", user_id: TEACHER_A_ID }).select().single();
    const { data: eB } = await teacherBClient.from("evaluations").insert({ course_id: courseB, title: "Eval RX B", user_id: TEACHER_B_ID }).select().single();
    evalA = eA!.id;
    evalB = eB!.id;

    // 7. Create evaluation_students
    const { data: esA } = await teacherAClient.from("evaluation_students").insert({ evaluation_id: evalA, student_id: studentA, course_id: courseA, user_id: TEACHER_A_ID }).select().single();
    const { data: esB } = await teacherBClient.from("evaluation_students").insert({ evaluation_id: evalB, student_id: studentB, course_id: courseB, user_id: TEACHER_B_ID }).select().single();
    evalStudentA = esA!.id;
    evalStudentB = esB!.id;

    // 8. Create assessment_submissions
    const { data: subA_res } = await teacherAClient.from("assessment_submissions").insert({ evaluation_id: evalA, student_id: studentA, course_id: courseA, evaluation_student_id: evalStudentA, user_id: TEACHER_A_ID }).select().single();
    const { data: subB_res } = await teacherBClient.from("assessment_submissions").insert({ evaluation_id: evalB, student_id: studentB, course_id: courseB, evaluation_student_id: evalStudentB, user_id: TEACHER_B_ID }).select().single();
    subA = subA_res!.id;
    subB = subB_res!.id;

    // 9. Create gradebook_entries
    const { data: geA } = await teacherAClient.from("gradebook_entries").insert({ course_id: courseA, student_id: studentA, evaluation_id: evalA, assessment_submission_id: subA, evaluation_student_id: evalStudentA, user_id: TEACHER_A_ID }).select().single();
    const { data: geB } = await teacherBClient.from("gradebook_entries").insert({ course_id: courseB, student_id: studentB, evaluation_id: evalB, assessment_submission_id: subB, evaluation_student_id: evalStudentB, user_id: TEACHER_B_ID }).select().single();
    entryA = geA!.id;
    entryB = geB!.id;

    // 10. Create system_events
    const { data: sevA } = await teacherAClient.from("system_events").insert({ title: "Event A", course_id: courseA, student_id: studentA, evaluation_id: evalA, assessment_submission_id: subA, gradebook_entry_id: entryA, evaluation_student_id: evalStudentA, event_type: "eval_created", user_id: TEACHER_A_ID }).select().single();
    const { data: sevB } = await teacherBClient.from("system_events").insert({ title: "Event B", course_id: courseB, student_id: studentB, evaluation_id: evalB, assessment_submission_id: subB, gradebook_entry_id: entryB, evaluation_student_id: evalStudentB, event_type: "eval_created", user_id: TEACHER_B_ID }).select().single();
    eventA = sevA!.id;
    eventB = sevB!.id;

    // 11. Create alerts (using pending_grade)
    const { data: alA } = await teacherAClient.from("alerts").insert({ title: "Alert A", dedupe_key: "alert_a_key", course_id: courseA, student_id: studentA, evaluation_id: evalA, assessment_submission_id: subA, gradebook_entry_id: entryA, system_event_id: eventA, evaluation_student_id: evalStudentA, alert_type: "pending_grade", user_id: TEACHER_A_ID }).select().single();
    const { data: alB } = await teacherBClient.from("alerts").insert({ title: "Alert B", dedupe_key: "alert_b_key", course_id: courseB, student_id: studentB, evaluation_id: evalB, assessment_submission_id: subB, gradebook_entry_id: entryB, system_event_id: eventB, evaluation_student_id: evalStudentB, alert_type: "pending_grade", user_id: TEACHER_B_ID }).select().single();
    alertA = alA!.id;
    alertB = alB!.id;

    // 12. Create teacher_tasks
    await teacherAClient.from("teacher_tasks").insert({ title: "Task A", dedupe_key: "task_a_key", course_id: courseA, student_id: studentA, evaluation_id: evalA, alert_id: alertA, system_event_id: eventA, evaluation_student_id: evalStudentA, task_type: "manual", user_id: TEACHER_A_ID }).select().single();
    const { data: ttB } = await teacherBClient.from("teacher_tasks").insert({ title: "Task B", dedupe_key: "task_b_key", course_id: courseB, student_id: studentB, evaluation_id: evalB, alert_id: alertB, system_event_id: eventB, evaluation_student_id: evalStudentB, task_type: "manual", user_id: TEACHER_B_ID }).select().single();
    taskB = ttB!.id;
  });

  afterAll(async () => {
    // Cleanup synthetic fixtures
    await adminClient.from("institutional_documents").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("reinforcement_suggestions").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("messages").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("teacher_tasks").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("alerts").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("system_events").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("gradebook_entries").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("assessment_submissions").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("evaluation_students").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("evaluations").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("students").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("courses").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
  });

  // -------------------------------------------------------------
  // PART 1: 23 ISOLATED RELATION ATTACKS
  // -------------------------------------------------------------

  test("ISOLATED RELATION ATTACK: messages.alert_id->alerts.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("messages").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      student_id: studentA,
      alert_id: alertB, // Target foreign FK
      content: "Attack with foreign alert"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: messages.teacher_task_id->teacher_tasks.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("messages").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      student_id: studentA,
      teacher_task_id: taskB, // Target foreign FK
      content: "Attack with foreign task"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: assessment_submissions.evaluation_student_id->evaluation_students.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("assessment_submissions").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      evaluation_id: evalA,
      student_id: studentA,
      evaluation_student_id: evalStudentB // Target foreign FK
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: gradebook_entries.assessment_submission_id->assessment_submissions.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("gradebook_entries").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      student_id: studentA,
      evaluation_id: evalA,
      assessment_submission_id: subB // Target foreign FK
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: gradebook_entries.evaluation_student_id->evaluation_students.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("gradebook_entries").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      student_id: studentA,
      evaluation_id: evalA,
      evaluation_student_id: evalStudentB // Target foreign FK
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: system_events.assessment_submission_id->assessment_submissions.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("system_events").insert({
      user_id: TEACHER_A_ID,
      title: "Attack Event Sub",
      course_id: courseA,
      student_id: studentA,
      evaluation_id: evalA,
      assessment_submission_id: subB, // Target foreign FK
      event_type: "sub_eval"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: system_events.evaluation_id->evaluations.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("system_events").insert({
      user_id: TEACHER_A_ID,
      title: "Attack Event Eval",
      course_id: courseA,
      student_id: studentA,
      evaluation_id: evalB, // Target foreign FK
      event_type: "eval_created"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: system_events.evaluation_student_id->evaluation_students.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("system_events").insert({
      user_id: TEACHER_A_ID,
      title: "Attack Event EvalStudent",
      course_id: courseA,
      student_id: studentA,
      evaluation_id: evalA,
      evaluation_student_id: evalStudentB, // Target foreign FK
      event_type: "eval_student"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: system_events.gradebook_entry_id->gradebook_entries.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("system_events").insert({
      user_id: TEACHER_A_ID,
      title: "Attack Event Gradebook",
      course_id: courseA,
      student_id: studentA,
      evaluation_id: evalA,
      gradebook_entry_id: entryB, // Target foreign FK
      event_type: "grade_entered"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: system_events.student_id->students.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("system_events").insert({
      user_id: TEACHER_A_ID,
      title: "Attack Event Student",
      course_id: courseA,
      student_id: studentB, // Target foreign FK
      event_type: "student_added"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: alerts.assessment_submission_id->assessment_submissions.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("alerts").insert({
      user_id: TEACHER_A_ID,
      title: "Attack Alert Sub",
      dedupe_key: "att_al_sub",
      course_id: courseA,
      student_id: studentA,
      evaluation_id: evalA,
      assessment_submission_id: subB, // Target foreign FK
      alert_type: "pending_grade"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: alerts.evaluation_id->evaluations.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("alerts").insert({
      user_id: TEACHER_A_ID,
      title: "Attack Alert Eval",
      dedupe_key: "att_al_ev",
      course_id: courseA,
      student_id: studentA,
      evaluation_id: evalB, // Target foreign FK
      alert_type: "pending_grade"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: alerts.evaluation_student_id->evaluation_students.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("alerts").insert({
      user_id: TEACHER_A_ID,
      title: "Attack Alert EvalStudent",
      dedupe_key: "att_al_es",
      course_id: courseA,
      student_id: studentA,
      evaluation_id: evalA,
      evaluation_student_id: evalStudentB, // Target foreign FK
      alert_type: "pending_grade"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: alerts.gradebook_entry_id->gradebook_entries.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("alerts").insert({
      user_id: TEACHER_A_ID,
      title: "Attack Alert Gradebook",
      dedupe_key: "att_al_ge",
      course_id: courseA,
      student_id: studentA,
      evaluation_id: evalA,
      gradebook_entry_id: entryB, // Target foreign FK
      alert_type: "pending_grade"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: alerts.student_id->students.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("alerts").insert({
      user_id: TEACHER_A_ID,
      title: "Attack Alert Student",
      dedupe_key: "att_al_st",
      course_id: courseA,
      student_id: studentB, // Target foreign FK
      alert_type: "pending_grade"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: alerts.system_event_id->system_events.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("alerts").insert({
      user_id: TEACHER_A_ID,
      title: "Attack Alert SystemEvent",
      dedupe_key: "att_al_se",
      course_id: courseA,
      student_id: studentA,
      system_event_id: eventB, // Target foreign FK
      alert_type: "pending_grade"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: teacher_tasks.alert_id->alerts.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("teacher_tasks").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      student_id: studentA,
      title: "Attack Task Alert",
      dedupe_key: "att_task_al",
      alert_id: alertB, // Target foreign FK
      task_type: "manual"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: teacher_tasks.evaluation_id->evaluations.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("teacher_tasks").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      student_id: studentA,
      title: "Attack Task Eval",
      dedupe_key: "att_task_ev",
      evaluation_id: evalB, // Target foreign FK
      task_type: "manual"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: teacher_tasks.evaluation_student_id->evaluation_students.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("teacher_tasks").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      student_id: studentA,
      title: "Attack Task EvalStudent",
      dedupe_key: "att_task_es",
      evaluation_id: evalA,
      evaluation_student_id: evalStudentB, // Target foreign FK
      task_type: "manual"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: teacher_tasks.student_id->students.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("teacher_tasks").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      title: "Attack Task Student",
      dedupe_key: "att_task_st",
      student_id: studentB, // Target foreign FK
      task_type: "manual"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: teacher_tasks.system_event_id->system_events.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("teacher_tasks").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      student_id: studentA,
      title: "Attack Task SystemEvent",
      dedupe_key: "att_task_se",
      system_event_id: eventB, // Target foreign FK
      task_type: "manual"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: reinforcement_suggestions.alert_id->alerts.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("reinforcement_suggestions").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      student_id: studentA,
      alert_id: alertB, // Target foreign FK
      topic: "Alg"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("ISOLATED RELATION ATTACK: reinforcement_suggestions.evaluation_id->evaluations.id DENIED", async () => {
    const { data, error } = await teacherAClient.from("reinforcement_suggestions").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      student_id: studentA,
      evaluation_id: evalB, // Target foreign FK
      topic: "Alg"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  // -------------------------------------------------------------
  // PART 2: RLS BYPASS REGRESSION TESTS (institutional_documents)
  // -------------------------------------------------------------

  test("RX-RLS-01: institutional_documents foreign course INSERT DENIED", async () => {
    const { data, error } = await teacherAClient.from("institutional_documents").insert({
      user_id: TEACHER_A_ID,
      course_id: courseB, // Target foreign course
      student_id: studentA,
      title: "Foreign Course Doc",
      document_type: "student_report",
      content_md: "Contenido de informe"
    }).select();
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("RX-RLS-02: institutional_documents foreign course UPDATE DENIED", async () => {
    // 1. Insert valid doc for Teacher A
    const { data: createdDoc } = await teacherAClient.from("institutional_documents").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      student_id: studentA,
      title: "Valid Doc A",
      document_type: "student_report",
      content_md: "Contenido válido A"
    }).select().single();

    expect(createdDoc).toBeDefined();

    // 2. Attempt UPDATE to foreign course
    const { data: updatedDoc, error: updateErr } = await teacherAClient.from("institutional_documents")
      .update({ course_id: courseB })
      .eq("id", createdDoc!.id)
      .select();

    expect(updateErr).not.toBeNull();
    expect(updatedDoc).toBeNull();
  });

  test("RX-RLS-03: institutional_documents valid same-tenant INSERT and UPDATE ALLOWED_AS_EXPECTED", async () => {
    // 1. Valid INSERT
    const { data: doc, error: insertErr } = await teacherAClient.from("institutional_documents").insert({
      user_id: TEACHER_A_ID,
      course_id: courseA,
      student_id: studentA,
      title: "Legitimate Doc A",
      document_type: "student_report",
      content_md: "Contenido legítimo de prueba"
    }).select().single();

    expect(insertErr).toBeNull();
    expect(doc).toBeDefined();
    expect(doc!.title).toBe("Legitimate Doc A");

    // 2. Valid UPDATE
    const { data: updatedDoc, error: updateErr } = await teacherAClient.from("institutional_documents")
      .update({ title: "Updated Doc Title A" })
      .eq("id", doc!.id)
      .select().single();

    expect(updateErr).toBeNull();
    expect(updatedDoc).toBeDefined();
    expect(updatedDoc!.title).toBe("Updated Doc Title A");
  });
});
