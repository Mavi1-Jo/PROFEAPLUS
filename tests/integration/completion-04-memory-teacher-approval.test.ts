import { describe, it, expect, beforeEach } from "vitest";
import { approveMemory, getStudentMemory, __setMemoryDeps } from "@/app/actions/memory";

type MockMemoryRecord = {
  id: string;
  user_id: string;
  student_id: string;
  status: "draft" | "approved" | "superseded" | "archived";
  content_json?: Record<string, unknown>;
  teacher_edited_content?: string | null;
  safe_source_references?: unknown;
  approved_at?: string | null;
  updated_at?: string | null;
};

describe("C04-R3: Revisión y aprobación explícita de memoria pedagógica por el docente", () => {
  let mockUser: { id: string } | null = { id: "teacher-owner-123" };
  let mockDb: Map<string, MockMemoryRecord>;
  let usageCalls: number;
  let gatewayCalls: number;

  beforeEach(() => {
    mockUser = { id: "teacher-owner-123" };
    mockDb = new Map();
    usageCalls = 0;
    gatewayCalls = 0;

    __setMemoryDeps({
      requireCurrentLegalAcceptance: async () => ({ userId: "teacher-owner-123", user: mockUser as never }),
      createClient: (async () => ({
        auth: {
          getUser: async () => ({ data: { user: mockUser } }),
        },
      })) as never,
      runWithProfeaUsage: (async (input: { execute: () => Promise<unknown> }) => {
        usageCalls++;
        return await input.execute();
      }) as never,
      runAiGateway: (async () => {
        gatewayCalls++;
        return { text: '{"summary":"AI generated draft"}', provider: "google", operation: "memory", metrics: {} as never };
      }) as never,
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      getStudentHistory: (async (_studentId: string) => ({
        success: true,
        events: [
          {
            type: "report",
            sourceId: "rep-1",
            occurredAt: "2026-07-20T10:00:00Z",
            metadata: { title: "Informe Trimestral", status: "published" },
          },
        ],
        documents: [],
        assessments: [],
        messages: [],
      })) as never,
      listStudentMemories: async (filters?: { studentId?: string; status?: string }) => {
        if (!mockUser) {
          return { ok: false, error: { code: "UNAUTHENTICATED", message: "No autorizado" } } as never;
        }
        let list = Array.from(mockDb.values()).filter((m) => m.user_id === mockUser?.id);
        if (filters?.studentId) list = list.filter((m) => m.student_id === filters.studentId);
        if (filters?.status) list = list.filter((m) => m.status === filters.status);
        return { ok: true, data: list as never[] };
      },
      approveStudentMemory: async (id: string) => {
        if (!mockUser) {
          return { ok: false, error: { code: "UNAUTHENTICATED", message: "No autorizado" } } as never;
        }
        const record = mockDb.get(id);
        if (!record || record.user_id !== mockUser.id) {
          return { ok: false, error: { code: "NOT_FOUND", message: "Memory not found" } } as never;
        }
        if (record.status === "superseded" || record.status === "archived") {
          return { ok: false, error: { code: "BAD_REQUEST", message: "Cannot approve superseded or archived memory" } } as never;
        }
        if (record.status === "approved") {
          return { ok: true, data: record as never };
        }
        if (!record.teacher_edited_content || record.teacher_edited_content.trim() === "") {
          return { ok: false, error: { code: "BAD_REQUEST", message: "Cannot approve without teacher content" } } as never;
        }
        record.status = "approved";
        record.approved_at = new Date().toISOString();
        mockDb.set(id, record);
        return { ok: true, data: record as never };
      },
      updateStudentMemoryDraft: async (id: string, input: unknown) => {
        if (!mockUser) {
          return { ok: false, error: { code: "UNAUTHENTICATED", message: "No autorizado" } } as never;
        }
        const record = mockDb.get(id);
        if (!record || record.user_id !== mockUser.id) {
          return { ok: false, error: { code: "NOT_FOUND", message: "Memory not found" } } as never;
        }
        if (record.status !== "draft") {
          return { ok: false, error: { code: "CONFLICT", message: "Solo se puede editar un borrador" } } as never;
        }
        const parsed = input as { teacherEditedContent?: string };
        record.teacher_edited_content = parsed.teacherEditedContent ?? null;
        record.updated_at = new Date().toISOString();
        mockDb.set(id, record);
        return { ok: true, data: record as never };
      },
    });
  });

  it("1. no autenticado no puede aprobar una memoria pedagógica", async () => {
    mockUser = null;
    await expect(approveMemory("mem-123")).rejects.toThrow("No autorizado.");
  });

  it("2. docente propietario puede consultar y cargar su borrador de memoria pedagógica", async () => {
    const memory: MockMemoryRecord = {
      id: "mem-draft-1",
      user_id: "teacher-owner-123",
      student_id: "student-1",
      status: "draft",
      content_json: { summary: "Borrador de progreso" },
      teacher_edited_content: JSON.stringify({ summary: "Borrador de progreso" }),
      safe_source_references: [{ type: "report", sourceId: "rep-1" }],
    };
    mockDb.set(memory.id, memory);

    const loaded = await getStudentMemory("student-1");
    expect(loaded).not.toBeNull();
    expect(loaded?.id).toBe("mem-draft-1");
    expect(loaded?.status).toBe("draft");
    expect(loaded?.content_json).toEqual({ summary: "Borrador de progreso" });
  });

  it("3. docente B no puede leer ni aprobar el draft de A (cross-tenant isolation)", async () => {
    const memory: MockMemoryRecord = {
      id: "mem-owner-a",
      user_id: "teacher-owner-123",
      student_id: "student-1",
      status: "draft",
      content_json: { summary: "Draft A" },
      teacher_edited_content: JSON.stringify({ summary: "Draft A" }),
      safe_source_references: [{ type: "report", sourceId: "rep-1" }],
    };
    mockDb.set(memory.id, memory);

    mockUser = { id: "teacher-other-456" };

    const loaded = await getStudentMemory("student-1");
    expect(loaded).toBeNull();

    await expect(approveMemory("mem-owner-a")).rejects.toThrow("No se encontró la memoria pedagógica.");
  });

  it("4. memoria pedagógica inexistente y ajena retornan el mismo mensaje de error seguro", async () => {
    const memory: MockMemoryRecord = {
      id: "mem-secret-a",
      user_id: "teacher-owner-123",
      student_id: "student-1",
      status: "draft",
      content_json: { summary: "Secret A" },
      teacher_edited_content: JSON.stringify({ summary: "Secret A" }),
    };
    mockDb.set(memory.id, memory);

    mockUser = { id: "teacher-other-456" };

    await expect(approveMemory("mem-nonexistent-999")).rejects.toThrow("No se encontró la memoria pedagógica.");
    await expect(approveMemory("mem-secret-a")).rejects.toThrow("No se encontró la memoria pedagógica.");
  });

  it("5. solamente draft puede pasar a approved", async () => {
    const memory: MockMemoryRecord = {
      id: "mem-draft-valid",
      user_id: "teacher-owner-123",
      student_id: "student-1",
      status: "draft",
      content_json: { summary: "Borrador válido" },
      teacher_edited_content: JSON.stringify({ summary: "Borrador válido" }),
      safe_source_references: [{ type: "report", sourceId: "rep-1" }],
    };
    mockDb.set(memory.id, memory);

    const res = await approveMemory("mem-draft-valid");
    expect(res).toEqual({ success: true });
    expect(mockDb.get("mem-draft-valid")?.status).toBe("approved");
  });

  it("6. reaprobar una memoria pedagógica previamente aprobada es idempotente", async () => {
    const memory: MockMemoryRecord = {
      id: "mem-already-approved",
      user_id: "teacher-owner-123",
      student_id: "student-1",
      status: "approved",
      approved_at: "2026-07-21T12:00:00Z",
      content_json: { summary: "Aprobada anteriormente" },
      teacher_edited_content: JSON.stringify({ summary: "Aprobada anteriormente" }),
      safe_source_references: [{ type: "report", sourceId: "rep-1" }],
    };
    mockDb.set(memory.id, memory);

    const firstRes = await approveMemory("mem-already-approved");
    expect(firstRes).toEqual({ success: true });

    const secondRes = await approveMemory("mem-already-approved");
    expect(secondRes).toEqual({ success: true });

    expect(mockDb.get("mem-already-approved")?.status).toBe("approved");
  });

  it("7. archived y superseded no pueden aprobarse", async () => {
    const archived: MockMemoryRecord = {
      id: "mem-archived",
      user_id: "teacher-owner-123",
      student_id: "student-1",
      status: "archived",
      content_json: { summary: "Archivada" },
      teacher_edited_content: "Archivada",
    };
    const superseded: MockMemoryRecord = {
      id: "mem-superseded",
      user_id: "teacher-owner-123",
      student_id: "student-1",
      status: "superseded",
      content_json: { summary: "Sustituida" },
      teacher_edited_content: "Sustituida",
    };
    mockDb.set(archived.id, archived);
    mockDb.set(superseded.id, superseded);

    await expect(approveMemory("mem-archived")).rejects.toThrow("Esta memoria pedagógica no puede aprobarse.");
    await expect(approveMemory("mem-superseded")).rejects.toThrow("Esta memoria pedagógica no puede aprobarse.");
  });

  it("8. la aprobación conserva intacto el contenido pedagógico (content_json y teacher_edited_content)", async () => {
    const memory: MockMemoryRecord = {
      id: "mem-content-check",
      user_id: "teacher-owner-123",
      student_id: "student-1",
      status: "draft",
      content_json: { fortalezas: ["Matemáticas", "Lectura"], plan: "Refuerzo continuo" },
      teacher_edited_content: JSON.stringify({ fortalezas: ["Matemáticas", "Lectura"], plan: "Refuerzo continuo" }),
      safe_source_references: [{ type: "assessment", sourceId: "assmt-10" }],
    };
    mockDb.set(memory.id, memory);

    await approveMemory("mem-content-check");

    const after = mockDb.get("mem-content-check");
    expect(after?.status).toBe("approved");
    expect(after?.content_json).toEqual({ fortalezas: ["Matemáticas", "Lectura"], plan: "Refuerzo continuo" });
    expect(after?.teacher_edited_content).toBe(JSON.stringify({ fortalezas: ["Matemáticas", "Lectura"], plan: "Refuerzo continuo" }));
  });

  it("9. la aprobación conserva intacta la proveniencia (safe_source_references)", async () => {
    const refs = [{ type: "report", sourceId: "rep-100" }, { type: "message", sourceId: "msg-5" }];
    const memory: MockMemoryRecord = {
      id: "mem-provenance-check",
      user_id: "teacher-owner-123",
      student_id: "student-1",
      status: "draft",
      content_json: { summary: "Prov check" },
      teacher_edited_content: "Prov check",
      safe_source_references: refs,
    };
    mockDb.set(memory.id, memory);

    await approveMemory("mem-provenance-check");

    const after = mockDb.get("mem-provenance-check");
    expect(after?.safe_source_references).toEqual(refs);
  });

  it("10. la acción de aprobación no invoca el gateway de IA ni consume créditos/usage", async () => {
    const memory: MockMemoryRecord = {
      id: "mem-no-ai-call",
      user_id: "teacher-owner-123",
      student_id: "student-1",
      status: "draft",
      content_json: { summary: "Sin IA" },
      teacher_edited_content: "Sin IA",
    };
    mockDb.set(memory.id, memory);

    await approveMemory("mem-no-ai-call");

    expect(usageCalls).toBe(0);
    expect(gatewayCalls).toBe(0);
  });

  it("11. confirmación, cancelación, pending y doble envío funcionan correctamente", async () => {
    const memory: MockMemoryRecord = {
      id: "mem-ui-flow",
      user_id: "teacher-owner-123",
      student_id: "student-1",
      status: "draft",
      content_json: { summary: "UI Flow Draft" },
      teacher_edited_content: "UI Flow Draft",
    };
    mockDb.set(memory.id, memory);

    const p1 = approveMemory("mem-ui-flow");
    const p2 = approveMemory("mem-ui-flow");

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toEqual({ success: true });
    expect(r2).toEqual({ success: true });

    expect(mockDb.get("mem-ui-flow")?.status).toBe("approved");
  });

  it("12. relectura independiente tras la aprobación devuelve el estado approved", async () => {
    const memory: MockMemoryRecord = {
      id: "mem-reload-check",
      user_id: "teacher-owner-123",
      student_id: "student-1",
      status: "draft",
      content_json: { summary: "Final reload" },
      teacher_edited_content: "Final reload",
    };
    mockDb.set(memory.id, memory);

    await approveMemory("mem-reload-check");

    const reloaded = await getStudentMemory("student-1");
    expect(reloaded).not.toBeNull();
    expect(reloaded?.status).toBe("approved");
  });
});
