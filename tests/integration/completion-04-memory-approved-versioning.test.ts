import { describe, it, expect, beforeEach } from "vitest";
import {
  getApprovedStudentMemory,
  getDraftStudentMemory,
  getStudentMemory,
  saveStudentMemory,
  approveMemory,
  __setMemoryDeps,
} from "@/app/actions/memory";

describe("C04-R4: Versionado completo y selección canónica de memoria aprobada (Focal)", () => {
  const studentId = "11111111-1111-4111-a111-111111111111";

  const getInitialApproved = () => ({
    id: "mem-approved-1",
    user_id: "user-owner-a",
    student_id: studentId,
    status: "approved",
    created_at: "2026-07-20T10:00:00Z",
    updated_at: "2026-07-20T10:05:00Z",
    approved_at: "2026-07-20T10:05:00Z",
    content_json: { summary: "Primera memoria aprobada" },
    teacher_edited_content: '{"summary":"Primera memoria aprobada"}',
    safe_source_references: [{ type: "report", id: "rep-1" }],
  });

  const getInitialDraft = () => ({
    id: "mem-draft-1",
    user_id: "user-owner-a",
    student_id: studentId,
    status: "draft",
    created_at: "2026-07-21T10:00:00Z",
    updated_at: "2026-07-21T10:00:00Z",
    content_json: { summary: "Segundo borrador en revisión" },
    teacher_edited_content: '{"summary":"Segundo borrador en revisión"}',
    safe_source_references: [{ type: "report", id: "rep-2" }],
  });

  const getInitialSuperseded = () => ({
    id: "mem-superseded-0",
    user_id: "user-owner-a",
    student_id: studentId,
    status: "superseded",
    created_at: "2026-07-15T10:00:00Z",
    updated_at: "2026-07-20T10:05:00Z",
    approved_at: "2026-07-15T10:05:00Z",
    superseded_at: "2026-07-20T10:05:00Z",
    content_json: { summary: "Memoria antigua sustituida" },
  });

  const getInitialArchived = () => ({
    id: "mem-archived-0",
    user_id: "user-owner-a",
    student_id: studentId,
    status: "archived",
    created_at: "2026-07-10T10:00:00Z",
    updated_at: "2026-07-12T10:00:00Z",
    archived_at: "2026-07-12T10:00:00Z",
    content_json: { summary: "Memoria archivada" },
  });

  let mockDb: Record<string, unknown>[];

  beforeEach(() => {
    mockDb = [getInitialApproved(), getInitialDraft(), getInitialSuperseded(), getInitialArchived()];

    __setMemoryDeps({
      listStudentMemories: (async (filters?: { studentId?: string; status?: string }) => {
        let items = mockDb.filter((m) => !filters?.studentId || m.student_id === filters.studentId);
        if (filters?.status) {
          items = items.filter((m) => m.status === filters.status);
        }
        items.sort((a, b) => new Date(b.created_at as string).getTime() - new Date(a.created_at as string).getTime());
        return { ok: true, data: items as never[] };
      }) as never,

      createStudentMemoryDraft: (async (input: { studentId: string; contentJson: Record<string, unknown>; sourceRefsJson?: unknown }) => {
        const newDraft = {
          id: `mem-draft-${Date.now()}`,
          user_id: "user-owner-a",
          student_id: input.studentId,
          status: "draft",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          content_json: input.contentJson,
          teacher_edited_content: JSON.stringify(input.contentJson),
          safe_source_references: input.sourceRefsJson ?? null,
        };
        mockDb.push(newDraft);
        return { ok: true, data: newDraft as never };
      }) as never,

      approveStudentMemory: (async (id: string) => {
        const target = mockDb.find((m) => m.id === id);
        if (!target) return { ok: false, error: { code: "NOT_FOUND", message: "Memory not found" } };
        if (target.status !== "draft" && target.status !== "approved") {
          return { ok: false, error: { code: "BAD_REQUEST", message: "Cannot approve superseded or archived memory" } };
        }
        // Supersede existing approved memories
        mockDb.forEach((m) => {
          if (m.student_id === target.student_id && m.status === "approved" && m.id !== id) {
            m.status = "superseded";
            m.superseded_at = new Date().toISOString();
          }
        });
        target.status = "approved";
        target.approved_at = new Date().toISOString();
        return { ok: true, data: target as never };
      }) as never,
    });
  });

  it("1. getApprovedStudentMemory filtra exclusivamente approved", async () => {
    const result = await getApprovedStudentMemory(studentId);
    expect(result).not.toBeNull();
    expect(result?.status).toBe("approved");
    expect(result?.id).toBe("mem-approved-1");
  });

  it("2. un draft no se devuelve como memoria aprobada", async () => {
    mockDb = [getInitialDraft()];
    const approved = await getApprovedStudentMemory(studentId);
    expect(approved).toBeNull();

    const draft = await getDraftStudentMemory(studentId);
    expect(draft).not.toBeNull();
    expect(draft?.status).toBe("draft");
    expect(draft?.id).toBe("mem-draft-1");
  });

  it("3. una memoria superseded no se devuelve como vigente", async () => {
    mockDb = [getInitialSuperseded()];
    const approved = await getApprovedStudentMemory(studentId);
    expect(approved).toBeNull();
  });

  it("4. una memoria archived no se devuelve como vigente", async () => {
    mockDb = [getInitialArchived()];
    const approved = await getApprovedStudentMemory(studentId);
    expect(approved).toBeNull();
  });

  it("5. se puede crear un nuevo draft cuando existe una aprobada", async () => {
    const saveResult = await saveStudentMemory(studentId, { summary: "Tercera propuesta" }, { references: [{ type: "report", id: "rep-3" }] });
    expect(saveResult.success).toBe(true);
    expect(saveResult.id).toBeDefined();

    const drafts = mockDb.filter((m) => m.status === "draft");
    expect(drafts.length).toBeGreaterThanOrEqual(2);
  });

  it("6. la aprobada permanece intacta durante la revisión", async () => {
    const approvedBefore = await getApprovedStudentMemory(studentId);
    await saveStudentMemory(studentId, { summary: "Draft en progreso" });
    const approvedAfter = await getApprovedStudentMemory(studentId);

    expect(approvedBefore?.id).toBe(approvedAfter?.id);
    expect(approvedAfter?.status).toBe("approved");
    expect((approvedAfter?.content_json as Record<string, unknown>).summary).toBe("Primera memoria aprobada");
  });

  it("7. draft y aprobada tienen IDs diferentes", async () => {
    const approved = await getApprovedStudentMemory(studentId);
    const draft = await getDraftStudentMemory(studentId);

    expect(approved).not.toBeNull();
    expect(draft).not.toBeNull();
    expect(approved?.id).not.toBe(draft?.id);
  });

  it("8. aprobar el draft conserva la versión anterior", async () => {
    const draft = await getDraftStudentMemory(studentId);
    expect(draft).not.toBeNull();

    const approveResult = await approveMemory(draft!.id);
    expect(approveResult.success).toBe(true);

    const oldApproved = mockDb.find((m) => m.id === "mem-approved-1");
    expect(oldApproved).toBeDefined();
    expect(oldApproved?.status).toBe("superseded");
  });

  it("9. la anterior pasa a superseded", async () => {
    const draft = await getDraftStudentMemory(studentId);
    await approveMemory(draft!.id);

    const prev = mockDb.find((m) => m.id === "mem-approved-1");
    expect(prev?.status).toBe("superseded");
    expect((prev as Record<string, unknown>).superseded_at).toBeDefined();
  });

  it("10. el draft nuevo pasa a approved", async () => {
    const draft = await getDraftStudentMemory(studentId);
    await approveMemory(draft!.id);

    const updated = mockDb.find((m) => m.id === draft!.id);
    expect(updated?.status).toBe("approved");
  });

  it("11. una relectura independiente devuelve únicamente la nueva aprobada", async () => {
    const draft = await getDraftStudentMemory(studentId);
    await approveMemory(draft!.id);

    const canonicalApproved = await getApprovedStudentMemory(studentId);
    expect(canonicalApproved).not.toBeNull();
    expect(canonicalApproved?.id).toBe(draft!.id);
    expect(canonicalApproved?.status).toBe("approved");
    expect((canonicalApproved?.content_json as Record<string, unknown>).summary).toBe("Segundo borrador en revisión");
  });

  it("12. el consumidor canónico (getStudentMemory) no utiliza drafts ni registros históricos", async () => {
    mockDb = [getInitialSuperseded(), getInitialArchived()];
    const canonical = await getStudentMemory(studentId);
    expect(canonical).toBeNull();
  });
});
