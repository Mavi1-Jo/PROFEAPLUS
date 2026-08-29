import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";
import crypto from "crypto";

const mockCreateClient = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => mockCreateClient()
}));
vi.mock("next/headers", () => ({
  cookies: () => ({ getAll: () => [], setAll: () => {}, get: () => null })
}));

import { updatePedagogicalReportDraft, getPedagogicalReport } from "../../src/app/actions/reports-persistence";

const COMPLETION02_REAL_DB_SUITE_LOCK = 8472910482;

describe("COMPLETION-02 Report Reload Persistence", () => {
  let adminClient: SupabaseClient;
  let supabaseUrl: string;
  let anonKey: string;
  let pgClient: pg.Client;
  let teacherId: string;
  let courseId: string;
  let studentId: string;
  let testEmail: string;

  beforeAll(async () => {
    supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
    anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
    const dbUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
    
    process.env.NEXT_PUBLIC_SUPABASE_URL = supabaseUrl;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anonKey;

    pgClient = new pg.Client({ connectionString: dbUrl });
    await pgClient.connect();
    await pgClient.query("SELECT pg_advisory_lock($1)", [COMPLETION02_REAL_DB_SUITE_LOCK]);

    adminClient = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    testEmail = `test_reload_${Date.now()}@example.com`;
    const { data: signUpData, error: signUpErr } = await adminClient.auth.signUp({
      email: testEmail,
      password: "password123",
    });
    if (signUpErr) throw new Error("SignUp error: " + signUpErr.message);
    teacherId = signUpData.user!.id;

    courseId = crypto.randomUUID();
    studentId = crypto.randomUUID();
    
    await pgClient.query(
      `INSERT INTO public.courses (id, user_id, name, level) VALUES ($1, $2, 'Course Reload', '1')`,
      [courseId, teacherId],
    );
    await pgClient.query(
      `INSERT INTO public.students (id, user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, 'Student', 'Reload')`,
      [studentId, teacherId, courseId],
    );
    
    const supabase = createClient(supabaseUrl, anonKey);
    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: testEmail,
      password: "password123"
    });
    if (signInErr) throw new Error("SignIn error: " + signInErr.message);

    mockCreateClient.mockResolvedValue(supabase);
  }, 60_000);

  afterAll(async () => {
    if (pgClient) {
      try {
        await pgClient.query("SELECT pg_advisory_unlock($1)", [COMPLETION02_REAL_DB_SUITE_LOCK]);
      } catch {
        // session close releases lock
      } finally {
        await pgClient.end();
      }
    }
  });

  it("1. getPedagogicalReport recupera los valores frescos guardados independientemente por updatePedagogicalReportDraft", async () => {
    const reportId = crypto.randomUUID();
    const initialTitle = "Test Title Reload Initial";
    const initialContent = "Test Content Reload Initial";

    // 1. Create initial persisted report
    await pgClient.query(
      `INSERT INTO public.pedagogical_reports (id, user_id, course_id, student_id, report_type, title, status, ai_draft_content) VALUES ($1, $2, $3, $4, 'informe_semestral', $5, 'draft', $6)`,
      [reportId, teacherId, courseId, studentId, initialTitle, initialContent]
    );

    const updatedTitle = "Test Title Reload Updated";
    const updatedContent = "Test Content Reload Updated";

    // 2. Perform the update mutation
    const saveResult = await updatePedagogicalReportDraft(reportId, {
      title: updatedTitle,
      teacherEditedContent: updatedContent
    });

    expect(saveResult.ok).toBe(true);

    // 3. Clear mock instances and recreate request context to ensure an independent reread
    mockCreateClient.mockClear();
    
    const freshSupabase = createClient(supabaseUrl, anonKey);
    const { error: signInErr } = await freshSupabase.auth.signInWithPassword({
      email: testEmail,
      password: "password123"
    });
    expect(signInErr).toBeNull();
    mockCreateClient.mockResolvedValue(freshSupabase);
    
    // 4. Call independent read action
    const readResult = await getPedagogicalReport(reportId);
    
    expect(readResult.ok).toBe(true);
    if (readResult.ok) {
      const doc = readResult.data;
      
      // Ensure the reread returned the same ID
      expect(doc.id).toBe(reportId);
      
      // Ensure the reread returned the updated values
      expect(doc.title).toBe(updatedTitle);
      expect(doc.teacher_edited_content).toBe(updatedContent);
      
      // Ensure the updated values differ from the initial ones
      expect(doc.title).not.toBe(initialTitle);
      expect(doc.teacher_edited_content).not.toBe(initialContent);
    }
  }, 30_000);
});
