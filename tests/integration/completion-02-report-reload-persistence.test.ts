import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { execSync } from "child_process";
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
    const statusOut = execSync("npx supabase status --output json", { encoding: "utf-8", stdio: ["pipe", "pipe", "ignore"] });
    const status = JSON.parse(statusOut);
    
    supabaseUrl = status.API_URL;
    const supabaseKey = status.SERVICE_ROLE_KEY;
    anonKey = status.ANON_KEY;
    
    process.env.NEXT_PUBLIC_SUPABASE_URL = supabaseUrl;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anonKey;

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

    pgClient = new pg.Client({ connectionString: status.DB_URL });
    await pgClient.connect();
    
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
  });

  afterAll(async () => {
    if (pgClient) {
      await pgClient.end();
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
  });
});
