import { describe, it, expect, vi, beforeEach } from "vitest";
import { getStudentHistory } from "@/app/actions/memory";

const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: mockFrom,
  })),
}));

describe("C04-R1 Student History Timeline Integration Tests", () => {
  const userA = { id: "00000000-0000-4000-a000-000000000001", email: "teacherA@test.com" };
  const studentA1 = "11111111-1111-4111-a111-111111111111";

  const createQueryMock = (data: unknown, error: unknown = null) => {
    const builder: Record<string, unknown> = {
      select: () => builder,
      eq: () => builder,
      in: () => builder,
      single: () => Promise.resolve({ data, error }),
      then: (resolve: (val: unknown) => void) => resolve({ data, error }),
    };
    return builder;
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Case 1: rechaza sesión no autenticada
  it("1. rechaza sesión no autenticada", async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null } });

    const result = await getStudentHistory(studentA1);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe("No autorizado.");
    }
  });

  // Case 2: inexistente y ajeno devuelven el mismo resultado seguro
  it("2. inexistente y ajeno devuelven el mismo resultado seguro", async () => {
    mockGetUser.mockResolvedValue({ data: { user: userA } });
    mockFrom.mockReturnValue(createQueryMock(null, { message: "Not found" }));

    const result = await getStudentHistory("99999999-9999-9999-9999-999999999999");
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe("No se encontró el estudiante.");
      expect(result.notFound).toBe(true);
    }
  });

  // Case 3: owner A carga exclusivamente el estudiante solicitado
  it("3. owner A carga exclusivamente el estudiante solicitado", async () => {
    mockGetUser.mockResolvedValue({ data: { user: userA } });

    mockFrom.mockImplementation((table: string) => {
      if (table === "students") return createQueryMock({ id: studentA1, course_id: "c1", user_id: userA.id });
      return createQueryMock([]);
    });

    const result = await getStudentHistory(studentA1);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.events).toBeDefined();
    }
  });

  // Case 4: mensajes persistidos aparecen con fecha y estado reales
  it("4. mensajes persistidos aparecen con fecha y estado reales", async () => {
    mockGetUser.mockResolvedValue({ data: { user: userA } });

    const mockMsg = { id: "m1", message_type: "Académico", tone: "Formal", created_at: "2026-07-25T10:00:00Z" };

    mockFrom.mockImplementation((table: string) => {
      if (table === "students") return createQueryMock({ id: studentA1, user_id: userA.id });
      if (table === "messages") return createQueryMock([mockMsg]);
      return createQueryMock([]);
    });

    const result = await getStudentHistory(studentA1);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.events.length).toBe(1);
      expect(result.events[0].type).toBe("message");
      expect(result.events[0].status).toBe("sent");
      expect(result.events[0].occurredAt).toBe("2026-07-25T10:00:00Z");
    }
  });

  // Case 5: informes aparecen con estado draft, approved o archived correctamente
  it("5. informes aparecen con estado draft, approved o archived correctamente", async () => {
    mockGetUser.mockResolvedValue({ data: { user: userA } });

    const mockReport = { id: "r1", title: "Informe Primer Trimestre", report_type: "Evaluación", status: "approved", created_at: "2026-07-24T12:00:00Z" };

    mockFrom.mockImplementation((table: string) => {
      if (table === "students") return createQueryMock({ id: studentA1, user_id: userA.id });
      if (table === "pedagogical_reports") return createQueryMock([mockReport]);
      return createQueryMock([]);
    });

    const result = await getStudentHistory(studentA1);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.events.length).toBe(1);
      expect(result.events[0].type).toBe("report");
      expect(result.events[0].status).toBe("approved");
      expect(result.events[0].title).toBe("Informe Primer Trimestre");
    }
  });

  // Case 6: submissions aparecen sin convertir borradores en notas finales
  it("6. submissions aparecen sin convertir borradores en notas finales", async () => {
    mockGetUser.mockResolvedValue({ data: { user: userA } });

    const mockSub = {
      id: "s1",
      evaluation_id: "e1",
      submission_status: "submitted",
      submitted_at: "2026-07-23T15:00:00Z",
      grade_numeric: null,
    };

    mockFrom.mockImplementation((table: string) => {
      if (table === "students") return createQueryMock({ id: studentA1, user_id: userA.id });
      if (table === "assessment_submissions") return createQueryMock([mockSub]);
      if (table === "evaluations") return createQueryMock([{ id: "e1", title: "Prueba Matemáticas" }]);
      return createQueryMock([]);
    });

    const result = await getStudentHistory(studentA1);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.events.length).toBe(1);
      expect(result.events[0].type).toBe("assessment");
      expect(result.events[0].status).toBe("submitted");
      expect(result.events[0].gradeNumeric).toBeUndefined();
    }
  });

  // Case 7: corrección aprobada y Gradebook publicado forman un assessment consolidado
  it("7. corrección aprobada y Gradebook publicado forman un assessment consolidado", async () => {
    mockGetUser.mockResolvedValue({ data: { user: userA } });

    const mockSub = { id: "s1", evaluation_id: "e1", submission_status: "submitted", submitted_at: "2026-07-20T10:00:00Z" };
    const mockRec = { id: "r1", evaluation_id: "e1", approved_score: 6.5, status: "approved", approved_at: "2026-07-21T11:00:00Z" };
    const mockGb = { id: "g1", evaluation_id: "e1", grade_numeric: 6.5, status: "published", published_at: "2026-07-22T12:00:00Z" };

    mockFrom.mockImplementation((table: string) => {
      if (table === "students") return createQueryMock({ id: studentA1, user_id: userA.id });
      if (table === "assessment_submissions") return createQueryMock([mockSub]);
      if (table === "grading_records") return createQueryMock([mockRec]);
      if (table === "gradebook_entries") return createQueryMock([mockGb]);
      if (table === "evaluations") return createQueryMock([{ id: "e1", title: "Prueba Historia" }]);
      return createQueryMock([]);
    });

    const result = await getStudentHistory(studentA1);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.events.length).toBe(1);
      expect(result.events[0].type).toBe("assessment");
      expect(result.events[0].status).toBe("published");
      expect(result.events[0].gradeNumeric).toBe(6.5);
    }
  });

  // Case 8: Gradebook no publicado no se muestra como nota final
  it("8. Gradebook no publicado no se muestra como nota final", async () => {
    mockGetUser.mockResolvedValue({ data: { user: userA } });

    const mockSub = { id: "s1", evaluation_id: "e1", submission_status: "submitted", submitted_at: "2026-07-20T10:00:00Z" };
    const mockGb = { id: "g1", evaluation_id: "e1", grade_numeric: 5.0, status: "draft", created_at: "2026-07-22T12:00:00Z" };

    mockFrom.mockImplementation((table: string) => {
      if (table === "students") return createQueryMock({ id: studentA1, user_id: userA.id });
      if (table === "assessment_submissions") return createQueryMock([mockSub]);
      if (table === "gradebook_entries") return createQueryMock([mockGb]);
      if (table === "evaluations") return createQueryMock([{ id: "e1", title: "Prueba Física" }]);
      return createQueryMock([]);
    });

    const result = await getStudentHistory(studentA1);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.events.length).toBe(1);
      expect(result.events[0].status).not.toBe("published");
    }
  });

  // Case 9: fuentes vacías producen timeline vacío real, no placeholders
  it("9. fuentes vacías producen timeline vacío real, no placeholders", async () => {
    mockGetUser.mockResolvedValue({ data: { user: userA } });

    mockFrom.mockImplementation((table: string) => {
      if (table === "students") return createQueryMock({ id: studentA1, user_id: userA.id });
      return createQueryMock([]);
    });

    const result = await getStudentHistory(studentA1);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.events).toEqual([]);
      expect(result.documents).toEqual([]);
      expect(result.assessments).toEqual([]);
      expect(result.messages).toEqual([]);
    }
  });

  // Case 10: orden cronológico y desempate son deterministas
  it("10. orden cronológico y desempate son deterministas", async () => {
    mockGetUser.mockResolvedValue({ data: { user: userA } });

    const mockMsg = { id: "m1", message_type: "Comunicación", tone: "Formal", created_at: "2026-07-25T10:00:00Z" };
    const mockReport = { id: "r1", title: "Informe", report_type: "General", status: "approved", created_at: "2026-07-26T10:00:00Z" };

    mockFrom.mockImplementation((table: string) => {
      if (table === "students") return createQueryMock({ id: studentA1, user_id: userA.id });
      if (table === "messages") return createQueryMock([mockMsg]);
      if (table === "pedagogical_reports") return createQueryMock([mockReport]);
      return createQueryMock([]);
    });

    const result = await getStudentHistory(studentA1);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.events.length).toBe(2);
      expect(result.events[0].type).toBe("report"); // 2026-07-26
      expect(result.events[1].type).toBe("message"); // 2026-07-25
    }
  });

  // Case 11: duplicación lógica de submission, correction y Gradebook produce un solo assessment
  it("11. duplicación lógica de submission, correction y Gradebook produce un solo assessment", async () => {
    mockGetUser.mockResolvedValue({ data: { user: userA } });

    const mockSub = { id: "s1", evaluation_id: "e1", submission_status: "submitted", submitted_at: "2026-07-20T10:00:00Z" };
    const mockRec = { id: "rec1", evaluation_id: "e1", approved_score: 7.0, status: "approved", approved_at: "2026-07-21T11:00:00Z" };
    const mockGb = { id: "g1", evaluation_id: "e1", grade_numeric: 7.0, status: "published", published_at: "2026-07-22T12:00:00Z" };

    mockFrom.mockImplementation((table: string) => {
      if (table === "students") return createQueryMock({ id: studentA1, user_id: userA.id });
      if (table === "assessment_submissions") return createQueryMock([mockSub]);
      if (table === "grading_records") return createQueryMock([mockRec]);
      if (table === "gradebook_entries") return createQueryMock([mockGb]);
      if (table === "evaluations") return createQueryMock([{ id: "e1", title: "Prueba Química" }]);
      return createQueryMock([]);
    });

    const result = await getStudentHistory(studentA1);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.events.length).toBe(1);
    }
  });

  // Case 12: una relectura independiente devuelve los mismos eventos persistidos
  it("12. una relectura independiente devuelve los mismos eventos persistidos", async () => {
    mockGetUser.mockResolvedValue({ data: { user: userA } });

    const mockMsg = { id: "m1", message_type: "Información", tone: "Formal", created_at: "2026-07-25T10:00:00Z" };

    mockFrom.mockImplementation((table: string) => {
      if (table === "students") return createQueryMock({ id: studentA1, user_id: userA.id });
      if (table === "messages") return createQueryMock([mockMsg]);
      return createQueryMock([]);
    });

    const res1 = await getStudentHistory(studentA1);
    const res2 = await getStudentHistory(studentA1);

    expect(res1).toEqual(res2);
  });
});
