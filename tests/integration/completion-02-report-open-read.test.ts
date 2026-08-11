import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";
import crypto from "crypto";
import util from "util";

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
}));

import InformeDetallePage from "../../src/app/app/informes/[id]/page";

describe("COMPLETION-02 Report Open Read", () => {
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

    const testEmail = `test_read_${Date.now()}@example.com`;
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
      `INSERT INTO public.courses (id, user_id, name, level) VALUES ($1, $2, 'Course Read', '1')`,
      [courseId, teacherId],
    );
    await pgClient.query(
      `INSERT INTO public.students (id, user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, 'Student', 'Read')`,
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

  it("1. El listado genera enlaces correctos hacia la ruta dinámica de lectura", () => {
    const pagePath = path.resolve(process.cwd(), "src/app/app/informes/page.tsx");
    const pageContent = fs.readFileSync(pagePath, "utf-8");

    expect(pageContent.includes('href={`/app/informes/${doc.id}`}')).toBe(true);
    expect(pageContent.includes("updatePedagogicalReportDraft")).toBe(false); 
  });

  it("2. Retorna notFound para un ID inexistente o inválido", async () => {
    const randomId = crypto.randomUUID();
    await expect(InformeDetallePage({ params: Promise.resolve({ id: randomId }) })).rejects.toThrow("NEXT_NOT_FOUND");
    
    const invalidId = "not-a-uuid";
    await expect(InformeDetallePage({ params: Promise.resolve({ id: invalidId }) })).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("3. Renderiza contenido persistido en modo lectura, sin mutaciones", async () => {
    const reportId = crypto.randomUUID();
    await pgClient.query(
      `INSERT INTO public.pedagogical_reports (id, user_id, course_id, student_id, report_type, title, status, ai_draft_content) VALUES ($1, $2, $3, $4, 'informe_semestral', 'Test Report Read', 'draft', 'Draft content read')`,
      [reportId, teacherId, courseId, studentId]
    );

    const jsx = await InformeDetallePage({ params: Promise.resolve({ id: reportId }) });
    
    // Safe stringify for React elements to avoid circular references
    const jsxString = util.inspect(jsx, { depth: null });
    
    expect(jsxString.includes("Test Report Read")).toBe(true);
    expect(jsxString.includes("Draft content read")).toBe(true);
    expect(jsxString.includes("Borrador")).toBe(true);
    expect(jsxString.includes("Volver a informes")).toBe(true);
    
    const lowerJsx = jsxString.toLowerCase();
    expect(lowerJsx.includes("<input")).toBe(false);
    expect(lowerJsx.includes("<form")).toBe(false);
    expect(lowerJsx.includes("contenteditable")).toBe(false);
  });
});
