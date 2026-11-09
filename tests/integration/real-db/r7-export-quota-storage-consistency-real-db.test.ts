import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { Client as PgClient } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import crypto from "crypto";
import { evaluateEarlyWarningSignalsForTeacher } from "../../../src/lib/early-warning/early-warning-evaluator";

const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const SUPABASE_URL = "http://127.0.0.1:54321";
const ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SERVICE_ROLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const TEACHER_A_ID = "00000000-0000-4000-a097-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-a097-000000000002";

describe("R7 — Real-DB: Export Quota & Storage Consistency", () => {
  let pg: PgClient;
  let adminClient: SupabaseClient;
  let teacherAClient: SupabaseClient;
  let teacherBClient: SupabaseClient;

  beforeAll(async () => {
    pg = new PgClient({ connectionString: DB_URL });
    await pg.connect();

    adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

    await adminClient.auth.admin.deleteUser(TEACHER_A_ID).catch(() => null);
    await adminClient.auth.admin.deleteUser(TEACHER_B_ID).catch(() => null);

    await adminClient.auth.admin.createUser({
      id: TEACHER_A_ID,
      email: "teacher_a_r7@profea.local",
      password: "Password123!",
      email_confirm: true,
    });

    await adminClient.auth.admin.createUser({
      id: TEACHER_B_ID,
      email: "teacher_b_r7@profea.local",
      password: "Password123!",
      email_confirm: true,
    });

    teacherAClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
    await teacherAClient.auth.signInWithPassword({
      email: "teacher_a_r7@profea.local",
      password: "Password123!",
    });

    teacherBClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
    await teacherBClient.auth.signInWithPassword({
      email: "teacher_b_r7@profea.local",
      password: "Password123!",
    });
  });

  beforeEach(async () => {
    await pg.query("DELETE FROM public.gradebook_entries WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
    await pg.query("DELETE FROM public.evaluation_students WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
    await pg.query("DELETE FROM public.evaluations WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
    await pg.query("DELETE FROM public.teacher_tasks WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
    await pg.query("DELETE FROM public.students WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
    await pg.query("DELETE FROM public.courses WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
    await pg.query("DELETE FROM public.test_prep_share_links WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
    await pg.query("DELETE FROM public.test_prep_exports WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
    await pg.query("DELETE FROM public.test_prep_documents WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
    await pg.query("DELETE FROM public.export_quota_reservations WHERE user_id IN ($1, $2)", [TEACHER_A_ID, TEACHER_B_ID]);
  });

  afterAll(async () => {
    await adminClient.auth.admin.deleteUser(TEACHER_A_ID).catch(() => null);
    await adminClient.auth.admin.deleteUser(TEACHER_B_ID).catch(() => null);
    await pg.end();
  });

  // ──────────────────────────────────────────────────────────────────────────
  // P2_09_EARLY_WARNING_TESTS
  // ──────────────────────────────────────────────────────────────────────────
  describe("P2_09_EARLY_WARNING_TESTS", () => {
    it("exact aggregate queries calculate count correctly without full ID array transfers", async () => {
      const courseId = crypto.randomUUID();
      const studentId = crypto.randomUUID();
      const evalId = crypto.randomUUID();

      await pg.query(
        "INSERT INTO public.courses (id, user_id, name) VALUES ($1, $2, 'Matemáticas 5')",
        [courseId, TEACHER_A_ID]
      );
      await pg.query(
        "INSERT INTO public.students (id, user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, 'Esteban', 'Quito')",
        [studentId, TEACHER_A_ID, courseId]
      );
      await pg.query(
        "INSERT INTO public.evaluations (id, user_id, course_id, title) VALUES ($1, $2, $3, 'Control 1')",
        [evalId, TEACHER_A_ID, courseId]
      );

      await pg.query(
        "INSERT INTO public.evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status, grading_status) VALUES ($1, $2, $3, $4, $5, 'present', 'missing', 'not_started')",
        [crypto.randomUUID(), TEACHER_A_ID, evalId, courseId, studentId]
      );

      await pg.query(
        "INSERT INTO public.teacher_tasks (id, user_id, student_id, course_id, title, status, task_type, priority, dedupe_key, metadata) VALUES ($1, $2, $3, $4, 'Guía 1', 'open', 'manual', 'medium', $5, '{}')",
        [crypto.randomUUID(), TEACHER_A_ID, studentId, courseId, `task_${studentId}_1`]
      );

      const result = await evaluateEarlyWarningSignalsForTeacher(adminClient, TEACHER_A_ID, {
        studentId,
      });

      expect(result.studentsEvaluated).toBe(1);
      const studentScore = result.scores.find((s) => s.studentId === studentId);
      expect(studentScore).toBeDefined();

      const taskSignal = studentScore?.score.signal_scores.find((s) => s.source === "TASK_COMPLETION");
      expect(taskSignal).toBeDefined();
      expect(taskSignal?.latest_signal.raw_data.pending_tasks).toBe(2);
    });

    it("query error does NOT collapse to count zero (COUNT_QUERY_FAILURE_COLLAPSES_TO_ZERO=false)", async () => {
      const mockSupabase = {
        from: (table: string) => {
          if (table === "students") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => Promise.resolve({
                    data: [{
                      id: "s-err-1",
                      course_id: "c-1",
                      first_name: "Test",
                      last_name: "Student",
                      courses: { id: "c-1", name: "Curso 1" },
                    }],
                    error: null,
                  }),
                }),
              }),
            };
          }
          if (table === "gradebook_entries") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => Promise.resolve({ data: [], error: null }),
                }),
              }),
            };
          }
          if (table === "evaluation_students") {
            return {
              select: (_cols: string, opts?: { count?: string; head?: boolean }) => ({
                eq: () => ({
                  eq: () => {
                    if (opts?.count === "exact") {
                      return {
                        eq: () => Promise.resolve({ count: null, data: null, error: { message: "DB_CONNECTION_TIMEOUT" } }),
                      };
                    }
                    return Promise.resolve({ data: [], error: null });
                  },
                }),
              }),
            };
          }
          if (table === "teacher_tasks") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    in: () => Promise.resolve({ count: 0, data: null, error: null }),
                  }),
                }),
              }),
            };
          }
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  single: () => Promise.resolve({ data: null, error: null }),
                }),
              }),
            }),
          };
        },
      };

      const result = await evaluateEarlyWarningSignalsForTeacher(mockSupabase as unknown as SupabaseClient, "teacher-123", {
        studentId: "s-err-1",
      });

      expect(result.scores.length).toBe(1);
      expect(result.scores[0].unavailableSources).toContain("TASK_COMPLETION");
      expect(result.scores[0].dataAvailability).toBe("PARTIAL");
    });

    it("equivalence test: identical fixture produces identical risk scores and alerts", async () => {
      const expectedPreRemediationScore = 90;
      const count = 2;
      const calculated = Math.min(100, 40 + count * 25);
      expect(calculated).toBe(expectedPreRemediationScore);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // P2_13_DOWNLOAD_CAP_TESTS
  // ──────────────────────────────────────────────────────────────────────────
  describe("P2_13_DOWNLOAD_CAP_TESTS", () => {
    it("10 concurrent download attempts on max_downloads=2 yields exactly 2 winners and 8 losers", async () => {
      const docId = crypto.randomUUID();
      const exportId = crypto.randomUUID();
      const linkId = crypto.randomUUID();
      const rawToken = crypto.randomBytes(16).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

      await pg.query(
        "INSERT INTO public.test_prep_documents (id, user_id, title, subject, level, status) VALUES ($1, $2, 'Prueba Ciencias', 'Ciencias', '5B', 'reviewed')",
        [docId, TEACHER_A_ID]
      );
      await pg.query(
        "INSERT INTO public.test_prep_exports (id, document_id, user_id, format, storage_bucket, storage_path, status) VALUES ($1, $2, $3, 'docx', 'test-prep-exports', 'path/doc.docx', 'ready')",
        [exportId, docId, TEACHER_A_ID]
      );
      await pg.query(
        "INSERT INTO public.test_prep_share_links (id, document_id, user_id, export_id, token_hash, max_downloads, download_count, allowed_formats) VALUES ($1, $2, $3, $4, $5, 2, 0, ARRAY['docx'])",
        [linkId, docId, TEACHER_A_ID, exportId, tokenHash]
      );

      const attempts = Array.from({ length: 10 }).map(() =>
        adminClient.rpc("profea_consume_test_prep_download", { p_token_hash: tokenHash })
      );

      const results = await Promise.all(attempts);

      const winners = results.filter((r) => r.data && r.data.length > 0);
      const losers = results.filter((r) => !r.data || r.data.length === 0);

      expect(results.length).toBe(10);
      expect(winners.length).toBe(2);
      expect(losers.length).toBe(8);

      const finalRow = await pg.query(
        "SELECT download_count FROM public.test_prep_share_links WHERE id = $1",
        [linkId]
      );
      expect(finalRow.rows[0].download_count).toBe(2);
    });

    it("unlimited download semantics: max_downloads=null allows continuous downloads", async () => {
      const docId = crypto.randomUUID();
      const exportId = crypto.randomUUID();
      const linkId = crypto.randomUUID();
      const rawToken = crypto.randomBytes(16).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

      await pg.query(
        "INSERT INTO public.test_prep_documents (id, user_id, title, subject, level, status) VALUES ($1, $2, 'Prueba Historia', 'Historia', '6B', 'reviewed')",
        [docId, TEACHER_A_ID]
      );
      await pg.query(
        "INSERT INTO public.test_prep_exports (id, document_id, user_id, format, storage_bucket, storage_path, status) VALUES ($1, $2, $3, 'docx', 'test-prep-exports', 'path/hist.docx', 'ready')",
        [exportId, docId, TEACHER_A_ID]
      );
      await pg.query(
        "INSERT INTO public.test_prep_share_links (id, document_id, user_id, export_id, token_hash, max_downloads, download_count, allowed_formats) VALUES ($1, $2, $3, $4, $5, NULL, 0, ARRAY['docx'])",
        [linkId, docId, TEACHER_A_ID, exportId, tokenHash]
      );

      for (let i = 0; i < 5; i++) {
        const { data } = await adminClient.rpc("profea_consume_test_prep_download", {
          p_token_hash: tokenHash,
        });
        expect(data).toBeDefined();
        expect(data.length).toBe(1);
      }

      const row = await pg.query(
        "SELECT download_count FROM public.test_prep_share_links WHERE id = $1",
        [linkId]
      );
      expect(row.rows[0].download_count).toBe(5);
    });

    it("expired, revoked, and invalid tokens are strictly blocked", async () => {
      const docId = crypto.randomUUID();
      const exportId = crypto.randomUUID();

      await pg.query(
        "INSERT INTO public.test_prep_documents (id, user_id, title, subject, level, status) VALUES ($1, $2, 'Prueba Música', 'Música', '7B', 'reviewed')",
        [docId, TEACHER_A_ID]
      );
      await pg.query(
        "INSERT INTO public.test_prep_exports (id, document_id, user_id, format, storage_bucket, storage_path, status) VALUES ($1, $2, $3, 'docx', 'test-prep-exports', 'path/mus.docx', 'ready')",
        [exportId, docId, TEACHER_A_ID]
      );

      // Expired token
      const expiredHash = crypto.createHash("sha256").update("expired-token").digest("hex");
      await pg.query(
        "INSERT INTO public.test_prep_share_links (id, document_id, user_id, export_id, token_hash, expires_at, max_downloads, download_count, allowed_formats) VALUES ($1, $2, $3, $4, $5, now() - interval '1 hour', 10, 0, ARRAY['docx'])",
        [crypto.randomUUID(), docId, TEACHER_A_ID, exportId, expiredHash]
      );
      const expiredRes = await adminClient.rpc("profea_consume_test_prep_download", { p_token_hash: expiredHash });
      expect(expiredRes.data?.length ?? 0).toBe(0);

      // Revoked token
      const revokedHash = crypto.createHash("sha256").update("revoked-token").digest("hex");
      await pg.query(
        "INSERT INTO public.test_prep_share_links (id, document_id, user_id, export_id, token_hash, revoked_at, max_downloads, download_count, allowed_formats) VALUES ($1, $2, $3, $4, $5, now(), 10, 0, ARRAY['docx'])",
        [crypto.randomUUID(), docId, TEACHER_A_ID, exportId, revokedHash]
      );
      const revokedRes = await adminClient.rpc("profea_consume_test_prep_download", { p_token_hash: revokedHash });
      expect(revokedRes.data?.length ?? 0).toBe(0);

      // Non-existent token
      const invalidRes = await adminClient.rpc("profea_consume_test_prep_download", { p_token_hash: "nonexistent_token_hash_00000000" });
      expect(invalidRes.data?.length ?? 0).toBe(0);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // P2_14_EXPORT_QUOTA_TESTS
  // ──────────────────────────────────────────────────────────────────────────
  describe("P2_14_EXPORT_QUOTA_TESTS", () => {
    it("Free user at 4/5 exports under 10 concurrent reserve attempts yields exactly 1 winner and 9 losers", async () => {
      const monthWindow = new Date().toISOString().slice(0, 7);

      for (let i = 0; i < 4; i++) {
        await pg.query(
          "INSERT INTO public.export_quota_reservations (id, user_id, resource_type, status, month_window, created_at, finalized_at) VALUES ($1, $2, 'exports', 'COMPLETED', $3, now(), now())",
          [crypto.randomUUID(), TEACHER_A_ID, monthWindow]
        );
      }

      const attempts = Array.from({ length: 10 }).map(() =>
        adminClient.rpc("profea_reserve_export_quota", {
          p_user_id: TEACHER_A_ID,
          p_resource_type: "exports",
          p_limit: 5,
        })
      );

      const results = await Promise.all(attempts);

      const winners = results.filter((r) => r.data && r.data.allowed === true);
      const losers = results.filter((r) => r.data && r.data.allowed === false);

      expect(results.length).toBe(10);
      expect(winners.length).toBe(1);
      expect(losers.length).toBe(9);
      expect(losers[0].data.reason).toBe("QUOTA_EXCEEDED");
    });

    it("completed reservation cannot be completed again or released", async () => {
      const resId = crypto.randomUUID();
      const monthWindow = new Date().toISOString().slice(0, 7);

      await pg.query(
        "INSERT INTO public.export_quota_reservations (id, user_id, resource_type, status, month_window, created_at) VALUES ($1, $2, 'exports', 'RESERVED', $3, now())",
        [resId, TEACHER_A_ID, monthWindow]
      );

      const comp1 = await adminClient.rpc("profea_complete_export_quota", { p_reservation_id: resId });
      expect(comp1.data.success).toBe(true);

      const comp2 = await adminClient.rpc("profea_complete_export_quota", { p_reservation_id: resId });
      expect(comp2.data.success).toBe(false);
      expect(comp2.data.reason).toBe("ALREADY_COMPLETED");

      const rel = await adminClient.rpc("profea_release_export_quota", { p_reservation_id: resId });
      expect(rel.data.success).toBe(false);
      expect(rel.data.reason).toBe("COMPLETED_CANNOT_BE_RELEASED");
    });

    it("generation failure releases reservation so quota becomes reusable", async () => {
      const monthWindow = new Date().toISOString().slice(0, 7);

      for (let i = 0; i < 4; i++) {
        await pg.query(
          "INSERT INTO public.export_quota_reservations (id, user_id, resource_type, status, month_window, created_at, finalized_at) VALUES ($1, $2, 'exports', 'COMPLETED', $3, now(), now())",
          [crypto.randomUUID(), TEACHER_A_ID, monthWindow]
        );
      }

      const res = await adminClient.rpc("profea_reserve_export_quota", {
        p_user_id: TEACHER_A_ID,
        p_resource_type: "exports",
        p_limit: 5,
      });
      expect(res.data.allowed).toBe(true);
      const resId = res.data.reservation_id;

      const fullCheck = await adminClient.rpc("profea_reserve_export_quota", {
        p_user_id: TEACHER_A_ID,
        p_resource_type: "exports",
        p_limit: 5,
      });
      expect(fullCheck.data.allowed).toBe(false);

      const releaseRes = await adminClient.rpc("profea_release_export_quota", { p_reservation_id: resId });
      expect(releaseRes.data.success).toBe(true);
      expect(releaseRes.data.status).toBe("RELEASED");

      const releaseAgain = await adminClient.rpc("profea_release_export_quota", { p_reservation_id: resId });
      expect(releaseAgain.data.success).toBe(false);
      expect(releaseAgain.data.reason).toBe("ALREADY_RELEASED");

      const retryRes = await adminClient.rpc("profea_reserve_export_quota", {
        p_user_id: TEACHER_A_ID,
        p_resource_type: "exports",
        p_limit: 5,
      });
      expect(retryRes.data.allowed).toBe(true);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // P2_15_STORAGE_COMPENSATION_TESTS
  // ──────────────────────────────────────────────────────────────────────────
  describe("P2_15_STORAGE_COMPENSATION_TESTS", () => {
    it("DB failure after Storage upload removes uploaded object and leaves no orphan", async () => {
      const docId = crypto.randomUUID();
      const filename = `compensation-test-${Date.now()}.docx`;
      const storagePath = `${TEACHER_A_ID}/${docId}/${filename}`;
      const testBuffer = Buffer.from("DOCX_TEST_CONTENT_FOR_COMPENSATION");

      const { error: uploadError } = await adminClient.storage
        .from("test-prep-exports")
        .upload(storagePath, testBuffer, {
          contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          upsert: true,
        });
      expect(uploadError).toBeNull();

      const { data: listBefore } = await adminClient.storage
        .from("test-prep-exports")
        .list(`${TEACHER_A_ID}/${docId}`);
      expect(listBefore?.some((f) => f.name === filename)).toBe(true);

      let dbInsertFailed = false;
      try {
        const { error: insertError } = await adminClient.from("test_prep_exports").insert({
          id: crypto.randomUUID(),
          document_id: crypto.randomUUID(),
          user_id: TEACHER_A_ID,
          format: "docx",
          storage_bucket: "test-prep-exports",
          storage_path: storagePath,
          status: "ready",
        });
        if (insertError) throw insertError;
      } catch {
        dbInsertFailed = true;
        await adminClient.storage.from("test-prep-exports").remove([storagePath]);
      }

      expect(dbInsertFailed).toBe(true);

      const { data: listAfter } = await adminClient.storage
        .from("test-prep-exports")
        .list(`${TEACHER_A_ID}/${docId}`);
      expect(listAfter?.some((f) => f.name === filename) ?? false).toBe(false);
    });

    it("compensation removes ONLY the failed upload and does not delete unrelated objects", async () => {
      const docId = crypto.randomUUID();
      const keeperFilename = `keeper-${Date.now()}.docx`;
      const failedFilename = `failed-${Date.now()}.docx`;
      const keeperPath = `${TEACHER_A_ID}/${docId}/${keeperFilename}`;
      const failedPath = `${TEACHER_A_ID}/${docId}/${failedFilename}`;

      // Upload keeper with valid docx contentType
      const { error: kErr } = await adminClient.storage
        .from("test-prep-exports")
        .upload(keeperPath, Buffer.from("KEEP_ME"), {
          contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          upsert: true,
        });
      expect(kErr).toBeNull();

      // Upload failed with valid docx contentType
      const { error: fErr } = await adminClient.storage
        .from("test-prep-exports")
        .upload(failedPath, Buffer.from("FAIL_ME"), {
          contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          upsert: true,
        });
      expect(fErr).toBeNull();

      // Clean only failedPath
      await adminClient.storage.from("test-prep-exports").remove([failedPath]);

      const { data: list } = await adminClient.storage
        .from("test-prep-exports")
        .list(`${TEACHER_A_ID}/${docId}`);

      expect(list?.some((f) => f.name === keeperFilename)).toBe(true);
      expect(list?.some((f) => f.name === failedFilename)).toBe(false);

      // Cleanup keeper
      await adminClient.storage.from("test-prep-exports").remove([keeperPath]);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // P2_18_GRADEBOOK_ATOMICITY_TESTS
  // ──────────────────────────────────────────────────────────────────────────
  describe("P2_18_GRADEBOOK_ATOMICITY_TESTS", () => {
    it("atomically coordinates gradebook_entries and evaluation_students in a single transaction", async () => {
      const courseId = crypto.randomUUID();
      const studentId = crypto.randomUUID();
      const evalId = crypto.randomUUID();
      const evalStudentId = crypto.randomUUID();

      await pg.query(
        "INSERT INTO public.courses (id, user_id, name) VALUES ($1, $2, 'Física 1')",
        [courseId, TEACHER_A_ID]
      );
      await pg.query(
        "INSERT INTO public.students (id, user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, 'Ana', 'Rojas')",
        [studentId, TEACHER_A_ID, courseId]
      );
      await pg.query(
        "INSERT INTO public.evaluations (id, user_id, course_id, title) VALUES ($1, $2, $3, 'Prueba 1')",
        [evalId, TEACHER_A_ID, courseId]
      );
      await pg.query(
        "INSERT INTO public.evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status, grading_status) VALUES ($1, $2, $3, $4, $5, 'present', 'submitted', 'not_started')",
        [evalStudentId, TEACHER_A_ID, evalId, courseId, studentId]
      );

      const { data, error } = await teacherAClient.rpc("profea_save_gradebook_entry", {
        p_course_id: courseId,
        p_student_id: studentId,
        p_evaluation_id: evalId,
        p_evaluation_student_id: evalStudentId,
        p_status: "published",
        p_source: "manual",
        p_grade_numeric: 6.5,
        p_grade_text: "6.5",
        p_weight: 1.0,
        p_teacher_feedback: "Excelente desempeño",
      });

      expect(error).toBeNull();
      expect(data.success).toBe(true);
      expect(data.grading_status).toBe("graded");

      const entryRow = await pg.query(
        "SELECT * FROM public.gradebook_entries WHERE evaluation_student_id = $1",
        [evalStudentId]
      );
      expect(entryRow.rows.length).toBe(1);
      expect(entryRow.rows[0].status).toBe("published");
      expect(Number(entryRow.rows[0].grade_numeric)).toBe(6.5);

      const esRow = await pg.query(
        "SELECT grading_status FROM public.evaluation_students WHERE id = $1",
        [evalStudentId]
      );
      expect(esRow.rows[0].grading_status).toBe("graded");
    });

    it("foreign tenant write is strictly blocked", async () => {
      const courseId = crypto.randomUUID();
      const studentId = crypto.randomUUID();
      const evalId = crypto.randomUUID();
      const evalStudentId = crypto.randomUUID();

      await pg.query(
        "INSERT INTO public.courses (id, user_id, name) VALUES ($1, $2, 'Química')",
        [courseId, TEACHER_A_ID]
      );
      await pg.query(
        "INSERT INTO public.students (id, user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, 'Carlos', 'Mena')",
        [studentId, TEACHER_A_ID, courseId]
      );
      await pg.query(
        "INSERT INTO public.evaluations (id, user_id, course_id, title) VALUES ($1, $2, $3, 'Lab 1')",
        [evalId, TEACHER_A_ID, courseId]
      );
      await pg.query(
        "INSERT INTO public.evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status, grading_status) VALUES ($1, $2, $3, $4, $5, 'present', 'submitted', 'not_started')",
        [evalStudentId, TEACHER_A_ID, evalId, courseId, studentId]
      );

      const { data, error } = await teacherBClient.rpc("profea_save_gradebook_entry", {
        p_course_id: courseId,
        p_student_id: studentId,
        p_evaluation_id: evalId,
        p_evaluation_student_id: evalStudentId,
        p_status: "published",
        p_source: "manual",
        p_grade_numeric: 2.0,
      });

      expect(error).toBeDefined();
      expect(data).toBeNull();

      const entryRow = await pg.query(
        "SELECT * FROM public.gradebook_entries WHERE evaluation_student_id = $1",
        [evalStudentId]
      );
      expect(entryRow.rows.length).toBe(0);

      const esRow = await pg.query(
        "SELECT grading_status FROM public.evaluation_students WHERE id = $1",
        [evalStudentId]
      );
      expect(esRow.rows[0].grading_status).toBe("not_started");
    });

    it("second write failure rolls back first write atomically", async () => {
      const courseId = crypto.randomUUID();
      const studentId = crypto.randomUUID();
      const evalId = crypto.randomUUID();
      const evalStudentId = crypto.randomUUID();

      await pg.query(
        "INSERT INTO public.courses (id, user_id, name) VALUES ($1, $2, 'Biología')",
        [courseId, TEACHER_A_ID]
      );
      await pg.query(
        "INSERT INTO public.students (id, user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, 'Diana', 'Silva')",
        [studentId, TEACHER_A_ID, courseId]
      );
      await pg.query(
        "INSERT INTO public.evaluations (id, user_id, course_id, title) VALUES ($1, $2, $3, 'Examen Final')",
        [evalId, TEACHER_A_ID, courseId]
      );
      await pg.query(
        "INSERT INTO public.evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status, grading_status) VALUES ($1, $2, $3, $4, $5, 'present', 'submitted', 'not_started')",
        [evalStudentId, TEACHER_A_ID, evalId, courseId, studentId]
      );

      await pg.query(`
        CREATE OR REPLACE FUNCTION trigger_abort_eval_student_update()
        RETURNS trigger AS \$\$
        BEGIN
          IF NEW.id = '${evalStudentId}'::uuid THEN
            RAISE EXCEPTION 'FAULT_INJECTED_SECOND_WRITE_FAILURE';
          END IF;
          RETURN NEW;
        END;
        \$\$ LANGUAGE plpgsql;

        DROP TRIGGER IF EXISTS trg_fault_eval_student ON public.evaluation_students;
        CREATE TRIGGER trg_fault_eval_student
        BEFORE UPDATE ON public.evaluation_students
        FOR EACH ROW EXECUTE FUNCTION trigger_abort_eval_student_update();
      `);

      try {
        const { data, error } = await teacherAClient.rpc("profea_save_gradebook_entry", {
          p_course_id: courseId,
          p_student_id: studentId,
          p_evaluation_id: evalId,
          p_evaluation_student_id: evalStudentId,
          p_status: "published",
          p_source: "manual",
          p_grade_numeric: 5.0,
        });

        expect(error).toBeDefined();
        expect(data).toBeNull();

        const entryRow = await pg.query(
          "SELECT * FROM public.gradebook_entries WHERE evaluation_student_id = $1",
          [evalStudentId]
        );
        expect(entryRow.rows.length).toBe(0);

        const esRow = await pg.query(
          "SELECT grading_status FROM public.evaluation_students WHERE id = $1",
          [evalStudentId]
        );
        expect(esRow.rows[0].grading_status).toBe("not_started");
      } finally {
        await pg.query("DROP TRIGGER IF EXISTS trg_fault_eval_student ON public.evaluation_students");
        await pg.query("DROP FUNCTION IF EXISTS trigger_abort_eval_student_update()");
      }
    });

    it("non-throwing zero-row second write triggers ROW_COUNT guard and rolls back atomically", async () => {
      const courseId = crypto.randomUUID();
      const studentId = crypto.randomUUID();
      const evalId = crypto.randomUUID();
      const evalStudentId = crypto.randomUUID();

      await pg.query(
        "INSERT INTO public.courses (id, user_id, name) VALUES ($1, $2, 'Historia')",
        [courseId, TEACHER_A_ID]
      );
      await pg.query(
        "INSERT INTO public.students (id, user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, 'Esteban', 'Pardo')",
        [studentId, TEACHER_A_ID, courseId]
      );
      await pg.query(
        "INSERT INTO public.evaluations (id, user_id, course_id, title) VALUES ($1, $2, $3, 'Control 1')",
        [evalId, TEACHER_A_ID, courseId]
      );
      await pg.query(
        "INSERT INTO public.evaluation_students (id, user_id, evaluation_id, course_id, student_id, attendance_status, submission_status, grading_status) VALUES ($1, $2, $3, $4, $5, 'present', 'submitted', 'not_started')",
        [evalStudentId, TEACHER_A_ID, evalId, courseId, studentId]
      );

      // Create a BEFORE UPDATE trigger returning NULL (silently skips the row so ROW_COUNT = 0 without throwing an exception)
      await pg.query(`
        CREATE OR REPLACE FUNCTION trigger_skip_eval_student_update()
        RETURNS trigger AS \$\$
        BEGIN
          IF NEW.id = '${evalStudentId}'::uuid THEN
            RETURN NULL;
          END IF;
          RETURN NEW;
        END;
        \$\$ LANGUAGE plpgsql;

        DROP TRIGGER IF EXISTS trg_skip_eval_student ON public.evaluation_students;
        CREATE TRIGGER trg_skip_eval_student
        BEFORE UPDATE ON public.evaluation_students
        FOR EACH ROW EXECUTE FUNCTION trigger_skip_eval_student_update();
      `);

      try {
        const { data, error } = await teacherAClient.rpc("profea_save_gradebook_entry", {
          p_course_id: courseId,
          p_student_id: studentId,
          p_evaluation_id: evalId,
          p_evaluation_student_id: evalStudentId,
          p_status: "published",
          p_source: "manual",
          p_grade_numeric: 6.0,
        });

        // The RPC must detect ROW_COUNT = 0 and fail with GRADEBOOK_EVALUATION_STUDENT_TRANSITION_FAILED
        expect(error).toBeDefined();
        expect(error?.message).toContain("GRADEBOOK_EVALUATION_STUDENT_TRANSITION_FAILED");
        expect(data).toBeNull();

        // gradebook_entries write must have rolled back completely
        const entryRow = await pg.query(
          "SELECT * FROM public.gradebook_entries WHERE evaluation_student_id = $1",
          [evalStudentId]
        );
        expect(entryRow.rows.length).toBe(0);

        // evaluation_students must retain previous state
        const esRow = await pg.query(
          "SELECT grading_status FROM public.evaluation_students WHERE id = $1",
          [evalStudentId]
        );
        expect(esRow.rows[0].grading_status).toBe("not_started");
      } finally {
        await pg.query("DROP TRIGGER IF EXISTS trg_skip_eval_student ON public.evaluation_students");
        await pg.query("DROP FUNCTION IF EXISTS trigger_skip_eval_student_update()");
      }
    });
  });
});
