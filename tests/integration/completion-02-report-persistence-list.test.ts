import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";
import crypto from "crypto";

// Mock para Next.js y supabase/server en entorno Node/tsx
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

// Se importa después del mock
import { listPedagogicalReports } from "../../src/app/actions/reports-persistence";

describe("COMPLETION-02 Report Persistence List", () => {
  let adminClient: SupabaseClient;
  let supabaseUrl: string;
  let anonKey: string;
  let pgClient: pg.Client;
  let teacherId: string;
  let courseId: string;
  let studentId: string;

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

    const testEmail = `test_list_${Date.now()}@example.com`;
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
      `INSERT INTO public.courses (id, user_id, name, level) VALUES ($1, $2, 'Course List', '1')`,
      [courseId, teacherId],
    );
    await pgClient.query(
      `INSERT INTO public.students (id, user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, 'Student', 'List')`,
      [studentId, teacherId, courseId],
    );
    
    const supabase = createClient(supabaseUrl, anonKey);
    
    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: testEmail,
      password: "password123"
    });
    if (signInErr) throw new Error("SignIn error: " + signInErr.message);

    // Set the mock implementation for createClient
    mockCreateClient.mockResolvedValue(supabase);
  });

  afterAll(async () => {
    if (pgClient) {
      await pgClient.end();
    }
  });

  it("1. La página de listado consume la acción real y no la heredada", () => {
    const pagePath = path.resolve(process.cwd(), "src/app/app/informes/page.tsx");
    const pageContent = fs.readFileSync(pagePath, "utf-8");

    expect(pageContent.includes("listPedagogicalReports")).toBe(true);
    expect(pageContent.includes("getDocuments")).toBe(false);
    expect(pageContent.includes("Hubo un problema al cargar los informes")).toBe(true);
  });

  it("2. Retorna lista vacía inicialmente", async () => {
    const emptyList = await listPedagogicalReports();
    expect(emptyList.ok).toBe(true);
    // @ts-expect-error required to check property
    expect(emptyList.data!.length).toBe(0);
  });

  it("3. Retorna reportes con IDs persistentes reales", async () => {
    const reportId = crypto.randomUUID();
    await pgClient.query(
      `INSERT INTO public.pedagogical_reports (id, user_id, course_id, student_id, report_type, title, status, ai_draft_content) VALUES ($1, $2, $3, $4, 'informe_semestral', 'Test Report', 'draft', 'Draft content')`,
      [reportId, teacherId, courseId, studentId]
    );
    
    const fullList = await listPedagogicalReports();
    expect(fullList.ok).toBe(true);
    // @ts-expect-error required to check property
    expect(fullList.data!.length).toBe(1);
    // @ts-expect-error required to check property
    expect(fullList.data![0].id).toBe(reportId);
    // @ts-expect-error required to check property
    expect(fullList.data![0].ai_draft_content).toBe("Draft content");
  });
});
