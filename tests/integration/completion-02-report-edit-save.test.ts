import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "fs";
import path from "path";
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

import { getEditorUIState } from "../../src/components/reports/report-editor";
import { updatePedagogicalReportDraft } from "../../src/app/actions/reports-persistence";

const COMPLETION02_REAL_DB_SUITE_LOCK = 8472910482;

describe("COMPLETION-02 Report Edit Save", () => {
  let adminClient: SupabaseClient;
  let supabaseUrl: string;
  let anonKey: string;
  let pgClient: pg.Client;
  let teacherId: string;
  let courseId: string;
  let studentId: string;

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

    const testEmail = `test_edit_${Date.now()}@example.com`;
    const { data: signUpData, error: signUpErr } = await adminClient.auth.signUp({
      email: testEmail,
      password: "password123",
    });
    if (signUpErr) throw new Error("SignUp error: " + signUpErr.message);
    teacherId = signUpData.user!.id;

    courseId = crypto.randomUUID();
    studentId = crypto.randomUUID();
    
    await pgClient.query(
      `INSERT INTO public.courses (id, user_id, name, level) VALUES ($1, $2, 'Course Edit', '1')`,
      [courseId, teacherId],
    );
    await pgClient.query(
      `INSERT INTO public.students (id, user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, 'Student', 'Edit')`,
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

  it("1. La UI expone únicamente campos autorizados, rechaza IA y autosave, y previene envíos dobles", () => {
    const editorPath = path.resolve(process.cwd(), "src/components/reports/report-editor.tsx");
    const editorContent = fs.readFileSync(editorPath, "utf-8");

    // UI Render Integration Checks
    expect(editorContent.includes('updatePedagogicalReportDraft')).toBe(true);
    expect(editorContent.includes('report-title')).toBe(true);
    expect(editorContent.includes('report-content')).toBe(true);
    
    // Prohibitions
    expect(editorContent.toLowerCase().includes('generateai')).toBe(false);
    expect(editorContent.includes('autoSave')).toBe(false);
    
    // UI State Machine tests
    // State: No changes
    let ui = getEditorUIState("Title", "Content", "Title", "Content", "idle");
    expect(ui.hasChanges).toBe(false);
    expect(ui.isSaveDisabled).toBe(true);
    expect(ui.showUnsavedIndicator).toBe(false);
    
    // State: Typing (Unsaved Changes)
    ui = getEditorUIState("Title", "Content", "Title 2", "Content", "idle");
    expect(ui.hasChanges).toBe(true);
    expect(ui.isSaveDisabled).toBe(false);
    expect(ui.showUnsavedIndicator).toBe(true);

    // State: Invalid (empty title)
    ui = getEditorUIState("Title", "Content", " ", "Content", "idle");
    expect(ui.isValid).toBe(false);
    expect(ui.isSaveDisabled).toBe(true);

    // State: Saving
    ui = getEditorUIState("Title", "Content", "Title 2", "Content", "saving");
    expect(ui.isSaveDisabled).toBe(true); // Prevents double submission
    
    // State: Success (Saved)
    // When saved, savedTitle is updated to currentTitle
    ui = getEditorUIState("Title 2", "Content", "Title 2", "Content", "success");
    expect(ui.hasChanges).toBe(false);
    expect(ui.showSuccessIndicator).toBe(true);
    expect(ui.showUnsavedIndicator).toBe(false);
    
    // State: Error
    ui = getEditorUIState("Title", "Content", "Title 2", "Content", "error");
    expect(ui.hasChanges).toBe(true); // Changes preserved
    expect(ui.isSaveDisabled).toBe(false); // Can retry
    expect(ui.showSuccessIndicator).toBe(false);
  });

  it("2. La mutación updatePedagogicalReportDraft guarda realmente los cambios", async () => {
    const reportId = crypto.randomUUID();
    await pgClient.query(
      `INSERT INTO public.pedagogical_reports (id, user_id, course_id, student_id, report_type, title, status, ai_draft_content) VALUES ($1, $2, $3, $4, 'informe_semestral', 'Test Title', 'draft', 'Test Content')`,
      [reportId, teacherId, courseId, studentId]
    );

    const result = await updatePedagogicalReportDraft(reportId, {
      title: "Updated Title",
      teacherEditedContent: "Updated Content"
    });

    expect(result.ok).toBe(true);
    
    // Verify in DB
    const { rows } = await pgClient.query(`SELECT title, teacher_edited_content FROM public.pedagogical_reports WHERE id = $1`, [reportId]);
    expect(rows[0].title).toBe("Updated Title");
    expect(rows[0].teacher_edited_content).toBe("Updated Content");
  });
  
  it("3. La mutación retorna un error seguro cuando falla", async () => {
    // Attempting to save with invalid UUID
    const result = await updatePedagogicalReportDraft("invalid-uuid", {
      title: "Updated Title",
      teacherEditedContent: "Updated Content"
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toBeTruthy();
    }
  });
});
