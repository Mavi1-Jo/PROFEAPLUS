import { describe, test, expect, beforeAll, afterAll, vi } from "vitest";
import { Client } from "pg";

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
  assertEvaluationOwnership,
} from "@/app/actions/test-prep";
import { GET as getPublicTestPrep } from "@/app/api/public/test-prep/[token]/route";
import { runReportAgent } from "@/app/actions/report";
import { generateStudentMemory } from "@/app/actions/memory";
import { approveAndSyncGradingAction } from "@/app/actions/grading";
import { runQualityCheck } from "@/app/actions/quality-checks";

// Local Supabase configuration
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

// Synthetic UUIDs for Teacher A and Teacher B
const TEACHER_A_ID = "00000000-0000-4000-a000-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-b000-000000000002";

const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

async function queryCount(sql: string): Promise<number> {
  const dbUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
  const pgClient = new Client({ connectionString: dbUrl });
  await pgClient.connect();
  const res = await pgClient.query(sql);
  await pgClient.end();
  return parseInt(res.rows[0].count, 10);
}

async function queryRow<T = Record<string, unknown>>(sql: string): Promise<T | null> {
  const dbUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
  const pgClient = new Client({ connectionString: dbUrl });
  await pgClient.connect();
  const res = await pgClient.query(sql);
  await pgClient.end();
  return (res.rows[0] as T) || null;
}

describe("S06-RX — Server Actions Cross-Tenant Security Suite", () => {
  let courseA: string;
  let courseB: string;
  let studentA: string;
  let studentB: string;
  let docB: string;
  let evalB: string;
  let gradingRecordB: string;

  beforeAll(async () => {
    // 1. Ensure test users exist in auth.users
    await adminClient.auth.admin.createUser({ id: TEACHER_A_ID, email: "teacher_a_s06@example.com", password: "Password123!", email_confirm: true }).catch(() => null);
    await adminClient.auth.admin.createUser({ id: TEACHER_B_ID, email: "teacher_b_s06@example.com", password: "Password123!", email_confirm: true }).catch(() => null);

    const dbUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
    const pgClient = new Client({ connectionString: dbUrl });
    await pgClient.connect();

    // Upsert entitlements for tests
    await pgClient.query(`
      INSERT INTO public.user_entitlements (user_id, plan_key, status)
      VALUES 
        ('${TEACHER_A_ID}', 'profea_plus', 'active'),
        ('${TEACHER_B_ID}', 'profea_plus', 'active')
      ON CONFLICT (user_id) DO UPDATE SET plan_key = 'profea_plus', status = 'active';
    `);

    // Clean fixtures
    await pgClient.query(`DELETE FROM public.grading_records WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}')`);
    await pgClient.query(`DELETE FROM public.evaluation_students WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}')`);
    await pgClient.query(`DELETE FROM public.evaluations WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}')`);
    await pgClient.query(`DELETE FROM public.test_prep_documents WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}')`);
    await pgClient.query(`DELETE FROM public.students WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}')`);
    await pgClient.query(`DELETE FROM public.courses WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}')`);

    // Create courses
    const resCA = await pgClient.query(`INSERT INTO public.courses (name, user_id) VALUES ('Curso SA A', '${TEACHER_A_ID}') RETURNING id`);
    const resCB = await pgClient.query(`INSERT INTO public.courses (name, user_id) VALUES ('Curso SA B', '${TEACHER_B_ID}') RETURNING id`);
    courseA = resCA.rows[0].id;
    courseB = resCB.rows[0].id;

    // Create students
    const resSA = await pgClient.query(`INSERT INTO public.students (course_id, first_name, last_name, user_id) VALUES ('${courseA}', 'Estudiante A', 'A', '${TEACHER_A_ID}') RETURNING id`);
    const resSB = await pgClient.query(`INSERT INTO public.students (course_id, first_name, last_name, user_id) VALUES ('${courseB}', 'Estudiante B', 'B', '${TEACHER_B_ID}') RETURNING id`);
    studentA = resSA.rows[0].id;
    studentB = resSB.rows[0].id;

    // Create test prep documents (subject is required)
    const resDB = await pgClient.query(`INSERT INTO public.test_prep_documents (course_id, title, subject, user_id) VALUES ('${courseB}', 'Test Prep Doc B', 'Matemáticas', '${TEACHER_B_ID}') RETURNING id`);
    docB = resDB.rows[0].id;

    // Create evaluation & evaluation_students & grading record for Teacher B
    const resEvalB = await pgClient.query(`INSERT INTO public.evaluations (course_id, title, user_id) VALUES ('${courseB}', 'Eval B', '${TEACHER_B_ID}') RETURNING id`);
    evalB = resEvalB.rows[0].id;

    await pgClient.query(`INSERT INTO public.evaluation_students (evaluation_id, student_id, course_id, user_id) VALUES ('${evalB}', '${studentB}', '${courseB}', '${TEACHER_B_ID}')`);

    const resGRB = await pgClient.query(`INSERT INTO public.grading_records (course_id, evaluation_id, student_id, user_id, input_type, status) VALUES ('${courseB}', '${evalB}', '${studentB}', '${TEACHER_B_ID}', 'text', 'draft') RETURNING id`);
    gradingRecordB = resGRB.rows[0].id;

    await pgClient.end();
  });

  afterAll(async () => {
    const dbUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
    const pgClient = new Client({ connectionString: dbUrl });
    try {
      await pgClient.connect();
      await pgClient.query(`DELETE FROM public.grading_records WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}')`);
      await pgClient.query(`DELETE FROM public.evaluation_students WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}')`);
      await pgClient.query(`DELETE FROM public.evaluations WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}')`);
      await pgClient.query(`DELETE FROM public.test_prep_documents WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}')`);
      await pgClient.query(`DELETE FROM public.students WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}')`);
      await pgClient.query(`DELETE FROM public.courses WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}')`);
    } finally {
      await pgClient.end().catch(() => {});
    }
  });

  test("SERVER ACTION 1: generateTeachingResource rejects foreign courseB", async () => {
    let rejected = false;
    let errMsg = "";
    try {
      const result = await generateTeachingResource({
        courseId: courseB, // Foreign Teacher B course
        studentId: studentA,
        learningObjective: "Álgebra Lineal",
        subject: "Matemáticas",
        level: "Secundaria",
        resourceType: "activity"
      });
      // PROFEA-955: los errores esperados se devuelven como { error } (no se lanzan)
      if ("error" in result && result.error) {
        rejected = true;
        errMsg = result.error;
      }
    } catch (err: unknown) {
      rejected = true;
      errMsg = err instanceof Error ? err.message : String(err);
    }
    expect(rejected).toBe(true);
    expect(errMsg).not.toMatch(/PGRST|SQLSTATE|postgres/i);

    // Verify 0 persistent side-effects in teaching_resources
    const count = await queryCount(`SELECT count(*) FROM public.teaching_resources WHERE course_id = '${courseB}' AND user_id = '${TEACHER_A_ID}'`);
    expect(count).toBe(0);
  });

  test("SERVER ACTION 2: generateQuestionBankItems rejects foreign courseB", async () => {
    let rejected = false;
    let errMsg = "";
    try {
      const result = await generateQuestionBankItems({
        courseId: courseB, // Foreign Teacher B course
        learningObjective: "Geometría",
        subject: "Matemáticas",
        level: "Secundaria"
      });
      // PROFEA-955: los errores esperados se devuelven como { error } (no se lanzan)
      if ("error" in result && result.error) {
        rejected = true;
        errMsg = result.error;
      }
    } catch (err: unknown) {
      rejected = true;
      errMsg = err instanceof Error ? err.message : String(err);
    }
    expect(rejected).toBe(true);
    expect(errMsg).not.toMatch(/PGRST|SQLSTATE|postgres/i);

    // Verify 0 persistent side-effects in question_bank_items
    const count = await queryCount(`SELECT count(*) FROM public.question_bank_items WHERE course_id = '${courseB}' AND user_id = '${TEACHER_A_ID}'`);
    expect(count).toBe(0);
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
    const count = await queryCount(`SELECT count(*) FROM public.student_memories WHERE student_id = '${studentB}' AND user_id = '${TEACHER_A_ID}'`);
    expect(count).toBe(0);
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
    const count = await queryCount(`SELECT count(*) FROM public.quality_checks WHERE course_id = '${courseB}' AND user_id = '${TEACHER_A_ID}'`);
    expect(count).toBe(0);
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
    const count = await queryCount(`SELECT count(*) FROM public.test_prep_share_links WHERE document_id = '${docB}' AND user_id = '${TEACHER_A_ID}'`);
    expect(count).toBe(0);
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
      const count = await queryCount(`SELECT count(*) FROM public.test_prep_documents WHERE user_id = '${TEACHER_A_ID}' AND title = 'Ataque Cross-Tenant Evaluación'`);
      expect(count).toBe(0);
    });

    test("T07-RX-02: updateTestPrepDocument with foreign evalB is rejected and leaves document unmodified", async () => {
      // Create a legitimate Teacher A document
      const docARow = await queryRow<{ id: string }>(`
        INSERT INTO public.test_prep_documents (user_id, course_id, title, subject, source_type, status)
        VALUES ('${TEACHER_A_ID}', '${courseA}', 'Doc Docente A', 'Historia', 'manual', 'draft')
        RETURNING id
      `);
      expect(docARow).toBeDefined();
      const docAId = docARow!.id;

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
        const res = await authenticatedUpdate(docAId, {
          source_type: "evaluation",
          source_evaluation_id: evalB,
        });

        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.error).toBeDefined();
          expect(res.code).toMatch(/EVALUATION_NOT_FOUND|DOCUMENT_NOT_FOUND/);
          expect(res.error).not.toMatch(/PGRST|SQLSTATE|postgres/i);
        }
      } finally {
        vi.doUnmock("@/lib/legal/server-legal-guard");
        vi.doUnmock("@/lib/supabase/server");
        vi.resetModules();
      }

      // Verify the document remained unmodified in database
      const unmodified = await queryRow<{ source_type: string; source_evaluation_id: string | null }>(`
        SELECT source_type, source_evaluation_id FROM public.test_prep_documents WHERE id = '${docAId}'
      `);
      expect(unmodified?.source_type).toBe("manual");
      expect(unmodified?.source_evaluation_id).toBeNull();
    }, 15_000);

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
      const tamperedDocRow = await queryRow<{ id: string }>(`
        INSERT INTO public.test_prep_documents (user_id, course_id, title, subject, source_type, source_evaluation_id, status)
        VALUES ('${TEACHER_A_ID}', '${courseA}', 'Doc Manipulado con evalB', 'Física', 'evaluation', '${evalB}', 'draft')
        RETURNING id
      `);
      expect(tamperedDocRow).toBeDefined();
      const tamperedDocAId = tamperedDocRow!.id;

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
        const res = await authenticatedSuggest(tamperedDocAId);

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
      const unmodifiedDoc = await queryRow<{ blueprint_json: unknown; status: string }>(`
        SELECT blueprint_json, status FROM public.test_prep_documents WHERE id = '${tamperedDocAId}'
      `);
      expect(unmodifiedDoc?.blueprint_json).toBeNull();
      expect(unmodifiedDoc?.status).toBe("draft");
    }, 15_000);
  });
});
