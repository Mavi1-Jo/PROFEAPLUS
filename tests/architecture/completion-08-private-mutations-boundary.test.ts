import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { upsertGradebookEntry } from "@/app/actions/gradebook";
import { createClient } from "@/lib/supabase/server";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

// Mock revalidatePath
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

describe("COMPLETION-08: Gradebook Mutation Boundaries", () => {
  const mockSupabase = {
    auth: {
      getUser: vi.fn(),
    },
    from: vi.fn(),
  };

  const mockFrom = {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    eq: vi.fn(),
    single: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (createClient as any).mockResolvedValue(mockSupabase);
    mockSupabase.from.mockReturnValue(mockFrom);
    mockFrom.select.mockReturnValue(mockFrom);
    mockFrom.eq.mockReturnValue(mockFrom);
    mockFrom.insert.mockReturnValue({ error: null });
    mockFrom.update.mockReturnValue(mockFrom);
  });

  const validSession = {
    data: { user: { id: "user-123" } },
    error: null,
  };

  it("G7 - Usuario anónimo: rechaza antes de cualquier consulta de mutación", async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: "No auth" } });

    await expect(
      upsertGradebookEntry({
        evaluationStudentId: "es-1",
        evaluationId: "e-1",
        courseId: "c-1",
        studentId: "s-1",
      })
    ).rejects.toThrow("No autenticado");

    expect(mockSupabase.from).not.toHaveBeenCalled();
  });

  it("G1 - Flujo válido: permite upsert si curso, estudiante y evaluación son coherentes y propios", async () => {
    mockSupabase.auth.getUser.mockResolvedValue(validSession);

    // Mock sequence of single() responses
    // 1. courses
    // 2. students
    // 3. evaluations
    // 4. gradebook_entries
    mockFrom.single
      .mockResolvedValueOnce({ data: { id: "c-1" }, error: null }) // courses
      .mockResolvedValueOnce({ data: { id: "s-1", course_id: "c-1" }, error: null }) // students
      .mockResolvedValueOnce({ data: { id: "e-1", course_id: "c-1" }, error: null }) // evaluations
      .mockResolvedValueOnce({ data: null, error: { code: "PGRST116" } }); // existing entry not found

    const res = await upsertGradebookEntry({
      evaluationStudentId: "es-1",
      evaluationId: "e-1",
      courseId: "c-1",
      studentId: "s-1",
      status: "published",
    });

    expect(res.success).toBe(true);
    expect(mockSupabase.from).toHaveBeenCalledWith("courses");
    expect(mockSupabase.from).toHaveBeenCalledWith("students");
    expect(mockSupabase.from).toHaveBeenCalledWith("evaluations");
    
    // Confirma que usa user.id en todo insert y upsert
    expect(mockFrom.insert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: "user-123", status: "published" })
    );
  });

  it("G2 - Estudiante de otro curso del mismo docente: rechaza antes del upsert", async () => {
    mockSupabase.auth.getUser.mockResolvedValue(validSession);

    mockFrom.single
      .mockResolvedValueOnce({ data: { id: "c-1" }, error: null }) // courses
      .mockResolvedValueOnce({ data: { id: "s-1", course_id: "c-2" }, error: null }); // students from course c-2

    await expect(
      upsertGradebookEntry({
        evaluationStudentId: "es-1",
        evaluationId: "e-1",
        courseId: "c-1",
        studentId: "s-1",
      })
    ).rejects.toThrow("Relación inválida o recurso no autorizado");

    expect(mockFrom.insert).not.toHaveBeenCalled();
    expect(mockFrom.update).not.toHaveBeenCalled();
  });

  it("G3 - Evaluación de otro curso del mismo docente: rechaza antes del upsert", async () => {
    mockSupabase.auth.getUser.mockResolvedValue(validSession);

    mockFrom.single
      .mockResolvedValueOnce({ data: { id: "c-1" }, error: null }) // courses
      .mockResolvedValueOnce({ data: { id: "s-1", course_id: "c-1" }, error: null }) // students
      .mockResolvedValueOnce({ data: { id: "e-1", course_id: "c-2" }, error: null }); // evaluation from course c-2

    await expect(
      upsertGradebookEntry({
        evaluationStudentId: "es-1",
        evaluationId: "e-1",
        courseId: "c-1",
        studentId: "s-1",
      })
    ).rejects.toThrow("Relación inválida o recurso no autorizado");

    expect(mockFrom.insert).not.toHaveBeenCalled();
    expect(mockFrom.update).not.toHaveBeenCalled();
  });

  it("G4 - Curso ajeno: rechaza antes del upsert", async () => {
    mockSupabase.auth.getUser.mockResolvedValue(validSession);

    // Simulated RLS block returning no data
    mockFrom.single.mockResolvedValueOnce({ data: null, error: { message: "No rows found" } });

    await expect(
      upsertGradebookEntry({
        evaluationStudentId: "es-1",
        evaluationId: "e-1",
        courseId: "c-1",
        studentId: "s-1",
      })
    ).rejects.toThrow("Relación inválida o recurso no autorizado");

    expect(mockFrom.insert).not.toHaveBeenCalled();
    expect(mockFrom.update).not.toHaveBeenCalled();
  });

  it("G8 - Recurso inexistente: rechaza sin enumerar", async () => {
    mockSupabase.auth.getUser.mockResolvedValue(validSession);

    mockFrom.single.mockResolvedValueOnce({ data: null, error: { code: "PGRST116" } });

    await expect(
      upsertGradebookEntry({
        evaluationStudentId: "es-1",
        evaluationId: "e-1",
        courseId: "c-1",
        studentId: "s-1",
      })
    ).rejects.toThrow("Relación inválida o recurso no autorizado");

    expect(mockFrom.insert).not.toHaveBeenCalled();
    expect(mockFrom.update).not.toHaveBeenCalled();
  });
});

describe("V15 is_free_user Static Migration & Security Contract Boundary (T02)", () => {
  const rootDir = process.cwd();
  const v15MigrationPath = path.join(
    rootDir,
    "supabase",
    "migrations",
    "20260824000000_v15_is_free_user_final_hardening.sql"
  );
  const pa04Path = path.join(
    rootDir,
    "supabase",
    "migrations",
    "20260822000000_pa04_c07_is_free_user_security_definer_hardening.sql"
  );
  const pa09Path = path.join(
    rootDir,
    "supabase",
    "migrations",
    "20260823000000_postaudit_explicit_data_api_grants.sql"
  );

  it("1. V15 migration 20260824000000 exists and is readable", () => {
    expect(fs.existsSync(v15MigrationPath)).toBe(true);
  });

  it("2. V15 migration hardens is_free_user with SECURITY DEFINER and explicit safe search_path", () => {
    const content = fs.readFileSync(v15MigrationPath, "utf8");

    expect(content).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.is_free_user/i);
    expect(content).toMatch(/SECURITY\s+DEFINER/i);
    expect(content).toMatch(/SET\s+search_path\s*=\s*public\s*,\s*pg_temp/i);
  });

  it("3. V15 migration revokes execution from public/anon/authenticated and grants only to privileged roles", () => {
    const content = fs.readFileSync(v15MigrationPath, "utf8");

    expect(content).toMatch(/REVOKE\s+EXECUTE\s+ON\s+FUNCTION\s+public\.is_free_user\(uuid\)\s+FROM\s+PUBLIC,\s*anon,\s*authenticated;/i);
    expect(content).toMatch(/GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.is_free_user\(uuid\)\s+TO\s+service_role,\s*postgres;/i);
  });

  it("4. V15 migration contains zero synthetic test UUID bypasses", () => {
    const content = fs.readFileSync(v15MigrationPath, "utf8");

    expect(content).not.toContain("00000000-0000-4000-a000-000000000001");
    expect(content).not.toContain("00000000-0000-4000-b000-000000000002");
    expect(content).not.toMatch(/synthetic\s+test/i);
  });

  it("5. Historical migrations PA04 and PA09 exist and remain preserved in repository history", () => {
    expect(fs.existsSync(pa04Path)).toBe(true);
    expect(fs.existsSync(pa09Path)).toBe(true);
  });
});
