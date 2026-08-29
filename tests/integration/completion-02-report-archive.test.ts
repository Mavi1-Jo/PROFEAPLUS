import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";
import crypto from "crypto";
import util from "util";

import { archivePedagogicalReport, getPedagogicalReport } from "../../src/app/actions/reports-persistence";

const mockCreateClient = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => mockCreateClient()
}));
vi.mock("next/headers", () => ({
  cookies: () => ({ getAll: () => [], setAll: () => {}, get: () => null })
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn()
}));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); }),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() })
}));

import InformeDetallePage from "../../src/app/app/informes/[id]/page";

const COMPLETION02_REAL_DB_SUITE_LOCK = 8472910482;

describe("COMPLETION-02 Report Archive", () => {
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

    const testEmail = `test_archive_${Date.now()}@example.com`;
    const { data: signUpData, error: signUpErr } = await adminClient.auth.signUp({
      email: testEmail,
      password: "password123",
    });
    if (signUpErr) throw new Error("SignUp error: " + signUpErr.message);
    teacherId = signUpData.user!.id;

    courseId = crypto.randomUUID();
    studentId = crypto.randomUUID();
    
    await pgClient.query(
      `INSERT INTO public.courses (id, user_id, name, level) VALUES ($1, $2, 'Course Archive', '1')`,
      [courseId, teacherId],
    );
    await pgClient.query(
      `INSERT INTO public.students (id, user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, 'Student', 'Archive')`,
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

  it("1. El boton de archivo existe en la ruta de detalle y previene doble envio, sin hard delete ni IA", () => {
    const componentPath = path.resolve(process.cwd(), "src/components/reports/archive-report-button.tsx");
    const componentContent = fs.readFileSync(componentPath, "utf-8");

    expect(componentContent.includes("archivePedagogicalReport")).toBe(true);
    expect(componentContent.includes("isPending")).toBe(true);
    expect(componentContent.includes("disabled={isPending}")).toBe(true);
    expect(componentContent.includes("router.push")).toBe(true);
    expect(componentContent.includes("Dialog")).toBe(true); // confirms explicit confirmation

    expect(componentContent.includes("delete")).toBe(false); // No hard delete
    expect(componentContent.includes("restore")).toBe(false); // No restore
    expect(componentContent.includes("ai-")).toBe(false); // No AI orchestration or helpers
  });

  it("2. La accion archivePedagogicalReport muta el estado a archived y conserva datos", async () => {
    const reportId = crypto.randomUUID();
    await pgClient.query(
      `INSERT INTO public.pedagogical_reports (id, user_id, course_id, student_id, report_type, title, status, ai_draft_content) VALUES ($1, $2, $3, $4, 'informe_semestral', 'Test Report To Archive', 'draft', 'Draft content archive')`,
      [reportId, teacherId, courseId, studentId]
    );
    // Move to approved so it can be archived
    await pgClient.query(`UPDATE public.pedagogical_reports SET status = 'approved', teacher_edited_content = 'Approved content' WHERE id = $1`, [reportId]);

    // Initial read
    const initialResult = await getPedagogicalReport(reportId);
    if (!initialResult.ok) throw new Error("Expected initial read to be ok");
    expect(initialResult.data.status).toBe("approved");
    expect(initialResult.data.archived_at).toBe(null);

    // Mutate
    const archiveResult = await archivePedagogicalReport(reportId);
    expect(archiveResult.ok).toBe(true);
    
    // Independent new read
    const independentReadResult = await getPedagogicalReport(reportId);
    if (!independentReadResult.ok) throw new Error("Expected independent read to be ok");
    const archivedDoc = independentReadResult.data;
    
    expect(archivedDoc.id).toBe(reportId);
    expect(archivedDoc.status).toBe("archived"); // status is mutated
    expect(archivedDoc.archived_at).not.toBe(null); // archived_at persisted
    expect(archivedDoc.title).toBe("Test Report To Archive"); // content preserved
    expect(archivedDoc.ai_draft_content).toBe("Draft content archive"); // content preserved
  });

  it("3. El listado distingue visualmente al reporte archivado conservando su enlace", () => {
    const pagePath = path.resolve(process.cwd(), "src/app/app/informes/page.tsx");
    const pageContent = fs.readFileSync(pagePath, "utf-8");

    expect(pageContent.includes('href={`/app/informes/${doc.id}`}')).toBe(true); // link conserved
    expect(pageContent.includes("Archivado")).toBe(true); // visible distinction
    expect(pageContent.includes("doc.status === \"archived\"")).toBe(true);
  });

  it("4. El detalle archivado es de solo lectura, no monta el editor y no muestra el control de archivo de nuevo", async () => {
    const reportId = crypto.randomUUID();
    await pgClient.query(
      `INSERT INTO public.pedagogical_reports (id, user_id, course_id, student_id, report_type, title, status, ai_draft_content) VALUES ($1, $2, $3, $4, 'informe_semestral', 'Test Report Already Archived', 'draft', 'Read only content')`,
      [reportId, teacherId, courseId, studentId]
    );
    await pgClient.query(`UPDATE public.pedagogical_reports SET status = 'approved', teacher_edited_content = 'Approved content' WHERE id = $1`, [reportId]);
    await pgClient.query(`UPDATE public.pedagogical_reports SET status = 'archived', archived_at = NOW() WHERE id = $1`, [reportId]);

    const jsx = await InformeDetallePage({ params: Promise.resolve({ id: reportId }) });
    const jsxString = util.inspect(jsx, { depth: null });
    
    const lowerJsx = jsxString.toLowerCase();
    
    expect(lowerJsx.includes("Test Report Already Archived".toLowerCase())).toBe(true);
    expect(lowerJsx.includes("Approved content".toLowerCase())).toBe(true);
    expect(lowerJsx.includes("archivado")).toBe(true); // label
    expect(lowerJsx.includes("archivado el")).toBe(true); // archived_at date
    
    // Editor should not be mounted
    expect(lowerJsx.includes("reporteditor")).toBe(false);
    
    // Archive control should not be mounted
    expect(lowerJsx.includes("archivereportbutton")).toBe(false);
  });
});
