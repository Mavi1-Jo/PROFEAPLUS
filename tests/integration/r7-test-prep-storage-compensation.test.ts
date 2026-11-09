import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mocks for Next.js navigation/cache boundaries
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

let uploadedStoragePath: string | null = null;
let removedStoragePaths: string[] | null = null;
let removeCallCount = 0;
let uploadCallCount = 0;
let dbInsertAttempted = false;

const mockUpload = vi.fn().mockImplementation((storagePath: string) => {
  uploadCallCount++;
  uploadedStoragePath = storagePath;
  return Promise.resolve({ data: { path: storagePath }, error: null });
});

const mockRemove = vi.fn().mockImplementation((paths: string[]) => {
  removeCallCount++;
  removedStoragePaths = paths;
  return Promise.resolve({ data: paths.map((p) => ({ name: p })), error: null });
});

const mockDbInsert = vi.fn().mockImplementation(() => {
  dbInsertAttempted = true;
  return {
    select: vi.fn().mockReturnValue({
      single: vi.fn().mockResolvedValue({
        data: null,
        error: {
          code: "23505",
          message: "duplicate key value violates unique constraint test_prep_exports_pkey",
          details: "Key (id)=(...) already exists.",
        },
      }),
    }),
  };
});

const mockSupabase = {
  auth: {
    getUser: vi.fn().mockResolvedValue({
      data: { user: { id: "teacher-test-prep-comp-id" } },
      error: null,
    }),
  },
  from: vi.fn().mockImplementation((table: string) => {
    if (table === "test_prep_documents") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: "doc-test-prep-123",
                  user_id: "teacher-test-prep-comp-id",
                  title: "Evaluación de Prueba",
                  subject: "Matemática",
                  level: "8° Básico",
                  instructions_text: "Lea con atención",
                  study_tips_text: "Repase fracciones",
                  include_answers: true,
                  total_questions: 1,
                  total_points: 2,
                  status: "reviewed",
                  created_at: new Date().toISOString(),
                },
                error: null,
              }),
            }),
          }),
        }),
      };
    }
    if (table === "test_prep_questions") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [
                  {
                    id: "q-test-1",
                    order_index: 0,
                    question_number: 1,
                    section_label: "Sección 1",
                    question_text: "¿Cuánto es 2 + 2?",
                    question_type: "multiple_choice",
                    options: ["1", "2", "4"],
                    correct_answer: "4",
                    explanation: "2 + 2 = 4",
                    calculation_steps: null,
                    points: 2,
                  },
                ],
                error: null,
              }),
            }),
          }),
        }),
      };
    }
    if (table === "test_prep_exports") {
      return {
        insert: mockDbInsert,
      };
    }
    return {
      select: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
    };
  }),
  storage: {
    from: vi.fn().mockImplementation((bucket: string) => {
      if (bucket === "test-prep-exports") {
        return {
          upload: mockUpload,
          remove: mockRemove,
        };
      }
      return {
        upload: vi.fn(),
        remove: vi.fn(),
      };
    }),
  },
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockImplementation(() => Promise.resolve(mockSupabase)),
}));

describe("P2_15: Test Prep Storage Orphan Compensation — Real Product Flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    uploadedStoragePath = null;
    removedStoragePaths = null;
    removeCallCount = 0;
    uploadCallCount = 0;
    dbInsertAttempted = false;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("executes actual Product exportTestPrepDocumentDocx action and compensates uploaded Storage object upon DB persistence failure", async () => {
    // Dynamically import the real Product action after mocks are registered
    const { exportTestPrepDocumentDocx } = await import(
      "@/app/actions/test-prep"
    );

    // Assert canonical export points to the real production action
    expect(typeof exportTestPrepDocumentDocx).toBe("function");

    // Execute actual Product flow
    const result = await exportTestPrepDocumentDocx("doc-test-prep-123", "teacher");

    // 1. Verify upload occurred first
    expect(uploadCallCount).toBe(1);
    expect(uploadedStoragePath).toBeDefined();
    expect(uploadedStoragePath).toContain("teacher-test-prep-comp-id/doc-test-prep-123/");
    expect(uploadedStoragePath).toContain(".docx");

    // 2. Verify DB persistence was attempted after upload
    expect(dbInsertAttempted).toBe(true);
    expect(mockDbInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        document_id: "doc-test-prep-123",
        user_id: "teacher-test-prep-comp-id",
        format: "docx",
        storage_bucket: "test-prep-exports",
        storage_path: uploadedStoragePath,
        status: "ready",
      })
    );

    // 3. Verify Product compensation branch executed storage.remove with EXACT uploaded path
    expect(removeCallCount).toBe(1);
    expect(mockRemove).toHaveBeenCalledTimes(1);
    expect(removedStoragePaths).toEqual([uploadedStoragePath]);

    // 4. Assert no unrelated paths or wildcards were passed
    expect(removedStoragePaths?.length).toBe(1);
    expect(removedStoragePaths?.[0]).toBe(uploadedStoragePath);

    // 5. Verify action returns safe controlled failure without leaking raw Postgres error
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeDefined();
      expect(result.error).not.toContain("duplicate key value");
      expect(result.error).not.toContain("test_prep_exports_pkey");
      expect(result.code).toBe("UNKNOWN_ERROR");
    }
  });

  it("proves test asserts Product compensation directly: fails if storage.remove is absent", async () => {
    // Verify that the assertion specifically verifies the Product compensation call
    expect(mockRemove).not.toHaveBeenCalled();
    const { exportTestPrepDocumentDocx } = await import("@/app/actions/test-prep");
    await exportTestPrepDocumentDocx("doc-test-prep-123", "teacher");
    expect(mockRemove).toHaveBeenCalledWith([uploadedStoragePath]);
  });
});
