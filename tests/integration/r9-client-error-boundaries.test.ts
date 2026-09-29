import { describe, it, expect, vi, beforeEach } from "vitest";

// Sentinels to inject
const SENTINEL_RELATION = 'relation "private_internal_table" does not exist';
const SENTINEL_CONSTRAINT = 'duplicate key value violates unique constraint "secret_constraint"';
const SENTINEL_COLUMN = 'column "internal_student_uuid" does not exist';

const SENTINELS = [SENTINEL_RELATION, SENTINEL_CONSTRAINT, SENTINEL_COLUMN];

// Mock Supabase client
const mockUser = { id: "00000000-0000-0000-0000-000000000001", email: "teacher@example.com" };

vi.mock("@/lib/supabase/server", () => {
  return {
    createClient: vi.fn(),
  };
});

vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn().mockResolvedValue({ accepted: true }),
  isLegalAcceptanceRequiredError: vi.fn().mockReturnValue(false),
}));

vi.mock("@/lib/entitlement-service", () => ({
  checkResourceLimit: vi.fn().mockResolvedValue({
    allowed: true,
    currentCount: 5,
    maxAllowed: 100,
    isUnlimited: false,
  }),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/ai-orchestration/admin/aiorch-admin-service", () => ({
  getAdminAiorchOverviewService: vi.fn().mockRejectedValue(new Error(SENTINEL_RELATION)),
  setAdminManualOverrideService: vi.fn().mockRejectedValue(new Error(SENTINEL_CONSTRAINT)),
  returnToAdminAutoService: vi.fn().mockRejectedValue(new Error(SENTINEL_COLUMN)),
}));

import { createClient } from "@/lib/supabase/server";
import { createCourse } from "@/app/actions/courses";
import { deletePedagogicalEvidenceItem } from "@/app/actions/evidence-center";
import {
  connectGoogleClassroomSandboxAction,
  disconnectGoogleClassroomAction,
} from "@/app/actions/google-classroom";
import { recordWhatsAppDeepLinkOpened } from "@/app/actions/messages";
import { createQuestionBankItem } from "@/app/actions/question-bank";
import { createManualReinforcementSuggestion } from "@/app/actions/reinforcement";
import { createTeachingResource } from "@/app/actions/resources";
import {
  getAiorchOverviewAction,
  setManualOverrideAction,
  returnToAutoAction,
} from "@/app/actions/admin-aiorch";
import { importStudentsBulk } from "@/app/actions/bulk-students";

function assertNoSentinelLeaked(result: unknown) {
  const serialized = JSON.stringify(result);
  for (const sentinel of SENTINELS) {
    expect(serialized).not.toContain(sentinel);
  }
}

describe("H-10: Client Error Boundaries Sentinel Fault Injection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("1. courses: createCourse does not leak raw DB sentinel", async () => {
    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: mockUser }, error: null }),
      },
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockResolvedValue({ count: 1, error: null }),
        insert: vi.fn().mockResolvedValue({
          data: null,
          error: { message: SENTINEL_RELATION, code: "42P01" },
        }),
      }),
    };
    vi.mocked(createClient).mockResolvedValue(mockSupabase as unknown as Awaited<ReturnType<typeof createClient>>);

    const formData = new FormData();
    formData.set("name", "Matemáticas 1");
    const result = await createCourse(formData);

    expect(result.error).toBeDefined();
    assertNoSentinelLeaked(result);
  });

  it("2. evidence-center: deletePedagogicalEvidenceItem does not leak raw DB sentinel", async () => {
    const chainable = {
      eq: vi.fn().mockImplementation(() => chainable),
      then: (resolve: (val: unknown) => void) => resolve({ error: { message: SENTINEL_CONSTRAINT, code: "23505" } }),
    };
    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: mockUser }, error: null }),
      },
      from: vi.fn().mockReturnValue({
        delete: vi.fn().mockReturnValue(chainable),
      }),
    };
    vi.mocked(createClient).mockResolvedValue(mockSupabase as unknown as Awaited<ReturnType<typeof createClient>>);

    const result = await deletePedagogicalEvidenceItem(
      "00000000-0000-0000-0000-000000000002",
      "course-1",
      "student-1"
    );
    expect(result.success).toBe(false);
    assertNoSentinelLeaked(result);
  });

  it("3. google-classroom: connectGoogleClassroomSandboxAction does not leak raw DB sentinel", async () => {
    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: mockUser }, error: null }),
      },
      from: vi.fn().mockReturnValue({
        upsert: vi.fn().mockResolvedValue({
          error: { message: SENTINEL_COLUMN, code: "42703" },
        }),
      }),
    };
    vi.mocked(createClient).mockResolvedValue(mockSupabase as unknown as Awaited<ReturnType<typeof createClient>>);

    const result = await connectGoogleClassroomSandboxAction();
    expect(result.success).toBe(false);
    assertNoSentinelLeaked(result);
  });

  it("4. google-classroom: disconnectGoogleClassroomAction does not leak raw DB sentinel", async () => {
    const chainable = {
      eq: vi.fn().mockImplementation(() => chainable),
      then: (resolve: (val: unknown) => void) => resolve({ error: { message: SENTINEL_RELATION, code: "42P01" } }),
    };
    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: mockUser }, error: null }),
      },
      from: vi.fn().mockReturnValue({
        update: vi.fn().mockReturnValue(chainable),
      }),
    };
    vi.mocked(createClient).mockResolvedValue(mockSupabase as unknown as Awaited<ReturnType<typeof createClient>>);

    const result = await disconnectGoogleClassroomAction();
    expect(result.success).toBe(false);
    assertNoSentinelLeaked(result);
  });

  it("5. messages: recordWhatsAppDeepLinkOpened does not leak raw DB sentinel", async () => {
    const chainable = {
      eq: vi.fn().mockImplementation(() => chainable),
      then: (resolve: (val: unknown) => void) => resolve({ error: { message: SENTINEL_CONSTRAINT, code: "23505" } }),
    };
    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: mockUser }, error: null }),
      },
      from: vi.fn().mockReturnValue({
        update: vi.fn().mockReturnValue(chainable),
      }),
    };
    vi.mocked(createClient).mockResolvedValue(mockSupabase as unknown as Awaited<ReturnType<typeof createClient>>);

    const result = await recordWhatsAppDeepLinkOpened("00000000-0000-0000-0000-000000000003", "opened");
    expect(result.success).toBe(false);
    assertNoSentinelLeaked(result);
  });

  it("6. question-bank: createQuestionBankItem does not leak raw DB sentinel", async () => {
    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: mockUser }, error: null }),
      },
      from: vi.fn().mockReturnValue({
        insert: vi.fn().mockResolvedValue({
          error: { message: SENTINEL_COLUMN, code: "42703" },
        }),
      }),
    };
    vi.mocked(createClient).mockResolvedValue(mockSupabase as unknown as Awaited<ReturnType<typeof createClient>>);

    const formData = new FormData();
    formData.set("question", "¿Qué es una célula?");
    formData.set("correct_answer", "Unidad básica");
    const result = await createQuestionBankItem(formData);
    expect(result.error).toBeDefined();
    assertNoSentinelLeaked(result);
  });

  it("7. reinforcement: createManualReinforcementSuggestion does not leak raw DB sentinel", async () => {
    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: mockUser }, error: null }),
      },
      from: vi.fn().mockReturnValue({
        insert: vi.fn().mockResolvedValue({
          error: { message: SENTINEL_RELATION, code: "42P01" },
        }),
      }),
    };
    vi.mocked(createClient).mockResolvedValue(mockSupabase as unknown as Awaited<ReturnType<typeof createClient>>);

    const formData = new FormData();
    formData.set("subject", "Historia");
    formData.set("topic", "Revolución");
    const result = await createManualReinforcementSuggestion(formData);
    expect(result.error).toBeDefined();
    assertNoSentinelLeaked(result);
  });

  it("8. resources: createTeachingResource does not leak raw DB sentinel", async () => {
    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: mockUser }, error: null }),
      },
      from: vi.fn().mockReturnValue({
        insert: vi.fn().mockResolvedValue({
          error: { message: SENTINEL_CONSTRAINT, code: "23505" },
        }),
      }),
    };
    vi.mocked(createClient).mockResolvedValue(mockSupabase as unknown as Awaited<ReturnType<typeof createClient>>);

    const formData = new FormData();
    formData.set("title", "Guía de estudio");
    const result = await createTeachingResource(formData);
    expect(result.error).toBeDefined();
    assertNoSentinelLeaked(result);
  });

  it("9. admin-aiorch: getAiorchOverviewAction does not leak raw sentinel", async () => {
    const result = await getAiorchOverviewAction();
    expect(result.success).toBe(false);
    assertNoSentinelLeaked(result);
  });

  it("10. admin-aiorch: setManualOverrideAction does not leak raw sentinel", async () => {
    const result = await setManualOverrideAction({
      countryCode: "CL",
      moduleKey: "planificaciones",
      operation: "generate_lesson",
      modelId: "gemini-2.5-flash",
      mode: "MANUAL_PERMANENT",
      reason: "Prueba de error boundary",
    });
    expect(result.success).toBe(false);
    assertNoSentinelLeaked(result);
  });

  it("11. admin-aiorch: returnToAutoAction does not leak raw sentinel", async () => {
    const result = await returnToAutoAction({
      countryCode: "CL",
      moduleKey: "planificaciones",
      operation: "generate_lesson",
      reason: "Prueba de error boundary",
    });
    expect(result.success).toBe(false);
    assertNoSentinelLeaked(result);
  });

  it("12. bulk-students: importStudentsBulk does not leak raw DB sentinel", async () => {
    const courseChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { id: "00000000-0000-0000-0000-000000000005", user_id: mockUser.id }, error: null }),
    };

    const insertChain = {
      select: vi.fn().mockResolvedValue({
        data: null,
        error: { message: SENTINEL_CONSTRAINT, code: "23505" },
      }),
    };

    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: mockUser }, error: null }),
      },
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "courses") {
          return courseChain;
        }
        if (table === "students") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ count: 5, error: null }),
            }),
            insert: vi.fn().mockReturnValue(insertChain),
          };
        }
        return {};
      }),
    };
    vi.mocked(createClient).mockResolvedValue(mockSupabase as unknown as Awaited<ReturnType<typeof createClient>>);

    const result = await importStudentsBulk(
      "00000000-0000-0000-0000-000000000005",
      [{ first_name: "Juan", last_name: "Pérez" }]
    );
    expect(result.success).toBe(false);
    assertNoSentinelLeaked(result);
  });
});
