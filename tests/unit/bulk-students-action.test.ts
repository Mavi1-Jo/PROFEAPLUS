import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock Supabase server client
let mockUser: { id: string } | null = { id: "user_test_123" };
let mockCourse: { id: string; name: string } | null = { id: "course_123", name: "4° Básico" };
let mockCourseError: { message: string } | null = null;
let mockInsertError: { message: string } | null = null;
let mockResourceLimit: { allowed: boolean; currentCount: number; maxAllowed: number | null; message?: string } = {
  allowed: true,
  currentCount: 10,
  maxAllowed: 30,
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: mockUser },
        error: mockUser ? null : new Error("No session"),
      })),
    },
    from: vi.fn((table: string) => {
      if (table === "courses") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(async () => ({
                  data: mockCourse,
                  error: mockCourseError,
                })),
              })),
            })),
          })),
        };
      }
      if (table === "students") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(async () => ({
                data: [{ id: "existing_1", first_name: "Camila", last_name: "S." }],
                error: null,
              })),
            })),
          })),
          insert: vi.fn((payloads: unknown) => ({
            select: vi.fn(async () => {
              if (mockInsertError) {
                return { data: null, error: mockInsertError };
              }
              const arr = Array.isArray(payloads) ? payloads : [payloads];
              return { data: arr.map((_, i) => ({ id: `inserted_${i}` })), error: null };
            }),
          })),
        };
      }
      return {};
    }),
  })),
}));

vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn(async () => ({ userId: "user_test_123" })),
  isLegalAcceptanceRequiredError: vi.fn(() => false),
}));

vi.mock("@/lib/entitlement-service", () => ({
  checkResourceLimit: vi.fn(async () => mockResourceLimit),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { importStudentsBulk, getCourseRosterForImport } from "@/app/actions/bulk-students";

describe("P1-01A — Bulk Students Server Action Unit Tests", () => {
  beforeEach(() => {
    mockUser = { id: "user_test_123" };
    mockCourse = { id: "course_123", name: "4° Básico" };
    mockCourseError = null;
    mockInsertError = null;
    mockResourceLimit = {
      allowed: true,
      currentCount: 10,
      maxAllowed: 30,
    };
  });

  it("should fail gracefully if user is unauthenticated", async () => {
    mockUser = null;
    const res = await importStudentsBulk("course_123", [{ first_name: "Ana" }]);
    expect(res.success).toBe(false);
    expect(res.error).toBe("No autenticado.");
  });

  it("should return early with 0 imports if students array is empty", async () => {
    const res = await importStudentsBulk("course_123", []);
    expect(res.success).toBe(true);
    expect(res.importedCount).toBe(0);
  });

  it("should reject batch if exceeding 500 student rows limit", async () => {
    const hugeBatch = Array.from({ length: 501 }, (_, i) => ({ first_name: `Alumno_${i}` }));
    const res = await importStudentsBulk("course_123", hugeBatch);
    expect(res.success).toBe(false);
    expect(res.error).toContain("No se pueden importar más de 500 alumnos");
  });

  it("should reject import if course does not exist or does not belong to user", async () => {
    mockCourse = null;
    mockCourseError = { message: "Not found" };
    const res = await importStudentsBulk("course_999", [{ first_name: "Ana" }]);
    expect(res.success).toBe(false);
    expect(res.error).toContain("El curso de destino no existe");
  });

  it("should enforce quota preflight when projected total exceeds free plan cap", async () => {
    // Current count: 25, incoming: 10 -> projected: 35 > 30
    mockResourceLimit = {
      allowed: true,
      currentCount: 25,
      maxAllowed: 30,
    };

    const incoming = Array.from({ length: 10 }, (_, i) => ({ first_name: `Alumno_${i}` }));
    const res = await importStudentsBulk("course_123", incoming);

    expect(res.success).toBe(false);
    expect(res.error).toContain("Tu plan permite hasta 30 alumnos");
    expect(res.error).toContain("actuales: 25, intentando agregar: 10");
    expect(res.error).toContain("Esta importación dejaría 35 alumnos");
  });

  it("should reject row with missing first_name", async () => {
    const res = await importStudentsBulk("course_123", [
      { first_name: "Ana", last_name: "G." },
      { first_name: "   ", last_name: "M." }, // missing name
    ]);

    expect(res.success).toBe(false);
    expect(res.error).toContain("Fila 2: El nombre del estudiante es obligatorio");
  });

  it("should reject row if first_name exceeds 100 characters", async () => {
    const longName = "A".repeat(101);
    const res = await importStudentsBulk("course_123", [{ first_name: longName }]);
    expect(res.success).toBe(false);
    expect(res.error).toContain("Fila 1: El nombre excede los 100 caracteres");
  });

  it("should import valid batch successfully with PENDING guardian consent", async () => {
    const students = [
      {
        first_name: "Martina",
        last_name: "G.",
        notes: "Buen rendimiento",
        guardian_name: "Carlos González",
        guardian_phone: "+56 9 1234 5678",
        guardian_relationship: "Papá",
      },
      {
        first_name: "Mateo",
        last_name: "R.",
      },
    ];

    const res = await importStudentsBulk("course_123", students);
    expect(res.success).toBe(true);
    expect(res.importedCount).toBe(2);
  });

  it("should handle LIMIT_EXCEEDED error from DB trigger gracefully", async () => {
    mockInsertError = { message: "LIMIT_EXCEEDED: students (max 30)" };
    const res = await importStudentsBulk("course_123", [{ first_name: "Lucas" }]);
    expect(res.success).toBe(false);
    expect(res.error).toContain("Límite de alumnos excedido en base de datos");
  });

  it("should fetch current course roster for client duplicate checking", async () => {
    const res = await getCourseRosterForImport("course_123");
    expect(res.success).toBe(true);
    expect(res.students).toBeDefined();
    expect(res.students?.length).toBeGreaterThan(0);
  });
});
