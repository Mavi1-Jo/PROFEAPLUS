import { describe, test, expect, beforeAll, afterAll, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { createClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { generateTeachingResource } from "@/app/actions/resources";
import { generateQuestionBankItems } from "@/app/actions/question-bank";
import {
  suggestTestPrepBlueprint,
  generateTestPrepQuestions,
  createTestPrepShareLink,
  revokeTestPrepShareLink,
  exportTestPrepDocumentDocx,
  exportTestPrepDocumentPdf,
  createTestPrepDocument,
  updateTestPrepDocument,
  assertEvaluationOwnership,
} from "@/app/actions/test-prep";
import { GET as getPublicTestPrep } from "@/app/api/public/test-prep/[token]/route";
import { runReportAgent } from "@/app/actions/report";
import { generateStudentMemory } from "@/app/actions/memory";
import { approveAndSyncGradingAction } from "@/app/actions/grading";
import { runQualityCheck } from "@/app/actions/quality-checks";

// Local Supabase configuration
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "sb_secret_N7UND0UgjKTVK-Uodkm0Hg_xSvEMPvz";

// Synthetic UUIDs for Teacher A and Teacher B
const TEACHER_A_ID = "00000000-0000-4000-a000-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-b000-000000000002";

const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

describe("S06-RX — Server Actions Cross-Tenant Security Suite", () => {
  let courseA: string;
  let courseB: string;
  let studentA: string;
  let studentB: string;
  let docB: string;
  let gradingRecordB: string;

  beforeAll(async () => {
    // 1. Ensure test users exist
    await adminClient.auth.admin.createUser({ id: TEACHER_A_ID, email: "teacher_a_s06@example.com", password: "Password123!", email_confirm: true }).catch(() => null);
    await adminClient.auth.admin.createUser({ id: TEACHER_B_ID, email: "teacher_b_s06@example.com", password: "Password123!", email_confirm: true }).catch(() => null);

    const clientA = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    const clientB = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    await clientA.auth.signInWithPassword({ email: "teacher_a_s06@example.com", password: "Password123!" });
    await clientB.auth.signInWithPassword({ email: "teacher_b_s06@example.com", password: "Password123!" });

    // Clean fixtures
    await adminClient.from("grading_records").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("evaluation_students").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("evaluations").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("test_prep_documents").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("students").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("courses").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);

    // Create courses
    const { data: cA } = await adminClient.from("courses").insert({ name: "Curso SA A", user_id: TEACHER_A_ID }).select().single();
    const { data: cB } = await adminClient.from("courses").insert({ name: "Curso SA B", user_id: TEACHER_B_ID }).select().single();
    courseA = cA!.id;
    courseB = cB!.id;

    // Create students
    const { data: sA } = await adminClient.from("students").insert({ course_id: courseA, first_name: "Estudiante A", user_id: TEACHER_A_ID }).select().single();
    const { data: sB } = await adminClient.from("students").insert({ course_id: courseB, first_name: "Estudiante B", user_id: TEACHER_B_ID }).select().single();
    studentA = sA!.id;
    studentB = sB!.id;

    // Create test prep documents (subject is required)
    const { data: dB } = await adminClient.from("test_prep_documents").insert({
      course_id: courseB,
      title: "Test Prep Doc B",
      subject: "Matemáticas",
      user_id: TEACHER_B_ID
    }).select().single();
    docB = dB!.id;

    // Create evaluation & evaluation_students & grading record for Teacher B
    const { data: evalB } = await adminClient.from("evaluations").insert({ course_id: courseB, title: "Eval B", user_id: TEACHER_B_ID }).select().single();
    await adminClient.from("evaluation_students").insert({
      evaluation_id: evalB!.id,
      student_id: studentB,
      course_id: courseB,
      user_id: TEACHER_B_ID
    }).select().single();

    const { data: grB } = await adminClient.from("grading_records").insert({
      course_id: courseB,
      evaluation_id: evalB!.id,
      student_id: studentB,
      user_id: TEACHER_B_ID,
      input_type: "text",
      status: "draft"
    }).select().single();
    gradingRecordB = grB!.id;
  });

  afterAll(async () => {
    await adminClient.from("grading_records").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("evaluation_students").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("evaluations").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("test_prep_documents").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("students").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("courses").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
  });

  test("SERVER ACTION 1: generateTeachingResource rejects foreign courseB", async () => {
    let rejected = false;
    let errMsg = "";
    try {
      await generateTeachingResource({
        courseId: courseB, // Foreign Teacher B course
        studentId: studentA,
        learningObjective: "Álgebra Lineal",
        subject: "Matemáticas",
        level: "Secundaria",
        resourceType: "activity"
      });
    } catch (err: unknown) {
      rejected = true;
      errMsg = err instanceof Error ? err.message : String(err);
    }
    expect(rejected).toBe(true);
    expect(errMsg).not.toMatch(/PGRST|SQLSTATE|postgres/i);

    // Verify 0 persistent side-effects in teaching_resources
    const { data: created } = await adminClient.from("teaching_resources").select("id").eq("course_id", courseB).eq("user_id", TEACHER_A_ID);
    expect(created).toHaveLength(0);
  });

  test("SERVER ACTION 2: generateQuestionBankItems rejects foreign courseB", async () => {
    let rejected = false;
    let errMsg = "";
    try {
      await generateQuestionBankItems({
        courseId: courseB, // Foreign Teacher B course
        learningObjective: "Geometría",
        subject: "Matemáticas",
        level: "Secundaria"
      });
    } catch (err: unknown) {
      rejected = true;
      errMsg = err instanceof Error ? err.message : String(err);
    }
    expect(rejected).toBe(true);
    expect(errMsg).not.toMatch(/PGRST|SQLSTATE|postgres/i);

    // Verify 0 persistent side-effects in question_bank_items
    const { data: created } = await adminClient.from("question_bank_items").select("id").eq("course_id", courseB).eq("user_id", TEACHER_A_ID);
    expect(created).toHaveLength(0);
  });

  test("SERVER ACTION 3: suggestTestPrepBlueprint rejects foreign docB", async () => {
    const res = await suggestTestPrepBlueprint(docB); // Foreign Teacher B doc
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBeDefined();
      expect(res.error).not.toMatch(/PGRST|SQLSTATE|postgres/i);
    }
  });

  test("SERVER ACTION 4: generateTestPrepQuestions rejects foreign docB", async () => {
    const res = await generateTestPrepQuestions(docB); // Foreign Teacher B doc
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBeDefined();
      expect(res.error).not.toMatch(/PGRST|SQLSTATE|postgres/i);
    }
  });

  test("SERVER ACTION 5: runReportAgent rejects foreign courseB", async () => {
    let errorReceived = false;
    try {
      const generator = runReportAgent("test-thread-s06", {
        courseId: courseB, // Foreign Teacher B course
        studentId: studentA,
        docType: "informe_semestral",
        context: "Informe evaluativo"
      });

      for await (const chunk of generator) {
        if (chunk.status === "error") {
          errorReceived = true;
          expect(chunk.error).toBeDefined();
          expect(chunk.error).not.toMatch(/PGRST|SQLSTATE|postgres/i);
        }
      }
    } catch (err: unknown) {
      errorReceived = true;
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).not.toMatch(/PGRST|SQLSTATE|postgres/i);
    }
    expect(errorReceived).toBe(true);
  });

  test("SERVER ACTION 6: generateStudentMemory rejects foreign studentB", async () => {
    let rejected = false;
    let errMsg = "";
    try {
      await generateStudentMemory(studentB, courseA); // Foreign Teacher B student
    } catch (err: unknown) {
      rejected = true;
      errMsg = err instanceof Error ? err.message : String(err);
    }

    expect(rejected).toBe(true);
    expect(errMsg).not.toMatch(/PGRST|SQLSTATE|postgres/i);

    // Verify 0 persistent side-effects in student_memories
    const { data: created } = await adminClient.from("student_memories").select("id").eq("student_id", studentB).eq("user_id", TEACHER_A_ID);
    expect(created).toHaveLength(0);
  });

  test("SERVER ACTION 7: approveAndSyncGradingAction rejects foreign gradingRecordB", async () => {
    const res = await approveAndSyncGradingAction({
      gradingRecordId: gradingRecordB, // Foreign Teacher B grading record
      approvedScore: 95
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error).toBeDefined();
      expect(res.error).not.toMatch(/PGRST|SQLSTATE|postgres/i);
    }
  });

  test("SERVER ACTION 8: runQualityCheck rejects foreign courseB", async () => {
    let rejected = false;
    let errMsg = "";
    try {
      await runQualityCheck({
        courseId: courseB, // Foreign Teacher B course
        studentId: studentA,
        title: "Revisión Calidad",
        originalText: "Texto de prueba pedagógica para control de calidad"
      });
    } catch (err: unknown) {
      rejected = true;
      errMsg = err instanceof Error ? err.message : String(err);
    }
    expect(rejected).toBe(true);
    expect(errMsg).not.toMatch(/PGRST|SQLSTATE|postgres/i);

    // Verify 0 persistent side-effects in quality_checks
    const { data: created } = await adminClient.from("quality_checks").select("id").eq("course_id", courseB).eq("user_id", TEACHER_A_ID);
    expect(created).toHaveLength(0);
  });

  test("SERVER ACTION 9 (C3-1): createTestPrepShareLink rejects foreign docB", async () => {
    const res = await createTestPrepShareLink({
      documentId: docB, // Foreign Teacher B doc
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBeDefined();
      expect(res.error).not.toMatch(/PGRST|SQLSTATE|postgres/i);
    }
    // Verify 0 share links created for teacher A against docB
    const { data: links } = await adminClient.from("test_prep_share_links").select("id").eq("document_id", docB).eq("user_id", TEACHER_A_ID);
    expect(links).toHaveLength(0);
  });

  test("SERVER ACTION 10 (C3-2): revokeTestPrepShareLink rejects foreign shareLinkId", async () => {
    const foreignShareLinkId = "00000000-0000-4000-b000-000000000099";
    const res = await revokeTestPrepShareLink(foreignShareLinkId);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBeDefined();
      expect(res.error).not.toMatch(/PGRST|SQLSTATE|postgres/i);
    }
  });

  test("SERVER ACTION 11 (C3-3): exportTestPrepDocumentDocx rejects foreign docB", async () => {
    const res = await exportTestPrepDocumentDocx(docB); // Foreign doc
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBeDefined();
      expect(res.error).not.toMatch(/PGRST|SQLSTATE|postgres/i);
    }
  });

  test("SERVER ACTION 12 (C3-4): exportTestPrepDocumentPdf rejects foreign docB", async () => {
    const res = await exportTestPrepDocumentPdf(docB); // Foreign doc
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBeDefined();
      expect(res.error).not.toMatch(/PGRST|SQLSTATE|postgres/i);
    }
  });

  test("ROUTE 13 (C3-5): /api/public/test-prep/[token] denies invalid or foreign token input", async () => {
    const req = new NextRequest("http://localhost:3000/api/public/test-prep/tampered_token_attack_12345");
    const res = await getPublicTestPrep(req, {
      params: Promise.resolve({ token: "tampered_token_attack_12345" }),
    });
    // Denial status: 400 or 404 or 500 without leaking private data
    expect(res.status).toBeGreaterThanOrEqual(400);
    const body = await res.text();
    expect(body).not.toContain("Test Prep Doc B");
    expect(body).not.toContain("postgres");
  });

  describe("T07 Security Attacks — Evaluation Source Ownership Boundaries", () => {
    let evalB: string;

    beforeAll(async () => {
      // Create an evaluation owned by Teacher B
      const { data: createdEval } = await adminClient
        .from("evaluations")
        .insert({
          user_id: TEACHER_B_ID,
          course_id: courseB,
          title: "Evaluación Privada Docente B",
          subject: "Física",
          assessment_type: "quiz",
          oa_codes: ["OA10"],
          metadata: { safe_field: "physics_1" },
        })
        .select("id")
        .single();
      evalB = createdEval?.id || "00000000-0000-4000-b000-0000000000e1";
    });

    test("T07-RX-01: createTestPrepDocument with foreign evalB is rejected with 0 document side-effects", async () => {
      const clientA = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false },
      });
      const { data: signInData, error: signInError } = await clientA.auth.signInWithPassword({
        email: "teacher_a_s06@example.com",
        password: "Password123!",
      });
      expect(signInError).toBeNull();
      expect(signInData?.user?.id).toBe(TEACHER_A_ID);

      vi.resetModules();
      vi.doMock("@/lib/legal/server-legal-guard", () => ({
        requireCurrentLegalAcceptance: vi.fn(async () => {}),
        isLegalAcceptanceRequiredError: vi.fn(() => false),
      }));
      vi.doMock("@/lib/entitlement-service", () => ({
        assertResourceWithinLimit: vi.fn(async () => {}),
      }));
      vi.doMock("@/lib/supabase/server", () => ({
        createClient: vi.fn(async () => clientA),
      }));

      try {
        const { createTestPrepDocument: authenticatedCreate } = await import(
          "@/app/actions/test-prep"
        );

        // Teacher A session calling createTestPrepDocument referencing Teacher B's evalB
        const res = await authenticatedCreate({
          title: "Ataque Cross-Tenant Evaluación",
          subject: "Física",
          source_type: "evaluation",
          source_evaluation_id: evalB,
          credit_mode: "standard",
        });

        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.error).toBeDefined();
          expect(res.code).toBe("EVALUATION_NOT_FOUND");
          expect(res.error).not.toMatch(/PGRST|SQLSTATE|postgres/i);
        }
      } finally {
        vi.doUnmock("@/lib/legal/server-legal-guard");
        vi.doUnmock("@/lib/entitlement-service");
        vi.doUnmock("@/lib/supabase/server");
        vi.resetModules();
      }

      // Assert 0 documents created for Teacher A with this title
      const { data: docs } = await adminClient
        .from("test_prep_documents")
        .select("id")
        .eq("user_id", TEACHER_A_ID)
        .eq("title", "Ataque Cross-Tenant Evaluación");
      expect(docs).toHaveLength(0);
    });

    test("T07-RX-02: updateTestPrepDocument with foreign evalB is rejected and leaves document unmodified", async () => {
      // Create a legitimate Teacher A document
      const { data: docA, error: insertError } = await adminClient
        .from("test_prep_documents")
        .insert({
          user_id: TEACHER_A_ID,
          course_id: courseA,
          title: "Doc Docente A",
          subject: "Historia",
          source_type: "manual",
          status: "draft",
        })
        .select("id")
        .single();

      expect(insertError).toBeNull();
      expect(docA).toBeDefined();

      const clientA = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false },
      });
      const { data: signInData, error: signInError } = await clientA.auth.signInWithPassword({
        email: "teacher_a_s06@example.com",
        password: "Password123!",
      });
      expect(signInError).toBeNull();
      expect(signInData?.user?.id).toBe(TEACHER_A_ID);

      vi.resetModules();
      vi.doMock("@/lib/legal/server-legal-guard", () => ({
        requireCurrentLegalAcceptance: vi.fn(async () => {}),
        isLegalAcceptanceRequiredError: vi.fn(() => false),
      }));
      vi.doMock("@/lib/supabase/server", () => ({
        createClient: vi.fn(async () => clientA),
      }));

      try {
        const { updateTestPrepDocument: authenticatedUpdate } = await import(
          "@/app/actions/test-prep"
        );

        // Attempt to bind Teacher A's document to foreign evalB
        const res = await authenticatedUpdate(docA!.id, {
          source_type: "evaluation",
          source_evaluation_id: evalB,
        });

        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.error).toBeDefined();
          expect(res.code).toBe("EVALUATION_NOT_FOUND");
          expect(res.error).not.toMatch(/PGRST|SQLSTATE|postgres/i);
        }
      } finally {
        vi.doUnmock("@/lib/legal/server-legal-guard");
        vi.doUnmock("@/lib/supabase/server");
        vi.resetModules();
      }

      // Verify the document remained unmodified in database
      const { data: unmodified } = await adminClient
        .from("test_prep_documents")
        .select("source_type, source_evaluation_id")
        .eq("id", docA!.id)
        .single();
      expect(unmodified?.source_type).toBe("manual");
      expect(unmodified?.source_evaluation_id).toBeNull();
    });

    test("T07-RX-03: assertEvaluationOwnership rejects foreign evalB before AI blueprint execution", async () => {
      let rejected = false;
      let errMsg = "";
      try {
        await assertEvaluationOwnership(
          adminClient as unknown as Parameters<typeof assertEvaluationOwnership>[0],
          TEACHER_A_ID,
          evalB
        );
      } catch (err: unknown) {
        rejected = true;
        errMsg = err instanceof Error ? err.message : String(err);
      }

      expect(rejected).toBe(true);
      expect(errMsg).toBe("EVALUATION_NOT_FOUND");
      expect(errMsg).not.toMatch(/PGRST|SQLSTATE|postgres/i);
    });

    test("T07-RX-03-DIRECT: suggestTestPrepBlueprint rejects a foreign linked evaluation before AI execution", async () => {
      // 1. Construct a draft document for Teacher A linked to foreign evalB belonging to Teacher B
      const { data: tamperedDocA, error: insertError } = await adminClient
        .from("test_prep_documents")
        .insert({
          user_id: TEACHER_A_ID,
          course_id: courseA,
          title: "Doc Manipulado con evalB",
          subject: "Física",
          source_type: "evaluation",
          source_evaluation_id: evalB,
          status: "draft",
        })
        .select("id")
        .single();

      expect(insertError).toBeNull();
      expect(tamperedDocA).toBeDefined();

      const clientA = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false },
      });
      const { data: signInData, error: signInError } = await clientA.auth.signInWithPassword({
        email: "teacher_a_s06@example.com",
        password: "Password123!",
      });
      expect(signInError).toBeNull();
      expect(signInData?.user?.id).toBe(TEACHER_A_ID);

      vi.resetModules();
      vi.doMock("@/lib/legal/server-legal-guard", () => ({
        requireCurrentLegalAcceptance: vi.fn(async () => {}),
        isLegalAcceptanceRequiredError: vi.fn(() => false),
      }));
      vi.doMock("@/lib/supabase/server", () => ({
        createClient: vi.fn(async () => clientA),
      }));

      try {
        const { suggestTestPrepBlueprint: authenticatedSuggest } = await import(
          "@/app/actions/test-prep"
        );

        // 2. Direct Server Action invocation as Teacher A
        const res = await authenticatedSuggest(tamperedDocA!.id);

        // 3. Assert fail-closed denial before AI pipeline
        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.error).toBeDefined();
          expect(res.code).toBe("DOCUMENT_NOT_FOUND");
          expect(res.error).not.toMatch(/PGRST|SQLSTATE|postgres/i);
        }
      } finally {
        vi.doUnmock("@/lib/legal/server-legal-guard");
        vi.doUnmock("@/lib/supabase/server");
        vi.resetModules();
      }

      // 4. Assert blueprint remains null and draft untouched in database
      const { data: unmodifiedDoc } = await adminClient
        .from("test_prep_documents")
        .select("blueprint_json, status")
        .eq("id", tamperedDocA!.id)
        .single();
      expect(unmodifiedDoc?.blueprint_json).toBeNull();
      expect(unmodifiedDoc?.status).toBe("draft");
    });
  });
});
